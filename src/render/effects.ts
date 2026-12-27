import { Text, type Container, type Graphics } from "pixi.js";

type Effect = {
  age: number;
  life: number;
  draw: (g: Graphics, t: number) => void;
};
type Popup = { text: Text; age: number };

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
  draw(g: Graphics, elapsed: number): void;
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
      text.position.set(x, y);
      popups.addChild(text);
      popupList.push({ text, age: 0 });
    },
    draw(g, elapsed) {
      for (const effect of effects) {
        effect.age += elapsed;
        effect.draw(g, Math.min(1, effect.age / effect.life));
      }
      effects = effects.filter(({ age, life }) => age < life);

      for (const popup of popupList) {
        popup.age += elapsed;
        popup.text.y -= elapsed * 16;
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
