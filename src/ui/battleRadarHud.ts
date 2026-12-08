import { LARGE_MAP_HEIGHT, LARGE_MAP_POSTS, LARGE_MAP_WIDTH } from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import { isBounty8Mode, isLargeMapMode } from '../core/matchMode';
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
  ): void => {
    const sx = MINIMAP_W / LARGE_MAP_WIDTH;
    const sy = MINIMAP_H / LARGE_MAP_HEIGHT;
    const cx = MINIMAP_W * 0.5;
    const cy = MINIMAP_H * 0.5;

    ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);

    // 底图：四军高地绿茵 vs 赏金金秋猎场
    ctx.fillStyle = isBounty8Mode(snap.mode) ? '#3b491e' : '#28451e';
    ctx.fillRect(0, 0, MINIMAP_W, MINIMAP_H);

    if (isBounty8Mode(snap.mode)) {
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

    // 四座石墩掩体
    ctx.fillStyle = 'rgba(216, 204, 176, 0.72)';
    for (const p of LARGE_MAP_POSTS) {
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 战鼓烈焰缩圈（圈外暗红警示 + 亮橙火环）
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
      ctx.restore();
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
    ctx.strokeRect(vx, vy, vw, vh);

    // 场上存活骑士点位（先画敌骑与友骑，最后画自己置顶）
    for (const b of balls) {
      if (!b.inPlay || b.id === player.id) {
        continue;
      }
      const bx = b.x * sx;
      const by = b.y * sy;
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

    const hostW = host.clientWidth || window.innerWidth || 956;
    const hostH = host.clientHeight || window.innerHeight || 440;
    const padX = Math.min(56, Math.max(30, hostW * 0.055));
    const padTop = 52;
    const padBottom = 56;
    const halfW = Math.max(80, hostW * 0.5 - padX);
    const halfHTop = Math.max(50, hostH * 0.5 - padTop);
    const halfHBot = Math.max(50, hostH * 0.5 - padBottom);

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
    sync(snap, balls, player, cam, visible) {
      const on = visible && isLargeMapMode(snap.mode);
      root.classList.toggle('isOn', on);
      if (!on) {
        return;
      }
      pulseClock += 1 / 60;
      const ctx = ensureCanvasSize();
      if (ctx) {
        paintMinimap(ctx, snap, balls, player, cam);
      }
      const rankStr = snap.playerRank ? `第${snap.playerRank}名` : '';
      const ringStr =
        snap.fireRing && snap.fireRing.active ? ` · 焰圈${Math.round(snap.fireRing.radius)}` : '';
      tag.textContent = `${isBounty8Mode(snap.mode) ? '八骑赏金' : '四军争霸'} ${rankStr}${ringStr}`.trim();
      syncThreats(snap, balls, player, cam);
    },
    dispose() {
      root.remove();
    },
  };
}
