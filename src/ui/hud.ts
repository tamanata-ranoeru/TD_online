import { TICK_RATE, UPGRADE_KINDS, UPGRADES, type UpgradeKind } from "../data";
import { upgradeCost, type World } from "../sim";

export type Screen = "title" | "playing" | "paused";

export type HudActions = {
  onStart(): void;
  onBuy(candidateIndex: number): void;
  onReroll(): void;
  onReady(): void;
};

export type Hud = {
  update(screen: Screen, world: World | null): void;
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  parent.appendChild(el);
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

/** 所持金・拠点の体力・ウェーブ数・強化の画面・タイトルと結果(DOM) */
export function createHud(root: HTMLElement, actions: HudActions): Hud {
  const top = element("div", "hud-top", root);
  const panel = element("div", "hud-panel", root);
  const overlay = element("div", "hud-overlay", root);
  let shopKey = "";
  let overlayKey = "";
  let currentScreen: Screen = "title";
  let currentWorld: World | null = null;

  const isShop = (): boolean => currentWorld?.phase.kind === "shop";
  const isOver = (): boolean =>
    currentWorld?.phase.kind === "won" || currentWorld?.phase.kind === "lost";

  window.addEventListener("keydown", (event) => {
    if (currentScreen === "title" || isOver()) {
      if (event.code === "Enter" || event.code === "Space") actions.onStart();
      return;
    }
    if (!isShop()) return;
    const index = ["Digit1", "Digit2", "Digit3"].indexOf(event.code);
    if (index !== -1) actions.onBuy(index);
    if (event.code === "KeyR") actions.onReroll();
    if (event.code === "Enter") actions.onReady();
  });

  const showOverlay = (key: string, html: string): void => {
    if (overlayKey === key) return;
    overlayKey = key;
    overlay.innerHTML = html;
    overlay.hidden = html === "";
    overlay.querySelector("button")?.addEventListener("click", () => {
      actions.onStart();
    });
  };

  const renderShop = (world: World): void => {
    const player = world.players[0];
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
    ]);
    const timer = `残り ${secondsLeft(world.phase.ticksLeft)} 秒`;
    if (key === shopKey) {
      const timerEl = panel.querySelector(".shop-timer");
      if (timerEl !== null) timerEl.textContent = timer;
      return;
    }
    shopKey = key;
    panel.replaceChildren();
    element("h2", "", panel).textContent = "強化";
    element("p", "shop-timer", panel).textContent = timer;
    element("p", "", panel).textContent = `所持金 ${String(player.money)}`;
    const list = element("div", "shop-list", panel);
    player.candidates.forEach((kind, index) => {
      const button = element("button", "shop-item", list);
      if (kind === null) {
        button.textContent = "購入済み";
        button.disabled = true;
        return;
      }
      const def = UPGRADES[kind];
      const cost = upgradeCost(world, player, kind);
      button.innerHTML = `<b>${String(index + 1)}. ${def.name}</b><br>${def.description}(${effectText(kind)})<br>Lv ${String(player.levels[kind])} → ${String(player.levels[kind] + 1)} / ${String(cost)} 円`;
      button.disabled = player.money < cost;
      button.addEventListener("click", () => {
        actions.onBuy(index);
      });
    });
    const row = element("div", "shop-row", panel);
    const reroll = element("button", "", row);
    reroll.textContent = `R. 引き直す(${String(world.config.shop.rerollCost)} 円)`;
    reroll.disabled = player.money < world.config.shop.rerollCost;
    reroll.addEventListener("click", () => {
      actions.onReroll();
    });
    const ready = element("button", "", row);
    ready.textContent = "Enter. 次のウェーブへ";
    ready.addEventListener("click", () => {
      actions.onReady();
    });
  };

  return {
    update(screen, world) {
      currentScreen = screen;
      currentWorld = world;

      if (screen === "title" || world === null) {
        top.hidden = true;
        panel.hidden = true;
        showOverlay(
          "title",
          `<h1>TD_online</h1>
           <p>四方から来る泥棒ネズミから、真ん中の種の山を守ろう</p>
           <p>移動: WASD / 矢印キー<br>つかむ: スペース(押している間持つ)<br>投げる: 離す</p>
           <p>爆弾は巣穴の四方の棚にある。爆弾ネズミと火薬樽も投げられる<br>敵や爆風に当たると、一拍おいて自爆する</p>
           <button>スペースで開始</button>`,
        );
        return;
      }

      top.hidden = false;
      const player = world.players[0];
      const { phase } = world;
      const waveText =
        phase.kind === "wave"
          ? `ウェーブ ${String(phase.index + 1)}/${String(world.config.waves.length)}  残り ${secondsLeft(phase.ticksLeft)} 秒`
          : phase.kind === "shop"
            ? `次はウェーブ ${String(phase.nextWave + 1)}`
            : "";
      top.textContent = `${waveText}   拠点 ${String(world.base.hp)}/${String(world.config.base.hp)}   所持金 ${String(player?.money ?? 0)}${player === undefined ? "" : levelsText(player.levels)}`;

      renderShop(world);

      if (phase.kind === "won") {
        showOverlay(
          "won",
          `<h1>守り切った!</h1><button>スペースでもう一度</button>`,
        );
      } else if (phase.kind === "lost") {
        showOverlay(
          "lost",
          `<h1>拠点が壊された…</h1><button>スペースでもう一度</button>`,
        );
      } else if (screen === "paused") {
        showOverlay("paused", "<h1>一時停止中</h1>");
      } else {
        showOverlay("none", "");
      }
    },
  };
}
