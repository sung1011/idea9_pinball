import { applyHeroArchetype, clearKitAuras, skillsBlocked, speedCapOf, type BallBody } from '../core/ballBody';
import { isBrakeConvoyPassenger } from '../core/hookBrakeConvoy';
import type { CollisionHit } from '../core/collisionDamage';
import {
  createSkillCaster,
  type AimHint,
  type SkillCaster,
  type SkillCasterOpts,
  type SkillCds,
  type WindupInfo,
} from '../core/skillCaster';
import { stepWarhorseGait } from '../core/warhorseGait';
import { clearUltEnergy, tickUltEnergy, ULT_ENERGY_MAX } from '../core/ultEnergy';
import type { HeroId } from '../heroes/heroIds';
import { heroHasUlt } from '../heroes/kitLabels';
import type { ActionSample, SkillSlot } from './actionTypes';

/** 技能预输入缓冲窗（秒）：在硬直/前摇/沉默即将结束前按下技能自动补发，避免吞键 */
export const SKILL_INPUT_BUFFER_SEC = 0.14;
/** 撞墙/撞桩强拧窗内大角度借力折返的一次性轻提速（格/秒，受 speedCap 封顶） */
export const WALL_REBOUND_BOOST = 1.35;

export type PlayerTickOpts = {
  skills?: boolean;
  steer?: boolean;
  stalled?: boolean;
};

export type PlayerControl = {
  tick: (
    player: BallBody,
    sample: ActionSample,
    dt: number,
    roster?: readonly BallBody[],
    opts?: PlayerTickOpts,
  ) => CollisionHit[];
  afterPhysics: (
    player: BallBody,
    dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
  ) => CollisionHit[];
  reset: () => void;
  getAimingSlot: () => SkillSlot | 0;
  getSkillCds: () => SkillCds;
  getWindup: () => WindupInfo | null;
  getAimHint: () => AimHint | null;
  getCaster: () => SkillCaster;
  isBraking: () => boolean;
  capSkillCd: (slot: 1 | 2 | 3 | 4, maxRemain: number) => void;
  setHero: (ball: BallBody, hero: HeroId) => void;
};

export type PlayerControlOpts = {
  onUltTodo?: () => void;
  techs?: SkillCasterOpts['techs'];
};

function canBufferAccept(
  player: BallBody,
  caster: SkillCaster,
  slot: SkillSlot,
): boolean {
  if (!player.inPlay || skillsBlocked(player) || caster.isHardBusy()) {
    return false;
  }
  if (slot === 5) {
    return heroHasUlt(caster.getHero()) && player.ultEnergy + 1e-6 >= ULT_ENERGY_MAX;
  }
  return caster.getCds()[slot - 1] <= 1e-6;
}

/** 撞墙/撞桩后的强拧窗内大角度拧向折返：给予一次性借力轻提速，鼓励桌球式回马枪 */
function tryWallReboundBoost(player: BallBody, aimX: number, aimY: number): void {
  if (!player.wallReboundReady || player.fineTuneRemain <= 0) {
    return;
  }
  const spd = Math.hypot(player.vx, player.vy);
  const aimLen = Math.hypot(aimX, aimY);
  if (spd < 1e-5 || aimLen < 1e-5) {
    return;
  }
  const dot = (player.vx * aimX + player.vy * aimY) / (spd * aimLen);
  if (dot < 0.55) {
    player.wallReboundReady = false;
    const cap = speedCapOf(player);
    const nextSpd = Math.min(cap, spd + WALL_REBOUND_BOOST);
    if (nextSpd > spd) {
      const scale = nextSpd / spd;
      player.vx *= scale;
      player.vy *= scale;
    }
  }
}

/** 红球施放：同键或左键释放；触屏瞄准中点空白也可释放、滑动只改向；前摇从释放后起算。 */
export function createPlayerControl(initial: HeroId = 'hook', opts: PlayerControlOpts = {}): PlayerControl {
  const casterOpts: SkillCasterOpts = { techs: opts.techs };
  let caster = createSkillCaster(initial, casterOpts);
  let bufferedSlot: SkillSlot | 0 = 0;
  let bufferRemain = 0;

  const clearBuffer = (): void => {
    bufferedSlot = 0;
    bufferRemain = 0;
  };

  return {
    tick: (player, sample, dt, roster = [], tickOpts = {}) => {
      tickUltEnergy(player, dt);
      const stepDt = Math.max(0, dt);
      if (bufferRemain > 0) {
        bufferRemain = Math.max(0, bufferRemain - stepDt);
        if (bufferRemain <= 0) {
          bufferedSlot = 0;
        }
      }

      const skillsOn = tickOpts.skills !== false;
      const steerOn = tickOpts.steer !== false;
      let input = sample;
      if (sample.skillPress === 5 && !heroHasUlt(caster.getHero())) {
        opts.onUltTodo?.();
        input = { ...sample, skillPress: 0 };
      }

      if (skillsOn) {
        if (input.cancelAim) {
          clearBuffer();
        }
        const rawPress = input.skillPress;
        if (rawPress > 0) {
          const aimBefore = caster.getAimingSlot();
          const busyBefore = caster.isHardBusy();
          const blockedBefore = skillsBlocked(player);
          caster.handleInput(player, input, roster);
          const consumed =
            caster.getAimingSlot() !== aimBefore || busyBefore !== caster.isHardBusy();
          if (!consumed && (blockedBefore || busyBefore)) {
            bufferedSlot = rawPress;
            bufferRemain = SKILL_INPUT_BUFFER_SEC;
          } else {
            clearBuffer();
          }
        } else {
          if (bufferedSlot !== 0 && canBufferAccept(player, caster, bufferedSlot)) {
            input = { ...input, skillPress: bufferedSlot };
            clearBuffer();
          }
          caster.handleInput(player, input, roster);
        }
      }
      if (player.inPlay) {
        if (steerOn && sample.hasAim) {
          player.aimX = sample.aimX;
          player.aimY = sample.aimY;
          player.hasAim = true;
        } else {
          player.hasAim = false;
        }
      }
      const hits = caster.tick(player, dt, roster);
      if (!player.inPlay) {
        player.hasAim = false;
        player.horseDriveRemain = 0;
        clearBuffer();
        return hits;
      }
      if (
        steerOn &&
        dt > 0 &&
        player.stunRemain <= 0 &&
        player.pinRemain <= 0 &&
        !caster.isDisplacing() &&
        !isBrakeConvoyPassenger(player) &&
        player.frictionMul === 1
      ) {
        stepWarhorseGait(player, {
          dt,
          hasAim: sample.hasAim,
          aimX: sample.aimX,
          aimY: sample.aimY,
          stalled: tickOpts.stalled === true,
          lockRawAim: caster.getAimingSlot() !== 0 || caster.getWindup() !== null,
        });
        if (sample.hasAim) {
          tryWallReboundBoost(player, sample.aimX, sample.aimY);
        }
      } else if (dt > 0) {
        player.horseDriveRemain = 0;
      }
      return hits;
    },
    afterPhysics: (player, dt, roster, wallHit) => caster.afterPhysics(player, dt, roster, wallHit),
    reset: () => {
      clearBuffer();
      caster.reset();
    },
    getAimingSlot: () => caster.getAimingSlot(),
    getSkillCds: () => caster.getCds(),
    getWindup: () => caster.getWindup(),
    getAimHint: () => caster.getAimHint?.() ?? null,
    getCaster: () => caster,
    isBraking: () => caster.isBraking?.() ?? false,
    capSkillCd: (slot, maxRemain) => {
      caster.capSkillCd?.(slot, maxRemain);
    },
    setHero: (ball, hero) => {
      clearBuffer();
      caster.reset();
      clearKitAuras(ball);
      clearUltEnergy(ball);
      if (ball.archetypeApplied) {
        applyHeroArchetype(ball, hero, { resetHp: false });
      } else {
        ball.hero = hero;
      }
      caster = createSkillCaster(hero, casterOpts);
    },
  };
}
