import { Graphics } from "pixi.js";
import type { GameEvent } from "../sim";

/** 演出の長さ(描画のフレーム数) */
const EXPLOSION_FRAMES = 18;
const LANDING_FRAMES = 10;
/** 爆発 1 回で加える画面の揺れと、その上限(ドット) */
const SHAKE_PER_EXPLOSION = 2;
const SHAKE_MAX = 5;
const SHAKE_DECAY = 0.8;

type Effect = {
  kind: "explosion" | "landing";
  x: number;
  y: number;
  radius: number;
  age: number;
};

/** 爆発・着地の演出と、画面の揺れ */
export function createEffects() {
  const layer = new Graphics();
  let effects: Effect[] = [];
  let shake = 0;
  let frame = 0;

  return {
    layer,

    /** isNear: その場所の爆発で画面を揺らすか(画面の外の爆発では揺らさない) */
    add(
      events: readonly GameEvent[],
      isNear: (x: number, y: number) => boolean,
    ): void {
      for (const event of events) {
        if (event.kind === "explosion") {
          effects.push({ ...event, kind: "explosion", age: 0 });
          if (isNear(event.x, event.y)) {
            shake = Math.min(SHAKE_MAX, shake + SHAKE_PER_EXPLOSION);
          }
        } else if (event.kind === "landing") {
          effects.push({ ...event, kind: "landing", age: 0 });
        }
      }
    },

    /** 毎フレーム呼ぶ。画面をずらす量を返す */
    draw(): { x: number; y: number } {
      frame += 1;
      layer.clear();
      for (const effect of effects) {
        effect.age += 1;
        if (effect.kind === "explosion") {
          const t = effect.age / EXPLOSION_FRAMES;
          const r = effect.radius * Math.min(1, 0.4 + t * 1.5);
          layer
            .circle(effect.x, effect.y, r)
            .fill({ color: t < 0.25 ? 0xfff3b0 : 0xff8c2a, alpha: 1 - t })
            .circle(effect.x, effect.y, r)
            .stroke({ color: 0xffffff, width: 1, alpha: 1 - t });
        } else {
          const t = effect.age / LANDING_FRAMES;
          layer
            .circle(effect.x, effect.y, effect.radius * t)
            .stroke({ color: 0xd0d8e8, width: 1, alpha: 1 - t });
        }
      }
      effects = effects.filter(
        (e) =>
          e.age < (e.kind === "explosion" ? EXPLOSION_FRAMES : LANDING_FRAMES),
      );

      shake *= SHAKE_DECAY;
      if (shake < 0.5) return { x: 0, y: 0 };
      const angle = frame * 2.4;
      return {
        x: Math.round(Math.cos(angle) * shake),
        y: Math.round(Math.sin(angle) * shake),
      };
    },
  };
}
