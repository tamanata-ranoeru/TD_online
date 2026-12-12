import { TICK_RATE, UPGRADE_KINDS, UPGRADES, type UpgradeKind } from "../data";
import { upgradeCost, type World } from "../sim";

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
  world: World | null;
  /** この画面で操作している機体 */
  myId: number;
  /** 1 人用か */
  isSolo: boolean;
  lobby: LobbyInfo | null;
  /** 機体の番号ごとの名前 */
  names: ReadonlyMap<number, string>;
  /** 確認用の表示(?debug=1)。なければ null */
  debug: string | null;
};

export type HudActions = {
  onSolo(): void;
  onHost(name: string): void;
  onJoin(code: string, name: string): void;
  /** ホストが部屋の中で「開始」を押した */
  onStartMatch(): void;
  /** 試合の後。1 人用はもう一度、複数人はタイトルへ */
  onAgain(): void;
  onBuy(candidateIndex: number): void;
  onReroll(): void;
  onReady(): void;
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

const secondsLeft = (ticks: number): string =>
  String(Math.max(0, Math.ceil(ticks / TICK_RATE)));

/** 1 段階でどれだけ変わるか */
function effectText(kind: UpgradeKind): string {
  const { amount } = UPGRADES[kind];
  if (kind === "baseRepair") return `体力 +${String(amount)}`;
  if (kind === "respawnTime") return `-${String(Math.round(amount * 100))}%`;
  return `+${String(Math.round(amount * 100))}%`;
}

/** 買った強化の段階の一覧(画面の上に出す) */
function levelsText(levels: Record<UpgradeKind, number>): string {
  const bought = UPGRADE_KINDS.filter(
    (kind) => kind !== "baseRepair" && levels[kind] > 0,
  ).map((kind) => `${UPGRADES[kind].name} ${String(levels[kind])}`);
  return bought.length === 0 ? "" : `   強化: ${bought.join("・")}`;
}

/** 最初に入っている部屋のコード(?room=XXXXX で開いたとき) */
function roomFromUrl(): string {
  return new URLSearchParams(location.search).get("room") ?? "";
}

/** タイトル・部屋・所持金・拠点の体力・ウェーブ数・強化の画面・結果(DOM) */
export function createHud(root: HTMLElement, actions: HudActions): Hud {
  const top = element("div", "hud-top", root);
  const panel = element("div", "hud-panel", root);
  const overlay = element("div", "hud-overlay", root);
  const debug = element("div", "hud-debug", root);
  let shopKey = "";
  let overlayKey = "";
  let current: HudState | null = null;

  const isShop = (): boolean => current?.world?.phase.kind === "shop";
  const isOver = (): boolean =>
    current?.world?.phase.kind === "won" ||
    current?.world?.phase.kind === "lost";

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
      return;
    }
    if (isOver()) {
      if (event.code === "Enter") actions.onAgain();
      return;
    }
    if (!isShop()) return;
    const index = ["Digit1", "Digit2", "Digit3"].indexOf(event.code);
    if (index !== -1) actions.onBuy(index);
    if (event.code === "KeyR") actions.onReroll();
    if (event.code === "Enter") actions.onReady();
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
    element("p", "", box, "四方から来る泥棒ネズミから、真ん中の種の山を守ろう");
    element(
      "p",
      "",
      box,
      "移動: WASD / 矢印キー ・ つかむ: スペース(押している間持つ)・ 投げる: 離す",
    );
    element(
      "p",
      "",
      box,
      "爆弾は巣穴の四方の棚にある。爆弾ネズミ・火薬樽・味方も投げられる。敵や爆風に当たると、一拍おいて自爆する",
    );
    const row = element("div", "shop-row", box);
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
    const buttons = element("div", "shop-row", box);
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
      const row = element("div", "shop-row", box);
      button(row, "開始(Enter)", () => {
        actions.onStartMatch();
      });
    } else if (lobby.members.length > 0) {
      element("p", "", box, "ホストが開始するのを待っています");
    }
  };

  const renderShop = (world: World, myId: number): void => {
    const player = world.players.find((p) => p.id === myId);
    if (world.phase.kind !== "shop" || player === undefined) {
      panel.hidden = true;
      shopKey = "";
      return;
    }
    panel.hidden = false;
    const key = JSON.stringify([
      player.money,
      player.candidates,
      player.levels,
      player.isReady,
    ]);
    const timer = `残り ${secondsLeft(world.phase.ticksLeft)} 秒`;
    if (key === shopKey) {
      const timerEl = panel.querySelector(".shop-timer");
      if (timerEl !== null) timerEl.textContent = timer;
      return;
    }
    shopKey = key;
    panel.replaceChildren();
    element("h2", "", panel, "強化");
    element("p", "shop-timer", panel, timer);
    element("p", "", panel, `所持金 ${String(player.money)}`);
    const list = element("div", "shop-list", panel);
    player.candidates.forEach((kind, index) => {
      const item = element("button", "shop-item", list);
      if (kind === null) {
        item.textContent = "購入済み";
        item.disabled = true;
        return;
      }
      const def = UPGRADES[kind];
      const cost = upgradeCost(world, player, kind);
      element("b", "", item, `${String(index + 1)}. ${def.name}`);
      element("div", "", item, `${def.description}(${effectText(kind)})`);
      element(
        "div",
        "",
        item,
        `Lv ${String(player.levels[kind])} → ${String(player.levels[kind] + 1)} / ${String(cost)} 円`,
      );
      item.disabled = player.money < cost;
      item.addEventListener("click", () => {
        actions.onBuy(index);
      });
    });
    const row = element("div", "shop-row", panel);
    const reroll = button(
      row,
      `R. 引き直す(${String(world.config.shop.rerollCost)} 円)`,
      () => {
        actions.onReroll();
      },
    );
    reroll.disabled = player.money < world.config.shop.rerollCost;
    const ready = button(
      row,
      player.isReady ? "ほかの人を待っています" : "Enter. 次のウェーブへ",
      () => {
        actions.onReady();
      },
    );
    ready.disabled = player.isReady;
  };

  const topText = (state: HudState, world: World): string => {
    const { phase } = world;
    const waveText =
      phase.kind === "wave"
        ? `ウェーブ ${String(phase.index + 1)}/${String(world.config.waves.length)}  残り ${secondsLeft(phase.ticksLeft)} 秒`
        : phase.kind === "shop"
          ? `次はウェーブ ${String(phase.nextWave + 1)}`
          : "";
    const me = world.players.find((p) => p.id === state.myId);
    const others = world.players
      .filter((p) => p.id !== state.myId)
      .map((p) => {
        const name = state.names.get(p.id) ?? `P${String(p.id + 1)}`;
        return `${name} ${String(p.money)}`;
      });
    const othersText = others.length === 0 ? "" : `(${others.join(" / ")})`;
    return `${waveText}   種の山 ${String(world.base.hp)}/${String(world.config.base.hp)}   所持金 ${String(me?.money ?? 0)}${othersText}${me === undefined ? "" : levelsText(me.levels)}`;
  };

  return {
    update(state) {
      current = state;
      const { world, screen } = state;
      debug.hidden = state.debug === null;
      debug.textContent = state.debug ?? "";

      if (screen === "title" || screen === "lobby" || world === null) {
        top.hidden = true;
        panel.hidden = true;
        if (screen === "lobby" && state.lobby !== null) {
          const lobby = state.lobby;
          showOverlay(`lobby:${JSON.stringify(lobby)}`, (box) => {
            buildLobby(box, lobby);
          });
        } else if (screen === "closed") {
          showOverlay("closed", (box) => {
            element("h1", "", box, "つながりが切れました");
            button(box, "タイトルへ", () => {
              actions.onAgain();
            });
          });
        } else {
          showOverlay("title", buildTitle);
        }
        return;
      }

      top.hidden = false;
      top.textContent = topText(state, world);
      renderShop(world, state.myId);

      const again = state.isSolo ? "もう一度(Enter)" : "タイトルへ(Enter)";
      if (screen === "closed") {
        showOverlay("closed", (box) => {
          element("h1", "", box, "ホストとのつながりが切れました");
          button(box, "タイトルへ", () => {
            actions.onAgain();
          });
        });
      } else if (world.phase.kind === "won") {
        showOverlay("won", (box) => {
          element("h1", "", box, "守り切った!");
          button(box, again, () => {
            actions.onAgain();
          });
        });
      } else if (world.phase.kind === "lost") {
        showOverlay("lost", (box) => {
          element("h1", "", box, "種を全部盗まれた…");
          button(box, again, () => {
            actions.onAgain();
          });
        });
      } else if (screen === "paused") {
        showOverlay("paused", (box) => {
          element("h1", "", box, "一時停止中");
        });
      } else {
        showOverlay("none", () => undefined);
      }
    },
  };
}
