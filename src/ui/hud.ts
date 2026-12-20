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
  /** 確認用の表示(?debug=1)。なければ null */
  debug: string | null;
};

export type HudActions = {
  onSolo(): void;
  onHost(name: string): void;
  onJoin(code: string, name: string): void;
  /** ホストが部屋の中で「開始」を押した */
  onStartMatch(): void;
  onBackToTitle(): void;
};

export type Hud = {
  update(state: HudState): void;
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function button(parent: HTMLElement, text: string, onClick: () => void) {
  const el = element("button", "", parent, text);
  el.addEventListener("click", onClick);
  return el;
}

/** 最初に入っている部屋のコード(?room=XXXXX で開いたとき) */
function roomFromUrl(): string {
  return new URLSearchParams(location.search).get("room") ?? "";
}

/** タイトル・部屋・一時停止・切断の画面(DOM) */
export function createHud(root: HTMLElement, actions: HudActions): Hud {
  const overlay = element("div", "hud-overlay", root);
  const debug = element("div", "hud-debug", root);
  let overlayKey = "";
  let current: HudState | null = null;

  window.addEventListener("keydown", (event) => {
    if (current === null) return;
    // 名前やコードを打っている間は、ゲームの操作にしない
    if (event.target instanceof HTMLInputElement) return;
    if (current.screen === "title") {
      if (event.code === "Enter") actions.onSolo();
      return;
    }
    if (current.screen === "lobby") {
      if (event.code === "Enter" && current.lobby?.isHost === true) {
        actions.onStartMatch();
      }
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
    element("p", "", box, "移動: WASD / 矢印キー");
    const row = element("div", "button-row", box);
    button(row, "1 人で遊ぶ(Enter)", () => {
      actions.onSolo();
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
    button(buttons, "部屋を作る", () => {
      actions.onHost(remember());
    });
    button(buttons, "部屋に入る", () => {
      actions.onJoin(code.value, remember());
    });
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
    update(state) {
      current = state;
      const { screen, lobby } = state;
      debug.hidden = state.debug === null;
      debug.textContent = state.debug ?? "";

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
      } else {
        showOverlay("none", () => undefined);
      }
    },
  };
}
