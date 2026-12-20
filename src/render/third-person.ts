import { Container, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import {
  canSee,
  distance,
  isInNest,
  type Player,
  type Point,
  type World,
} from "../sim";
import {
  HORIZON,
  createCamera,
  flatness,
  wallSpan,
  type Projected,
} from "./camera";
import {
  COLORS,
  bagRadius,
  bodyAt,
  dim,
  fakeMoneyTwitch,
  mix,
  moneyRadius,
  playerColor,
  type Frame,
} from "./common";
import { EFFECT_SECONDS, hop, type Effect } from "./effects";

/** 壁を描く縦の帯の幅 */
const COLUMN_WIDTH = 3;
/** 地面の点の間隔。進んでいることがわかるように */
const SPECKLE_SPACING = 17;
const NEST_POSTS = 14;
/** 真っ暗な所でも、壁の形だけはかすかにわかる明るさ */
const DARKEST = 0.07;

/** 巣穴の方向の目印の濃さ。迷わない程度に、うっすら */
const HOME_ALPHA = 0.1;

/** 明かりに照らされている強さ(0〜1)。見た目だけなので、壁で遮られるかは見ない */
function lampLight(world: World, at: Point): number {
  let light = 0;
  for (const lamp of world.map.lamps) {
    light = Math.max(light, 1 - distance(lamp, at) / (lamp.radius * 1.25));
  }
  return light;
}

/** 三人称。マーモットの後ろから見る疑似 3D。遠いものから順に板を描く */
export function createThirdPersonView() {
  const layer = new Container();
  const g = new Graphics();
  layer.addChild(g);

  return {
    layer,
    draw(frame: Frame): void {
      const { world, viewer, alpha } = frame;
      const { vision, shell } = world.config;
      const me = bodyAt(viewer, alpha);
      const camera = createCamera(me, frame.yaw);

      /** 自分の近くほど明るく、遠いほど暗闇に溶ける */
      const ownLight = (at: Point): number =>
        Math.max(0, 1 - (distance(me, at) / (vision.range * 1.1)) ** 1.5);
      const lightAt = (at: Point): number =>
        Math.max(ownLight(at), lampLight(world, at));

      const boards: { depth: number; draw: () => void }[] = [];
      const add = (
        at: Point,
        draw: (p: Projected, light: number) => void,
      ): void => {
        const p = camera.project(at);
        if (p === null) return;
        const light = lightAt(at);
        boards.push({
          depth: p.depth,
          draw: () => {
            draw(p, light);
          },
        });
      };

      g.clear()
        .rect(0, HORIZON, SCREEN_WIDTH, SCREEN_HEIGHT - HORIZON)
        .fill(COLORS.ground);
      for (const lamp of world.map.lamps) {
        const p = camera.project(lamp);
        if (p === null) continue;
        for (const part of [1, 0.6]) {
          const width = lamp.radius * part * p.scale;
          g.ellipse(p.x, p.groundY, width, width * flatness(p.depth));
          g.fill({ color: COLORS.light, alpha: 0.1 });
        }
      }
      // 空は床の明かりの後に塗る。近くの明かりは、平たい円が地平線の上まではみ出すため
      g.rect(0, 0, SCREEN_WIDTH, HORIZON).fill(COLORS.night);
      const from = (value: number): number =>
        Math.ceil((value - vision.range) / SPECKLE_SPACING) * SPECKLE_SPACING;
      for (let y = from(me.y); y < me.y + vision.range; y += SPECKLE_SPACING) {
        for (
          let x = from(me.x);
          x < me.x + vision.range;
          x += SPECKLE_SPACING
        ) {
          const light = ownLight({ x, y });
          if (light < 0.1) continue;
          const p = camera.project({ x, y });
          if (p === null || p.x < 0 || p.x > SCREEN_WIDTH) continue;
          g.rect(p.x, p.groundY, p.scale * 1.2, Math.max(1, p.scale * 0.35));
          g.fill({ color: COLORS.speckle, alpha: light * 0.5 });
        }
      }

      for (let x = 0; x < SCREEN_WIDTH; x += COLUMN_WIDTH) {
        const wall = camera.wallAt(world, x + COLUMN_WIDTH / 2);
        boards.push({
          depth: wall.depth,
          draw: () => {
            const { top, bottom } = wallSpan(wall.depth);
            const shade = wall.isSideFace ? 1 : 0.72;
            const lamp = lampLight(world, wall.at);
            const color = mix(COLORS.wall, COLORS.light, lamp * 0.6);
            const light = Math.max(DARKEST, lightAt(wall.at) * shade * 0.6);
            g.rect(x, top, COLUMN_WIDTH, bottom - top).fill(dim(color, light));
          },
        });
      }

      const { nest } = world.map;
      for (let i = 0; i < NEST_POSTS; i++) {
        const angle = (i / NEST_POSTS) * Math.PI * 2;
        const post = {
          x: nest.x + Math.cos(angle) * nest.radius,
          y: nest.y + Math.sin(angle) * nest.radius,
        };
        add(post, (p) => {
          const height = 7 * p.scale;
          const width = Math.max(1, 1.4 * p.scale);
          g.rect(p.x - width / 2, p.groundY - height, width, height)
            .fill(COLORS.nest)
            .circle(p.x, p.groundY - height, width)
            .fill(COLORS.light);
        });
      }
      for (const lamp of world.map.lamps.slice(1)) {
        add(lamp, (p) => {
          const height = 32 * p.scale;
          g.rect(p.x - p.scale * 0.6, p.groundY - height, p.scale * 1.2, height)
            .fill(dim(0x6b5a40, 0.8))
            .circle(p.x, p.groundY - height, 5 * p.scale)
            .fill({ color: COLORS.light, alpha: 0.25 })
            .circle(p.x, p.groundY - height, 2.4 * p.scale)
            .fill(0xfff0cf);
        });
      }

      const addMoney = (at: Point, value: number, shift = 0): void => {
        add(at, (p, light) => {
          const radius = moneyRadius(value) * p.scale;
          const x = p.x + shift * p.scale;
          g.circle(x, p.groundY - radius, radius)
            .fill(dim(COLORS.money, 0.35 + light * 0.65))
            .circle(x, p.groundY - radius, radius * 0.6)
            .fill(dim(COLORS.moneyCore, 0.35 + light * 0.65));
        });
      };
      for (const money of world.money) {
        if (canSee(world, viewer, money)) addMoney(money, money.value);
      }
      for (const enemy of world.enemies) {
        const at = bodyAt(enemy, alpha);
        if (!canSee(world, viewer, at)) continue;
        if (enemy.kind === "fakeMoney") {
          const { value } = world.config.fakeMoney;
          addMoney(at, value, fakeMoneyTwitch(frame, at));
          continue;
        }
        add(at, (p, light) => {
          // 異様に背が高い。目だけは暗闇の中でも光る
          const width = 12 * p.scale;
          const top = p.groundY - 42 * p.scale;
          const eye = Math.max(1, 1.8 * p.scale);
          g.rect(p.x - width / 2, top, width, p.groundY - top)
            .fill(dim(COLORS.collector, 0.35 + light * 0.65))
            .rect(p.x - width * 0.3, top + width * 0.3, eye, eye)
            .rect(p.x + width * 0.3 - eye, top + width * 0.3, eye, eye)
            .fill(COLORS.collectorEye);
        });
      }

      /** 体・背中の袋・目を、それぞれの場所に置く。向きによって袋か顔が手前に来る */
      const addMarmot = (player: Player): void => {
        const at = bodyAt(player, alpha);
        let heading = { x: player.headingX, y: player.headingY };
        if (player.id === viewer.id) {
          // tick ごとに変わる向きで描くとがたつくので、自分の体は滑らかに回るカメラに合わせる
          const { ahead } = camera;
          const isBehind = heading.x * ahead.x + heading.y * ahead.y < 0;
          const sign = isBehind ? -1 : 1;
          heading = { x: ahead.x * sign, y: ahead.y * sign };
        }
        const front = (far: number): Point => ({
          x: at.x + heading.x * far,
          y: at.y + heading.y * far,
        });
        const color = playerColor(player.id);
        add(at, (p, light) => {
          const r = 5 * p.scale;
          const body = dim(color, 0.35 + light * 0.65);
          g.circle(p.x - r * 0.6, p.groundY - r * 2.5, r * 0.3)
            .circle(p.x + r * 0.6, p.groundY - r * 2.5, r * 0.3)
            .ellipse(p.x, p.groundY - r * 1.3, r, r * 1.35)
            .fill(body);
        });
        add(front(4.5), (p) => {
          const r = 5 * p.scale;
          g.circle(p.x - r * 0.35, p.groundY - r * 1.9, r * 0.16)
            .circle(p.x + r * 0.35, p.groundY - r * 1.9, r * 0.16)
            .fill(0x10141f)
            .ellipse(p.x, p.groundY - r * 1.5, r * 0.3, r * 0.2)
            .fill(0xf3e3c8);
        });
        const bag = bagRadius(player.carried);
        if (bag === 0) return;
        add(front(-4 - bag * 0.5), (p, light) => {
          const r = bag * p.scale;
          g.circle(p.x, p.groundY - 5 * p.scale - r * 0.5, r)
            .fill(dim(COLORS.bag, 0.35 + light * 0.65))
            .stroke({ color: 0x5a4316, width: 1 });
        });
      };
      for (const player of world.players) {
        if (player.status.kind === "dead") continue;
        const isMe = player.id === viewer.id;
        if (isMe || canSee(world, viewer, bodyAt(player, alpha))) {
          addMarmot(player);
        }
      }

      for (const s of world.shells) {
        add(s, (p) => {
          const width = shell.radius * p.scale;
          const height = width * flatness(p.depth);
          const progress = 1 - s.ticksLeft / shell.flightTicks;
          g.ellipse(p.x, p.groundY, width, height)
            .fill({ color: COLORS.shell, alpha: 0.2 })
            .stroke({ color: COLORS.shell, width: 1 })
            .ellipse(p.x, p.groundY, width * progress, height * progress)
            .fill({ color: COLORS.shell, alpha: 0.3 });
        });
      }
      for (const effect of frame.effects) {
        if (!canSee(world, viewer, effect)) continue;
        add(effect, (p) => {
          drawEffect(g, effect, p, shell.radius);
        });
      }

      boards.sort((a, b) => b.depth - a.depth);
      for (const board of boards) board.draw();

      // 巣穴の方向だけを、壁越しにうっすら見せる。道と遠さは教えない
      if (!isInNest(world, viewer)) {
        const { x, side } = camera.bearing(world.map.nest);
        if (side === 0) {
          for (const width of [22, 12, 4]) {
            g.rect(x - width / 2, 0, width, HORIZON);
            g.fill({ color: COLORS.light, alpha: HOME_ALPHA });
          }
        } else {
          const tip = x - side * 5;
          const back = tip - side * 8;
          g.poly([tip, HORIZON, back, HORIZON - 8, back, HORIZON + 8]);
          g.fill({ color: COLORS.light, alpha: HOME_ALPHA * 4 });
        }
      }

      // 司令の印は、壁越しでも見える光の柱
      for (const mark of world.marks) {
        const p = camera.project(mark);
        if (p === null) continue;
        g.rect(p.x - 1, 0, 2, p.groundY);
        g.fill({ color: COLORS.mark, alpha: 0.5 });
      }
    },
  };
}

function drawEffect(
  g: Graphics,
  effect: Effect,
  p: Projected,
  shellRadius: number,
): void {
  const alpha = 1 - effect.age / EFFECT_SECONDS;
  if (effect.kind === "explosion") {
    const radius = shellRadius * Math.min(1, effect.age * 8) * p.scale;
    g.circle(p.x, p.groundY, radius);
    g.fill({ color: COLORS.explosion, alpha: alpha * 0.8 });
    return;
  }
  // 体がポーンと飛び、小銭が噴き出す
  const height = hop(effect.age);
  for (let i = 0; i < effect.coins; i++) {
    const side = Math.cos(i * 2.4) * effect.age * (20 + (i % 4) * 12);
    const up = height * (14 + (i % 3) * 8);
    g.circle(p.x + side * p.scale, p.groundY - up * p.scale, 1.5 * p.scale);
    g.fill({ color: COLORS.money, alpha });
  }
  const y = p.groundY - (5 + height * 34) * p.scale;
  const spin = effect.age * 18;
  g.circle(p.x, y, 6 * p.scale)
    .fill({ color: playerColor(effect.playerId), alpha })
    .circle(
      p.x + Math.cos(spin) * 4 * p.scale,
      y + Math.sin(spin) * 4 * p.scale,
      1.5 * p.scale,
    )
    .fill({ color: 0xffffff, alpha });
}
