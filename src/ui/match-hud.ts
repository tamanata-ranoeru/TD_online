import { TICK_RATE } from "../data";
import { earnedBy, totalBanked, type World } from "../sim";
import { element, playerName } from "./dom";

const seconds = (ticks: number): number => Math.ceil(ticks / TICK_RATE);

function clock(ticks: number): string {
  const total = seconds(ticks);
  const rest = String(total % 60).padStart(2, "0");
  return `${String(Math.floor(total / 60))}:${rest}`;
}

/** 今できることの案内 */
function guideText(world: World, myId: number): string {
  const me = world.players.find((p) => p.id === myId);
  if (me === undefined || world.phase.kind !== "night") return "";
  if (me.status.kind === "dead") {
    return `巣穴で復活するまで ${String(seconds(me.status.ticksLeft))}`;
  }
  if (me.status.kind === "seated") {
    const wait = seconds(world.shellCooldown);
    const gun = wait > 0 ? `砲撃まで ${String(wait)} 秒` : "他をクリック: 砲撃";
    return `扉をクリック: 開け閉め(2 枚まで) ・ ${gun} ・ 右クリック: 印か扉のカメラ`;
  }
  return "";
}

/** 残り時間・目標額と合計・自分の額(rules.md の「画面」)と、操作の案内 */
export function createMatchHud(root: HTMLElement) {
  const top = element("div", "hud-top", root);
  const guide = element("div", "hud-guide", root);
  return {
    update(world: World | null, myId: number): void {
      const me = world?.players.find((p) => p.id === myId);
      const isShown = world?.phase.kind === "night" && me !== undefined;
      top.hidden = !isShown;
      guide.hidden = !isShown;
      if (world?.phase.kind !== "night" || me === undefined) return;
      top.textContent = [
        `夜明けまで ${clock(world.phase.ticksLeft)}`,
        `全員 ${String(totalBanked(world))} / ${String(world.config.night.target)}`,
        ...(me.id === world.commanderId
          ? [`${playerName(myId)}(司令): 取り分 ${String(earnedBy(world, me))}`]
          : [
              `${playerName(myId)}: 持っている ${String(me.carried)}`,
              `持ち帰った ${String(me.banked)}`,
            ]),
      ].join("   ");
      guide.textContent = guideText(world, myId);
      guide.hidden = guide.textContent === "";
    },
  };
}

export function buildResult(box: HTMLElement, world: World): void {
  const isWon = world.phase.kind === "won";
  element("h1", "", box, isWon ? "夜を越えた!" : "目標に届かなかった…");
  const earnings = world.players.map((player) => earnedBy(world, player));
  const total = String(totalBanked(world));
  element(
    "p",
    "",
    box,
    `全員で ${total} / 目標 ${String(world.config.night.target)}`,
  );
  const ranking = world.players
    .map(({ id }, index) => ({ id, earned: earnings[index] ?? 0 }))
    .sort((a, b) => b.earned - a.earned);
  ranking.forEach(({ id, earned }, index) => {
    const crown = index === 0 && earned > 0 ? " ← 一番の稼ぎ" : "";
    const role = id === world.commanderId ? "(司令の取り分)" : "";
    const line = `${playerName(id)}${role} ${String(earned)}${crown}`;
    element("p", "", box, line);
  });
}
