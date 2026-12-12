import { circlesOverlap, enemiesInCircle } from "./collision";
import { damageEnemy, releaseFromHolder } from "./enemies";
import { isVulnerable, startTelegraph } from "./life";
import { bombBlast } from "./stats";
import type { Bomb, World } from "./types";

type Blast = { x: number; y: number; radius: number; damage: number };

/**
 * 爆発させる。敵にダメージ、巻き込んだ爆弾は誘爆、巻き込んだプレイヤーは自爆の予兆。
 * 拠点には当たらない(rules.md)。誘爆は順番待ちの列で処理して、再帰しない
 */
export function explode(world: World, first: Blast): void {
  const queue: Blast[] = [first];
  for (let blast = queue.shift(); blast; blast = queue.shift()) {
    const { x, y, radius, damage } = blast;
    world.events.push({ kind: "explosion", x, y, radius });

    for (const enemy of enemiesInCircle(world, x, y, radius)) {
      damageEnemy(world, enemy, damage);
    }

    for (const bomb of [...world.bombs]) {
      if (
        !circlesOverlap(x, y, radius, bomb.x, bomb.y, world.config.bomb.radius)
      )
        continue;
      queue.push(detonate(world, bomb));
    }

    const playerRadius = world.config.player.radius;
    for (const player of world.players) {
      if (player.carry.kind === "flying" || !isVulnerable(player)) continue;
      if (circlesOverlap(x, y, radius, player.x, player.y, playerRadius)) {
        startTelegraph(world, player);
      }
    }
  }
}

/** 爆弾を消して、その爆発を返す */
export function detonate(world: World, bomb: Bomb): Blast {
  removeBomb(world, bomb);
  return { x: bomb.x, y: bomb.y, ...bombBlast(world, bomb.ownerId) };
}

export function removeBomb(world: World, bomb: Bomb): void {
  const index = world.bombs.indexOf(bomb);
  if (index === -1) return;
  world.bombs.splice(index, 1);
  releaseFromHolder(world, { kind: "bomb", id: bomb.id });
}

/** 爆弾のカウントを進め、時間が来たものを爆発させる */
export function tickBombs(world: World): void {
  for (const bomb of [...world.bombs]) {
    if (bomb.fuseLeft === null || !world.bombs.includes(bomb)) continue;
    bomb.fuseLeft -= 1;
    if (bomb.fuseLeft <= 0) {
      explode(world, detonate(world, bomb));
    }
  }
}

/** 爆弾棚の空いた枠を補充する */
export function refillRack(world: World): void {
  for (const slot of world.rack) {
    if (slot.isFilled) continue;
    slot.refillLeft -= 1;
    if (slot.refillLeft <= 0) slot.isFilled = true;
  }
}
