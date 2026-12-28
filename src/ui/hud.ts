import { TICK_RATE } from "../data";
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
  /** 自分が上を向くように、画面のほうを回す */
  rotatesView: boolean;
  /** 自動操作の仲間を足して、4 人にする */
  fillsWithBots: boolean;
  /** 敵も仲間も出さず、動きだけを試す。時間切れもない */
  isPractice: boolean;
  /** isPractice のとき、同じ場所で爆発し続ける仲間を置ける */
  hasBombers: boolean;
};

export type HudState = {
  screen: Screen;
  world: World | null;
  isPractice: boolean;
  /** 置いた仲間が次に爆発するまでの tick 数。置いていなければ null */
  bomberWait: number | null;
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
  const tower = element("div", "hud-tower", root);
  const feed = element("div", "hud-feed", root);
  const overlay = element("div", "hud-overlay", root);

  const title = element("div", "", overlay);
  element("div", "hud-big", title, "2 分間、タワーを守れ");
  const rules = [
    "いつも前へ歩き、ボタンを押している間はブレーキが効いて止まる。離すと自分が爆発して、向いているほうへ転がる",
    "敵は爆風でも体当たりでも倒せる",
    "転がっている間は無敵。敵を倒すたび遅くなり、転がり終わって触られると火が消える",
    "爆発は 3 回までためられ、時間で 1 回ずつ戻る。使い切ると逃げ切れない",
    "火が消えた仲間は、爆風で転がすと爆発して起きる",
    "敵は真ん中のタワーへ向かい、近くの人には釣られる。タワーが壊れるか、全員の火が消えたら終わり",
  ];
  element("div", "hud-rules", title, rules.join("\n"));
  const keyTable = element("div", "hud-keys", title);
  const keyRow = element("div", "hud-key-row", keyTable);
  const keyCells = [
    { codes: [KEYS.left, KEYS.right], label: "A D 回る" },
    { codes: [KEYS.fire], label: "J 押すとブレーキ、離すと爆発" },
  ].map(({ codes, label }) => ({
    codes,
    el: element("span", "hud-key", keyRow, label),
  }));

  const result = element("div", "", overlay);
  const resultTitle = element("div", "hud-big", result);
  const resultTable = element("div", "hud-rules", result);

  const controls = element("div", "", overlay);
  const fillLabel = element("label", "hud-fill", controls);
  const fill = element("input", "", fillLabel);
  fill.type = "checkbox";
  fill.checked = true;
  fillLabel.append(" 自動操作の仲間を足して、4 人にする");
  const rotatesLabel = element("label", "hud-fill", controls);
  const rotates = element("input", "", rotatesLabel);
  rotates.type = "checkbox";
  rotates.checked = true;
  rotatesLabel.append(" 画面のほうを回す");
  const buttons = element("div", "button-row", controls);
  const start = button(buttons, "遊ぶ", () => {
    // 焦点が残ると、次の Enter がこのボタンを押してしまう
    start.blur();
    onStart({
      fillsWithBots: fill.checked,
      rotatesView: rotates.checked,
      isPractice: false,
      hasBombers: false,
    });
  });
  const practiceRow = element("div", "button-row", controls);
  const practice = button(practiceRow, "敵も仲間もなしで、動きを試す", () => {
    practice.blur();
    onStart({
      fillsWithBots: false,
      rotatesView: rotates.checked,
      isPractice: true,
      hasBombers: false,
    });
  });
  const bomberRow = element("div", "button-row", controls);
  const bomber = button(
    bomberRow,
    "爆発し続ける仲間を置いて、動きを試す",
    () => {
      bomber.blur();
      onStart({
        fillsWithBots: false,
        rotatesView: rotates.checked,
        isPractice: true,
        hasBombers: true,
      });
    },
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
    update({ screen, world, isPractice, bomberWait, isKeyDown }) {
      const isOver = world !== null && world.outcome !== "playing";
      const isTitle = screen === "title";
      timer.hidden = world === null;
      tower.hidden = world === null || (isPractice && bomberWait === null);
      if (world !== null) {
        const { hp, isAttacked } = world.tower;
        const percent = Math.ceil((hp / world.config.tower.maxHp) * 100);
        tower.textContent = isPractice
          ? "K で、今いる所に仲間を置く(3 人まで)  Esc で戻る"
          : `タワー ${String(percent)}%`;
        tower.classList.toggle("is-attacked", isAttacked);
        const left = world.config.match.durationTicks - world.tick;
        const shown = bomberWait ?? left;
        timer.textContent =
          isPractice && bomberWait === null
            ? "Esc で戻る"
            : String(Math.ceil(shown / TICK_RATE));
      }
      overlay.hidden = screen === "playing" && !isOver;
      title.hidden = !isTitle;
      result.hidden = !isOver;
      controls.hidden = !isTitle && !isOver;
      paused.hidden = screen !== "paused" || isOver;
      note.textContent = isOver ? "Enter でもう 1 回" : "";
      if (isOver) {
        const lasted = String(Math.floor(world.tick / TICK_RATE));
        const cause = world.tower.hp === 0 ? "タワーが壊された" : "全滅";
        resultTitle.textContent =
          world.outcome === "won"
            ? "守りきった!"
            : `${cause}… ${lasted} 秒もった`;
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
