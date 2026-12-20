import { TICK_RATE } from "../data";
import { isInNest, totalBanked, type World } from "../sim";
import { element, playerName } from "./dom";
import type { ViewMode } from "./input";

const seconds = (ticks: number): number => Math.ceil(ticks / TICK_RATE);

function clock(ticks: number): string {
  const total = seconds(ticks);
  const rest = String(total % 60).padStart(2, "0");
  return `${String(Math.floor(total / 60))}:${rest}`;
}

/** 今できることの案内 */
function guideText(world: World, myId: number, view: ViewMode): string {
  const me = world.players.find((p) => p.id === myId);
  if (me === undefined || world.phase.kind !== "night") return "";
  if (me.status.kind === "dead") {
    return `司令席で復活するまで ${String(seconds(me.status.ticksLeft))}`;
  }
  if (me.status.kind === "seated") {
    const wait = seconds(world.shellCooldown);
    const gun =
      wait > 0 ? `砲撃まで ${String(wait)} 秒` : "クリック: 砲撃できる";
    return `${gun} ・ 右クリック: 印 ・ E: 席を離れる`;
  }
  const isFree = !world.players.some((p) => p.status.kind === "seated");
  if (isInNest(world, me)) {
    return isFree ? "E: 司令席に座る" : "司令席は使用中";
  }
  return view === "firstPerson" ? "左右: 向き ・ 上下: 前後" : "";
}

/** 残り時間・目標額と合計・自分の額(rules.md の「画面」)と、操作の案内 */
export function createMatchHud(root: HTMLElement) {
  const top = element("div", "hud-top", root);
  const guide = element("div", "hud-guide", root);
  return {
    update(world: World | null, myId: number, view: ViewMode): void {
      const me = world?.players.find((p) => p.id === myId);
      const isShown = world?.phase.kind === "night" && me !== undefined;
      top.hidden = !isShown;
      guide.hidden = !isShown;
      if (world?.phase.kind !== "night" || me === undefined) return;
      top.textContent = [
        `夜明けまで ${clock(world.phase.ticksLeft)}`,
        `全員 ${String(totalBanked(world))} / ${String(world.config.night.target)}`,
        `${playerName(myId)}: 持っている ${String(me.carried)}`,
        `持ち帰った ${String(me.banked)}`,
      ].join("   ");
      guide.textContent = guideText(world, myId, view);
      guide.hidden = guide.textContent === "";
    },
  };
}

export function buildResult(box: HTMLElement, world: World): void {
  const isWon = world.phase.kind === "won";
  element("h1", "", box, isWon ? "夜を越えた!" : "目標に届かなかった…");
  const total = String(totalBanked(world));
  element(
    "p",
    "",
    box,
    `全員で ${total} / 目標 ${String(world.config.night.target)}`,
  );
  const ranking = [...world.players].sort((a, b) => b.banked - a.banked);
  ranking.forEach((player, index) => {
    const crown = index === 0 && player.banked > 0 ? " ← 一番の稼ぎ" : "";
    const line = `${playerName(player.id)} ${String(player.banked)}${crown}`;
    element("p", "", box, line);
  });
}
