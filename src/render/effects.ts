import type { GameEvent, Point } from "../sim";

/** 短い間だけ出る演出。age は出てからの秒数 */
export type Effect = Point & { age: number } & (
    { kind: "explosion" } | { kind: "death"; playerId: number; coins: number }
  );

export const EFFECT_SECONDS = 0.9;
const MAX_COINS = 14;

export function createEffects() {
  let list: Effect[] = [];
  return {
    add(events: readonly GameEvent[]): void {
      for (const event of events) {
        if (event.kind === "exploded") {
          list.push({ kind: "explosion", x: event.x, y: event.y, age: 0 });
        } else if (event.kind === "died") {
          const { x, y, playerId, dropped } = event;
          const coins = Math.min(MAX_COINS, Math.ceil(dropped / 10));
          list.push({ kind: "death", x, y, playerId, coins, age: 0 });
        }
      }
    },
    advance(seconds: number): readonly Effect[] {
      for (const effect of list) effect.age += seconds;
      list = list.filter((effect) => effect.age < EFFECT_SECONDS);
      return list;
    },
    clear(): void {
      list = [];
    },
  };
}

/** ポーンと飛ぶ高さ(0〜1〜0) */
export const hop = (age: number): number =>
  Math.sin((age / EFFECT_SECONDS) * Math.PI);
