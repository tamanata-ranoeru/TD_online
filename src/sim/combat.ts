import type { AttackSpec } from "../data";
import { angleBetween, directionTo, distance, isInSector } from "./geometry";
import type { Attack, Player, PlayerInput, World } from "./types";

/** この phase で、この人が動いたり攻撃したりできるか */
export function canAct(world: World, player: Player): boolean {
  switch (world.phase.kind) {
    case "positioning":
      return true;
    case "combat":
      return player.role === "fighter" && player.out === null;
    default:
      return false;
  }
}

/** 位置取りの間は体当たり、戦闘中は武器 */
export function specOf(
  world: World,
  player: Player,
  attack: Attack,
): AttackSpec {
  return attack.kind === "push"
    ? world.config.push
    : world.config.weapons[player.weapon];
}

/** 攻撃が当たりうる相手 */
export function opponentsOf(world: World, player: Player): Player[] {
  return world.players.filter(
    (other) => other.id !== player.id && canAct(world, other),
  );
}

/**
 * 攻撃の向き。向いている方向の近くに相手がいれば、そちらへ直す(自動補正)。
 * キーボードの 8 方向とスマホの 360° の差を吸収するため(docs/specs/rules.md の「操作」)
 */
function aimDirection(
  world: World,
  player: Player,
  spec: AttackSpec,
): { x: number; y: number } {
  const facing = { x: player.facingX, y: player.facingY };
  const { radius } = world.config.player;
  const range = spec.reach + radius * 2 + world.config.aim.extraRange;
  let best: Player | null = null;
  let bestDistance = Infinity;
  for (const other of opponentsOf(world, player)) {
    const far = distance(player, other);
    if (far > range || far >= bestDistance) continue;
    if (
      angleBetween(facing, directionTo(player, other)) >
      world.config.aim.halfAngle
    ) {
      continue;
    }
    best = other;
    bestDistance = far;
  }
  return best === null ? facing : directionTo(player, best);
}

/** 入力を見て、攻撃を始める・続ける・やめる */
export function updateAttack(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  const isNewPress = input.attackCount !== player.lastAttackCount;
  player.lastAttackCount = input.attackCount;
  if (player.cooldown > 0) player.cooldown--;

  const kind = world.phase.kind === "combat" ? "weapon" : "push";
  const current = player.attack;
  if (current !== null) {
    const spec = specOf(world, player, current);
    const isOver = spec.isHeld ? !input.isAttackHeld : --current.ticksLeft <= 0;
    if (isOver) {
      player.attack = null;
      player.cooldown = spec.cooldownTicks;
    } else if (spec.followsFacing) {
      current.dirX = player.facingX;
      current.dirY = player.facingY;
    }
    return;
  }

  if (player.cooldown > 0) return;
  const spec =
    kind === "push" ? world.config.push : world.config.weapons[player.weapon];
  const wantsAttack = isNewPress || (spec.isHeld && input.isAttackHeld);
  if (!wantsAttack) return;
  const dir = aimDirection(world, player, spec);
  player.facingX = dir.x;
  player.facingY = dir.y;
  player.attack = {
    kind,
    ticksLeft: spec.activeTicks,
    dirX: dir.x,
    dirY: dir.y,
    hits: new Map(),
  };
}

/** 出ている攻撃の判定を出す。当たったら体力を減らし、押す */
export function resolveHits(world: World): void {
  const { radius } = world.config.player;
  for (const attacker of world.players) {
    const attack = attacker.attack;
    if (attack === null || !canAct(world, attacker)) continue;
    const spec = specOf(world, attacker, attack);
    const direction = { x: attack.dirX, y: attack.dirY };
    for (const target of opponentsOf(world, attacker)) {
      const body = { x: target.x, y: target.y, radius };
      if (
        !isInSector(
          attacker,
          direction,
          spec.reach + radius,
          spec.halfAngle,
          body,
        )
      ) {
        continue;
      }
      const record = attack.hits.get(target.id);
      if (record !== undefined) {
        if (record.count >= spec.hitsPerTarget) continue;
        if (world.tick - record.lastTick < spec.hitIntervalTicks) continue;
      }
      attack.hits.set(target.id, {
        count: (record?.count ?? 0) + 1,
        lastTick: world.tick,
      });
      target.hp -= spec.damage;
      target.vx += direction.x * spec.knockback;
      target.vy += direction.y * spec.knockback;
      world.events.push({
        kind: "hit",
        attackerId: attacker.id,
        targetId: target.id,
        x: target.x,
        y: target.y,
      });
    }
  }
}
