import { progress } from "./enemies";
import { lerp } from "./geometry";
import type { NextWave, World } from "./types";

/** 画面の端のどこかを、次に群れが現れる場所に選ぶ */
export function planWave(
  world: Pick<World, "config" | "rng">,
  tick: number,
): NextWave {
  const { width, height } = world.config.arena;
  const along = world.rng.next();
  switch (world.rng.nextInt(0, 4)) {
    case 0:
      return { tick, x: along * width, y: 0 };
    case 1:
      return { tick, x: along * width, y: height };
    case 2:
      return { tick, x: 0, y: along * height };
    default:
      return { tick, x: width, y: along * height };
  }
}

function waveSize(world: World): number {
  const { sizeStart, sizeEnd, sizePerPlayer, maxEnemies } = world.config.wave;
  const forTwo = lerp(sizeStart, sizeEnd, progress(world));
  const scale = 1 + (world.players.length - 2) * sizePerPlayer;
  const size = Math.round(forTwo * scale) + world.returningEnemies;
  return Math.min(size, maxEnemies - world.enemies.length);
}

/** 画面の外に、ひとかたまりで出す */
function spawnWave(world: World): void {
  const { width, height } = world.config.arena;
  const { radius } = world.config.enemy;
  const { x, y } = world.nextWave;
  const size = waveSize(world);
  const spread = Math.sqrt(Math.max(0, size)) * world.config.wave.spacing;
  const outX = x === 0 ? -1 : x === width ? 1 : 0;
  const outY = y === 0 ? -1 : y === height ? 1 : 0;
  for (let i = 0; i < size; i++) {
    const angle = world.rng.next() * Math.PI * 2;
    const far = Math.sqrt(world.rng.next()) * spread;
    const spawnX = x + outX * (spread + radius) + Math.cos(angle) * far;
    const spawnY = y + outY * (spread + radius) + Math.sin(angle) * far;
    world.enemies.push({
      kind: "enemy",
      id: world.nextId++,
      x: spawnX,
      y: spawnY,
      prevX: spawnX,
      prevY: spawnY,
      radius,
      flight: null,
      isDown: false,
      isFleeing: false,
    });
  }
  world.returningEnemies = 0;
}

export function updateWaves(world: World): void {
  if (world.tick < world.nextWave.tick) return;
  spawnWave(world);
  const { intervalStartTicks, intervalEndTicks } = world.config.wave;
  const interval = lerp(intervalStartTicks, intervalEndTicks, progress(world));
  world.nextWave = planWave(world, world.tick + Math.round(interval));
}
