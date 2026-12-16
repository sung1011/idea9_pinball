import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroTechSlots, isBuyableTechId, type HeroTechSlot } from '../core/heroTechSlots';
import { heroUnlockCost } from '../core/techIds';
import type { MatchPhase } from '../core/matchSession';
import type { TechStore } from '../core/techSave';
import type { MetaStore } from '../core/metaSave';
import { milestoneForHero, milestoneForTech } from '../core/rankSystem';

export type TechPanel = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  sync: () => void;
};

export type TechPanelOpts = {
  store: TechStore;
  meta?: MetaStore;
  getPhase?: () => MatchPhase;
  getPractice?: () => boolean;
  onChanged?: () => void;
  onOpen?: () => void;
};

type DetailKind = { kind: 'hero'; id: HeroId } | { kind: 'slot'; hero: HeroId; slot: 1 | 2 | 3 | 4 };

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function canBuyNow(phase: MatchPhase | undefined): boolean {
  return phase !== 'playing' && phase !== 'overtime';
}

function focusHeroOf(sel: DetailKind): HeroId {
  return sel.kind === 'hero' ? sel.id : sel.hero;
}

function appendSlotIcon(host: HTMLElement, slot: HeroTechSlot): void {
  const img = document.createElement('img');
  img.className = 'techItemIcon';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.setAttribute('aria-hidden', 'true');
  img.style.pointerEvents = 'none';
  if (slot.iconUrl) {
    img.onerror = () => {
      img.hidden = true;
    };
    img.src = slot.iconUrl;
  } else {
    img.hidden = true;
  }
  host.appendChild(img);
}

/** 顶右「训」：羊皮纸训练面板。局内只读，倒计时/结算可配置，下场进场快照生效。 */
export function createTechPanel(host: HTMLElement, opts: TechPanelOpts): TechPanel {
  let selected: DetailKind = { kind: 'hero', id: 'hook' };
  let lastFlash = '';

  const fab = el('button', 'techFab', '训');
  fab.type = 'button';
  fab.setAttribute('data-touch-control', '');
  fab.setAttribute('aria-label', '训练');
  fab.setAttribute('aria-haspopup', 'dialog');

  const overlay = el('div', 'techOverlay');
  overlay.setAttribute('data-touch-control', '');

  const panel = el('section', 'techPanel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'techTitle');

  const head = el('div', 'techHead');
  const title = el('h2', 'techTitle', '训练');
  title.id = 'techTitle';
  const closeBtn = el('button', 'techClose', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '关闭训练');
  head.append(title, closeBtn);

  const body = el('div', 'techBody');
  panel.append(head, body);
  overlay.appendChild(panel);
  host.append(fab, overlay);

  const setOpen = (open: boolean): void => {
    overlay.classList.toggle('isOn', open);
    fab.classList.toggle('isOn', open);
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const close = (): void => {
    setOpen(false);
  };

  const isOpen = (): boolean => overlay.classList.contains('isOn');

  const flash = (hostEl: HTMLElement, text: string, kind: 'ok' | 'err'): void => {
    const node = el('p', kind === 'ok' ? 'techFlash isOk' : 'techFlash isErr', text);
    hostEl.appendChild(node);
  };

  const render = (): void => {
    const meta = opts.meta;
    const state = opts.store.getState();
    const status = meta ? meta.status() : opts.store.status();
    const phase = opts.getPhase?.();
    const practice = !!opts.getPractice?.();
    const buyable = canBuyNow(phase) && !practice;
    const focusHero = focusHeroOf(selected);
    body.replaceChildren();

    if (meta) {
      const mState = meta.getState();
      const arena = meta.currentArena();
      body.appendChild(el('p', 'techBalance', `${arena.name} · ${mState.trophies} 荣耀杯`));
      body.appendChild(el('p', 'techHint', '英雄与技能训练通过提升荣耀杯段位解锁，达到对应杯数即可直接领取；进度保存在本机。'));
    } else {
      const balance = el('p', 'techBalance', `训练点 ${state.points}`);
      body.appendChild(balance);
      body.appendChild(el('p', 'techHint', '进度仅保存在本机。清除浏览器数据会丢失训练点、英雄解锁与槽位。'));
    }
    if (status.message) {
      body.appendChild(el('p', 'techWarn', status.message));
    }
    if (lastFlash) {
      body.appendChild(el('p', 'techFlash isOk', lastFlash));
    }
    if (practice) {
      body.appendChild(
        el(
          'p',
          'techHint',
          meta
            ? '练习模式可试用全部英雄，不结算荣耀杯。'
            : '练习可试用全部英雄，不写入永久解锁，也不发训练点。点亮请结束练习后在战外购买。',
        ),
      );
    }
    if (!canBuyNow(phase)) {
      body.appendChild(el('p', 'techWarn', '局内只读。训练解锁与开关下场进场生效，当前对局已锁定进场快照。'));
    }

    const heroBox = el('section', 'techGroup');
    heroBox.appendChild(el('h3', 'techGroupTitle', '英雄'));
    const heroList = el('div', 'techList');
    for (const id of HERO_IDS) {
      const unlocked = meta ? meta.isHeroUnlocked(id) : id === 'hook' || state.unlockedHeroes.includes(id);
      const btn = el('button', 'techItem techHeroCard');
      btn.type = 'button';
      btn.setAttribute('data-touch-control', '');
      btn.dataset.techHero = id;
      if (focusHero === id) {
        btn.classList.add('isOn');
      }
      if (!unlocked) {
        btn.classList.add('isLocked');
      }
      const lead = el('span', 'techItemLead');
      const crest = document.createElement('img');
      crest.className = 'techHeroCrest';
      crest.alt = '';
      crest.draggable = false;
      crest.decoding = 'async';
      crest.setAttribute('aria-hidden', 'true');
      crest.style.pointerEvents = 'none';
      const crestUrl = heroAvatarUrl(id);
      if (crestUrl) {
        crest.onerror = () => {
          crest.hidden = true;
        };
        crest.src = crestUrl;
      } else {
        crest.hidden = true;
      }
      lead.append(crest, el('span', 'techItemName', heroZh(id)));
      let price: string;
      if (meta) {
        const m = milestoneForHero(id);
        const claimable = m ? meta.isMilestoneReached(m.id) && !meta.isMilestoneClaimed(m.id) : false;
        price = id === 'hook' ? '初始' : unlocked ? '已解锁' : claimable ? '可领取' : `${m?.trophies ?? 0}杯`;
      } else {
        price = id === 'hook' ? '免费' : unlocked ? '已解锁' : `${heroUnlockCost(state.unlockedHeroes)}点`;
      }
      btn.append(lead, el('span', 'techItemMeta', price));
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        selected = { kind: 'hero', id };
        render();
      });
      heroList.appendChild(btn);
    }
    heroBox.appendChild(heroList);
    body.appendChild(heroBox);

    const slots = heroTechSlots(focusHero);
    const techBox = el('section', 'techGroup');
    techBox.dataset.techSlots = focusHero;
    techBox.appendChild(el('h3', 'techGroupTitle', `${heroZh(focusHero)}技能槽`));
    const techList = el('div', 'techList techSlotList');
    for (const slot of slots) {
      const btn = el('button', 'techItem');
      btn.type = 'button';
      btn.setAttribute('data-touch-control', '');
      btn.dataset.techSlot = String(slot.slot);
      btn.dataset.techHero = slot.hero;
      if (selected.kind === 'slot' && selected.hero === slot.hero && selected.slot === slot.slot) {
        btn.classList.add('isOn');
      }
      const lead = el('span', 'techItemLead');
      appendSlotIcon(lead, slot);
      lead.appendChild(el('span', 'techItemName', slot.name));
      let slotMeta: string;
      if (slot.kind === 'live') {
        if (meta) {
          const m = milestoneForTech(slot.techId);
          const unlocked = meta.isTechUnlocked(slot.techId);
          const enabled = meta.isTechEnabled(slot.techId);
          const branch = meta.getTechBranch(slot.techId).toUpperCase();
          const claimable = m ? meta.isMilestoneReached(m.id) && !meta.isMilestoneClaimed(m.id) : false;
          slotMeta = unlocked
            ? enabled
              ? `流派${branch}`
              : '已暂停'
            : m
              ? claimable
                ? '可领取'
                : `${m.trophies}杯`
              : `${slot.goldCost}金`;
        } else {
          slotMeta = state.litTechs.includes(slot.techId) ? '已点亮' : `${slot.cost}点`;
        }
      } else {
        slotMeta = meta ? '预留' : 'todo';
      }
      btn.append(lead, el('span', 'techItemMeta', slotMeta));
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        selected = { kind: 'slot', hero: slot.hero, slot: slot.slot };
        render();
      });
      techList.appendChild(btn);
    }
    techBox.appendChild(techList);
    body.appendChild(techBox);

    const detail = el('section', 'techDetail');
    fillDetail(detail, selected, slots, {
      buyable,
      onDone: () => {
        opts.onChanged?.();
        render();
      },
    });
    body.appendChild(detail);
  };

  const fillDetail = (
    box: HTMLElement,
    sel: DetailKind,
    slots: readonly HeroTechSlot[],
    ctx: { buyable: boolean; onDone: () => void },
  ): void => {
    const meta = opts.meta;
    const state = opts.store.getState();

    if (meta) {
      const mState = meta.getState();
      if (sel.kind === 'hero') {
        const unlocked = meta.isHeroUnlocked(sel.id);
        const m = milestoneForHero(sel.id);
        const claimable = m ? meta.isMilestoneReached(m.id) && !meta.isMilestoneClaimed(m.id) : false;
        box.appendChild(el('h3', 'techDetailTitle', heroZh(sel.id)));
        if (sel.id === 'hook') {
          box.appendChild(el('p', 'techHint', '钩刺为初始出战英雄，其四项技能强化随荣耀杯段位解锁，可在双流派间自由切换。'));
          box.appendChild(el('p', 'techStatus', '已解锁'));
          return;
        }
        if (unlocked) {
          box.appendChild(el('p', 'techHint', '已解锁，可在骑士名册随时切换出战与配置「二选一流派」。'));
          box.appendChild(el('p', 'techStatus', '已解锁'));
          return;
        }
        box.appendChild(
          el(
            'p',
            'techHint',
            `历史最高达到 ${m?.trophies ?? 0} 荣耀杯或通关对应英雄战役即可解锁（当前最高 ${mState.bestTrophies} 杯）。`,
          ),
        );
        box.appendChild(el('p', 'techStatus', claimable ? '已达段位 · 可领取' : '段位未达'));
        if (claimable && m && ctx.buyable) {
          const btn = el('button', 'techBuy', `领取解锁 ${heroZh(sel.id)}`);
          btn.type = 'button';
          btn.setAttribute('data-touch-control', '');
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.claimMilestone(m.id);
            if (res.ok) {
              lastFlash = res.message;
              ctx.onDone();
              return;
            }
            lastFlash = '';
            flash(box, res.message, 'err');
          });
          box.appendChild(btn);
        }
        return;
      }

      const slot = slots.find((item) => item.slot === sel.slot) ?? slots[0];
      if (!slot) {
        return;
      }
      box.appendChild(el('h3', 'techDetailTitle', slot.name));
      if (slot.kind === 'todo') {
        box.appendChild(el('p', 'techHint', '该英雄本体技能已完整可用，专属段位训练分支将在后续赛季开放。'));
        box.appendChild(el('p', 'techStatus', '高段训练预留'));
        return;
      }
      const m = milestoneForTech(slot.techId);
      const unlocked = meta.isTechUnlocked(slot.techId);
      const enabled = meta.isTechEnabled(slot.techId);
      const activeBranch = meta.getTechBranch(slot.techId);
      const activeSpec = activeBranch === 'b' ? slot.branches.b : slot.branches.a;
      const claimable = m ? meta.isMilestoneReached(m.id) && !meta.isMilestoneClaimed(m.id) : false;
      box.appendChild(
        el(
          'p',
          'techHint',
          `[流派 A · ${slot.branches.a.name}] ${slot.branches.a.effect}`,
        ),
      );
      box.appendChild(
        el(
          'p',
          'techHint',
          `[流派 B · ${slot.branches.b.name}] ${slot.branches.b.effect}`,
        ),
      );
      if (unlocked) {
        box.appendChild(
          el(
            'p',
            'techStatus',
            enabled
              ? `已解锁 · 当前「${activeSpec.name}」(${activeBranch.toUpperCase()})`
              : '已解锁 · 当前暂停',
          ),
        );
        if (ctx.buyable) {
          const switchBtn = el(
            'button',
            'techBuy',
            activeBranch === 'a'
              ? `切换至流派 B：${slot.branches.b.name}`
              : `切换至流派 A：${slot.branches.a.name}`,
          );
          switchBtn.type = 'button';
          switchBtn.setAttribute('data-touch-control', '');
          switchBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.setTechBranch(slot.techId, activeBranch === 'a' ? 'b' : 'a');
            if (res.ok) {
              lastFlash = res.message;
              ctx.onDone();
              return;
            }
            flash(box, res.message, 'err');
          });
          box.appendChild(switchBtn);

          const btn = el('button', 'techBuy', enabled ? '暂停该强化' : '启用该强化');
          btn.type = 'button';
          btn.setAttribute('data-touch-control', '');
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.toggleTech(slot.techId);
            if (res.ok) {
              lastFlash = res.message;
              ctx.onDone();
              return;
            }
            flash(box, res.message, 'err');
          });
          box.appendChild(btn);
        }
        return;
      }
      if (m) {
        box.appendChild(
          el(
            'p',
            'techHint',
            `荣耀杯达到 ${m.trophies} 杯即可在荣耀大道直接领取（当前最高 ${mState.bestTrophies} 杯）。`,
          ),
        );
        box.appendChild(el('p', 'techStatus', claimable ? '已达段位 · 可领取' : '段位未达'));
        if (claimable && ctx.buyable) {
          const btn = el('button', 'techBuy', `领取解锁 ${slot.name}`);
          btn.type = 'button';
          btn.setAttribute('data-touch-control', '');
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.claimMilestone(m.id);
            if (res.ok) {
              lastFlash = res.message;
              ctx.onDone();
              return;
            }
            flash(box, res.message, 'err');
          });
          box.appendChild(btn);
        }
      } else {
        const heroUnlocked = meta.isHeroUnlocked(slot.hero);
        box.appendChild(
          el(
            'p',
            'techHint',
            `骑士名册专属双派强化：需解锁【${heroZh(slot.hero)}】后消耗 ${slot.goldCost} 金币解锁（当前 ${mState.gold} 金）。`,
          ),
        );
        box.appendChild(
          el(
            'p',
            'techStatus',
            !heroUnlocked
              ? '需先解锁骑士'
              : mState.gold >= slot.goldCost
                ? '可金币解锁'
                : '金币不足',
          ),
        );
        if (heroUnlocked && mState.gold >= slot.goldCost && ctx.buyable) {
          const btn = el('button', 'techBuy', `消耗 ${slot.goldCost} 金解锁`);
          btn.type = 'button';
          btn.setAttribute('data-touch-control', '');
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.unlockArmoryTech(slot.techId);
            if (res.ok) {
              lastFlash = res.message;
              ctx.onDone();
              return;
            }
            flash(box, res.message, 'err');
          });
          box.appendChild(btn);
        }
      }
      return;
    }

    if (sel.kind === 'hero') {
      const unlocked = sel.id === 'hook' || state.unlockedHeroes.includes(sel.id);
      const cost = heroUnlockCost(state.unlockedHeroes);
      box.appendChild(el('h3', 'techDetailTitle', heroZh(sel.id)));
      if (sel.id === 'hook') {
        box.appendChild(el('p', 'techHint', '钩刺初始免费。解锁后技能槽无需额外前置即可点亮。'));
        box.appendChild(el('p', 'techStatus', '已解锁'));
        return;
      }
      if (unlocked) {
        box.appendChild(el('p', 'techHint', '已解锁。练习试用不会改变这份正式解锁。下方四槽仍可浏览。'));
        box.appendChild(el('p', 'techStatus', '已解锁'));
        return;
      }
      box.appendChild(el('p', 'techHint', `消耗 ${cost} 点解锁（前三次付费英雄各 30，之后各 60；钩刺不计入次数）。不退款。未解锁也可浏览普通技能 todo 槽，不能绕过解锁。`));
      box.appendChild(el('p', 'techStatus', '未点亮'));
      if (!ctx.buyable) {
        return;
      }
      const btn = el('button', 'techBuy', `消耗${cost}点点亮`);
      btn.type = 'button';
      btn.setAttribute('data-touch-control', '');
      btn.dataset.techBuyHero = sel.id;
      if (state.points < cost || !opts.store.status().writable) {
        btn.disabled = true;
        btn.textContent = opts.store.status().writable ? '资源不足' : '无法保存';
      }
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const result = opts.store.buyHero(sel.id);
        if (result.ok) {
          lastFlash = `已解锁${heroZh(sel.id)}`;
          ctx.onDone();
          return;
        }
        lastFlash = '';
        flash(box, result.message, 'err');
      });
      box.appendChild(btn);
      return;
    }
    const slot = slots.find((item) => item.slot === sel.slot) ?? slots[0];
    if (!slot) {
      return;
    }
    box.appendChild(el('h3', 'techDetailTitle', slot.name));
    if (slot.kind === 'todo') {
      box.appendChild(el('p', 'techHint', '该普通技能的训练强化尚未开放。不可购买、不可点亮、不扣资源。必杀不加入训练。'));
      box.appendChild(el('p', 'techStatus', 'todo·待开发'));
      const btn = el('button', 'techBuy', 'todo');
      btn.type = 'button';
      btn.disabled = true;
      btn.setAttribute('data-touch-control', '');
      btn.dataset.techTodo = slot.techId;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const result = opts.store.buyTech(slot.techId as never);
        lastFlash = '';
        flash(box, result.ok ? '不应买成' : result.message, 'err');
      });
      box.appendChild(btn);
      return;
    }
    const lit = state.litTechs.includes(slot.techId);
    box.appendChild(el('p', 'techHint', slot.effect));
    if (lit) {
      box.appendChild(el('p', 'techStatus', '已点亮'));
      return;
    }
    box.appendChild(el('p', 'techHint', `价格 ${slot.cost} 点。点亮后永久生效，可与其他槽位同时开。不退款。`));
    box.appendChild(el('p', 'techStatus', state.points >= slot.cost ? '可点亮' : '资源不足'));
    if (!ctx.buyable) {
      return;
    }
    const btn = el('button', 'techBuy', `消耗${slot.cost}点点亮`);
    btn.type = 'button';
    btn.setAttribute('data-touch-control', '');
    if (!isBuyableTechId(slot.techId) || state.points < slot.cost || !opts.store.status().writable) {
      btn.disabled = true;
      btn.textContent = opts.store.status().writable ? '资源不足' : '无法保存';
    }
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!isBuyableTechId(slot.techId)) {
        return;
      }
      const result = opts.store.buyTech(slot.techId);
      if (result.ok) {
        lastFlash = `已点亮${slot.name}`;
        ctx.onDone();
        return;
      }
      lastFlash = '';
      flash(box, result.message, 'err');
    });
    box.appendChild(btn);
  };

  const open = (): void => {
    opts.onOpen?.();
    setOpen(true);
    render();
  };

  fab.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (isOpen()) {
      close();
      return;
    }
    open();
  });
  closeBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  });
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      close();
    }
  });
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key !== 'Escape' || !isOpen()) {
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      close();
    },
    true,
  );
  opts.store.subscribe(() => {
    if (isOpen()) {
      render();
    }
  });
  opts.meta?.subscribe(() => {
    if (isOpen()) {
      render();
    }
  });

  return {
    open,
    close,
    isOpen,
    sync: render,
  };
}
