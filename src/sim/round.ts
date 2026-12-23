import { deal, weaponCandidates } from "./deck";
import { distance } from "./geometry";
import type { CircleSize, Player, World } from "./types";

export const circleRadius = (world: World, size: CircleSize): number =>
  world.config.arena.radius[size];

/** 円の中にいる人(体の中心が円の中) */
export function playersInside(world: World, radius: number): Player[] {
  const { center } = world.config.arena;
  return world.players.filter((player) => distance(player, center) <= radius);
}

/** 新しいラウンドを始める。武器を配り、始まりの位置に並べる */
export function startRound(world: World): void {
  world.round++;
  const { players, config } = world;
  const weapons = deal(world.deck, players.length, world.rng);
  const { center, startRadius } = config.arena;
  players.forEach((player, index) => {
    // 上から時計回りに等間隔で並べる
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / players.length;
    player.x = player.prevX = center.x + Math.cos(angle) * startRadius;
    player.y = player.prevY = center.y + Math.sin(angle) * startRadius;
    player.facingX = -Math.cos(angle);
    player.facingY = -Math.sin(angle);
    player.vx = player.vy = 0;
    player.weapon = weapons[index] ?? "shamoji";
    player.hp = config.player.maxHp;
    player.role = "undecided";
    player.out = null;
    player.attack = null;
    player.cooldown = 0;
  });
  world.phase = {
    kind: "positioning",
    ticksLeft: config.round.positioningTicks,
  };
  world.events.push({ kind: "roundStarted", round: world.round });
}

/** 時間切れ。選ばれうる円からランダムに 1 つ決め、中にいた人を戦う人にする */
export function chooseCircle(world: World): void {
  const { choices } = world.config.arena;
  const size = choices[world.rng.nextInt(0, choices.length)] ?? "large";
  const fighters = new Set(
    playersInside(world, circleRadius(world, size)).map((player) => player.id),
  );
  for (const player of world.players) {
    player.role = fighters.has(player.id) ? "fighter" : "bystander";
    player.attack = null;
    player.vx = player.vy = 0;
  }
  world.phase = {
    kind: "reveal",
    ticksLeft: world.config.round.revealTicks,
    size,
  };
  world.events.push({ kind: "circleChosen", size, fighterIds: [...fighters] });
}

const fightersOf = (world: World): Player[] =>
  world.players.filter((player) => player.role === "fighter");

/** 円の発表が終わった。2 人以上なら戦闘、1 人なら不戦勝、0 人なら勝者なし */
export function beginCombat(world: World, size: CircleSize): void {
  const fighters = fightersOf(world);
  if (fighters.length < 2) {
    finishRound(world, fighters[0]?.id ?? null);
    return;
  }
  world.phase = {
    kind: "combat",
    elapsed: 0,
    size,
    radius: circleRadius(world, size),
  };
}

/**
 * 戦う人を円の中に閉じ込める。戦闘中は円の縁にフェンスが立っていて、外へは出られない。
 * 体が丸ごとフェンスの内側に収まるようにし、外へ向かう勢いは消す
 */
export function keepFightersInside(world: World): void {
  const phase = world.phase;
  if (phase.kind !== "combat") return;
  const { center } = world.config.arena;
  const limit = Math.max(0, phase.radius - world.config.player.radius);
  for (const player of fightersOf(world)) {
    if (player.out !== null) continue;
    const far = distance(player, center);
    if (far <= limit || far === 0) continue;
    const nx = (player.x - center.x) / far;
    const ny = (player.y - center.y) / far;
    player.x = center.x + nx * limit;
    player.y = center.y + ny * limit;
    const outward = player.vx * nx + player.vy * ny;
    if (outward > 0) {
      player.vx -= outward * nx;
      player.vy -= outward * ny;
    }
  }
}

/** 戦闘中の円を縮め、負けた人を決め、決着したら結果へ進む */
export function updateCombat(world: World): void {
  const phase = world.phase;
  if (phase.kind !== "combat") return;
  const { round } = world.config;
  phase.elapsed++;
  if (phase.elapsed > round.shrinkStartTicks) {
    phase.radius = Math.max(round.minRadius, phase.radius - round.shrinkSpeed);
  }
  // 縮んだフェンスが、戦う人を内側へ押す
  keepFightersInside(world);
  for (const player of fightersOf(world)) {
    if (player.out !== null || player.hp > 0) continue;
    player.out = "attack";
    player.attack = null;
    world.events.push({
      kind: "eliminated",
      playerId: player.id,
      reason: "attack",
    });
  }
  const remaining = fightersOf(world).filter((player) => player.out === null);
  if (remaining.length <= 1) {
    finishRound(world, remaining[0]?.id ?? null);
    return;
  }
  if (phase.elapsed >= round.combatMaxTicks) {
    // 打ち切り。体力のいちばん多い人が勝つ。並んだら勝者なし
    const best = Math.max(...remaining.map((player) => player.hp));
    const leaders = remaining.filter((player) => player.hp === best);
    finishRound(world, leaders.length === 1 ? (leaders[0]?.id ?? null) : null);
  }
}

/** 得点を計算して、結果を見せる */
export function finishRound(world: World, winnerId: number | null): void {
  const { score } = world.config;
  const fighters = fightersOf(world);
  const deltas = world.players.map(() => 0);
  if (winnerId !== null) {
    deltas[winnerId] =
      score.winnerPoints[fighters.length] ?? fighters.length - 1;
  }
  for (const player of fighters) {
    if (player.id !== winnerId) deltas[player.id] = -score.loserPenalty;
  }
  for (const player of world.players) {
    player.score += deltas[player.id] ?? 0;
    player.attack = null;
  }
  world.phase = {
    kind: "result",
    ticksLeft: world.config.round.resultTicks,
    winnerId,
    deltas,
  };
}

/** 結果を見せ終わった。勝者がいれば武器を選ばせ、いなければ次へ */
export function afterResult(world: World, winnerId: number | null): void {
  if (winnerId === null) {
    advance(world);
    return;
  }
  world.phase = {
    kind: "choice",
    ticksLeft: world.config.round.choiceTicks,
    winnerId,
    candidates: weaponCandidates(world.config.deck.candidates, world.rng),
  };
}

/**
 * 勝者が追加する武器を選ぶ。勝者でない人や、選ぶ時間でないときは何もしない。
 * ほかの人には「1 つ追加された」とだけ知らせる
 */
export function chooseWeapon(
  world: World,
  playerId: number,
  index: number,
): void {
  const phase = world.phase;
  if (phase.kind !== "choice" || phase.winnerId !== playerId) return;
  const weapon = phase.candidates[index];
  if (weapon === undefined) return;
  world.deck.push(weapon);
  world.events.push({ kind: "weaponAdded" });
  advance(world);
}

/** 優勝が決まったら試合を終え、決まらなければ次のラウンドへ */
function advance(world: World): void {
  const { winScore, maxRounds } = world.config.score;
  const best = Math.max(...world.players.map((player) => player.score));
  if (best >= winScore || world.round >= maxRounds) {
    world.phase = {
      kind: "matchOver",
      championIds: world.players
        .filter((player) => player.score === best)
        .map((player) => player.id),
    };
    return;
  }
  startRound(world);
}
