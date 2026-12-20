import type { GameEvent } from "../sim";
import { element, playerName } from "./dom";

const MAX_LINES = 5;
const SHOW_MS = 7000;

const ENEMY_NAMES = { collector: "取り立て屋", fakeMoney: "ニセ金袋" };

/** 知らせる出来事の文。知らせないものは null */
export function describeEvent(event: GameEvent): string | null {
  switch (event.kind) {
    case "died": {
      const who = playerName(event.playerId);
      const lost =
        event.dropped > 0 ? `(${String(event.dropped)} 落とした)` : "";
      const { cause } = event;
      if (cause.kind === "collector") return `${who} が取り立てられた${lost}`;
      if (cause.kind === "fakeMoney")
        return `${who} がニセ金袋に噛まれた${lost}`;
      return cause.shooterId === event.playerId
        ? `${who} が自分の砲撃で吹き飛んだ${lost}`
        : `${playerName(cause.shooterId)} が ${who} を撃った${lost}`;
    }
    case "banked":
      return `${playerName(event.playerId)} が ${String(event.value)} 持ち帰った`;
    case "respawned":
      return event.ejectedId === null
        ? null
        : `${playerName(event.playerId)} が復活。${playerName(event.ejectedId)} は放り出された`;
    case "repelled":
      return `${ENEMY_NAMES[event.enemy]}を追い払った`;
    case "forfeited":
      return `${playerName(event.playerId)} は帰れず ${String(event.value)} 没収`;
    case "picked":
    case "exploded":
      return null;
  }
}

/** 誰が死んだか・誰が撃ったかを、画面の端に流す(STYLE_GUIDE.md) */
export function createFeed(root: HTMLElement) {
  const box = element("div", "hud-feed", root);
  return {
    add(events: readonly GameEvent[]): void {
      for (const event of events) {
        const text = describeEvent(event);
        if (text === null) continue;
        const line = element("div", "", box, text);
        while (box.childElementCount > MAX_LINES) box.firstChild?.remove();
        setTimeout(() => {
          line.remove();
        }, SHOW_MS);
      }
    },
    update(isShown: boolean): void {
      box.hidden = !isShown;
      if (!isShown) box.replaceChildren();
    },
  };
}
