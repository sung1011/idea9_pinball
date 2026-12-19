import { LARGE_MAP_HEIGHT, LARGE_MAP_POSTS, LARGE_MAP_WIDTH } from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import {
  RALLY_BOOST_PADS,
  RALLY_CENTER_ISLAND,
  RALLY_CHECKPOINTS,
  RALLY_NORTH_DIVIDER,
  RALLY_WEST_POST,
} from '../core/ironRallyShared';
import {
  isBounty8Mode,
  isIronRallyMode,
  isIronRoyaleMode,
  isLargeMapMode,
  isPveMode,
} from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';
import { teamMetaOf } from '../core/teamMeta';
import type { BattleCameraSnapshot } from '../render/battleCamera';

export type BattleRadarHud = {
  sync: (
    snap: MatchSnapshot,
    balls: readonly BallBody[],
    player: BallBody,
    cam: BattleCameraSnapshot,
    visible: boolean,
    viewQuad?: readonly { x: number; y: number }[] | null,
  ) => void;
  dispose: () => void;
};

const MINIMAP_W = 132;
const MINIMAP_H = Math.round((MINIMAP_W * LARGE_MAP_HEIGHT) / LARGE_MAP_WIDTH); // 72px
const MAX_THREAT_ARROWS = 6;
const THREAT_MAX_DIST = 25;
const THREAT_BOUNTY_DIST = 34;

type ThreatCandidate = {
  ball: BallBody;
  edgeDist: number;
  closing: number;
  dx: number;
  dy: number;
  urgent: boolean;
};

export function createBattleRadarHud(host: HTMLElement): BattleRadarHud {
  const root = document.createElement('div');
  root.className = 'battleRadarHud';
  root.setAttribute('aria-hidden', 'true');

  const mapWrap = document.createElement('div');
  mapWrap.className = 'battleMinimapWrap';
  const canvas = document.createElement('canvas');
  canvas.className = 'battleMinimapCanvas';
  const tag = document.createElement('div');
  tag.className = 'battleMinimapTag';
  mapWrap.append(canvas, tag);

  const threatLayer = document.createElement('div');
  threatLayer.className = 'battleThreatLayer';
  const arrows: {
    el: HTMLDivElement;
    chevron: HTMLSpanElement;
    badge: HTMLSpanElement;
  }[] = [];

  for (let i = 0; i < MAX_THREAT_ARROWS; i += 1) {
    const el = document.createElement('div');
    el.className = 'battleThreatArrow';
    const chevron = document.createElement('span');
    chevron.className = 'battleThreatChevron';
    const badge = document.createElement('span');
    badge.className = 'battleThreatBadge';
    el.append(chevron, badge);
    threatLayer.appendChild(el);
    arrows.push({ el, chevron, badge });
  }

  root.append(mapWrap, threatLayer);
  host.appendChild(root);

  let lastDpr = 0;
  const ensureCanvasSize = (): CanvasRenderingContext2D | null => {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (dpr !== lastDpr) {
      lastDpr = dpr;
      canvas.width = Math.round(MINIMAP_W * dpr);
      canvas.height = Math.round(MINIMAP_H * dpr);
      canvas.style.width = `${MINIMAP_W}px`;
      canvas.style.height = `${MINIMAP_H}px`;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(lastDpr, 0, 0, lastDpr, 0, 0);
    }
    return ctx;
  };

  let pulseClock = 0;

  const paintMinimap = (
    ctx: CanvasRenderingContext2D,
    snap: MatchSnapshot,
    balls: readonly BallBody[],
    player: BallBody,
    cam: BattleCameraSnapshot,
    viewQuad?: readonly { x: number; y: number }[] | null,
  ): void => {
    const sx = MINIMAP_W / LARGE_MAP_WIDTH;
    const sy = MINIMAP_H / LARGE_MAP_HEIGHT;
    const cx = MINIMAP_W * 0.5;
    const cy = MINIMAP_H * 0.5;

    ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);

    // 底图：四军高地绿茵 vs 赏金金秋猎场 vs 战役第一章赤壁关隘 / 第二章星磁双极 / 第三章玄甲孤城 / 第四章沉沦圣堂
    ctx.fillStyle =
      snap.mode === 'pveCh2'
        ? '#182f34'
        : snap.mode === 'pveCh3'
          ? '#242327'
          : snap.mode === 'pveCh4'
            ? '#193226'
            : snap.mode === 'pveCh5'
              ? '#131f30'
              : snap.mode === 'pveCh6'
                ? '#362a14'
                : snap.mode === 'pveCh7'
                  ? '#16313c'
                  : snap.mode === 'pveCh8'
                    ? '#2f1d14'
                    : snap.mode === 'pveCh9'
                      ? '#15382a'
                      : snap.mode === 'pveCh10'
                        ? '#1c1536'
                        : isPveMode(snap.mode)
                          ? '#2d3f1d'
                          : isBounty8Mode(snap.mode)
                            ? '#3b491e'
                            : '#28451e';
    ctx.fillRect(0, 0, MINIMAP_W, MINIMAP_H);

    if (isPveMode(snap.mode)) {
      if (snap.mode === 'pveCh10') {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
        ctx.fillRect(8 * sx, cy - 3.6 * sy, 70 * sx, 7.2 * sy);
        ctx.beginPath();
        ctx.arc(50 * sx, cy, 8.2 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (snap.mode === 'pveCh7') {
        ctx.fillStyle = 'rgba(130, 232, 255, 0.22)';
        ctx.fillRect(10 * sx, cy - 2.6 * sy, 66 * sx, 5.2 * sy);
        ctx.beginPath();
        ctx.arc(48 * sx, cy, 8.2 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#74e8ff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (snap.mode === 'pveCh8') {
        ctx.fillStyle = 'rgba(255, 135, 67, 0.24)';
        ctx.fillRect(8 * sx, cy - 4.6 * sy, 70 * sx, 9.2 * sy);
        ctx.beginPath();
        ctx.arc(50 * sx, cy, 8.6 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#ff922b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (snap.mode === 'pveCh9') {
        ctx.fillStyle = 'rgba(116, 242, 180, 0.22)';
        ctx.fillRect(8 * sx, cy - 3.6 * sy, 70 * sx, 7.2 * sy);
        ctx.beginPath();
        ctx.arc(48 * sx, cy, 8.0 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#63e6be';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (snap.mode === 'pveCh6') {
        // 第六章：赤砂突围大峡道 + 东侧逃亡山口红线 + 捕兽铁夹坑
        ctx.fillStyle = 'rgba(217, 164, 65, 0.3)';
        ctx.fillRect(6 * sx, cy - 5.0 * sy, 72 * sx, 10.0 * sy);
        if (snap.pve?.act === 'act1_canyon') {
          ctx.strokeStyle = '#ff6b6b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(78 * sx, 15 * sy);
          ctx.lineTo(78 * sx, 31 * sy);
          ctx.stroke();
        }
        if (snap.pve?.hunterTraps) {
          for (const tr of snap.pve.hunterTraps) {
            ctx.beginPath();
            ctx.arc(tr.x * sx, tr.y * sy, tr.radius * sx, 0, Math.PI * 2);
            ctx.fillStyle = tr.armed ? 'rgba(245, 159, 0, 0.45)' : 'rgba(90, 90, 90, 0.35)';
            ctx.fill();
            ctx.strokeStyle = tr.armed ? '#ffd43b' : '#868e96';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }
        }
      } else if (snap.mode === 'pveCh5') {
        // 第五章：中轴潜袭青石道 + 南北传令夜径 + 东中庭三影雷纹坛 + 旋转雷网扫射扇
        ctx.fillStyle = 'rgba(102, 217, 232, 0.2)';
        ctx.fillRect(13 * sx, cy - 2.2 * sy, 57 * sx, 4.4 * sy);
        ctx.fillStyle = 'rgba(151, 117, 250, 0.2)';
        ctx.fillRect(22 * sx, 6.2 * sy, 42 * sx, 2.6 * sy);
        ctx.fillRect(22 * sx, 37.2 * sy, 42 * sx, 2.6 * sy);

        ctx.beginPath();
        ctx.arc(50 * sx, cy, 7.2 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#66d9e8';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        if (snap.pve?.sweepCones) {
          for (const cone of snap.pve.sweepCones) {
            const ang = Math.atan2(cone.dirY, cone.dirX);
            ctx.beginPath();
            ctx.moveTo(cone.x * sx, cone.y * sy);
            ctx.arc(
              cone.x * sx,
              cone.y * sy,
              cone.radius * sx,
              ang - cone.halfAngleRad,
              ang + cone.halfAngleRad,
            );
            ctx.closePath();
            ctx.fillStyle = cone.alerted ? 'rgba(255, 107, 107, 0.45)' : 'rgba(59, 201, 219, 0.28)';
            ctx.fill();
          }
        }
      } else if (snap.mode === 'pveCh4') {
        // 第四章：十字圣堂白银回廊 + 中央天平星坛 + 暗蚀死域/禁咒高台
        ctx.fillStyle = 'rgba(150, 242, 215, 0.22)';
        ctx.fillRect(17 * sx, cy - 2.4 * sy, 52 * sx, 4.8 * sy);
        ctx.fillRect(cx - 2.4 * sx, 7 * sy, 4.8 * sx, 32 * sy);

        ctx.beginPath();
        ctx.arc(cx, cy, 7.6 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = '#69db7c';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (snap.pve?.blightPools) {
          for (const p of snap.pve.blightPools) {
            ctx.beginPath();
            ctx.arc(p.x * sx, p.y * sy, p.radius * sx, 0, Math.PI * 2);
            ctx.fillStyle = p.purified ? 'rgba(64, 192, 87, 0.5)' : 'rgba(156, 54, 181, 0.55)';
            ctx.fill();
            ctx.strokeStyle = p.purified ? '#69db7c' : '#da77f2';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }
        }
      } else if (snap.mode === 'pveCh3') {
        // 第三章：中央孤城铁砧台 + 三条攻城槌黑铁轨 + 三座赤焰熔铁火壕
        ctx.strokeStyle = 'rgba(255, 146, 43, 0.45)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(20 * sx, 8 * sy);
        ctx.lineTo(20 * sx, 38 * sy);
        ctx.moveTo(28 * sx, 12 * sy);
        ctx.lineTo(56 * sx, 12 * sy);
        ctx.moveTo(64 * sx, 8 * sy);
        ctx.lineTo(64 * sx, 38 * sy);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 7.6 * sx, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 155, 38, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#f59f00';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        const kilns = snap.pve?.magmaKilns ?? [
          { x: 20.0, y: 23.0, radius: 3.8 },
          { x: 42.0, y: 12.0, radius: 3.8 },
          { x: 64.0, y: 23.0, radius: 3.8 },
        ];
        for (const k of kilns) {
          ctx.beginPath();
          ctx.arc(k.x * sx, k.y * sy, k.radius * sx, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(217, 72, 15, 0.55)';
          ctx.fill();
          ctx.strokeStyle = '#ff922b';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      } else if (snap.mode === 'pveCh2') {
        // 第二章全开放无东门：外圈超导磁轨 + 中轴天枢护航星轨 + 四座虚空磁渊
        ctx.strokeStyle = 'rgba(56, 217, 169, 0.55)';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(2.6 * sx, 2.6 * sy, MINIMAP_W - 5.2 * sx, MINIMAP_H - 5.2 * sy);

        ctx.fillStyle = 'rgba(56, 217, 169, 0.24)';
        ctx.fillRect(12 * sx, cy - 3.2 * sy, 58 * sx, 6.4 * sy);

        const pits = snap.pve?.voidPits ?? [
          { x: 34.0, y: 14.2, radius: 3.1 },
          { x: 34.0, y: 31.8, radius: 3.1 },
          { x: 50.0, y: 14.2, radius: 3.1 },
          { x: 50.0, y: 31.8, radius: 3.1 },
        ];
        for (const pit of pits) {
          ctx.beginPath();
          ctx.arc(pit.x * sx, pit.y * sy, pit.radius * sx, 0, Math.PI * 2);
          ctx.fillStyle = '#0d071c';
          ctx.fill();
          ctx.strokeStyle = '#9775fa';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      } else {
        const gx = (snap.pve?.gateX ?? 63.5) * sx;
        ctx.fillStyle = 'rgba(196, 166, 112, 0.45)';
        ctx.fillRect(2, cy - 7.0 * sy, gx - 2, 14.0 * sy);
        ctx.fillStyle = 'rgba(78, 74, 68, 0.72)';
        ctx.fillRect(gx, 0, MINIMAP_W - gx, MINIMAP_H);
        if (snap.pve?.gateIntact) {
          ctx.strokeStyle = '#ffb830';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(gx, 2);
          ctx.lineTo(gx, MINIMAP_H - 2);
          ctx.stroke();
        }
      }
    } else if (isBounty8Mode(snap.mode)) {
      ctx.strokeStyle = 'rgba(214, 176, 104, 0.42)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 26.5 * sx, 13.8 * sy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(218, 196, 146, 0.5)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 7.2 * sx, 5.4 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(176, 168, 145, 0.38)';
      ctx.fillRect(0, cy - 2.4 * sy, MINIMAP_W, 4.8 * sy);
      ctx.fillRect(cx - 2.5 * sx, 0, 5.0 * sx, MINIMAP_H);
      ctx.beginPath();
      ctx.arc(cx, cy, 7.8 * sx, 0, Math.PI * 2);
      ctx.fill();
    }

    // 四座石墩掩体（铁蹄狂飙改为绘制环形赛道中央主岛、北分道壁、西弯石墩、加速带与目标检查点）
    if (isIronRallyMode(snap.mode)) {
      ctx.fillStyle = 'rgba(202, 174, 120, 0.34)';
      ctx.fillRect(1, 1, MINIMAP_W - 2, MINIMAP_H - 2);
      ctx.fillStyle = 'rgba(46, 38, 29, 0.92)';
      ctx.strokeStyle = 'rgba(223, 190, 116, 0.72)';
      ctx.lineWidth = 1;
      const ix = RALLY_CENTER_ISLAND.minX * sx;
      const iy = RALLY_CENTER_ISLAND.minY * sy;
      const iw = (RALLY_CENTER_ISLAND.maxX - RALLY_CENTER_ISLAND.minX) * sx;
      const ih = (RALLY_CENTER_ISLAND.maxY - RALLY_CENTER_ISLAND.minY) * sy;
      ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeRect(ix, iy, iw, ih);
      ctx.fillStyle = 'rgba(130, 114, 92, 0.92)';
      ctx.fillRect(
        RALLY_NORTH_DIVIDER.minX * sx,
        RALLY_NORTH_DIVIDER.minY * sy,
        (RALLY_NORTH_DIVIDER.maxX - RALLY_NORTH_DIVIDER.minX) * sx,
        Math.max(2, (RALLY_NORTH_DIVIDER.maxY - RALLY_NORTH_DIVIDER.minY) * sy),
      );
      ctx.fillStyle = 'rgba(216, 178, 72, 0.9)';
      ctx.beginPath();
      ctx.arc(RALLY_WEST_POST.x * sx, RALLY_WEST_POST.y * sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
      for (const pad of RALLY_BOOST_PADS) {
        ctx.fillRect(
          pad.minX * sx,
          pad.minY * sy,
          Math.max(3, (pad.maxX - pad.minX) * sx),
          Math.max(2.2, (pad.maxY - pad.minY) * sy),
        );
      }
      const nextIdx = snap.ironRally?.playerNextCpIndex ?? 1;
      const nextCp = RALLY_CHECKPOINTS[nextIdx];
      if (nextCp) {
        const pulse = 0.5 + 0.5 * Math.sin(pulseClock * 8);
        const cpx = (nextCp.axis === 'x' ? nextCp.pos : (nextCp.minSpan + nextCp.maxSpan) * 0.5) * sx;
        const cpy = (nextCp.axis === 'y' ? nextCp.pos : (nextCp.minSpan + nextCp.maxSpan) * 0.5) * sy;
        ctx.beginPath();
        ctx.arc(cpx, cpy, 3.0 + pulse * 2.2, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.6 + pulse * 0.4).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cpx, cpy, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      const gp = snap.ironRally?.ghostPose;
      if (gp && gp.active) {
        const gpx = gp.x * sx;
        const gpy = gp.y * sy;
        ctx.beginPath();
        ctx.arc(gpx, gpy, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(103, 232, 249, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(216, 204, 176, 0.72)';
      for (const p of LARGE_MAP_POSTS) {
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 战鼓烈焰缩圈（圈外暗红警示 + 亮橙火环 + 吃鸡下一缩圈白虚线）
    if (snap.fireRing && snap.fireRing.active) {
      const rx = snap.fireRing.cx * sx;
      const ry = snap.fireRing.cy * sy;
      const rr = snap.fireRing.radius * sx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, MINIMAP_W, MINIMAP_H);
      ctx.arc(rx, ry, rr, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(190, 38, 18, 0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff7b29';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (snap.fireRing.nextRadius && snap.fireRing.nextRadius < snap.fireRing.radius - 0.5) {
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(rx, ry, snap.fireRing.nextRadius * sx, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 铁骑吃鸡：军械箱/铁箱/圣王金箱空投光点
    if (isIronRoyaleMode(snap.mode) && snap.ironRoyale) {
      const pulse = 0.5 + 0.5 * Math.sin(pulseClock * 7);
      for (const crate of snap.ironRoyale.crates) {
        const cxm = crate.x * sx;
        const cym = crate.y * sy;
        if (crate.kind === 'airdrop') {
          ctx.beginPath();
          ctx.arc(cxm, cym, 4.2 + pulse * 2.2, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(253, 224, 71, ${(0.55 + pulse * 0.4).toFixed(2)})`;
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(cxm - 2.3, cym - 2.3, 4.6, 4.6);
        } else {
          ctx.fillStyle = crate.kind === 'iron' ? '#93c5fd' : '#d97706';
          ctx.fillRect(cxm - 1.5, cym - 1.5, 3.0, 3.0);
        }
      }
      for (const warn of snap.ironRoyale.airdropWarns) {
        const wx = warn.x * sx;
        const wy = warn.y * sy;
        ctx.beginPath();
        ctx.arc(wx, wy, 3.6 + pulse * 3.0, 0, Math.PI * 2);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // 圣物/黄金赏金匣位置
    const relic = snap.potion ?? snap.potionWarn;
    if (relic) {
      const px = relic.x * sx;
      const py = relic.y * sy;
      const pulse = 0.75 + 0.25 * Math.sin(pulseClock * 6);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = snap.potion ? '#ffd84d' : `rgba(255, 216, 77, ${0.55 * pulse})`;
      ctx.strokeStyle = '#4a2c06';
      ctx.lineWidth = 1;
      const s = snap.potion ? 3.4 : 2.8;
      ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
      ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
      ctx.restore();
    }

    // 当前 1:1 玩家屏幕视野框（43.45 × 20）
    const vx = Math.max(0, cam.viewMinX * sx);
    const vy = Math.max(0, cam.viewMinY * sy);
    const vw = Math.min(MINIMAP_W - vx, (cam.viewMaxX - cam.viewMinX) * sx);
    const vh = Math.min(MINIMAP_H - vy, (cam.viewMaxY - cam.viewMinY) * sy);
    ctx.strokeStyle = 'rgba(255, 244, 206, 0.88)';
    ctx.lineWidth = 1.25;
    if (viewQuad && viewQuad.length === 4) {
      const clampX = (wx: number): number => Math.max(0.5, Math.min(MINIMAP_W - 0.5, wx * sx));
      const clampY = (wy: number): number => Math.max(0.5, Math.min(MINIMAP_H - 0.5, wy * sy));
      ctx.beginPath();
      ctx.moveTo(clampX(viewQuad[0].x), clampY(viewQuad[0].y));
      for (let qi = 1; qi < 4; qi += 1) {
        ctx.lineTo(clampX(viewQuad[qi].x), clampY(viewQuad[qi].y));
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 244, 206, 0.08)';
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeRect(vx, vy, vw, vh);
    }

    // 场上存活单位点位
    for (const b of balls) {
      if (!b.inPlay || b.id === player.id) {
        continue;
      }
      const bx = b.x * sx;
      const by = b.y * sy;
      if (b.pveRole) {
        const rDot =
          b.pveRole === 'boss' || b.pveRole === 'polarityTwin'
            ? 3.8
            : b.pveRole === 'minion'
              ? 1.5
              : 2.6;
        ctx.beginPath();
        ctx.arc(bx, by, rDot, 0, Math.PI * 2);
        ctx.fillStyle =
          b.pveRole === 'astrolabe' || b.pveRole === 'bastion' || b.pveRole === 'oathKnight' || b.pveRole === 'martyr'
            ? '#51cf66'
            : b.pveRole === 'cart' ||
                b.pveRole === 'siegeRam' ||
                b.pveRole === 'shieldBallista' ||
                b.pveRole === 'outlawRider' ||
                b.pveRole === 'cliffCannon'
              ? '#ff922b'
              : b.pveRole === 'railCart' || b.pveRole === 'corruptFont' || b.pveRole === 'watchBeacon'
                ? '#38d9a9'
                : b.pveRole === 'raider' ||
                    b.pveRole === 'shadowSteed' ||
                    b.pveRole === 'cantor' ||
                    b.pveRole === 'shadowCourier' ||
                    b.pveRole === 'phantomClone'
                  ? '#b197fc'
                  : b.pveRole === 'polarityTwin' || b.pveRole === 'bellows' || b.pveRole === 'thunderRoller'
                    ? '#22b8cf'
                    : b.pveRole === 'boss' || b.pveRole === 'wolfChariot'
                      ? '#ff6b6b'
                      : b.pveRole === 'scout' || b.pveRole === 'jammer' || b.pveRole === 'goldenStag'
                        ? '#ffd43b'
                        : '#e03131';
        ctx.fill();
        continue;
      }
      const isAlly = b.team === player.team;
      const meta = teamMetaOf(b.team);

      const isBountyLeader = (b.bountyRank === 1 && b.bountyGold >= 135) || b.bountyGold >= 210;
      const isHighBounty = isBountyLeader || b.bountyGold >= 150 || b.killStreak >= 2;
      if (isHighBounty) {
        ctx.beginPath();
        ctx.arc(bx, by, isBountyLeader ? 4.9 : 4.2, 0, Math.PI * 2);
        ctx.strokeStyle = isBountyLeader ? '#ffe26a' : '#f4c430';
        ctx.lineWidth = isBountyLeader ? 1.45 : 1.15;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(bx, by, isAlly ? 2.9 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = meta.css;
      ctx.fill();
      ctx.strokeStyle = isAlly ? '#ffffff' : 'rgba(20, 12, 6, 0.85)';
      ctx.lineWidth = isAlly ? 1.1 : 0.85;
      ctx.stroke();
    }

    // PvE 关键军令目标点金色菱形高亮
    if (snap.pve) {
      for (const m of snap.pve.markers) {
        const mx = m.x * sx;
        const my = m.y * sy;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = m.urgent ? '#ff6b6b' : '#ffe066';
        ctx.strokeStyle = '#241409';
        ctx.lineWidth = 1;
        ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
        ctx.strokeRect(-2.4, -2.4, 4.8, 4.8);
        ctx.restore();
      }
    }

    if (player.inPlay) {
      const px = player.x * sx;
      const py = player.y * sy;
      // 自身朝向短针
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + player.facingX * 5.2, py + player.facingY * 5.2);
      ctx.strokeStyle = '#fff7d1';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = '#ff4d42';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.45;
      ctx.stroke();
    }
  };

  const syncThreats = (
    snap: MatchSnapshot,
    balls: readonly BallBody[],
    player: BallBody,
    cam: BattleCameraSnapshot,
  ): void => {
    if (snap.phase === 'result') {
      for (const item of arrows) {
        item.el.classList.remove('isOn', 'isUrgent');
      }
      return;
    }

    const hostW = host.clientWidth || window.innerWidth || 956;
    const hostH = host.clientHeight || window.innerHeight || 440;
    const padX = Math.min(56, Math.max(30, hostW * 0.055));
    const padTop = 52;
    const padBottom = 56;
    const halfW = Math.max(80, hostW * 0.5 - padX);
    const halfHTop = Math.max(50, hostH * 0.5 - padTop);
    const halfHBot = Math.max(50, hostH * 0.5 - padBottom);

    if (isPveMode(snap.mode) && snap.pve) {
      const offMarkers = snap.pve.markers
        .filter(
          (m) =>
            m.x < cam.viewMinX - 2.6 ||
            m.x > cam.viewMaxX + 2.6 ||
            m.y < cam.viewMinY - 2.6 ||
            m.y > cam.viewMaxY + 2.6,
        )
        .slice(0, MAX_THREAT_ARROWS);

      for (let i = 0; i < MAX_THREAT_ARROWS; i += 1) {
        const slot = arrows[i];
        const m = offMarkers[i];
        if (!m) {
          slot.el.classList.remove('isOn', 'isUrgent');
          continue;
        }
        const dx = m.x - cam.camX;
        const dy = m.y - cam.camY;
        const absDx = Math.abs(dx) || 1e-4;
        const absDy = Math.abs(dy) || 1e-4;
        const t = Math.min(halfW / absDx, (dy < 0 ? halfHTop : halfHBot) / absDy);
        let sx = hostW * 0.5 + dx * t;
        let sy = hostH * 0.5 + dy * t;
        if (sx < MINIMAP_W + 45 && sy < MINIMAP_H + 115) {
          sy = Math.max(sy, MINIMAP_H + 115);
        }
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        slot.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        slot.el.style.opacity = '0.94';
        slot.el.style.setProperty('--threat-col', m.urgent ? '#ff595e' : '#f4b41a');
        slot.chevron.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
        slot.badge.textContent = m.label;
        slot.el.classList.add('isOn');
        slot.el.classList.toggle('isUrgent', Boolean(m.urgent));
      }
      return;
    }

    const candidates: ThreatCandidate[] = [];
    for (const b of balls) {
      if (!b.inPlay || b.team === player.team) {
        continue;
      }
      const inView =
        b.x >= cam.viewMinX - 0.6 &&
        b.x <= cam.viewMaxX + 0.6 &&
        b.y >= cam.viewMinY - 0.6 &&
        b.y <= cam.viewMaxY + 0.6;
      if (inView) {
        continue;
      }
      const dxOut = b.x < cam.viewMinX ? cam.viewMinX - b.x : b.x > cam.viewMaxX ? b.x - cam.viewMaxX : 0;
      const dyOut = b.y < cam.viewMinY ? cam.viewMinY - b.y : b.y > cam.viewMaxY ? b.y - cam.viewMaxY : 0;
      const edgeDist = Math.hypot(dxOut, dyOut);
      const richTarget = (b.bountyRank === 1 && b.bountyGold >= 135) || b.bountyGold >= 150;
      const maxRange = richTarget ? THREAT_BOUNTY_DIST : THREAT_MAX_DIST;
      if (edgeDist > maxRange) {
        continue;
      }
      const dx = b.x - cam.camX;
      const dy = b.y - cam.camY;
      const len = Math.hypot(dx, dy) || 1;
      // 敌骑朝镜头中心逼近的速度分量
      const closing = -((b.vx * dx + b.vy * dy) / len);
      const urgent = edgeDist < 7.5 || (edgeDist < 13 && closing > 4.2);
      candidates.push({ ball: b, edgeDist, closing, dx, dy, urgent });
    }

    candidates.sort((a, b) => a.edgeDist - a.closing * 0.45 - (b.edgeDist - b.closing * 0.45));

    for (let i = 0; i < MAX_THREAT_ARROWS; i += 1) {
      const slot = arrows[i];
      const c = candidates[i];
      if (!c) {
        slot.el.classList.remove('isOn', 'isUrgent');
        continue;
      }
      const meta = teamMetaOf(c.ball.team);
      const absDx = Math.abs(c.dx) || 1e-4;
      const absDy = Math.abs(c.dy) || 1e-4;
      const tx = halfW / absDx;
      const ty = (c.dy < 0 ? halfHTop : halfHBot) / absDy;
      const t = Math.min(tx, ty);
      let sx = hostW * 0.5 + c.dx * t;
      let sy = hostH * 0.5 + c.dy * t;

      // 避让左上小地图矩形区
      if (sx < MINIMAP_W + 30 && sy < MINIMAP_H + 34) {
        sy = Math.max(sy, MINIMAP_H + 34);
      }

      const angleDeg = (Math.atan2(c.dy, c.dx) * 180) / Math.PI;
      const alpha = Math.max(0.46, Math.min(0.96, 1.05 - c.edgeDist / THREAT_BOUNTY_DIST));

      slot.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      slot.el.style.opacity = alpha.toFixed(2);
      slot.el.style.setProperty('--threat-col', meta.css);
      slot.chevron.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;

      if (isBounty8Mode(snap.mode) && c.ball.bountyGold > 0) {
        const isLeader = (c.ball.bountyRank === 1 && c.ball.bountyGold >= 135) || c.ball.bountyGold >= 210;
        slot.badge.textContent = `${isLeader ? '👑' : ''}${Math.round(c.ball.bountyGold)}`;
      } else {
        slot.badge.textContent = meta.short;
      }

      slot.el.classList.add('isOn');
      slot.el.classList.toggle('isUrgent', c.urgent);
    }
  };

  return {
    sync(snap, balls, player, cam, visible, viewQuad) {
      const on = visible && isLargeMapMode(snap.mode);
      root.classList.toggle('isOn', on);
      if (!on) {
        return;
      }
      pulseClock += 1 / 60;
      const ctx = ensureCanvasSize();
      if (ctx) {
        paintMinimap(ctx, snap, balls, player, cam, viewQuad);
      }
      if (isPveMode(snap.mode)) {
        tag.textContent = snap.pve ? `${snap.pve.chapterTitle}` : '战役·第一章';
      } else if (isIronRallyMode(snap.mode) && snap.ironRally) {
        const rr = snap.ironRally;
        const graceStr = rr.graceActive ? ` · 收官${Math.max(1, Math.ceil(rr.graceRemain))}s` : '';
        tag.textContent = `铁蹄狂飙 第${rr.playerRank}/8 · ${rr.playerLap}/${rr.totalLaps}圈${graceStr}`;
      } else if (isIronRoyaleMode(snap.mode) && snap.ironRoyale) {
        const ringStr =
          snap.fireRing && snap.fireRing.active ? ` · 焰圈${Math.round(snap.fireRing.radius)}` : '';
        tag.textContent = `铁骑吃鸡 存${snap.ironRoyale.aliveCount}/${snap.ironRoyale.totalCount}${ringStr}`;
      } else {
        const rankStr = snap.playerRank ? `第${snap.playerRank}名` : '';
        const ringStr =
          snap.fireRing && snap.fireRing.active ? ` · 焰圈${Math.round(snap.fireRing.radius)}` : '';
        tag.textContent = `${isBounty8Mode(snap.mode) ? '八骑赏金' : '四军争霸'} ${rankStr}${ringStr}`.trim();
      }
      syncThreats(snap, balls, player, cam);
    },
    dispose() {
      root.remove();
    },
  };
}
