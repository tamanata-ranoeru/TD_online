import { PLAYER, TICK_RATE, type RechargeMode } from "../data";
import type { GameEvent, World } from "../sim";
import { button, element } from "./dom";
import { KEYS, codesOf } from "./input";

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
  /** 自分が上を向くように、画面のほうを回す。1 人で操作するときだけ効く */
  rotatesView: boolean;
  rechargeMode: RechargeMode;
  humans: number;
  /** 足りない分を自動操作で埋めて、4 人にする */
  fillsWithBots: boolean;
  /** 敵も仲間も出さず、動きだけを試す。時間切れもない。ふつうの試合なら null */
  practice: { isQuickRecharge: boolean } | null;
};

export type HudState = {
  screen: Screen;
  world: World | null;
  isPractice: boolean;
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
  return event.byId === null
    ? `${victim}の火が消えた`
    : `${nameOf(event.byId)}が${victim}を群れへ転がした!`;
}

function describeResult({ players }: World): string {
  return players
    .map(({ id, stats }) =>
      [
        nameOf(id),
        `倒した敵 ${String(stats.enemiesDowned).padStart(3)}`,
        `最長 ${String(stats.bestChain).padStart(2)} 連続`,
        `仲間を消した ${String(stats.friendsDowned).padStart(2)}`,
        `起こした ${String(stats.revives).padStart(2)}`,
        `消えた ${String(stats.downs).padStart(2)}`,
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
    "回って狙い、ボタンで自分が爆発して、向いているほうへ転がる。敵は爆風でだけ倒せる",
    "転がっている間は無敵。敵に当たるたび遅くなり、止まって触られると火が消える",
    "敵を倒せば、すぐ次が爆発できる。空振りすると、しばらく爆発できない",
    "火が消えた仲間は、爆風で転がすと爆発して起きる。全員消えたら終わり",
  ];
  element("div", "hud-rules", title, rules.join("\n"));
  const keyTable = element("div", "hud-keys", title);
  const keyCells = KEYS.flatMap((keys, id) => {
    const row = element("div", "hud-key-row", keyTable);
    row.style.color = PLAYERS[id]?.color ?? "";
    element("span", "", row, nameOf(id));
    const { turn, forward, fire } = codesOf(keys);
    return [
      { codes: turn, label: `${keys.turnLabel} 回る` },
      ...(PLAYER.canWalk
        ? [{ codes: forward, label: `${keys.forwardLabel} 進む` }]
        : []),
      { codes: fire, label: `${keys.fireLabel} 爆発` },
    ].map(({ codes, label }) => ({
      codes,
      el: element("span", "hud-key", row, label),
    }));
  });
  element(
    "div",
    "hud-note",
    title,
    "押すと光る。2 人なら同時に押して、光らないキーがないか確かめる。1 人なら、どちらのキーでも動く",
  );

  const result = element("div", "", overlay);
  const resultTitle = element("div", "hud-big", result);
  const resultTable = element("div", "hud-rules", result);

  const controls = element("div", "", overlay);
  const fillLabel = element("label", "hud-fill", controls);
  const fill = element("input", "", fillLabel);
  fill.type = "checkbox";
  fill.checked = true;
  fillLabel.append(" 自動操作の仲間を足して、4 人にする");
  const modeRow = element("div", "button-row", controls);
  const addMode = (label: string): HTMLInputElement => {
    const wrapper = element("label", "", modeRow);
    const radio = element("input", "", wrapper);
    radio.type = "radio";
    radio.name = "recharge-mode";
    // 焦点が残ると、矢印キーで選択が動いてしまう
    radio.addEventListener("change", () => {
      radio.blur();
    });
    wrapper.append(` ${label}`);
    return radio;
  };
  addMode("爆発は 1 回ずつ").checked = true;
  const stockMode = addMode("爆発を 3 回ためる");
  const rechargeMode = (): RechargeMode =>
    stockMode.checked ? "stock" : "single";
  const rotatesLabel = element("label", "hud-fill", controls);
  const rotates = element("input", "", rotatesLabel);
  rotates.type = "checkbox";
  rotates.checked = true;
  rotatesLabel.append(" 画面のほうを回す(1 人で操作するとき)");
  const buttons = element("div", "button-row", controls);
  for (let humans = 1; humans <= KEYS.length; humans++) {
    const start = button(buttons, `${String(humans)} 人で遊ぶ`, () => {
      // 焦点が残ると、次の Enter がこのボタンを押してしまう
      start.blur();
      onStart({
        humans,
        fillsWithBots: fill.checked,
        rechargeMode: rechargeMode(),
        rotatesView: rotates.checked,
        practice: null,
      });
    });
  }
  const practiceRow = element("div", "button-row", controls);
  const practice = button(practiceRow, "敵も仲間もなしで、動きを試す", () => {
    practice.blur();
    onStart({
      humans: 1,
      fillsWithBots: false,
      rechargeMode: rechargeMode(),
      rotatesView: rotates.checked,
      practice: { isQuickRecharge: quick.checked },
    });
  });
  const quickLabel = element("label", "hud-fill", controls);
  const quick = element("input", "", quickLabel);
  quick.type = "checkbox";
  quickLabel.append(
    " 動きを試すとき、敵を倒した後の速さで次の爆発を出せる(1 回ずつのときだけ)",
  );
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
    update({ screen, world, isPractice, isKeyDown }) {
      const isOver = world !== null && world.outcome !== "playing";
      const isTitle = screen === "title";
      timer.hidden = world === null;
      if (world !== null) {
        const left = world.config.match.durationTicks - world.tick;
        timer.textContent = isPractice
          ? "Esc で戻る"
          : String(Math.ceil(left / TICK_RATE));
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
        for (const { codes, el } of keyCells) {
          el.classList.toggle("is-down", codes.some(isKeyDown));
        }
      }
    },
  };
}
