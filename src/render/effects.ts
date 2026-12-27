import { Text, type Container, type Graphics } from "pixi.js";

type Effect = {
  age: number;
  life: number;
  draw: (g: Graphics, t: number) => void;
};
/** x, y は出た場所。rise は、そこから画面の上へどれだけ離すか */
type Popup = { text: Text; age: number; x: number; y: number; rise: number };
/** 文字が上がっていく速さ(1 秒あたり) */
const POPUP_RISE = 16;

/** 出てすぐ消える、飾りの絵。t は 0(出た瞬間)から 1(消える瞬間) */
export type Effects = {
  add(life: number, draw: Effect["draw"]): void;
  addBurst(
    x: number,
    y: number,
    color: number,
    count: number,
    reach: number,
  ): void;
  addPopup(
    label: string,
    x: number,
    y: number,
    color: number,
    size: number,
  ): void;
  /** tilt は世界を回している角度。文字は、回さずにまっすぐ見せる */
  draw(g: Graphics, elapsed: number, tilt: number): void;
  reset(): void;
};

export function createEffects(popups: Container): Effects {
  let effects: Effect[] = [];
  let popupList: Popup[] = [];

  const add = (life: number, draw: Effect["draw"]): void => {
    effects.push({ age: 0, life, draw });
  };

  return {
    add,
    addBurst(x, y, color, count, reach) {
      // 見た目だけなので、sim の乱数は使わない
      const bits = Array.from({ length: count }, () => ({
        angle: Math.random() * Math.PI * 2,
        far: reach * (0.4 + Math.random() * 0.6),
      }));
      add(0.4, (g, t) => {
        const out = 1 - (1 - t) ** 3;
        const size = 3.5 * (1 - t);
        for (const { angle, far } of bits) {
          g.rect(
            x + Math.cos(angle) * far * out - size / 2,
            y + Math.sin(angle) * far * out - size / 2,
            size,
            size,
          ).fill(color);
        }
      });
    },
    addPopup(label, x, y, color, size) {
      const text = new Text({
        text: label,
        style: {
          fontFamily: "monospace",
          fontSize: size,
          fontWeight: "bold",
          fill: color,
          stroke: { color: 0x000000, width: 3 },
        },
        resolution: 4,
      });
      text.anchor.set(0.5);
      popups.addChild(text);
      popupList.push({ text, age: 0, x, y, rise: 10 });
    },
    draw(g, elapsed, tilt) {
      for (const effect of effects) {
        effect.age += elapsed;
        effect.draw(g, Math.min(1, effect.age / effect.life));
      }
      effects = effects.filter(({ age, life }) => age < life);

      for (const popup of popupList) {
        popup.age += elapsed;
        popup.rise += elapsed * POPUP_RISE;
        popup.text.rotation = -tilt;
        popup.text.position.set(
          popup.x - Math.sin(tilt) * popup.rise,
          popup.y - Math.cos(tilt) * popup.rise,
        );
        popup.text.alpha = Math.max(0, Math.min(1, 2 - popup.age * 2));
      }
      for (const { text } of popupList.filter(({ age }) => age >= 1)) {
        text.destroy();
      }
      popupList = popupList.filter(({ age }) => age < 1);
    },
    reset() {
      effects = [];
      for (const { text } of popupList) text.destroy();
      popupList = [];
    },
  };
}
