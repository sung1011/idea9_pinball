import { Container, Text } from 'pixi.js';
import { BALL_RADIUS } from '../core/constants';
import {
  COMBAT_FLOAT_LIFE,
  COMBAT_FLOAT_RISE,
  combatFloatColor,
  combatFloatStackOffset,
  formatCombatFloat,
  type CombatFloatEvent,
} from '../core/combatFloat';

export type CombatFloatView = {
  root: Container;
  spawn: (events: readonly CombatFloatEvent[]) => void;
  spawnTag: (x: number, y: number, text: string, color?: number, scaleMul?: number, lifeMul?: number) => void;
  tick: (dt: number) => void;
  clear: () => void;
};

type FloatItem = {
  text: Text;
  age: number;
  life: number;
  x: number;
  y: number;
};

const TEXT_SCALE = 0.018;

function makeLabel(event: CombatFloatEvent, stack: number): Text {
  const tagged = Boolean(event.tag);
  const heavy = tagged || (event.kind === 'damage' && event.amount >= 25);
  const light = !tagged && event.kind === 'damage' && event.amount < 13;
  const scaleMul = tagged ? 1.32 : heavy ? 1.26 : light ? 0.88 : 1;
  const numText = formatCombatFloat(event.kind, event.amount);
  const bodyText = event.tag ? `${event.tag} ${numText}` : numText;
  const label = new Text({
    text: bodyText,
    style: {
      fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
      fontSize: 48,
      fontWeight: '800',
      fill: event.tag === '破势!' ? 0xffe066 : heavy ? 0xffb703 : combatFloatColor(event.kind),
      stroke: { color: 0x140808, width: heavy ? 7 : 6, join: 'round' },
    },
  });
  const off = combatFloatStackOffset(stack);
  label.anchor.set(0.5, 1);
  label.scale.set(TEXT_SCALE * scaleMul);
  label.position.set(event.x + off.dx, event.y - BALL_RADIUS * 1.24 + off.dy);
  label.eventMode = 'none';
  return label;
}

/** 结算点冒出：短上浮后淡出。世界坐标，不挡 HTML 技能键与顶中比分。 */
export function createCombatFloatView(): CombatFloatView {
  const root = new Container();
  root.eventMode = 'none';
  const items: FloatItem[] = [];

  const spawn = (events: readonly CombatFloatEvent[]): void => {
    const stacks = new Map<number, number>();
    for (const event of events) {
      if (event.amount <= 0) {
        continue;
      }
      const stack = stacks.get(event.unitId) ?? 0;
      stacks.set(event.unitId, stack + 1);
      const text = makeLabel(event, stack);
      root.addChild(text);
      items.push({ text, age: 0, life: COMBAT_FLOAT_LIFE, x: text.x, y: text.y });
    }
  };

  const spawnTag = (
    x: number,
    y: number,
    textStr: string,
    color = 0xffe066,
    scaleMul = 1.05,
    lifeMul = 1,
  ): void => {
    if (!textStr) {
      return;
    }
    const label = new Text({
      text: textStr,
      style: {
        fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
        fontSize: 46,
        fontWeight: '900',
        fill: color,
        stroke: { color: 0x1a0c04, width: scaleMul >= 1.2 ? 8 : 6, join: 'round' },
      },
    });
    label.anchor.set(0.5, 1);
    label.scale.set(TEXT_SCALE * scaleMul);
    label.position.set(x, y - BALL_RADIUS * (scaleMul >= 1.15 ? 1.82 : 1.56));
    label.eventMode = 'none';
    root.addChild(label);
    items.push({
      text: label,
      age: 0,
      life: COMBAT_FLOAT_LIFE * Math.max(0.5, lifeMul),
      x: label.x,
      y: label.y,
    });
  };

  const tick = (dt: number): void => {
    const step = Math.max(0, dt);
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i];
      item.age += step;
      const t = Math.min(1, item.age / item.life);
      const rise = COMBAT_FLOAT_RISE * (1 - (1 - t) * (1 - t));
      item.text.position.set(item.x, item.y - rise);
      item.text.alpha = t < 0.58 ? 1 : 1 - (t - 0.58) / 0.42;
      if (item.age >= item.life) {
        item.text.destroy();
        items.splice(i, 1);
      }
    }
  };

  const clear = (): void => {
    for (const item of items) {
      item.text.destroy();
    }
    items.length = 0;
  };

  return { root, spawn, spawnTag, tick, clear };
}
