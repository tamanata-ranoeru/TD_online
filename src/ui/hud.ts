import { createFeed } from "./feed";
import { button, element } from "./dom";
import { createMatchHud, buildResult } from "./match-hud";
import type { GameEvent, World } from "../sim";

/** title: タイトル、lobby: 部屋の中(開始待ち)、closed: つながりが切れた */
export type Screen = "title" | "lobby" | "playing" | "paused" | "closed";

/** 部屋の様子(ui は net を import しないので、main が形を合わせて渡す) */
export type LobbyInfo = {
  isHost: boolean;
  /** 部屋のコード。まだなければ null */
  code: string | null;
  members: { id: number; name: string }[];
  /** 「つないでいます」「つながりませんでした」など */
  status: string;
};

export type HudState = {
  screen: Screen;
  lobby: LobbyInfo | null;
  world: World | null;
  /** 今操作しているマーモット */
  myId: number;
  /** 確認用の表示(?debug=1)。なければ null */
  debug: string | null;
};

export type HudActions = {
  /** 1 人で試す。司令か、集める人か */
  onSolo(isCommander: boolean): void;
  /** 同じ役でもう一度 */
  onReplay(): void;
  onHost(name: string): void;
  onJoin(code: string, name: string): void;
  /** ホストが部屋の中で「開始」を押した */
  onStartMatch(): void;
  onBackToTitle(): void;
};

export type Hud = {
  update(state: HudState): void;
  addEvents(events: readonly GameEvent[]): void;
};

/** 最初に入っている部屋のコード(?room=XXXXX で開いたとき) */
function roomFromUrl(): string {
  return new URLSearchParams(location.search).get("room") ?? "";
}

const HOW_TO_PLAY = [
  "夜明けまでに、みんなで目標額を巣穴へ持ち帰ろう。奥ほど高い。死ぬと全部落とす",
  "【集める人】 前後: W・S ・ 向きを変える: A・D ・ 横歩き: Shift+A・D ・ 後ろを見る: Q",
  "心音が速いほど、取り立て屋が近い。うっすら光る柱の方向に巣穴がある",
  "【司令】 扉をクリックして開け閉め。逃がすのも、閉め出すのも自由 ・ 砲撃: 他をクリック",
  "仲間が持ち帰った額の 2 割が、司令の稼ぎにもなる(仲間の分は減らない)",
  "操作する 1 匹を替える: Tab ・ 音を消す: M",
];

/** タイトル・部屋・試合中の表示・結果・一時停止・切断の画面(DOM) */
export function createHud(root: HTMLElement, actions: HudActions): Hud {
  const match = createMatchHud(root);
  const feed = createFeed(root);
  const overlay = element("div", "hud-overlay", root);
  const debug = element("div", "hud-debug", root);
  let overlayKey = "";
  let current: HudState | null = null;

  const isOver = (state: HudState): boolean =>
    state.world !== null && state.world.phase.kind !== "night";

  window.addEventListener("keydown", (event) => {
    if (current === null || event.code !== "Enter" || event.repeat) return;
    // 入力欄やボタンの上では、そちらの Enter を優先する
    if (event.target instanceof HTMLInputElement) return;
    if (event.target instanceof HTMLButtonElement) return;
    if (current.screen === "title") actions.onSolo(false);
    else if (current.screen === "lobby") {
      if (current.lobby?.isHost === true) actions.onStartMatch();
    } else if (current.screen === "playing" && isOver(current)) {
      actions.onReplay();
    }
  });

  /** 中身が変わったときだけ作り直す(入力欄の文字が消えないように) */
  const showOverlay = (key: string, build: (box: HTMLElement) => void) => {
    if (overlayKey === key) return;
    overlayKey = key;
    overlay.replaceChildren();
    build(overlay);
    overlay.hidden = overlay.childElementCount === 0;
  };

  const buildTitle = (box: HTMLElement): void => {
    element("h1", "", box, "TD_online");
    for (const line of HOW_TO_PLAY) element("p", "", box, line);
    const row = element("div", "button-row", box);
    button(row, "集める人で試す(Enter)", () => {
      actions.onSolo(false);
    });
    button(row, "司令で試す", () => {
      actions.onSolo(true);
    });
    const form = element("div", "lobby-form", box);
    const name = element("input", "", form);
    name.placeholder = "名前";
    name.maxLength = 12;
    name.value = localStorage.getItem("td-name") ?? "";
    const code = element("input", "", form);
    code.placeholder = "部屋のコード";
    code.maxLength = 8;
    code.value = roomFromUrl();
    const remember = (): string => {
      localStorage.setItem("td-name", name.value);
      return name.value;
    };
    const buttons = element("div", "button-row", box);
    const host = button(buttons, "部屋を作る", () => {
      actions.onHost(remember());
    });
    const join = button(buttons, "部屋に入る", () => {
      actions.onJoin(code.value, remember());
    });
    // お金や敵の同期は段階 2 で作る。それまでは画面ごとに食い違うので、入れないようにする
    for (const control of [name, code, host, join]) control.disabled = true;
    element("p", "", box, "複数人で遊ぶのは準備中(試作の段階 2)");
  };

  const buildLobby = (box: HTMLElement, lobby: LobbyInfo): void => {
    element("h1", "", box, lobby.isHost ? "部屋を作りました" : "部屋");
    if (lobby.code !== null) {
      element("p", "", box, `部屋のコード: ${lobby.code}`);
      const url = `${location.origin}${location.pathname}?room=${lobby.code}`;
      element("p", "lobby-url", box, url);
    }
    element("p", "", box, lobby.status);
    const list = element("ul", "lobby-members", box);
    for (const member of lobby.members) {
      element("li", "", list, `${String(member.id + 1)}. ${member.name}`);
    }
    if (lobby.isHost) {
      const row = element("div", "button-row", box);
      button(row, "開始(Enter)", () => {
        actions.onStartMatch();
      });
    } else if (lobby.members.length > 0) {
      element("p", "", box, "ホストが開始するのを待っています");
    }
  };

  return {
    addEvents(events) {
      feed.add(events);
    },

    update(state) {
      current = state;
      const { screen, lobby, world } = state;
      debug.hidden = state.debug === null;
      debug.textContent = state.debug ?? "";
      const isPlaying = screen === "playing" || screen === "paused";
      match.update(isPlaying ? world : null, state.myId);
      feed.update(isPlaying);

      if (screen === "title") {
        showOverlay("title", buildTitle);
      } else if (screen === "lobby" && lobby !== null) {
        showOverlay(`lobby:${JSON.stringify(lobby)}`, (box) => {
          buildLobby(box, lobby);
        });
      } else if (screen === "paused") {
        showOverlay("paused", (box) => {
          element("h1", "", box, "一時停止中");
        });
      } else if (screen === "closed") {
        showOverlay("closed", (box) => {
          element("h1", "", box, "ホストとのつながりが切れました");
          button(box, "タイトルへ", () => {
            actions.onBackToTitle();
          });
        });
      } else if (world !== null && isOver(state)) {
        showOverlay("result", (box) => {
          buildResult(box, world);
          button(box, "もう一度(Enter)", () => {
            actions.onReplay();
          });
        });
      } else {
        showOverlay("none", () => undefined);
      }
    },
  };
}
