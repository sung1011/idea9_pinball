import { nextRandom } from '../rng';
import { arenaCenter, LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from '../arenaBounds';
import {
  applyHeroArchetype,
  clearKitAuras,
  clearPotionBuffs,
  createBallBody,
  type BallBody,
  type TeamId,
} from '../ballBody';
import { breakHookBrakeConvoyFor } from '../hookBrakeConvoy';
import { clearUltEnergy } from '../ultEnergy';
import { pickRandomHero, type HeroId } from '../../heroes/heroIds';
import {
  BALL_RADIUS,
  BLUE_SPAWNS,
  facingTowardControl,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_HP,
  RED_SPAWNS,
} from '../constants';
import {
  isBombTagMode,
  isBounty8Mode,
  isFourTeamsMode,
  isIronRallyMode,
  isKofDuelMode,
  isLargeMapMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  type MatchModeId,
  type PveMatchModeId,
} from '../matchMode';
import { BOMB_TAG_SPAWN_RING } from '../bombTagShared';
import { RALLY_START_GRID } from '../ironRallyShared';
import { getRegisteredPveModeModule } from '../modeModuleRegistry';
import { PINBALL_SPAWNS } from '../royalPinballShared';
import { RING_TILT_SPAWNS } from '../ringTiltShared';
import { BOUNTY8_TEAM_IDS, FOUR_TEAM_IDS, TEAM_META } from '../teamMeta';
import { BOUNTY8_BASE_STARS, BOUNTY8_INIT_GOLD } from './types';

export type MatchRosterKits = {
  player: HeroId;
  ally: HeroId;
  blue1: HeroId;
  blue2: HeroId;
};

export type MatchRosterKitOpts = Partial<MatchRosterKits>;

/** 红1 用玩家缺省；红2 / 蓝1 / 蓝2 从含镜卫全池均匀随机，允许同局重复。 */
export function pickMatchRosterKits(
  player: HeroId = 'hook',
  random: () => number = nextRandom,
): MatchRosterKits {
  return {
    player,
    ally: pickRandomHero(random),
    blue1: pickRandomHero(random),
    blue2: pickRandomHero(random),
  };
}

/** 本机固定 2v2：红1 玩家 + 红2 简 bot vs 蓝1/蓝2 简 bot；未指定的 bot kit 开局随机。 */
export function createMatchRoster(
  kits: MatchRosterKitOpts = {},
  random: () => number = nextRandom,
): BallBody[] {
  const resolved: MatchRosterKits = {
    player: kits.player ?? 'hook',
    ally: kits.ally ?? pickRandomHero(random),
    blue1: kits.blue1 ?? pickRandomHero(random),
    blue2: kits.blue2 ?? pickRandomHero(random),
  };
  const reds = RED_SPAWNS.map((spawn, i) =>
    createRosterBall({
      x: spawn.x,
      y: spawn.y,
      facingX: spawn.facingX,
      facingY: spawn.facingY,
      color: i === 0 ? 0xe24a4a : 0xc43d3d,
      label: `红${i + 1}`,
      team: 'red',
      teamSlot: i + 1,
      hero: i === 0 ? resolved.player : resolved.ally,
    }),
  );
  const blues = BLUE_SPAWNS.map((spawn, i) =>
    createRosterBall({
      x: spawn.x,
      y: spawn.y,
      facingX: spawn.facingX,
      facingY: spawn.facingY,
      color: i === 0 ? 0x3d7cf0 : 0x4f9bff,
      label: `蓝${i + 1}`,
      team: 'blue',
      teamSlot: i + 1,
      hero: i === 0 ? resolved.blue1 : resolved.blue2,
    }),
  );
  return [...reds, ...blues];
}

export function facingTowardPoint(x: number, y: number, tx: number, ty: number): { x: number; y: number } {
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy);
  return len > 1e-6 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 };
}

/**
 * 按玩法生成出战阵容：
 * - 经典 3 玩法：2v2 共 4 骑；
 * - 四军争霸（fourTeams）：大地图四角 4 队 × 2 骑 = 8 骑（红1 为本机玩家，红2 为友军）；
 * - 八骑赏金（bounty8）：大地图八门环列 8 名独立独狼骑手（红骑为本机玩家，每人初始 2★ 悬赏）。
 */
export function createRosterForMode(
  mode: MatchModeId,
  opts: { player?: HeroId; botHeroes?: readonly HeroId[] } = {},
  random: () => number = nextRandom,
): BallBody[] {
  if (isPveMode(mode)) {
    const mod = getRegisteredPveModeModule(mode as PveMatchModeId);
    if (!mod) {
      throw new Error(`PvE 模式模块尚未加载: ${mode}`);
    }
    return mod.createRoster();
  }
  const playerHero = opts.player ?? 'hook';
  const botAt = (idx: number): HeroId => opts.botHeroes?.[idx] ?? pickRandomHero(random);
  if (isKofDuelMode(mode)) {
    const midY = MAP_HEIGHT * 0.5;
    return [
      createRosterBall({
        x: 4.4,
        y: midY,
        facingX: 1,
        facingY: 0,
        color: 0xe24a4a,
        label: '红1',
        team: 'red',
        teamSlot: 1,
        hero: playerHero,
      }),
      createRosterBall({
        x: MAP_WIDTH - 4.4,
        y: midY,
        facingX: -1,
        facingY: 0,
        color: 0x3d7cf0,
        label: '蓝1',
        team: 'blue',
        teamSlot: 1,
        hero: botAt(0),
      }),
    ];
  }
  if (isRoyalPinballMode(mode)) {
    return PINBALL_SPAWNS.map((sp, idx) => {
      const meta = TEAM_META[sp.team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: idx === 0 ? '红1' : `${meta.short}骑`,
        team: sp.team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
      });
    });
  }
  if (isRingTiltMode(mode)) {
    return RING_TILT_SPAWNS.map((sp, idx) => {
      const meta = TEAM_META[sp.team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: idx === 0 ? '红1' : `${meta.short}骑`,
        team: sp.team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
      });
    });
  }
  if (isBombTagMode(mode)) {
    return BOUNTY8_TEAM_IDS.map((team, idx) => {
      const sp = BOMB_TAG_SPAWN_RING[idx] ?? BOMB_TAG_SPAWN_RING[0]!;
      const meta = TEAM_META[team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: `${meta.short}骑`,
        team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
        bountyGold: 0,
        bountyRank: 0,
        bountyStars: 0,
      });
    });
  }
  if (!isLargeMapMode(mode)) {
    return createMatchRoster(
      {
        player: playerHero,
        ally: botAt(0),
        blue1: botAt(1),
        blue2: botAt(2),
      },
      random,
    );
  }

  const cx = LARGE_MAP_WIDTH * 0.5;
  const cy = LARGE_MAP_HEIGHT * 0.5;

  if (isFourTeamsMode(mode)) {
    const cornerSpawns: Record<'red' | 'blue' | 'gold' | 'jade', readonly [{ x: number; y: number }, { x: number; y: number }]> = {
      red: [
        { x: 7.5, y: 8.5 },
        { x: 11.4, y: 12.6 },
      ],
      gold: [
        { x: LARGE_MAP_WIDTH - 7.5, y: 8.5 },
        { x: LARGE_MAP_WIDTH - 11.4, y: 12.6 },
      ],
      jade: [
        { x: 7.5, y: LARGE_MAP_HEIGHT - 8.5 },
        { x: 11.4, y: LARGE_MAP_HEIGHT - 12.6 },
      ],
      blue: [
        { x: LARGE_MAP_WIDTH - 7.5, y: LARGE_MAP_HEIGHT - 8.5 },
        { x: LARGE_MAP_WIDTH - 11.4, y: LARGE_MAP_HEIGHT - 12.6 },
      ],
    };
    const out: BallBody[] = [];
    let botIdx = 0;
    for (const team of FOUR_TEAM_IDS as readonly ('red' | 'blue' | 'gold' | 'jade')[]) {
      const meta = TEAM_META[team];
      const pair = cornerSpawns[team];
      for (let slot = 0; slot < 2; slot += 1) {
        const sp = pair[slot];
        const face = facingTowardPoint(sp.x, sp.y, cx, cy);
        const isSelf = team === 'red' && slot === 0;
        out.push(
          createRosterBall({
            x: sp.x,
            y: sp.y,
            facingX: face.x,
            facingY: face.y,
            color: meta.main,
            label: `${meta.short}${slot + 1}`,
            team,
            teamSlot: slot + 1,
            hero: isSelf ? playerHero : botAt(botIdx++),
            bountyGold: 0,
            bountyRank: 0,
            bountyStars: 0,
          }),
        );
      }
    }
    return out;
  }

  // 铁蹄狂飙（ironRally）：8 骑按 2×4 错位发车格排布于南直道，齐朝正东，玩家默认第 5 位（下标 4）开局超车拼枪
  if (isIronRallyMode(mode)) {
    const slotOrder = [4, 0, 1, 2, 3, 5, 6, 7];
    return BOUNTY8_TEAM_IDS.map((team, idx) => {
      const grid = RALLY_START_GRID[slotOrder[idx] ?? idx] ?? RALLY_START_GRID[0]!;
      const meta = TEAM_META[team];
      return createRosterBall({
        x: grid.x,
        y: grid.y,
        facingX: 1,
        facingY: 0,
        color: meta.main,
        label: `${meta.short}骑`,
        team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
        bountyGold: 0,
        bountyRank: 0,
        bountyStars: 0,
      });
    });
  }

  // 八骑赏金（bounty8）与铁骑吃鸡（ironRoyale）：8 骑沿大地图椭圆八门环列，齐朝皇庭中心
  const isBounty = isBounty8Mode(mode);
  const rx = 33.5;
  const ry = 17.2;
  return BOUNTY8_TEAM_IDS.map((team, idx) => {
    const ang = Math.PI + idx * (Math.PI / 4);
    const sx = cx + Math.cos(ang) * rx;
    const sy = cy + Math.sin(ang) * ry;
    const face = facingTowardPoint(sx, sy, cx, cy);
    const meta = TEAM_META[team];
    return createRosterBall({
      x: sx,
      y: sy,
      facingX: face.x,
      facingY: face.y,
      color: meta.main,
      label: `${meta.short}骑`,
      team,
      teamSlot: idx + 1,
      hero: idx === 0 ? playerHero : botAt(idx - 1),
      bountyGold: isBounty ? BOUNTY8_INIT_GOLD : 0,
      bountyRank: isBounty ? idx + 1 : 0,
      bountyStars: isBounty ? BOUNTY8_BASE_STARS : 0,
    });
  });
}

function createRosterBall(init: {
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  color: number;
  label: string;
  team: TeamId;
  teamSlot: number;
  hero?: HeroId;
  bountyGold?: number;
  bountyRank?: number;
  bountyStars?: number;
}): BallBody {
  const ball = createBallBody({
    x: init.x,
    y: init.y,
    facingX: init.facingX,
    facingY: init.facingY,
    color: init.color,
    label: init.label,
    team: init.team,
    teamSlot: init.teamSlot,
    spawnX: init.x,
    spawnY: init.y,
    hero: init.hero,
    bountyGold: init.bountyGold,
    bountyRank: init.bountyRank,
    bountyStars: init.bountyStars,
  });
  applyHeroArchetype(ball, ball.hero, { resetHp: true });
  return ball;
}

let nextMatchSeq = 1;

export function allocMatchId(): string {
  const id = `m${nextMatchSeq}`;
  nextMatchSeq += 1;
  return id;
}

export function resetBall(ball: BallBody, openingInvincible: number, roster: readonly BallBody[], mode: MatchModeId): void {
  breakHookBrakeConvoyFor(ball, roster);
  if (ball.royalePerks) {
    ball.royalePerks = undefined;
    ball.radius = BALL_RADIUS;
    ball.maxHp = MAX_HP;
  }
  ball.rallyBuff = undefined;
  ball.bombTag = undefined;
  ball.nonCombatNoDamage = undefined;
  ball.pinballBuff = undefined;
  ball.ringTiltBuff = undefined;
  ball.x = ball.spawnX;
  ball.y = ball.spawnY;
  ball.vx = 0;
  ball.vy = 0;
  ball.hp = ball.maxHp;
  ball.inPlay = true;
  ball.activeRamRemain = 0;
  ball.spearCdRemain = 0;
  ball.fineTuneRemain = 0;
  ball.invincibleRemain = openingInvincible;
  ball.stunRemain = 0;
  ball.lastHardCcAt = -1e9;
  ball.frictionMul = 1;
  ball.allowOverCap = false;
  ball.suppressCombat = false;
  ball.hasAim = false;
  ball.killStreak = 0;
  ball.bountyGold = isBounty8Mode(mode) ? BOUNTY8_INIT_GOLD : 0;
  ball.bountyRank = isBounty8Mode(mode) ? ball.teamSlot : 0;
  ball.bountyStars = isBounty8Mode(mode) ? BOUNTY8_BASE_STARS : 0;
  clearKitAuras(ball);
  clearPotionBuffs(ball);
  clearUltEnergy(ball);
  if (ball.gearMods && ball.gearMods.startUlt > 0) {
    ball.ultEnergy = Math.max(ball.ultEnergy, ball.gearMods.startUlt);
  }
  if (isIronRallyMode(mode)) {
    ball.facingX = 1;
    ball.facingY = 0;
    ball.aimX = 1;
    ball.aimY = 0;
  } else if (isLargeMapMode(mode)) {
    const c = arenaCenter();
    const face = facingTowardPoint(ball.x, ball.y, c.x, c.y);
    ball.facingX = face.x;
    ball.facingY = face.y;
    ball.aimX = face.x;
    ball.aimY = face.y;
  } else {
    const face = facingTowardControl(ball.x, ball.y);
    ball.facingX = face.facingX;
    ball.facingY = face.facingY;
    ball.aimX = face.facingX;
    ball.aimY = face.facingY;
  }
}

