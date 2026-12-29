import type { AudioPrefs } from '../audio/audioPrefs';
import type { MatchModeId } from '../core/matchMode';
import type { HeroId } from '../heroes/heroIds';
import { kitSettingsHint } from '../heroes/kitLabels';
import { isPwaOfflineReady } from '../core/pwaRegister';
import { APP_VERSION, CHANGE_LOG, type AppVersions } from './appVersion';

export type SettingsTab = 'general' | 'version' | 'gm';

export type SettingsAudioAdapter = {
  getPrefs: () => AudioPrefs;
  setPrefs: (patch: Partial<AudioPrefs>) => AudioPrefs;
  unlock?: () => void;
};

export type SettingsPanel = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  setHero: (hero: HeroId) => void;
  setMode: (mode: MatchModeId) => void;
};

export type SettingsActions = {
  onOpen?: () => void;
  onOpenHelp?: () => void;
  onRestart: () => void;
  /** 硬刷新当前页；不清存档、不重开本局。 */
  onReload: () => void;
  /** 返回皇家比武主大厅（可选）。 */
  onReturnLobby?: () => void;
  /** 是否允许当前显示返回皇家比武主大厅按钮（例如初始号必修引导完成前隐藏）。 */
  canReturnLobby?: () => boolean;
  /** 战斗音效与战鼓/马蹄氛围偏好控制（可选）。 */
  audio?: SettingsAudioAdapter;
  /** 战斗 2.5D 斜视角 / 经典正俯视切换（可选）。 */
  camera25d?: {
    isEnabled: () => boolean;
    setEnabled: (enabled: boolean) => void;
  };
  /** 本机存档导出/导入备份（防清缓存丢档，可选）。 */
  saveTransfer?: {
    exportJson: () => string;
    importJson: (raw: string) => { ok: boolean; message: string };
  };
  /** 仅 GM 页段位杯数增减（可选）。 */
  onGrantTrophies?: (delta: number) => boolean;
  /** 仅 GM 页金币增减（可选）。 */
  onGrantGold?: (delta: number) => boolean;
  /** 仅 GM 页一键完成当前槽位宝箱解锁倒计时（可选）。 */
  onInstantChests?: () => boolean;
  /** 仅 GM 页赐予多品质战具与重铸火漆（可选）。 */
  onGrantGearPack?: () => boolean;
  /** 仅 GM 页赐予高阶与异变神驹、燕麦与灵犀草（可选）。 */
  onGrantStablePack?: () => boolean;
  /** 仅 GM 页赐予星尘、圣印星盘印石与解封全部孔位（可选）。 */
  onGrantAstrolabePack?: () => boolean;
  /** 仅 GM 页解锁所有英雄（可选）。 */
  onUnlockAllHeroes?: () => boolean;
  /** 仅 GM 页解锁全部 PvP 模式（可选）。 */
  onUnlockAllPvp?: () => boolean;
  /** 仅 GM 页英雄战役全通（可选）。 */
  onClearAllCampaigns?: () => boolean;
  /** 仅 GM 页满段位与全骑士解锁（可选）。 */
  onUnlockAllRanks?: () => boolean;
  /** 仅 GM 页「初始化」。二次确认后才调用；成功才返回 true，失败不得假报。 */
  onResetProgress?: () => boolean;
  getHero?: () => HeroId;
  onPickHero?: (hero: HeroId) => void;
  getMode?: () => MatchModeId;
  onPickMode?: (mode: MatchModeId) => void;
  getUnlockedHeroes?: () => readonly HeroId[];
  getPractice?: () => boolean;
  onPractice?: () => void;
  onEndPractice?: () => void;
  versions: AppVersions;
};

const TABS: readonly { id: SettingsTab; label: string }[] = [
  { id: 'general', label: '常规' },
  { id: 'version', label: '版本' },
  { id: 'gm', label: 'GM' },
];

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

function addHint(host: HTMLElement, text: string): void {
  host.appendChild(el('p', 'settingsHint', text));
}

/** 右上角齿轮：常规 / 版本 / GM。点空白关。与 `?` 说明卡分开。 */
export function createSettingsPanel(host: HTMLElement, actions: SettingsActions): SettingsPanel {
  let tab: SettingsTab = 'general';
  let granting = false;
  let resetConfirming = false;
  let currentHero: HeroId = actions.getHero?.() ?? 'hook';
  const expandedVersions = new Set<string>();

  const fab = el('button', 'settingsFab');
  fab.type = 'button';
  fab.setAttribute('data-touch-control', '');
  fab.setAttribute('aria-label', '设置');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.innerHTML =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.07 7.07 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64L4.86 11.06c-.04.31.06-.63.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.31.64.22l2.39-.96c.49.4 1.04.72 1.63.94l.36 2.54c.05.24.26.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"/></svg>';

  const overlay = el('div', 'settingsOverlay');
  overlay.setAttribute('data-touch-control', '');

  const panel = el('section', 'settingsPanel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'settingsTitle');

  const head = el('div', 'settingsHead');
  const title = el('h2', 'settingsTitle', '设置');
  title.id = 'settingsTitle';
  const closeBtn = el('button', 'settingsClose', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '关闭设置');
  head.append(title, closeBtn);

  const nav = el('nav', 'settingsTabs');
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', '设置分页');
  const tabBtns = TABS.map((item) => {
    const btn = el('button', 'settingsTab', item.label);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.tab = item.id;
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      resetConfirming = false;
      tab = item.id;
      if (tab === 'version') {
        void actions.versions.loadHistory?.();
      }
      render();
    });
    nav.appendChild(btn);
    return btn;
  });

  const body = el('div', 'settingsBody');
  panel.append(head, nav, body);
  overlay.appendChild(panel);
  host.append(fab, overlay);

  const close = (): void => {
    resetConfirming = false;
    overlay.classList.remove('isOn');
    fab.classList.remove('isOn');
  };

  const open = (): void => {
    actions.onOpen?.();
    resetConfirming = false;
    overlay.classList.add('isOn');
    fab.classList.add('isOn');
    if (tab === 'version') {
      void actions.versions.loadHistory?.();
    }
    render();
  };

  const isOpen = (): boolean => overlay.classList.contains('isOn');

  const renderGeneral = (): void => {
    currentHero = actions.getHero?.() ?? currentHero;
    const allowLobby = actions.canReturnLobby ? actions.canReturnLobby() : true;

    if (actions.onReturnLobby && allowLobby) {
      const lobbyBtn = el('button', 'settingsWide', '返回皇家比武大厅');
      lobbyBtn.type = 'button';
      lobbyBtn.dataset.settingsAction = 'return-lobby';
      lobbyBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        close();
        actions.onReturnLobby?.();
      });
      body.appendChild(lobbyBtn);
    } else if (actions.onReturnLobby && !allowLobby) {
      addHint(body, '当前为初始号必修新手授枪引导，完成全部 6 课实战教学后自动开启皇家比武主大厅。');
    }

    const reload = el('button', 'settingsWide', '刷新游戏');
    reload.type = 'button';
    reload.setAttribute('aria-label', '刷新游戏');
    reload.addEventListener('click', (ev) => {
      ev.preventDefault();
      actions.onReload();
    });
    body.appendChild(reload);
    const helpBtn = el('button', 'settingsWide', '怎么玩');
    helpBtn.type = 'button';
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      close();
      actions.onOpenHelp?.();
    });
    body.appendChild(helpBtn);

    if (actions.audio) {
      const audioApi = actions.audio;
      const card = el('div', 'settingsAudioCard');
      const buildRow = (
        key: 'sfx' | 'ambience',
        label: string,
        enabledKey: 'sfxEnabled' | 'ambienceEnabled',
        volumeKey: 'sfxVolume' | 'ambienceVolume',
      ): void => {
        const cur = audioApi.getPrefs();
        const row = el('div', 'settingsAudioRow');
        const nameEl = el('span', 'settingsAudioLabel', label);
        const toggle = el('button', 'settingsAudioToggle', cur[enabledKey] ? '开' : '关');
        toggle.type = 'button';
        toggle.dataset.audioToggle = key;
        toggle.classList.toggle('isOn', cur[enabledKey]);
        toggle.setAttribute('aria-pressed', cur[enabledKey] ? 'true' : 'false');

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.step = '5';
        slider.className = 'settingsAudioRange';
        slider.dataset.audioRange = key;
        slider.value = String(Math.round(cur[volumeKey] * 100));
        slider.setAttribute('aria-label', `${label}音量`);
        slider.disabled = !cur[enabledKey];

        const pct = el('span', 'settingsAudioPct', `${slider.value}%`);

        toggle.addEventListener('click', (ev) => {
          ev.preventDefault();
          audioApi.unlock?.();
          const now = audioApi.getPrefs();
          const next = audioApi.setPrefs({ [enabledKey]: !now[enabledKey] });
          const on = next[enabledKey];
          toggle.textContent = on ? '开' : '关';
          toggle.classList.toggle('isOn', on);
          toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
          slider.disabled = !on;
        });

        slider.addEventListener('input', () => {
          audioApi.unlock?.();
          const val = Number(slider.value) / 100;
          audioApi.setPrefs({ [volumeKey]: val });
          pct.textContent = `${slider.value}%`;
        });

        row.append(nameEl, toggle, slider, pct);
        card.appendChild(row);
      };

      buildRow('sfx', '战斗音效', 'sfxEnabled', 'sfxVolume');
      buildRow('ambience', '配乐与马蹄', 'ambienceEnabled', 'ambienceVolume');
      body.appendChild(card);
    }

    if (actions.camera25d) {
      const camApi = actions.camera25d;
      const camCard = el('div', 'settingsAudioCard');
      const row = el('div', 'settingsAudioRow');
      const nameEl = el('span', 'settingsAudioLabel', '战斗视角');
      const is25d = camApi.isEnabled();
      const toggle = el('button', 'settingsAudioToggle', is25d ? '2.5D 斜视' : '经典俯视');
      toggle.type = 'button';
      toggle.dataset.camera25dToggle = '1';
      toggle.classList.toggle('isOn', is25d);
      toggle.setAttribute('aria-pressed', is25d ? 'true' : 'false');
      toggle.style.minWidth = '78px';
      const note = el('span', 'settingsAudioPct', '局内 V 键可切');
      note.style.minWidth = 'auto';
      note.style.fontSize = '11px';

      toggle.addEventListener('click', (ev) => {
        ev.preventDefault();
        const next = !camApi.isEnabled();
        camApi.setEnabled(next);
        toggle.textContent = next ? '2.5D 斜视' : '经典俯视';
        toggle.classList.toggle('isOn', next);
        toggle.setAttribute('aria-pressed', next ? 'true' : 'false');
      });

      row.append(nameEl, toggle, note);
      camCard.appendChild(row);
      body.appendChild(camCard);
    }

    if (actions.saveTransfer) {
      const saveApi = actions.saveTransfer;
      const saveCard = el('div', 'settingsAudioCard');
      saveCard.dataset.saveBackupCard = '1';
      const row = el('div', 'settingsAudioRow');
      row.style.flexWrap = 'wrap';
      row.style.gap = '6px';
      const nameEl = el('span', 'settingsAudioLabel', '本机存档');
      const exportBtn = el('button', 'settingsAudioToggle isOn', '导出存档');
      exportBtn.type = 'button';
      exportBtn.dataset.saveAction = 'export';
      exportBtn.style.minWidth = '72px';
      const importBtn = el('button', 'settingsAudioToggle', '导入存档');
      importBtn.type = 'button';
      importBtn.dataset.saveAction = 'import';
      importBtn.style.minWidth = '72px';
      const statusEl = el('p', 'settingsHint', '支持导出 JSON 备份，防止清缓存或换设备丢失进度。');
      statusEl.style.margin = '4px 0 0';
      statusEl.style.width = '100%';

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.json,application/json';
      fileInput.style.display = 'none';

      exportBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        try {
          const json = saveApi.exportJson();
          const now = new Date();
          const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
          const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `knight-joust-save-${stamp}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          statusEl.textContent = `已导出存档文件 knight-joust-save-${stamp}.json（${(json.length / 1024).toFixed(1)} KB）`;
        } catch {
          statusEl.textContent = '导出失败：当前浏览器不支持文件下载。';
        }
      });

      importBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        fileInput.value = '';
        fileInput.click();
      });

      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) {
          return;
        }
        void file
          .text()
          .then((text) => {
            const res = saveApi.importJson(text);
            statusEl.textContent = res.message;
          })
          .catch(() => {
            statusEl.textContent = '导入失败：无法读取所选文件。';
          });
      });

      row.append(nameEl, exportBtn, importBtn, fileInput);
      saveCard.append(row, statusEl);
      body.appendChild(saveCard);
    }

    addHint(body, kitSettingsHint(currentHero));
    addHint(body, '点地 / 鼠标只纠偏方向，不加油门。瞄准中触屏点空白即瞄向并释放，滑动只改朝向。右键 / Esc 取消瞄准。');
    addHint(
      body,
      '出战英雄与对局玩法统一在皇家比武主大厅切换；钩刺与破阵擂台初始直接解锁，PvP 获胜掉落计时宝箱开启得金币用于解锁荣耀大道节点。进度保存在本机，设置 GM 页可调段位与初始化。',
    );
  };

  const renderVersion = (): void => {
    const state = actions.versions.getState();
    const current = state.installed?.version ?? APP_VERSION.version;
    const card = el('div', 'settingsVerCard');
    card.appendChild(el('p', 'settingsVer', `当前版本 ${current}`));
    const pwaReady = isPwaOfflineReady();
    card.appendChild(
      el(
        'p',
        'settingsHint',
        `构建 ${APP_VERSION.sha} · ${pwaReady ? 'PWA 离线缓存已就绪（秒开）' : 'PWA 静态加速已启用'}`,
      ),
    );
    body.appendChild(card);

    const check = el('button', 'settingsWide', '检查更新');
    check.type = 'button';
    check.addEventListener('click', (ev) => {
      ev.preventDefault();
      void actions.versions.checkUpdate();
    });
    body.appendChild(check);
    if (state.pending.length > 0) {
      const apply = el('button', 'settingsWide', '更新');
      apply.type = 'button';
      apply.addEventListener('click', (ev) => {
        ev.preventDefault();
        void actions.versions.applyUpdate();
      });
      body.appendChild(apply);
    }
    if (state.flash) {
      body.appendChild(el('p', 'settingsFlash', state.flash));
    }
    addHint(
      body,
      '后台仅每 60 秒轻量检查 latest.json（切后台暂停），仅在有新版或查看记录时按需拉取完整更新日志。',
    );

    const notes = state.history;
    if (notes.length > 0) {
      body.appendChild(el('p', 'settingsNotesTitle', '最近更新'));
      for (const group of notes) {
        const row = el('div', 'settingsVerRow');
        const meta = el('p', 'settingsVerMeta');
        meta.append(el('strong', '', `v${group.version}`), el('span', '', group.date));
        const hasDetail = Boolean(group.details && group.details.length > 0);
        const isExpanded = expandedVersions.has(group.version);
        if (hasDetail) {
          const detailBtn = el('button', 'settingsVerDetailBtn', isExpanded ? '收起 ▴' : '详情 ▾');
          detailBtn.type = 'button';
          detailBtn.dataset.versionDetailToggle = group.version;
          detailBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
          detailBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            if (expandedVersions.has(group.version)) {
              expandedVersions.delete(group.version);
            } else {
              expandedVersions.add(group.version);
            }
            render();
          });
          meta.appendChild(detailBtn);
        }
        row.appendChild(meta);
        const list = el('ul', 'settingsNotes isHighlights');
        for (const line of group.summaries) {
          list.appendChild(el('li', '', line));
        }
        row.appendChild(list);
        if (hasDetail && isExpanded && group.details) {
          const detailBox = el('div', 'settingsVerDetail');
          for (const d of group.details) {
            detailBox.appendChild(el('p', '', d));
          }
          row.appendChild(detailBox);
        }
        body.appendChild(row);
      }
      return;
    }

    body.appendChild(el('p', 'settingsNotesTitle', '最近更新'));
    const fallback = el('ul', 'settingsNotes isHighlights');
    for (const item of CHANGE_LOG.slice(0, 6)) {
      fallback.appendChild(el('li', '', item.title));
    }
    body.appendChild(fallback);
  };

  const spawnGmFloat = (row: HTMLElement, text: string): void => {
    const node = el('span', 'settingsGmFloat', text);
    node.setAttribute('aria-live', 'polite');
    node.addEventListener('animationend', () => node.remove());
    row.appendChild(node);
  };

  const renderGm = (): void => {
    const plusRow = el('div', 'settingsGmGrant');
    const plusBtn = el('button', 'settingsGmBtn', '荣耀杯 +100');
    plusBtn.type = 'button';
    plusBtn.setAttribute('data-touch-control', '');
    plusBtn.setAttribute('data-gm-grant', 'trophies-plus');
    plusBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (granting) {
        return;
      }
      granting = true;
      let ok = false;
      try {
        ok = !!actions.onGrantTrophies?.(100);
      } finally {
        granting = false;
      }
      if (ok) {
        spawnGmFloat(plusRow, '荣耀杯 +100');
      }
    });
    plusRow.appendChild(plusBtn);
    body.appendChild(plusRow);

    if (actions.onGrantTrophies) {
      const minusRow = el('div', 'settingsGmGrant');
      const minusBtn = el('button', 'settingsGmBtn', '荣耀杯 -50');
      minusBtn.type = 'button';
      minusBtn.setAttribute('data-touch-control', '');
      minusBtn.setAttribute('data-gm-grant', 'trophies-minus');
      minusBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onGrantTrophies?.(-50)) {
          spawnGmFloat(minusRow, '荣耀杯 -50');
        }
      });
      minusRow.appendChild(minusBtn);
      body.appendChild(minusRow);
    }

    if (actions.onGrantGold) {
      const goldRow = el('div', 'settingsGmGrant');
      const goldBtn = el('button', 'settingsGmBtn', '金币 +500');
      goldBtn.type = 'button';
      goldBtn.setAttribute('data-touch-control', '');
      goldBtn.setAttribute('data-gm-grant', 'gold-plus');
      goldBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (granting) {
          return;
        }
        granting = true;
        let ok = false;
        try {
          ok = !!actions.onGrantGold?.(500);
        } finally {
          granting = false;
        }
        if (ok) {
          spawnGmFloat(goldRow, '金币 +500');
        }
      });
      goldRow.appendChild(goldBtn);
      body.appendChild(goldRow);
    }

    if (actions.onInstantChests) {
      const chestRow = el('div', 'settingsGmGrant');
      const chestBtn = el('button', 'settingsGmBtn', '秒开宝箱');
      chestBtn.type = 'button';
      chestBtn.setAttribute('data-touch-control', '');
      chestBtn.setAttribute('data-gm-grant', 'instant-chests');
      chestBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onInstantChests?.()) {
          spawnGmFloat(chestRow, '宝箱已就绪');
        }
      });
      chestRow.appendChild(chestBtn);
      body.appendChild(chestRow);
    }

    if (actions.onGrantGearPack) {
      const gearRow = el('div', 'settingsGmGrant');
      const gearBtn = el('button', 'settingsGmBtn', '赐予战具与火漆');
      gearBtn.type = 'button';
      gearBtn.setAttribute('data-touch-control', '');
      gearBtn.setAttribute('data-gm-grant', 'gear-pack');
      gearBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onGrantGearPack?.()) {
          spawnGmFloat(gearRow, '战具与火漆已赐予');
        }
      });
      gearRow.appendChild(gearBtn);
      body.appendChild(gearRow);
    }

    if (actions.onGrantStablePack) {
      const stableRow = el('div', 'settingsGmGrant');
      const stableBtn = el('button', 'settingsGmBtn', '赐予御厩神驹礼包');
      stableBtn.type = 'button';
      stableBtn.setAttribute('data-touch-control', '');
      stableBtn.setAttribute('data-gm-grant', 'stable-pack');
      stableBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onGrantStablePack?.()) {
          spawnGmFloat(stableRow, '御厩神驹礼包已送达');
        }
      });
      stableRow.appendChild(stableBtn);
      body.appendChild(stableRow);
    }

    if (actions.onGrantAstrolabePack) {
      const astroRow = el('div', 'settingsGmGrant');
      const astroBtn = el('button', 'settingsGmBtn', '赐予圣印星盘礼包');
      astroBtn.type = 'button';
      astroBtn.setAttribute('data-touch-control', '');
      astroBtn.setAttribute('data-gm-grant', 'astrolabe-pack');
      astroBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onGrantAstrolabePack?.()) {
          spawnGmFloat(astroRow, '圣印星盘礼包已送达');
        }
      });
      astroRow.appendChild(astroBtn);
      body.appendChild(astroRow);
    }

    if (actions.onUnlockAllHeroes) {
      const heroesRow = el('div', 'settingsGmGrant');
      const heroesBtn = el('button', 'settingsGmBtn', '解锁所有英雄');
      heroesBtn.type = 'button';
      heroesBtn.setAttribute('data-touch-control', '');
      heroesBtn.setAttribute('data-gm-grant', 'unlock-all-heroes');
      heroesBtn.setAttribute('aria-label', '解锁所有英雄');
      heroesBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onUnlockAllHeroes?.()) {
          spawnGmFloat(heroesRow, '全英雄已解锁');
        }
      });
      heroesRow.appendChild(heroesBtn);
      body.appendChild(heroesRow);
    }

    if (actions.onUnlockAllPvp) {
      const pvpRow = el('div', 'settingsGmGrant');
      const pvpBtn = el('button', 'settingsGmBtn', '解锁全部PvP');
      pvpBtn.type = 'button';
      pvpBtn.setAttribute('data-touch-control', '');
      pvpBtn.setAttribute('data-gm-grant', 'unlock-all-pvp');
      pvpBtn.setAttribute('aria-label', '解锁全部PvP');
      pvpBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (granting) {
          return;
        }
        granting = true;
        let ok = false;
        try {
          ok = !!actions.onUnlockAllPvp?.();
        } finally {
          granting = false;
        }
        if (ok) {
          spawnGmFloat(pvpRow, '全部PvP已解锁');
        }
      });
      pvpRow.appendChild(pvpBtn);
      body.appendChild(pvpRow);
    }

    if (actions.onClearAllCampaigns) {
      const pveRow = el('div', 'settingsGmGrant');
      const pveBtn = el('button', 'settingsGmBtn', '战役全通');
      pveBtn.type = 'button';
      pveBtn.setAttribute('data-touch-control', '');
      pveBtn.setAttribute('data-gm-grant', 'clear-all-campaigns');
      pveBtn.setAttribute('aria-label', '战役全通');
      pveBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (granting) {
          return;
        }
        granting = true;
        let ok = false;
        try {
          ok = !!actions.onClearAllCampaigns?.();
        } finally {
          granting = false;
        }
        if (ok) {
          spawnGmFloat(pveRow, '战役已全通');
        }
      });
      pveRow.appendChild(pveBtn);
      body.appendChild(pveRow);
    }

    if (actions.onUnlockAllRanks) {
      const maxRow = el('div', 'settingsGmGrant');
      const maxBtn = el('button', 'settingsGmBtn', '全骑士与满段位解锁');
      maxBtn.type = 'button';
      maxBtn.setAttribute('data-touch-control', '');
      maxBtn.setAttribute('data-gm-grant', 'rank-max');
      maxBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (actions.onUnlockAllRanks?.()) {
          spawnGmFloat(maxRow, '已全解锁');
        }
      });
      maxRow.appendChild(maxBtn);
      body.appendChild(maxRow);
    }

    if (!resetConfirming) {
      const initRow = el('div', 'settingsGmGrant');
      const initBtn = el('button', 'settingsGmBtn', '初始化');
      initBtn.type = 'button';
      initBtn.setAttribute('data-touch-control', '');
      initBtn.setAttribute('data-gm-reset', 'init');
      initBtn.setAttribute('aria-label', '初始化');
      initBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        resetConfirming = true;
        render();
      });
      initRow.appendChild(initBtn);
      body.appendChild(initRow);
      return;
    }

    addHint(body, '将清空本机进度（段位、荣耀大道与英雄战役），恢复初始新档（全部英雄与 PvP 初始锁定，并重新进入新手授枪引导）。确定？取消不改任何存档。');
    const confirm = el('button', 'settingsWide', '确认初始化');
    confirm.type = 'button';
    confirm.setAttribute('data-touch-control', '');
    confirm.setAttribute('data-gm-reset', 'confirm');
    confirm.setAttribute('aria-label', '确认初始化');
    confirm.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (granting) {
        return;
      }
      granting = true;
      let ok = false;
      try {
        ok = !!actions.onResetProgress?.();
      } finally {
        granting = false;
      }
      resetConfirming = false;
      render();
      if (ok) {
        const initRow = body.querySelector<HTMLElement>('[data-gm-reset="init"]')?.parentElement;
        if (initRow) {
          spawnGmFloat(initRow, '已初始化');
        }
      }
    });
    body.appendChild(confirm);
    const cancel = el('button', 'settingsWide', '取消');
    cancel.type = 'button';
    cancel.setAttribute('data-touch-control', '');
    cancel.setAttribute('data-gm-reset', 'cancel');
    cancel.setAttribute('aria-label', '取消初始化');
    cancel.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      resetConfirming = false;
      render();
    });
    body.appendChild(cancel);
  };

  const render = (): void => {
    for (const btn of tabBtns) {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('isOn', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    body.replaceChildren();
    if (tab === 'general') {
      renderGeneral();
      return;
    }
    if (tab === 'version') {
      renderVersion();
      return;
    }
    renderGm();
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
      ev.stopPropagation();
      close();
    }
  });
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && isOpen()) {
      ev.preventDefault();
      close();
    }
  });

  const unsub = actions.versions.subscribe(() => {
    if (isOpen() && tab === 'version') {
      render();
    }
  });
  void unsub;

  render();

  return {
    open,
    close,
    isOpen,
    setHero(hero) {
      currentHero = hero;
      if (isOpen() && tab === 'general') {
        render();
      }
    },
    setMode(_mode) {
      if (isOpen() && tab === 'general') {
        render();
      }
    },
  };
}
