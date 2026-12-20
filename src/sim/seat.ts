import { isTouching } from "./geometry";
import { findPlayer, isExposed, isInNest, killPlayer } from "./players";
import { repelEnemy } from "./enemies";
import type { PlayerCommand, World } from "./types";

/** 操作を受け付ける。ルールに合わなければ何もせず false を返す */
export function runCommand(
  world: World,
  playerId: number,
  command: PlayerCommand,
): boolean {
  const player = findPlayer(world, playerId);
  if (player === undefined || world.phase.kind !== "night") return false;
  const isSeated = player.status.kind === "seated";
  switch (command.kind) {
    case "sit": {
      const isTaken = world.players.some((p) => p.status.kind === "seated");
      if (isTaken || player.status.kind !== "outside") return false;
      if (!isInNest(world, player)) return false;
      player.status = { kind: "seated" };
      return true;
    }
    case "leave":
      if (!isSeated) return false;
      player.status = { kind: "outside" };
      return true;
    case "fire":
      if (!isSeated || world.shellCooldown > 0) return false;
      if (isInNest(world, command)) return false;
      world.shells.push({
        id: world.nextId++,
        x: command.x,
        y: command.y,
        shooterId: playerId,
        ticksLeft: world.config.shell.flightTicks,
      });
      world.shellCooldown = world.config.shell.cooldownTicks;
      return true;
    case "mark":
      if (!isSeated) return false;
      world.marks.push({
        id: world.nextId++,
        x: command.x,
        y: command.y,
        ticksLeft: world.config.mark.durationTicks,
      });
      return true;
  }
}

/** 砲撃と印の時間を進める。着弾したら、範囲の味方は死に、ヤバい敵は追い払われる */
export function updateSeat(world: World): void {
  world.shellCooldown = Math.max(0, world.shellCooldown - 1);
  for (const mark of world.marks) mark.ticksLeft -= 1;
  world.marks = world.marks.filter((mark) => mark.ticksLeft > 0);

  for (const shell of world.shells) shell.ticksLeft -= 1;
  const landed = world.shells.filter((shell) => shell.ticksLeft <= 0);
  world.shells = world.shells.filter((shell) => shell.ticksLeft > 0);
  const { radius } = world.config.shell;
  for (const shell of landed) {
    world.events.push({ kind: "exploded", x: shell.x, y: shell.y });
    for (const player of world.players) {
      if (!isExposed(world, player)) continue;
      if (isTouching(shell, radius, player, world.config.player.radius)) {
        const { shooterId } = shell;
        killPlayer(world, player, { kind: "shell", shooterId });
      }
    }
    for (const enemy of [...world.enemies]) {
      const enemyRadius = world.config[enemy.kind].radius;
      if (isTouching(shell, radius, enemy, enemyRadius)) {
        repelEnemy(world, enemy);
      }
    }
  }
}
