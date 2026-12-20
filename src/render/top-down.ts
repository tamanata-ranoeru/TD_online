import { Container, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import { canSee, type Point, type World } from "../sim";
import {
  COLORS,
  bagRadius,
  bodyAt,
  facingAngle,
  fakeMoneyTwitch,
  fan,
  footsteps,
  moneyRadius,
  playerColor,
  type Frame,
} from "./common";
import { EFFECT_SECONDS, hop, type Effect } from "./effects";

/** 草の点の間隔。動いていることがわかるように */
const SPECKLE_SPACING = 22;
/** 画面の縁から矢印までの距離 */
const EDGE_INSET = 10;

/** 地形は変わらないので、世界ごとに 1 回だけ描く */
function drawGround(graphics: Graphics, world: World): void {
  const { width, height, rocks, nest } = world.config.map;
  graphics.clear().rect(0, 0, width, height).fill(COLORS.ground);
  for (let y = 0; y < height; y += SPECKLE_SPACING) {
    for (let x = 0; x < width; x += SPECKLE_SPACING) {
      const jitter = (x * 73 + y * 151) % 17;
      graphics.rect(x + jitter, y + ((jitter * 7) % 17), 2, 1);
    }
  }
  graphics.fill(COLORS.speckle);
  graphics
    .circle(nest.x, nest.y, nest.radius + 24)
    .fill({ color: COLORS.nestLight, alpha: 0.12 })
    .circle(nest.x, nest.y, nest.radius)
    .fill(COLORS.nest)
    .stroke({ color: COLORS.nestLight, width: 2 });
  for (const rock of rocks) {
    graphics
      .circle(rock.x, rock.y, rock.radius)
      .fill(COLORS.rock)
      .stroke({ color: COLORS.rockEdge, width: 1 });
  }
}

function drawMoney(g: Graphics, at: Point, value: number): void {
  const radius = moneyRadius(value);
  g.circle(at.x, at.y, radius + 2)
    .fill({ color: COLORS.money, alpha: 0.2 })
    .circle(at.x, at.y, radius)
    .fill(COLORS.money);
}

function drawEffect(g: Graphics, effect: Effect, shellRadius: number): void {
  const fade = 1 - effect.age / EFFECT_SECONDS;
  if (effect.kind === "explosion") {
    const grow = Math.min(1, effect.age * 8);
    g.circle(effect.x, effect.y, shellRadius * grow).fill({
      color: 0xffb347,
      alpha: fade * 0.8,
    });
    return;
  }
  // 体がポーンと飛び、小銭が噴き出す
  const height = hop(effect.age);
  for (let i = 0; i < effect.coins; i++) {
    const angle = i * 2.4;
    const far = effect.age * (20 + (i % 4) * 12);
    g.circle(
      effect.x + Math.cos(angle) * far,
      effect.y + Math.sin(angle) * far * 0.6 - height * (14 + (i % 3) * 8),
      1.5,
    ).fill({ color: COLORS.money, alpha: fade });
  }
  const spin = effect.age * 18;
  const y = effect.y - height * 40;
  g.circle(effect.x, y, 6)
    .fill({ color: playerColor(effect.playerId), alpha: fade })
    .circle(effect.x + Math.cos(spin) * 5, y + Math.sin(spin) * 5, 2)
    .fill({ color: 0xffffff, alpha: fade });
}

/** 見下ろし。進む方向だけが扇形に見える */
export function createTopDownView() {
  const layer = new Container();
  /** マップの座標で描くもの。カメラに合わせて動かす */
  const map = new Container();
  const ground = new Graphics();
  const things = new Graphics();
  /** 画面に固定して描くもの */
  const screen = new Graphics();
  map.addChild(ground, things);
  layer.addChild(map, screen);
  let drawnWorld: World | null = null;

  const drawThings = (frame: Frame, me: Point): void => {
    const { world, viewer, alpha } = frame;
    const { vision, player, shell, map: area } = world.config;
    const g = things.clear();
    const angle = facingAngle(viewer, alpha);
    const isAlive = viewer.status.kind === "outside";
    if (isAlive) {
      fan(g, me, vision.range, angle, vision.halfAngle).fill({
        color: COLORS.seen,
        alpha: 0.45,
      });
      g.circle(me.x, me.y, vision.nearRadius).fill({
        color: COLORS.seen,
        alpha: 0.45,
      });
    }
    // 岩は、光より手前に描き直す
    for (const rock of area.rocks) {
      g.circle(rock.x, rock.y, rock.radius)
        .fill(COLORS.rock)
        .stroke({ color: COLORS.rockEdge, width: 1 });
    }
    for (const money of world.money) {
      if (canSee(world, viewer, money)) drawMoney(g, money, money.value);
    }
    for (const enemy of world.enemies) {
      const at = bodyAt(enemy, alpha);
      if (!canSee(world, viewer, at)) continue;
      if (enemy.kind === "fakeMoney") {
        const x = at.x + fakeMoneyTwitch(frame, at);
        drawMoney(g, { x, y: at.y }, world.config.fakeMoney.value);
        continue;
      }
      // 縦に長く、目だけが光る
      const r = world.config.collector.radius;
      g.rect(at.x - r * 0.6, at.y - r * 3, r * 1.2, r * 3.6)
        .fill(COLORS.collector)
        .stroke({ color: 0x000000, width: 1 })
        .rect(at.x - 3, at.y - r * 2.6, 2, 2)
        .rect(at.x + 1, at.y - r * 2.6, 2, 2)
        .fill(COLORS.collectorEye);
    }
    for (const other of world.players) {
      if (other.status.kind === "dead") continue;
      const at = bodyAt(other, alpha);
      if (other.id !== viewer.id && !canSee(world, viewer, at)) continue;
      const facing = facingAngle(other, alpha);
      const back = { x: -Math.cos(facing), y: -Math.sin(facing) };
      const bag = bagRadius(other.carried);
      if (bag > 0) {
        const far = player.radius + bag * 0.5;
        g.circle(at.x + back.x * far, at.y + back.y * far, bag)
          .fill(0xc9a24a)
          .stroke({ color: 0x5a4316, width: 1 });
      }
      g.circle(at.x, at.y, player.radius)
        .fill(playerColor(other.id))
        .stroke({ color: 0x10141f, width: 1 })
        .circle(
          at.x - back.x * player.radius,
          at.y - back.y * player.radius,
          1.2,
        )
        .fill(0xffffff);
    }
    // 着弾の影は、見ていれば避けられるように、視界の外でも見える
    for (const s of world.shells) {
      const progress = 1 - s.ticksLeft / shell.flightTicks;
      g.circle(s.x, s.y, shell.radius)
        .fill({ color: COLORS.shell, alpha: 0.15 })
        .stroke({ color: COLORS.shell, width: 1 })
        .circle(s.x, s.y, shell.radius * progress)
        .fill({ color: COLORS.shell, alpha: 0.3 });
    }
    for (const mark of world.marks) {
      g.poly([
        mark.x,
        mark.y,
        mark.x - 5,
        mark.y - 10,
        mark.x + 5,
        mark.y - 10,
      ]).fill(COLORS.mark);
    }
    for (const effect of frame.effects) {
      if (canSee(world, viewer, effect) || effect.kind === "explosion") {
        drawEffect(g, effect, shell.radius);
      }
    }
  };

  /** 画面の外にある巣穴と印の向き、足音 */
  const drawEdges = (frame: Frame, camera: Point): void => {
    const g = screen.clear();
    const center = { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 };
    const arrowTo = (target: Point, color: number): void => {
      const dx = target.x - camera.x - center.x;
      const dy = target.y - camera.y - center.y;
      const t = Math.min(
        (center.x - EDGE_INSET) / Math.abs(dx),
        (center.y - EDGE_INSET) / Math.abs(dy),
      );
      if (t >= 1) return;
      const x = center.x + dx * t;
      const y = center.y + dy * t;
      const angle = Math.atan2(dy, dx);
      g.poly(
        [0, 2.5, -2.5].flatMap((turn) => [
          x + Math.cos(angle + turn) * 6,
          y + Math.sin(angle + turn) * 6,
        ]),
      ).fill(color);
    };
    arrowTo(frame.world.config.map.nest, COLORS.nestLight);
    for (const mark of frame.world.marks) arrowTo(mark, COLORS.mark);
    for (const { angle, strength } of footsteps(frame)) {
      const x = center.x + Math.cos(angle) * center.x;
      const y = center.y + Math.sin(angle) * center.y;
      g.circle(x, y, 50).fill({ color: 0xb08ad0, alpha: strength * 0.35 });
    }
  };

  return {
    layer,
    draw(frame: Frame): void {
      const { world, viewer, alpha } = frame;
      if (drawnWorld !== world) {
        drawGround(ground, world);
        drawnWorld = world;
      }
      const me = bodyAt(viewer, alpha);
      // 拡大後の 1 ピクセル単位に丸める。丸めないと、絵が揺れて見える
      const scale = Math.max(1, layer.parent?.scale.x ?? 1);
      const follow = (at: number, screenSize: number, mapSize: number) => {
        const edge = mapSize - screenSize;
        const start = Math.min(Math.max(at - screenSize / 2, 0), edge);
        return Math.round(start * scale) / scale;
      };
      const camera = {
        x: follow(me.x, SCREEN_WIDTH, world.config.map.width),
        y: follow(me.y, SCREEN_HEIGHT, world.config.map.height),
      };
      map.position.set(-camera.x, -camera.y);
      drawThings(frame, me);
      drawEdges(frame, camera);
    },
  };
}
