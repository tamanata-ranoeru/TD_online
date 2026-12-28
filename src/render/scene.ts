import { Container, Graphics, type Application } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import {
  flightProgress,
  type Body,
  type GameEvent,
  type Player,
  type Point,
  type World,
} from "../sim";
import { createCamera } from "./camera";
import {
  DUST,
  ENEMY,
  FLAME,
  FLAME_CORE,
  FLOOR,
  HURT,
  TOWER,
  WALL,
  colorOf,
} from "./colors";
import { createEffects } from "./effects";
import { drawPlayer } from "./player";
import { uprightBox } from "./shapes";

/** 爆発で画面が揺れる大きさ。倒した数で大きくなり、続けて起きても max を超えない */
const SHAKE = {
  base: 1.2,
  perKill: 0.35,
  perRam: 0.8,
  max: 5,
  decayPerSecond: 16,
};
/** 爆発で倒した数を出すのは、これ以上のとき */
const KILLS_TO_SHOW = 4;
/** 転がった跡を残す間隔(秒) */
const TRAIL_GAP = 0.025;
/** ブレーキの土ぼこりを出す、いちばん遅い速さ(1 tick あたり) */
const DUST_MIN_SPEED = 0.12;

export type Scene = {
  reset(): void;
  addEvents(events: readonly GameEvent[], world: World): void;
  /**
   * alpha は次の tick までの進み具合(0〜1)、elapsed は前の描画からの秒数。
   * followId の人が上を向くように画面を回す。null なら全体を映して動かさない
   */
  draw(
    world: World | null,
    alpha: number,
    elapsed: number,
    followId: number | null,
  ): void;
};

const placeOf = (body: Body, alpha: number): Point => ({
  x: body.prevX + (body.x - body.prevX) * alpha,
  y: body.prevY + (body.y - body.prevY) * alpha,
});

const angleOf = (player: Player, alpha: number): number =>
  player.prevAngle + (player.angle - player.prevAngle) * alpha;

/** 自分の爆発か誘爆の、前兆の進み具合(0〜1)。前兆の間でなければ null */
function windupOf(world: World, player: Player, alpha: number): number | null {
  // 固まっている間は、当たったことだけを見せる
  if (player.hitstop > 0) return null;
  const { windupTicks } = world.config.explosion;
  if (player.windup > 0) {
    return Math.min(1, 1 - (player.windup - alpha) / windupTicks);
  }
  return player.mode === "lit" ? flightProgress(world, player) : null;
}

/** ヒットストップの進み具合(0〜1)。固まっていなければ null */
function hitstopOf(world: World, player: Player, alpha: number): number | null {
  if (player.hitstop === 0) return null;
  const { downTicks, blastTicks } = world.config.hitstop;
  const total = player.mode === "down" ? downTicks : blastTicks;
  return Math.min(1, 1 - (player.hitstop - alpha) / total);
}

export function createScene(app: Application): Scene {
  const root = new Container();
  const g = new Graphics();
  const popups = new Container();
  root.addChild(g, popups);
  app.stage.addChild(root);

  const effects = createEffects(popups);
  const camera = createCamera();
  let shake = 0;
  let time = 0;
  let trailWait = 0;

  /** 広がりながら消える輪。from が to より大きければ、縮む */
  const addRing = (
    { x, y }: Point,
    color: number,
    from: number,
    to: number,
    life: number,
  ): void => {
    effects.add(life, (target, t) => {
      target
        .circle(x, y, from + (to - from) * t)
        .stroke({ color, width: 2, alpha: 1 - t });
    });
  };

  const addExplosion = (at: Point, kills: number, radius: number): void => {
    const { x, y } = at;
    // 多く倒すほど派手にする
    const strength = Math.min(1, 0.45 + kills * 0.08);
    shake = Math.min(SHAKE.max, shake + SHAKE.base + SHAKE.perKill * kills);
    effects.add(0.28, (target, t) => {
      const out = 1 - (1 - t) ** 3;
      target
        .circle(x, y, radius * (0.5 + 0.5 * out))
        .fill({ color: FLAME, alpha: 0.6 * strength * (1 - t) })
        .stroke({ color: FLAME_CORE, width: 4 * (1 - t), alpha: 1 - t });
      if (t < 0.25) {
        target.circle(x, y, radius * 0.7).fill({ color: 0xffffff, alpha: 0.8 });
      }
    });
    effects.addBurst(x, y, FLAME, 8 + kills, radius * (1 + strength * 0.5));
    if (kills >= KILLS_TO_SHOW) {
      const size = Math.min(24, 9 + kills);
      effects.addPopup(`${String(kills)}匹!`, x, y, 0xffffff, size);
    }
  };

  const addEvent = (event: GameEvent, world: World): void => {
    const { x, y } = event;
    switch (event.kind) {
      case "exploded":
        addExplosion(event, event.kills, event.radius);
        return;
      case "ready": {
        // 体の動きに付いていくよう、位置は毎回読む
        const player = world.players[event.playerId];
        if (player === undefined) return;
        effects.add(0.18, (target, t) => {
          target
            .circle(player.x, player.y, 18 - 9 * t)
            .stroke({ color: FLAME_CORE, width: 2, alpha: 0.3 + 0.7 * t });
        });
        return;
      }
      case "fizzled":
        effects.addBurst(x, y, 0x8a8f9c, 4, 10);
        return;
      case "bounced":
        effects.addBurst(x, y, 0xffffff, 4, 10);
        return;
      case "rammed":
        shake = Math.min(SHAKE.max, shake + SHAKE.perRam);
        addRing(event, colorOf(event.playerId), 3, 14, 0.15);
        return;
      case "clashed":
        addRing(event, 0xffffff, 4, 18, 0.2);
        return;
      case "enemyDown":
        effects.addBurst(x, y, ENEMY, 6, 24);
        return;
      case "playerDown":
        effects.addBurst(x, y, colorOf(event.playerId), 18, 36);
        effects.addPopup("ぎゃっ", x, y, colorOf(event.playerId), 10);
        return;
      case "towerDown":
        shake = SHAKE.max;
        effects.addBurst(x, y, TOWER, 40, 90);
        addRing(event, HURT, 14, 90, 0.6);
        return;
      case "lit":
        addRing(event, colorOf(event.byId), 20, 6, 0.2);
        return;
      case "revived":
        addRing(event, colorOf(event.playerId), 10, 52, 0.45);
        return;
    }
  };

  /** ブレーキで滑っている間、足元から進む向きへ土ぼこりを出す */
  const addDust = (player: Player): void => {
    const { x, y, mode, radius, isHolding } = player;
    if (!isHolding || (mode !== "walking" && mode !== "rolling")) return;
    const isRolling = mode === "rolling";
    const vx = isRolling ? player.vx : player.walkVx;
    const vy = isRolling ? player.vy : player.walkVy;
    const speed = Math.hypot(vx, vy);
    if (speed < DUST_MIN_SPEED) return;
    const spread = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.6;
    const far = 5 + Math.min(1, speed) * 6;
    effects.add(0.3, (target, t) => {
      const out = radius + far * t;
      target
        .circle(
          x + Math.cos(spread) * out,
          y + Math.sin(spread) * out,
          1.5 + 1.5 * t,
        )
        .fill({ color: DUST, alpha: 0.7 * (1 - t) });
    });
  };

  const addTrails = (world: World, elapsed: number): void => {
    trailWait -= elapsed;
    if (trailWait > 0) return;
    trailWait = TRAIL_GAP;
    for (const player of world.players) {
      const { x, y, id, mode, radius, hitstop } = player;
      addDust(player);
      if (hitstop > 0 || (mode !== "rolling" && mode !== "lit")) continue;
      effects.add(0.22, (target, t) => {
        target
          .circle(x, y, radius * (1 - t))
          .fill({ color: colorOf(id), alpha: 0.35 * (1 - t) });
      });
    }
  };

  const drawArena = (world: World): void => {
    const { wall, pillars } = world.config.arena;
    g.rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).fill(WALL);
    g.rect(wall, wall, SCREEN_WIDTH - wall * 2, SCREEN_HEIGHT - wall * 2).fill(
      FLOOR,
    );
    for (const { x, y, radius } of pillars) {
      g.circle(x, y, radius).fill(WALL).stroke({ color: 0x6b7a99, width: 1.5 });
    }
    const { nextWave } = world;
    if (nextWave.tick - world.tick > world.config.wave.warningTicks) return;
    const beat = 0.5 + 0.5 * Math.sin(time * 14);
    g.circle(nextWave.x, nextWave.y, 16 + beat * 6).fill({
      color: 0xff4040,
      alpha: 0.35 + beat * 0.35,
    });
  };

  /** 削られている間は、赤く点滅して震える。残りは上の棒で見せる */
  const drawTower = (world: World, tilt: number): void => {
    const { hp, isAttacked } = world.tower;
    if (hp === 0) return;
    const { x, y, radius, maxHp } = world.config.tower;
    const isHurt = isAttacked && world.outcome === "playing";
    const beat = isHurt ? Math.sin(time * 30) : 0;
    const at = { x: x + beat, y };
    g.circle(at.x, at.y, radius)
      .fill(beat > 0 ? HURT : TOWER)
      .stroke({ color: 0x6b5f4a, width: 2 });
    uprightBox(g, at, -5, -5, 10, 10, tilt).fill(0x6b5f4a);
    const width = 32;
    uprightBox(g, at, -width / 2, -radius - 9, width, 4, tilt).fill(0x101010);
    uprightBox(
      g,
      at,
      -width / 2,
      -radius - 9,
      (width * hp) / maxHp,
      4,
      tilt,
    ).fill(isHurt ? HURT : 0x6be36b);
  };

  const drawEnemies = (world: World, alpha: number, tilt: number): void => {
    for (const enemy of world.enemies) {
      const at = placeOf(enemy, alpha);
      const r = enemy.radius;
      uprightBox(g, at, -r, -r, r * 2, r * 2, tilt)
        .fill(ENEMY)
        .stroke({ color: 0x3b2458, width: 1 });
      uprightBox(g, at, -3, -2, 2, 2, tilt).fill(0x20122f);
      uprightBox(g, at, 1, -2, 2, 2, tilt).fill(0x20122f);
    }
  };

  const drawPlayers = (
    world: World,
    players: readonly Player[],
    alpha: number,
    tilt: number,
  ): void => {
    for (const player of players) {
      drawPlayer(g, player, placeOf(player, alpha), {
        angle: angleOf(player, alpha),
        time,
        windup: windupOf(world, player, alpha),
        hitstop: hitstopOf(world, player, alpha),
        explosion: world.config.explosion,
        tilt,
      });
    }
  };

  return {
    reset() {
      effects.reset();
      camera.reset();
      shake = 0;
    },
    addEvents(events, world) {
      for (const event of events) addEvent(event, world);
    },
    draw(world, alpha, elapsed, followId) {
      time += elapsed;
      g.clear();
      if (world === null) return;
      if (elapsed > 0 && world.outcome === "playing") addTrails(world, elapsed);

      const player = followId === null ? undefined : world.players[followId];
      const target =
        player === undefined
          ? null
          : {
              ...placeOf(player, alpha),
              angle: angleOf(player, alpha),
              isRolling: player.mode === "rolling" || player.mode === "lit",
              // 飛ばされた直後は固まっていて、飛ぶ向きの速さだけを持っている
              blownAngle:
                player.hitstop > 0 && player.mode !== "down"
                  ? Math.atan2(player.vy, player.vx)
                  : null,
            };
      const { x, y, rotation, anchor } = camera.update(target, elapsed);

      drawArena(world);
      drawTower(world, rotation);
      // 倒れた人を敵の下に、動いている人を上に描く。固まっている人は、爆風にも隠さない
      const isStopped = ({ hitstop }: Player): boolean => hitstop > 0;
      const moving = world.players.filter((each) => !isStopped(each));
      const down = moving.filter(({ mode }) => mode === "down");
      const up = moving.filter(({ mode }) => mode !== "down");
      drawPlayers(world, down, alpha, rotation);
      drawEnemies(world, alpha, rotation);
      drawPlayers(world, up, alpha, rotation);
      effects.draw(g, elapsed, rotation);
      drawPlayers(world, world.players.filter(isStopped), alpha, rotation);

      shake = Math.max(0, shake - SHAKE.decayPerSecond * elapsed);
      root.pivot.set(x, y);
      root.rotation = rotation;
      root.position.set(
        anchor.x + (Math.random() - 0.5) * shake * 2,
        anchor.y + (Math.random() - 0.5) * shake * 2,
      );
    },
  };
}
