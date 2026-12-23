import { describe, expect, it } from "vitest";
import { idle, playerOf, startCombat, testWorld } from "./test-helpers";
import type { Player, PlayerInput, World } from "./types";
import { step } from "./world";

/** 0 番だけ input で動かし、ほかは何もしない */
function stepWith(world: World, input: (player: Player) => PlayerInput): void {
  step(
    world,
    world.players.map((player) =>
      player.id === 0 ? input(player) : idle(player),
    ),
  );
}

const press = (player: Player): PlayerInput => ({
  ...idle(player),
  isAttackHeld: true,
  attackCount: player.lastAttackCount + 1,
});

const hold = (player: Player): PlayerInput => ({
  ...idle(player),
  isAttackHeld: true,
});

/** 0 番が右を向き、1 番がその先にいる戦闘 */
function duel(world: World, targetDx: number): void {
  startCombat(world, [
    { id: 0, dx: 0, dy: 0 },
    { id: 1, dx: targetDx, dy: 0 },
  ]);
  const attacker = playerOf(world, 0);
  attacker.facingX = 1;
  attacker.facingY = 0;
}

describe("攻撃の判定", () => {
  it("攻撃の判定は決まった時間だけ残り、後から入ってきた相手にも当たる", () => {
    const world = testWorld(2, (config) => {
      config.weapons.spear = {
        ...config.weapons.spear,
        reach: 20,
        activeTicks: 10,
        damage: 30,
      };
    });
    for (const player of world.players) player.weapon = "spear";
    duel(world, 60);
    stepWith(world, press);
    const target = playerOf(world, 1);
    expect(target.hp).toBe(100);
    target.x = target.prevX = playerOf(world, 0).x + 20;
    stepWith(world, idle);
    expect(target.hp).toBe(70);
  });

  it("判定が残る時間を過ぎたら、もう当たらない", () => {
    const world = testWorld(2, (config) => {
      config.weapons.spear = {
        ...config.weapons.spear,
        reach: 20,
        activeTicks: 3,
      };
    });
    for (const player of world.players) player.weapon = "spear";
    duel(world, 60);
    stepWith(world, press);
    for (let i = 0; i < 5; i++) stepWith(world, idle);
    const target = playerOf(world, 1);
    target.x = target.prevX = playerOf(world, 0).x + 20;
    stepWith(world, idle);
    expect(target.hp).toBe(100);
  });

  it("1 回の攻撃で同じ相手に当たる回数は、決めた数を超えない", () => {
    const world = testWorld(2, (config) => {
      config.weapons.spear = {
        ...config.weapons.spear,
        reach: 20,
        activeTicks: 10,
        damage: 10,
        hitsPerTarget: 1,
        knockback: 0,
      };
    });
    for (const player of world.players) player.weapon = "spear";
    duel(world, 15);
    stepWith(world, press);
    for (let i = 0; i < 5; i++) stepWith(world, idle);
    expect(playerOf(world, 1).hp).toBe(90);
  });

  it("押している間だけの武器は、決めた間隔で当たり続ける", () => {
    const world = testWorld(2, (config) => {
      config.weapons.flamethrower = {
        ...config.weapons.flamethrower,
        reach: 20,
        damage: 5,
        hitIntervalTicks: 2,
        knockback: 0,
      };
    });
    for (const player of world.players) player.weapon = "flamethrower";
    duel(world, 15);
    stepWith(world, press);
    for (let i = 0; i < 4; i++) stepWith(world, hold);
    // 押した tick、2 tick 後、4 tick 後の 3 回
    expect(playerOf(world, 1).hp).toBe(85);
    stepWith(world, idle);
    stepWith(world, idle);
    stepWith(world, idle);
    expect(playerOf(world, 1).hp).toBe(85);
  });

  it("当たると、攻撃の向きに押される", () => {
    const world = testWorld(2, (config) => {
      config.weapons.sword = {
        ...config.weapons.sword,
        reach: 20,
        knockback: 4,
      };
    });
    for (const player of world.players) player.weapon = "sword";
    duel(world, 15);
    stepWith(world, press);
    expect(playerOf(world, 1).vx).toBeGreaterThan(0);
  });

  it("向きが少しずれていても、近い相手へ自動で向きを直す", () => {
    const world = testWorld(2, (config) => {
      config.weapons.spear = {
        ...config.weapons.spear,
        reach: 20,
        halfAngle: 0.05,
      };
      config.aim = { halfAngle: 0.6, extraRange: 10 };
    });
    for (const player of world.players) player.weapon = "spear";
    startCombat(world, [
      { id: 0, dx: 0, dy: 0 },
      { id: 1, dx: 15, dy: 6 },
    ]);
    const attacker = playerOf(world, 0);
    attacker.facingX = 1;
    attacker.facingY = 0;
    stepWith(world, press);
    expect(playerOf(world, 1).hp).toBeLessThan(100);
  });

  it("逃げた人には攻撃が当たらない", () => {
    const world = testWorld(3);
    for (const player of world.players) player.weapon = "sword";
    startCombat(world, [
      { id: 0, dx: 0, dy: 0 },
      { id: 1, dx: 80, dy: 0 },
    ]);
    const bystander = playerOf(world, 2);
    bystander.x = bystander.prevX = playerOf(world, 0).x + 12;
    bystander.y = bystander.prevY = playerOf(world, 0).y;
    playerOf(world, 0).facingX = 1;
    playerOf(world, 0).facingY = 0;
    stepWith(world, press);
    expect(bystander.hp).toBe(100);
  });
});

describe("体当たり", () => {
  it("位置取りの間は、ボタンで体当たりになり、体力は減らずに押す", () => {
    const world = testWorld(2);
    const [a, b] = [playerOf(world, 0), playerOf(world, 1)];
    a.x = a.prevX = 100;
    a.y = a.prevY = 100;
    b.x = b.prevX = 112;
    b.y = b.prevY = 100;
    a.facingX = 1;
    a.facingY = 0;
    stepWith(world, press);
    expect(b.hp).toBe(world.config.player.maxHp);
    expect(b.vx).toBeGreaterThan(0);
  });

  it("体当たりは連発できない", () => {
    const world = testWorld(2, (config) => {
      config.push = { ...config.push, activeTicks: 1, cooldownTicks: 10 };
    });
    const a = playerOf(world, 0);
    stepWith(world, press);
    stepWith(world, idle);
    expect(a.attack).toBeNull();
    stepWith(world, press);
    expect(a.attack).toBeNull();
  });
});
