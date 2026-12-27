import { MAX_PLAYERS, TICK_RATE } from "../data";
import type { GameEvent, World } from "../sim";
import { button, element } from "./dom";
import { KEYS } from "./input";

/** 描画の色と同じ並び */
const PLAYERS = [
  { name: "赤", color: "#ff5a5a" },
  { name: "青", color: "#5aa9ff" },
  { name: "黄", color: "#ffd84a" },
  { name: "緑", color: "#6be36b" },
];
const nameOf = (id: number): string => PLAYERS[id]?.name ?? "?";

const FEED_LINES = 4;
const FEED_MS = 5000;

export type Screen = "title" | "playing" | "paused";

export type StartOptions = {
  humans: number;
  /** 足りない分を自動操作で埋めて、4 人にする */
  fillsWithBots: boolean;
};

export type HudState = {
  screen: Screen;
  world: World | null;
  isKeyDown: (code: string) => boolean;
};

export type Hud = {
  addEvents(events: readonly GameEvent[]): void;
  reset(): void;
  update(state: HudState): void;
};

/** 誰のせいかを、名指しで言う。いじれるように */
function describe(event: GameEvent): string | null {
  if (event.kind === "revived") {
    return `${nameOf(event.byId)}が${nameOf(event.playerId)}を起こした`;
  }
  if (event.kind !== "playerDown") return null;
  const victim = nameOf(event.playerId);
  const { cause } = event;
  if (cause.kind === "enemy") return `${victim}が群れに飲まれた`;
  const culprit = cause.byId === event.playerId ? "自分" : nameOf(cause.byId);
  const partner =
    cause.withPlayerId === null ? "敵" : nameOf(cause.withPlayerId);
  return `${victim}、${culprit}の爆弾で${partner}と激突`;
}

function describeResult({ players }: World): string {
  return players
    .map(({ id, stats }) =>
      [
        nameOf(id),
        `倒した敵 ${String(stats.enemiesDowned).padStart(3)}`,
        `倒した仲間 ${String(stats.friendsDowned).padStart(2)}`,
        `起こした ${String(stats.revives).padStart(2)}`,
        `倒れた ${String(stats.downs).padStart(2)}`,
      ].join("  "),
    )
    .join("\n");
}

export function createHud(
  root: HTMLElement,
  onStart: (options: StartOptions) => void,
): Hud {
  const timer = element("div", "hud-timer", root);
  const feed = element("div", "hud-feed", root);
  const overlay = element("div", "hud-overlay", root);

  const title = element("div", "", overlay);
  element("div", "hud-big", title, "2 分間、生き残れ");
  const rules = [
    "止まっている間は回り続ける。押している間、向いているほうへ進む",
    "爆弾を転がして、敵を吹き飛ばせ。壁では跳ね返る",
    "飛んだ先で誰かにぶつかると、敵も味方も倒れる",
    "倒れた仲間は、触れば起きる。全員倒れたら終わり",
  ];
  element("div", "hud-rules", title, rules.join("\n"));
  const keyTable = element("div", "hud-keys", title);
  const keyCells = KEYS.flatMap((keys, id) => {
    const row = element("div", "hud-key-row", keyTable);
    row.style.color = PLAYERS[id]?.color ?? "";
    element("span", "", row, nameOf(id));
    return [
      { code: keys.move, label: `${keys.moveLabel} 進む` },
      { code: keys.fire, label: `${keys.fireLabel} 爆弾` },
    ].map(({ code, label }) => ({
      code,
      el: element("span", "hud-key", row, label),
    }));
  });
  element(
    "div",
    "hud-note",
    title,
    "押すと光る。全員で同時に押して、光らないキーがないか確かめる",
  );

  const result = element("div", "", overlay);
  const resultTitle = element("div", "hud-big", result);
  const resultTable = element("div", "hud-rules", result);

  const controls = element("div", "", overlay);
  const fillLabel = element("label", "hud-fill", controls);
  const fill = element("input", "", fillLabel);
  fill.type = "checkbox";
  fill.checked = true;
  fillLabel.append(" 足りない人数を自動操作で埋める");
  const buttons = element("div", "button-row", controls);
  for (let humans = 1; humans <= MAX_PLAYERS; humans++) {
    const start = button(buttons, `${String(humans)} 人で遊ぶ`, () => {
      // 焦点が残ると、次の Enter がこのボタンを押してしまう
      start.blur();
      onStart({ humans, fillsWithBots: fill.checked });
    });
  }
  const note = element("div", "hud-note", controls);

  const paused = element("div", "hud-big", overlay, "一時停止中");

  return {
    addEvents(events) {
      for (const event of events) {
        const text = describe(event);
        if (text === null) continue;
        const line = element("div", "", feed, text);
        setTimeout(() => {
          line.remove();
        }, FEED_MS);
        while (feed.childElementCount > FEED_LINES) feed.firstChild?.remove();
      }
    },
    reset() {
      feed.replaceChildren();
    },
    update({ screen, world, isKeyDown }) {
      const isOver = world !== null && world.outcome !== "playing";
      const isTitle = screen === "title";
      timer.hidden = world === null;
      if (world !== null) {
        const left = world.config.match.durationTicks - world.tick;
        timer.textContent = String(Math.ceil(left / TICK_RATE));
      }
      overlay.hidden = screen === "playing" && !isOver;
      title.hidden = !isTitle;
      result.hidden = !isOver;
      controls.hidden = !isTitle && !isOver;
      paused.hidden = screen !== "paused" || isOver;
      note.textContent = isOver ? "Enter で、同じ人数でもう 1 回" : "";
      if (isOver) {
        const lasted = String(Math.floor(world.tick / TICK_RATE));
        resultTitle.textContent =
          world.outcome === "won" ? "生き残った!" : `全滅… ${lasted} 秒もった`;
        resultTable.textContent = describeResult(world);
      }
      if (isTitle) {
        for (const { code, el } of keyCells) {
          el.classList.toggle("is-down", isKeyDown(code));
        }
      }
    },
  };
}
