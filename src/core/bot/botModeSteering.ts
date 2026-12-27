import { arenaHeight, arenaWidth } from '../arenaBounds';
import type { BallBody } from '../ballBody';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  POLO_SHIELD_POST_X_INSET,
} from '../constants';
import {
  RALLY_LAVA_VENT,
  RALLY_WAYPOINTS_LOWER,
  RALLY_WAYPOINTS_UPPER,
  RALLY_WEST_POST,
  rallyForwardDirAt,
} from '../ironRallyShared';
import type { MatchPhase } from '../match/types';
import { ULT_ENERGY_MAX } from '../ultEnergy';
import { clamp, leadTargetPos, type SimpleBotTickContext } from './botMath';

export type ModeSteeringInput = {
  bot: BallBody;
  ally: BallBody | null;
  enemy: BallBody | null;
  roster: readonly BallBody[];
  phase: MatchPhase;
  seekMid: boolean;
  enemyD: number;
  aimX: number;
  aimY: number;
  steerLeadRatio: number;
  orbSeekScale: number;
  pitAvoidPad: number;
  focusBounty: boolean;
  poloSoftDefense: boolean;
  altarSoftPlay: boolean;
  ctx?: SimpleBotTickContext;
};

export type ModeSteeringOutput = {
  aimX: number;
  aimY: number;
  rallySkillAllowed: boolean;
  rallySkillAimX: number;
  rallySkillAimY: number;
};

/**
 * 覆写全模式战术走位（圣坛/马球/能量球/铁蹄狂飙/吃鸡缩圈/炙弹传劫/挑金环/皇家弹珠台/护城河避坑）。
 * 严格保持既有逐帧判定顺序与零 RNG 副作用。
 */
export function applyModeSteering(input: ModeSteeringInput): ModeSteeringOutput {
  const {
    bot,
    ally,
    enemy,
    roster,
    phase,
    seekMid,
    enemyD,
    steerLeadRatio,
    orbSeekScale,
    pitAvoidPad,
    focusBounty,
    poloSoftDefense,
    altarSoftPlay,
    ctx,
  } = input;
  let aimX = input.aimX;
  let aimY = input.aimY;
  const altar = seekMid && ctx?.altar ? ctx.altar : null;

  if (altar) {
    const pushDir = bot.team === 'blue' ? -1 : 1;
    let intruder: BallBody | null = null;
    let intruderD = Number.POSITIVE_INFINITY;
    for (const other of roster) {
      if (!other.inPlay || other.id === bot.id || other.team === bot.team) {
        continue;
      }
      const dAltar = Math.hypot(other.x - altar.x, other.y - altar.y);
      if (dAltar <= altar.radius + 1.35) {
        const dBot = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (dBot < intruderD) {
          intruderD = dBot;
          intruder = other;
        }
      }
    }
    const botAltarD = Math.hypot(altar.x - bot.x, altar.y - bot.y);
    const allyInAltar = Boolean(
      ally && Math.hypot(ally.x - altar.x, ally.y - altar.y) <= altar.radius * 0.92,
    );
    const curSpd = Math.hypot(bot.vx, bot.vy);
    let tx = altar.x;
    let ty = altar.y;
    if (intruder) {
      // 敌骑占坛/争坛：优先入圈直扑入侵敌骑将其撞出圣坛（首胜保护软化时降低提前量且偏向外缘）
      const lead = leadTargetPos(bot, intruder);
      if (altarSoftPlay) {
        const ix = intruder.x + (lead.x - intruder.x) * steerLeadRatio;
        const iy = intruder.y + (lead.y - intruder.y) * steerLeadRatio;
        tx = (ix + altar.x) * 0.5;
        ty = (iy + altar.y) * 0.5;
      } else {
        tx = (lead.x * 2 + altar.x) / 3;
        ty = (lead.y * 2 + altar.y) / 3;
      }
    } else if (
      !altarSoftPlay &&
      bot.teamSlot === 2 &&
      allyInAltar &&
      enemy &&
      Math.hypot(enemy.x - altar.x, enemy.y - altar.y) <= 8.5
    ) {
      // 队友已在坛内推车且敌骑逼近：2 号位在圣坛前侧卡位拦截图谋入圈的敌骑
      const lead = leadTargetPos(bot, enemy);
      tx = (altar.x + pushDir * 1.4 + lead.x) * 0.5;
      ty = (altar.y + lead.y) * 0.5;
    } else if (!altarSoftPlay && botAltarD <= altar.radius + 1.5 && (curSpd >= 5.0 || bot.teamSlot === 1)) {
      // 圈内无敌且速度充沛：对准圣坛中央青铜钟柱发起「撞钟寸进」并借反弹继续护车
      tx = altar.x;
      ty = altar.y;
    } else if (altarSoftPlay) {
      // 首胜保护软化：在圣坛外侧松散游走，不主动撞钟与紧贴卡位
      tx = clamp(altar.x - pushDir * 0.8, 2.0, arenaWidth() - 2.0);
      ty = altar.y + (bot.teamSlot === 2 ? 1.85 : -1.85);
    } else {
      // 稳健跟车入圈维持 2v0 极速推进（或 2.0s 掠阵余温）
      tx = clamp(altar.x + pushDir * 0.85, 2.0, arenaWidth() - 2.0);
      ty = altar.y + (bot.teamSlot === 2 ? 0.95 : -0.95);
    }
    const adx = tx - bot.x;
    const ady = ty - bot.y;
    const alen = Math.hypot(adx, ady);
    if (alen > 1e-6) {
      aimX = adx / alen;
      aimY = ady / alen;
    }
  }

  const polo = ctx?.poloBall && ctx.poloBall.inPlay ? ctx.poloBall : null;
  if (polo) {
    const attackRight = bot.team !== 'blue';
    const enemyGoalX = attackRight ? MAP_WIDTH : 0;
    const ownGoalX = attackRight ? 0 : MAP_WIDTH;
    const goalCenterY = MAP_HEIGHT / 2;
    const enemyShieldX = attackRight ? MAP_WIDTH - POLO_SHIELD_POST_X_INSET : POLO_SHIELD_POST_X_INSET;
    const shieldAhead = attackRight ? polo.x < enemyShieldX - 0.8 : polo.x > enemyShieldX + 0.8;
    const targetGoalY =
      !poloSoftDefense && shieldAhead
        ? polo.y <= goalCenterY
          ? POLO_GOAL_Y_MIN + 1.15
          : POLO_GOAL_Y_MAX - 1.15
        : goalCenterY;
    const gDx = enemyGoalX - polo.x;
    const gDy = targetGoalY - polo.y;
    const gLen = Math.hypot(gDx, gDy) || 1;
    const gx = gDx / gLen;
    const gy = gDy / gLen;

    // 2 号位在战球处于中后场时兼顾门前协防解围；1 号位积极绕到球后对准敌门抽射
    const ownDanger = attackRight ? polo.x < 11.5 : polo.x > MAP_WIDTH - 11.5;
    let tx: number;
    let ty: number;
    if (!poloSoftDefense && bot.teamSlot === 2 && ownDanger) {
      tx = (ownGoalX + polo.x * 2) / 3;
      ty = (goalCenterY + polo.y * 2) / 3;
    } else if (poloSoftDefense && bot.teamSlot === 2) {
      // 首胜保护软化：敌方 2 号位不做死守门前与双人夹球，在中场偏外侧游弋
      tx = clamp((polo.x + MAP_WIDTH * 0.5) * 0.5, 2.2, MAP_WIDTH - 2.2);
      ty = clamp(polo.y + (polo.y < goalCenterY ? 2.1 : -2.1), 1.8, MAP_HEIGHT - 1.8);
    } else {
      const wrapDist = poloSoftDefense ? 2.55 : 1.65;
      const strikeDist = poloSoftDefense ? 2.2 : 3.6;
      const behindX = polo.x - gx * wrapDist;
      const behindY = Math.max(1.8, Math.min(MAP_HEIGHT - 1.8, polo.y - gy * wrapDist));
      const distToBall = Math.hypot(polo.x - bot.x, polo.y - bot.y);
      const onAttackSide = (polo.x - bot.x) * gx + (polo.y - bot.y) * gy > 0.35;
      if (distToBall < strikeDist && onAttackSide) {
        // 已处于球后方射门线：直接以 2.24 枪尖刺穿战球轰向敌门
        tx = polo.x + gx * 1.4;
        ty = polo.y + gy * 1.4;
      } else {
        tx = behindX;
        ty = behindY;
      }
    }
    const pdx = tx - bot.x;
    const pdy = ty - bot.y;
    const plen = Math.hypot(pdx, pdy);
    if (plen > 1e-6) {
      aimX = pdx / plen;
      aimY = pdy / plen;
    }
  }

  if (
    ctx?.brawlOrbs &&
    ctx.brawlOrbs.length > 0 &&
    orbSeekScale > 0 &&
    bot.ultEnergy < ULT_ENERGY_MAX - 8
  ) {
    let bestOrb: { x: number; y: number; kind: 'mega' | 'spark' } | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    const megaRange = 11 * orbSeekScale;
    const sparkRange = 6.2 * orbSeekScale;
    for (const orb of ctx.brawlOrbs) {
      const d = Math.hypot(orb.x - bot.x, orb.y - bot.y);
      const weighted = orb.kind === 'mega' ? d - 2.6 : d;
      if (d <= (orb.kind === 'mega' ? megaRange : sparkRange) && weighted < bestScore) {
        bestScore = weighted;
        bestOrb = orb;
      }
    }
    if (bestOrb && (!enemy || enemyD > 3.6 || (bestOrb.kind === 'mega' && orbSeekScale >= 0.7))) {
      const odx = bestOrb.x - bot.x;
      const ody = bestOrb.y - bot.y;
      const olen = Math.hypot(odx, ody);
      if (olen > 1e-6) {
        aimX = odx / olen;
        aimY = ody / olen;
      }
    }
  }

  if (ctx?.royale) {
    const ring = ctx.fireRing;
    const outsideRing =
      Boolean(ring?.active) &&
      Math.hypot(bot.x - ring!.cx, bot.y - ring!.cy) > Math.max(4.5, ring!.radius - 2.6);
    if (!outsideRing) {
      const hpRatio = bot.maxHp > 0 ? bot.hp / bot.maxHp : 1;
      let targetPos: { x: number; y: number } | null = null;
      // 1) 优先拾取近距掉落战利品印记
      let bestOrbDist = 11.5;
      for (const orb of ctx.royale.orbs) {
        const d = Math.hypot(orb.x - bot.x, orb.y - bot.y);
        if (d < bestOrbDist) {
          bestOrbDist = d;
          targetPos = orb;
        }
      }
      // 2) 血量健康时争夺圣王金箱空投
      if (!targetPos && hpRatio > 0.52) {
        const dropCrate = ctx.royale.crates.find(
          (c) => c.kind === 'airdrop' && Math.hypot(c.x - bot.x, c.y - bot.y) <= 26,
        );
        if (dropCrate) {
          targetPos = dropCrate;
        } else {
          const dropWarn = ctx.royale.airdropWarns.find(
            (w) => w.remain <= 5 && Math.hypot(w.x - bot.x, w.y - bot.y) <= 24,
          );
          if (dropWarn) {
            targetPos = dropWarn;
          }
        }
      }
      // 3) 发育期（或无近敌时）主动寻箱破箱进化
      if (!targetPos && (ctx.royale.stage === 'loot' || !enemy || enemyD > 11)) {
        let bestCrateScore = Number.POSITIVE_INFINITY;
        const maxCrateRange = ctx.royale.stage === 'loot' ? 28 : 16;
        for (const c of ctx.royale.crates) {
          const d = Math.hypot(c.x - bot.x, c.y - bot.y);
          if (d > maxCrateRange) {
            continue;
          }
          if (ring?.active && Math.hypot(c.x - ring.cx, c.y - ring.cy) > ring.radius - 1.5) {
            continue;
          }
          const sc = d - (c.kind === 'airdrop' ? 8 : c.kind === 'iron' ? 3.5 : 0);
          if (sc < bestCrateScore) {
            bestCrateScore = sc;
            targetPos = c;
          }
        }
      }
      if (targetPos && (!enemy || enemyD > 5.2 || ctx.royale.stage === 'loot')) {
        const rdx = targetPos.x - bot.x;
        const rdy = targetPos.y - bot.y;
        const rlen = Math.hypot(rdx, rdy);
        if (rlen > 1e-6) {
          aimX = rdx / rlen;
          aimY = rdy / rlen;
        }
      }
    }
  }

  let rallySkillAllowed = true;
  let rallySkillAimX = aimX;
  let rallySkillAimY = aimY;
  if (ctx?.rally) {
    if (phase === 'countdown') {
      aimX = 1;
      aimY = 0;
    } else {
      const selfInfo = ctx.rally.riders.find((r) => r.ballId === bot.id);
      const nextCp = selfInfo?.nextCpIndex ?? 1;
      const useLower = bot.id % 3 === 2 && ctx.rally.lavaPhase === 'idle';
      const route = useLower ? RALLY_WAYPOINTS_LOWER : RALLY_WAYPOINTS_UPPER;
      const gateIdxs: number[] = [];
      for (let i = 0; i < route.length; i++) {
        if (route[i]!.cpGate === nextCp) {
          gateIdxs.push(i);
        }
      }
      let targetWp = route[gateIdxs[gateIdxs.length - 1] ?? 0]!;
      for (let k = 0; k < gateIdxs.length; k++) {
        const idx = gateIdxs[k]!;
        const wp = route[idx]!;
        const nextWp = route[(idx + 1) % route.length]!;
        const segDx = nextWp.x - wp.x;
        const segDy = nextWp.y - wp.y;
        const segLen = Math.hypot(segDx, segDy) || 1;
        const toWpDot = ((wp.x - bot.x) * segDx + (wp.y - bot.y) * segDy) / segLen;
        if (toWpDot > 1.6 || k === gateIdxs.length - 1) {
          targetWp = wp;
          break;
        }
      }
      // 加一点轻度横向分道偏移避免 8 骑完全叠在同一像素线上
      const laneShift = ((bot.id % 4) - 1.5) * 0.75;
      const fwd = rallyForwardDirAt(bot.x, bot.y);
      let tx = targetWp.x - fwd.y * laneShift;
      let ty = targetWp.y + fwd.x * laneShift;
      // 规避西侧弯心石墩
      const dPost = Math.hypot(bot.x - RALLY_WEST_POST.x, bot.y - RALLY_WEST_POST.y);
      if (dPost < RALLY_WEST_POST.radius + 3.2) {
        const px = bot.x - RALLY_WEST_POST.x;
        const py = bot.y - RALLY_WEST_POST.y;
        const pLen = Math.hypot(px, py) || 1;
        tx += (px / pLen) * 3.5;
        ty += (py / pLen) * 3.5;
      }
      // 预警/喷发期间规避熔岩喷口
      if (ctx.rally.lavaPhase !== 'idle') {
        const dLava = Math.hypot(bot.x - RALLY_LAVA_VENT.x, bot.y - RALLY_LAVA_VENT.y);
        if (dLava < RALLY_LAVA_VENT.radius + 3.5) {
          tx += (bot.x - RALLY_LAVA_VENT.x) * 1.4;
          ty += bot.y < RALLY_LAVA_VENT.y ? -3.0 : 3.0;
        }
      }
      const rdx = tx - bot.x;
      const rdy = ty - bot.y;
      const rlen = Math.hypot(rdx, rdy);
      if (rlen > 1e-6) {
        aimX = rdx / rlen;
        aimY = rdy / rlen;
      }
      // 竞速模式技能仅针对前方或紧贴身后的对手，不回头缠斗
      rallySkillAimX = aimX;
      rallySkillAimY = aimY;
      rallySkillAllowed = false;
      if (enemy && enemyD <= 9.2) {
        const edx = enemy.x - bot.x;
        const edy = enemy.y - bot.y;
        const eLen = Math.hypot(edx, edy) || 1;
        const dotAlong = (edx * fwd.x + edy * fwd.y) / eLen;
        if ((dotAlong > 0.32 && enemyD >= 1.6) || enemyD <= 3.6) {
          rallySkillAllowed = true;
          rallySkillAimX = edx / eLen;
          rallySkillAimY = edy / eLen;
        }
      }
      // 疾风/铁钉/震锤/链锤自带增速或护身位移技能可在直道主动释放
      if (
        !rallySkillAllowed &&
        (bot.hero === 'gale' || bot.hero === 'nail' || bot.hero === 'ring' || bot.hero === 'quake')
      ) {
        rallySkillAllowed = true;
      }
    }
  }

  if (ctx?.bombTag && phase !== 'countdown') {
    const bt = ctx.bombTag;
    const holding = Boolean(bot.bombTag?.holdingBomb);
    const rect = bt.safeRect;
    const padX = 2.6;
    const padY = 2.2;
    const safeMinX = rect.minX + padX;
    const safeMaxX = rect.maxX - padX;
    const safeMinY = rect.minY + padY;
    const safeMaxY = rect.maxY - padY;

    if (holding) {
      // 持弹猎手：锁定最近可传弹的存活目标并提前量猛追
      let chase: BallBody | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const other of roster) {
        if (!other.inPlay || other.id === bot.id) {
          continue;
        }
        if (other.bombTag?.eliminated || other.bombTag?.holdingBomb) {
          continue;
        }
        if ((other.bombTag?.passImmuneRemain ?? 0) > 0.15) {
          continue;
        }
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        const rookiePlayerBias = !focusBounty && other.team === 'red' ? 2.6 : 0;
        const sc = d + rookiePlayerBias;
        if (sc < bestScore) {
          bestScore = sc;
          chase = other;
        }
      }
      if (chase) {
        const lead = 0.22 * steerLeadRatio;
        const tx = clamp(chase.x + chase.vx * lead, safeMinX, safeMaxX);
        const ty = clamp(chase.y + chase.vy * lead, safeMinY, safeMaxY);
        const dx = tx - bot.x;
        const dy = ty - bot.y;
        const len = Math.hypot(dx, dy);
        if (len > 1e-6) {
          aimX = dx / len;
          aimY = dy / len;
        }
        rallySkillAllowed = bestScore <= 11.5;
        rallySkillAimX = aimX;
        rallySkillAimY = aimY;
      }
    } else {
      // 逃生骑士：背离全部持弹者 + 贴着安全区圆润绕圈防卡角，近身时反制甩开
      let fleeX = 0;
      let fleeY = 0;
      let nearCarrier: { x: number; y: number; dist: number } | null = null;
      for (const b of bt.bombs) {
        if (b.holderId === bot.id) {
          continue;
        }
        const dx = bot.x - b.x;
        const dy = bot.y - b.y;
        const dist = Math.hypot(dx, dy);
        const urgency = b.fuseRemain <= 3.5 ? 1.55 : 1;
        const weight = urgency / Math.pow(Math.max(1.2, dist), 1.55);
        if (dist > 1e-5) {
          fleeX += (dx / dist) * weight;
          fleeY += (dy / dist) * weight;
        }
        if (!nearCarrier || dist < nearCarrier.dist) {
          nearCarrier = { x: b.x, y: b.y, dist };
        }
      }
      // 远离安全框边壁，改向场内切线绕弯避免被堵在死角
      const cx = (safeMinX + safeMaxX) * 0.5;
      const cy = (safeMinY + safeMaxY) * 0.5;
      if (bot.x < safeMinX) fleeX += (safeMinX - bot.x) * 0.55;
      if (bot.x > safeMaxX) fleeX -= (bot.x - safeMaxX) * 0.55;
      if (bot.y < safeMinY) fleeY += (safeMinY - bot.y) * 0.65;
      if (bot.y > safeMaxY) fleeY -= (bot.y - safeMaxY) * 0.65;
      // 轻微顺时针切向绕场分量，保证逃生路线顺滑不撞墙
      const toCenterX = cx - bot.x;
      const toCenterY = cy - bot.y;
      const cLen = Math.hypot(toCenterX, toCenterY) || 1;
      const orbitSign = bot.id % 2 === 0 ? 1 : -1;
      fleeX += (-toCenterY / cLen) * 0.14 * orbitSign;
      fleeY += (toCenterX / cLen) * 0.14 * orbitSign;

      const fLen = Math.hypot(fleeX, fleeY);
      if (fLen > 1e-6) {
        aimX = fleeX / fLen;
        aimY = fleeY / fLen;
      }
      if (nearCarrier && nearCarrier.dist <= 5.6) {
        const pdx = nearCarrier.x - bot.x;
        const pdy = nearCarrier.y - bot.y;
        const pLen = Math.hypot(pdx, pdy) || 1;
        rallySkillAllowed = true;
        rallySkillAimX = pdx / pLen;
        rallySkillAimY = pdy / pLen;
      } else {
        rallySkillAllowed = false;
      }
    }
  }

  if (ctx?.ringTilt && phase !== 'countdown') {
    const rt = ctx.ringTilt;
    type TargetChoice = { x: number; y: number; dx: number; dy: number; bi: boolean; score: number };
    let best: TargetChoice | null = null;
    for (const r of rt.rings) {
      const d = Math.hypot(r.x - bot.x, r.y - bot.y);
      const valueBias = r.kind === 'royal' ? 14 : r.kind === 'wind' ? 5.5 : r.kind === 'festive' ? 3.5 : 0;
      const sc = d - valueBias;
      if (!best || sc < best.score) {
        best = { x: r.x, y: r.y, dx: r.dirX, dy: r.dirY, bi: r.bidirectional, score: sc };
      }
    }
    if (rt.royalWarn && (!best || best.score > 2.5)) {
      const rw = rt.royalWarn;
      const d = Math.hypot(rw.x - bot.x, rw.y - bot.y);
      const sc = d - 11.0;
      if (!best || sc < best.score) {
        best = { x: rw.x, y: rw.y, dx: rw.dirX, dy: rw.dirY, bi: false, score: sc };
      }
    }
    if (best) {
      const toRingX = best.x - bot.x;
      const toRingY = best.y - bot.y;
      const distToRing = Math.hypot(toRingX, toRingY) || 1;
      const align = (toRingX * best.dx + toRingY * best.dy) / distToRing;
      let tx = best.x + best.dx * 1.4;
      let ty = best.y + best.dy * 1.4;
      if (!best.bi && align < 0.35 && distToRing < 9.0) {
        // 从环面入口后侧绕弧切入，避免逆向撞环
        const entryX = clamp(best.x - best.dx * 4.2, 2.2, arenaWidth() - 2.2);
        const entryY = clamp(best.y - best.dy * 4.2, 2.2, arenaHeight() - 2.2);
        tx = entryX;
        ty = entryY;
      }
      const steerX = tx - bot.x;
      const steerY = ty - bot.y;
      const sLen = Math.hypot(steerX, steerY);
      if (sLen > 1e-6) {
        aimX = steerX / sLen;
        aimY = steerY / sLen;
      }
      rallySkillAllowed = distToRing <= 10.5;
      rallySkillAimX = toRingX / distToRing;
      rallySkillAimY = toRingY / distToRing;
      // 娱乐互坑：若近身 5.6 格内有同争彩环的敌骑，顺路对其施放技能抢道/击破掠分
      let nearFoe: BallBody | null = null;
      let nearFoeDist = 5.6;
      for (const other of roster) {
        if (!other.inPlay || other.id === bot.id || (other.team && other.team === bot.team)) {
          continue;
        }
        const fd = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (fd < nearFoeDist) {
          nearFoeDist = fd;
          nearFoe = other;
        }
      }
      if (nearFoe && (nearFoe.hp <= nearFoe.maxHp * 0.55 || nearFoeDist <= 4.4)) {
        const fdx = nearFoe.x - bot.x;
        const fdy = nearFoe.y - bot.y;
        const fLen = Math.hypot(fdx, fdy) || 1;
        rallySkillAllowed = true;
        rallySkillAimX = fdx / fLen;
        rallySkillAimY = fdy / fLen;
      }
    }
  }

  if (ctx?.royalPinball && phase !== 'countdown') {
    const pb = ctx.royalPinball;
    let bestX = arenaWidth() * 0.5;
    let bestY = arenaHeight() * 0.5;
    let bestScore = Infinity;

    if (pb.shrine.active) {
      const d = Math.hypot(pb.shrine.x - bot.x, pb.shrine.y - bot.y);
      bestScore = d - 16;
      bestX = pb.shrine.x;
      bestY = pb.shrine.y;
    }
    for (const b of pb.bumpers) {
      const d = Math.hypot(b.x - bot.x, b.y - bot.y);
      const sc = d - (b.isLead ? 12.5 : 3.5);
      if (sc < bestScore) {
        bestScore = sc;
        bestX = b.x;
        bestY = b.y;
      }
    }
    for (const t of pb.targets) {
      if (t.down) {
        continue;
      }
      const d = Math.hypot(t.x - bot.x, t.y - bot.y);
      const sc = d - (t.gilded ? 10.5 : 5.5);
      if (sc < bestScore) {
        bestScore = sc;
        bestX = t.x;
        bestY = t.y;
      }
    }
    for (const o of pb.orbs) {
      const d = Math.hypot(o.x - bot.x, o.y - bot.y);
      const sc = d - 4.0;
      if (sc < bestScore) {
        bestScore = sc;
        bestX = o.x;
        bestY = o.y;
      }
    }
    for (const r of pb.ramps) {
      const d = Math.hypot(r.x0 - bot.x, r.y0 - bot.y);
      const sc = d - 4.8;
      if (sc < bestScore) {
        bestScore = sc;
        bestX = r.x0 + r.dirX * 2.4;
        bestY = r.y0 + r.dirY * 2.4;
      }
    }

    // 近身残血或抢钟对手可顺路撞飞掠分 (+400)
    let nearFoe: BallBody | null = null;
    let nearFoeDist = 5.4;
    for (const other of roster) {
      if (!other.inPlay || other.id === bot.id || (other.team && other.team === bot.team)) {
        continue;
      }
      const fd = Math.hypot(other.x - bot.x, other.y - bot.y);
      if (fd < nearFoeDist) {
        nearFoeDist = fd;
        nearFoe = other;
      }
    }
    if (nearFoe && nearFoe.hp <= nearFoe.maxHp * 0.45) {
      bestX = nearFoe.x;
      bestY = nearFoe.y;
    }
    const tx = bestX - bot.x;
    const ty = bestY - bot.y;
    const tLen = Math.hypot(tx, ty);
    if (tLen > 1e-6) {
      aimX = tx / tLen;
      aimY = ty / tLen;
      rallySkillAllowed = tLen <= 10.0;
      rallySkillAimX = aimX;
      rallySkillAimY = aimY;
    }
    if (nearFoe && nearFoeDist <= 4.6) {
      const fdx = nearFoe.x - bot.x;
      const fdy = nearFoe.y - bot.y;
      const fLen = Math.hypot(fdx, fdy) || 1;
      rallySkillAllowed = true;
      rallySkillAimX = fdx / fLen;
      rallySkillAimY = fdy / fLen;
    }
  }

  if (ctx?.brawlPits && ctx.brawlPits.length > 0 && pitAvoidPad > 0) {
    for (const pit of ctx.brawlPits) {
      const d = Math.hypot(bot.x - pit.x, bot.y - pit.y);
      if (d <= pit.radius + pitAvoidPad) {
        const safeY = pit.side === 'north' ? 0.85 : -0.85;
        const nLen = Math.hypot(aimX, safeY) || 1;
        aimX /= nLen;
        aimY = safeY / nLen;
        break;
      }
    }
  }

  return { aimX, aimY, rallySkillAllowed, rallySkillAimX, rallySkillAimY };
}
