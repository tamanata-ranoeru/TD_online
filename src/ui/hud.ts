import { TICK_RATE, WEAPONS } from "../data";
import type { CircleSize, World } from "../sim";
import { button, element, playerName } from "./dom";

export type Screen = "title" | "playing" | "paused";

export type HudState = {
  screen: Screen;
  world: World | null;
  /** 今操作しているキャラクター */
  myId: number;
};

export type HudActions = {
  onStart: () => void;
  /** 武器の追加の候補を選んだ(添字) */
  onChoose: (index: number) => void;
};

export type Hud = {
  update(state: HudState): void;
};

const CIRCLE_NAMES: Record<CircleSize, string> = {
  small: "小",
  medium: "中",
  large: "大",
};

const secondsOf = (ticks: number): string =>
  String(Math.max(0, Math.ceil(ticks / TICK_RATE)));

const names = (world: World, ids: readonly number[]): string =>
  ids.length === 0 ? "なし" : ids.map((id) => playerName(id)).join("・");

const HOW_TO_PLAY = [
  "自分の武器だけ見えない。他人の武器は見える",
  "時間切れで円の中にいた人が戦う。戦闘中は円にフェンスが立ち、外へは出られない",
  "移動: WASD・矢印 ・ 攻撃(戦闘中): Space・J ・ 操作するキャラを替える: Tab",
];

/** 上の表示(ラウンドと残り時間) */
function topText(world: World): string {
  const phase = world.phase;
  const round = `ラウンド ${String(world.round)}`;
  switch (phase.kind) {
    case "positioning":
      return `${round}  位置取り 残り ${secondsOf(phase.ticksLeft)} 秒  時間切れで円の中にいた人が戦う`;
    case "reveal":
      return `${round}  ${CIRCLE_NAMES[phase.size]}の円`;
    case "combat":
      return `${round}  戦闘 ${secondsOf(phase.elapsed)} 秒`;
    case "result":
      return `${round}  結果`;
    case "choice":
      return `${round}  武器の追加`;
    case "matchOver":
      return "試合終了";
  }
}

/** 真ん中に出す知らせ。同じ中身なら作り直さない(ボタンを押せるように) */
function overlayOf(
  world: World,
  myId: number,
  actions: HudActions,
): { key: string; build: (root: HTMLElement) => void } | null {
  const phase = world.phase;
  const me = world.players[myId];
  switch (phase.kind) {
    case "positioning":
      return null;
    case "reveal": {
      const fighters = world.players.filter((p) => p.role === "fighter");
      const mine = me === undefined ? "" : WEAPONS[me.weapon].label;
      return {
        key: `reveal-${String(world.round)}`,
        build: (root) => {
          element("div", "hud-big", root, `${CIRCLE_NAMES[phase.size]}の円!`);
          element(
            "div",
            "",
            root,
            `戦う人: ${names(
              world,
              fighters.map((p) => p.id),
            )}`,
          );
          element("div", "", root, `あなたの武器は「${mine}」`);
        },
      };
    }
    case "combat":
      return null;
    case "result": {
      const lines = world.players
        .filter((p) => phase.deltas[p.id] !== 0)
        .map((p) => {
          const delta = phase.deltas[p.id] ?? 0;
          return `${playerName(p.id)} ${delta > 0 ? "+" : ""}${String(delta)}`;
        });
      return {
        key: `result-${String(world.round)}`,
        build: (root) => {
          element(
            "div",
            "hud-big",
            root,
            phase.winnerId === null
              ? "勝者なし"
              : `${playerName(phase.winnerId)} の勝ち!`,
          );
          element(
            "div",
            "",
            root,
            lines.length === 0 ? "得点の変化なし" : lines.join("  "),
          );
        },
      };
    }
    case "choice": {
      if (phase.winnerId !== myId) {
        return {
          key: `choice-wait-${String(world.round)}`,
          build: (root) => {
            element(
              "div",
              "",
              root,
              `${playerName(phase.winnerId)} が山札に武器を追加しています…`,
            );
          },
        };
      }
      return {
        key: `choice-${String(world.round)}`,
        build: (root) => {
          element("div", "", root, "山札に追加する武器を選ぶ(1〜3)");
          const row = element("div", "button-row", root);
          phase.candidates.forEach((weapon, index) => {
            button(
              row,
              `${String(index + 1)}. ${WEAPONS[weapon].label}`,
              () => {
                actions.onChoose(index);
              },
            );
          });
        },
      };
    }
    case "matchOver":
      return {
        key: "matchOver",
        build: (root) => {
          element(
            "div",
            "hud-big",
            root,
            `優勝: ${names(world, phase.championIds)}`,
          );
          const row = element("div", "button-row", root);
          button(row, "もう一度(Enter)", actions.onStart);
        },
      };
  }
}

/** タイトル・試合中の表示・結果の画面(DOM) */
export function createHud(root: HTMLElement, actions: HudActions): Hud {
  const top = element("div", "hud-top", root);
  const scores = element("div", "hud-scores", root);
  const guide = element("div", "hud-guide", root);
  const overlay = element("div", "hud-overlay", root);
  let overlayKey = "";

  const showOverlay = (
    key: string,
    build: ((target: HTMLElement) => void) | null,
  ): void => {
    if (key === overlayKey) return;
    overlayKey = key;
    overlay.replaceChildren();
    overlay.hidden = build === null;
    build?.(overlay);
  };

  return {
    update({ screen, world, myId }) {
      if (screen === "title" || world === null) {
        top.hidden = scores.hidden = guide.hidden = true;
        showOverlay("title", (target) => {
          element("div", "hud-big", target, "見えない武器のチキンレース(試作)");
          for (const line of HOW_TO_PLAY) element("div", "", target, line);
          const row = element("div", "button-row", target);
          button(row, "1 人で試す(Enter)", actions.onStart);
        });
        return;
      }
      top.hidden = scores.hidden = guide.hidden = false;
      top.textContent = screen === "paused" ? "一時停止中" : topText(world);
      scores.textContent = world.players
        .map(
          (p) =>
            `${p.id === myId ? "▶" : " "}${playerName(p.id)} ${String(p.score)} 点`,
        )
        .join("\n");
      guide.textContent = HOW_TO_PLAY[2] ?? "";
      const next = overlayOf(world, myId, actions);
      showOverlay(next?.key ?? "none", next?.build ?? null);
    },
  };
}
