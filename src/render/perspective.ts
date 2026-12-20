import type { Graphics } from "pixi.js";
import {
  distance,
  type Door,
  type Player,
  type Point,
  type World,
} from "../sim";
import { WALL_HEIGHT, type Camera, type Projected } from "./camera";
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

/** 扉の枠の太さと、上の横木の幅 */
const DOOR_FRAME = 4;

export type View = {
  camera: Camera;
  /** 見ている所。近くほど明るく描く */
  from: Point;
  range: number;
  canSee(at: Point): boolean;
};

/** 明かりに照らされている強さ(0〜1)。見た目だけなので、壁で遮られるかは見ない */
function lampLight(world: World, at: Point): number {
  let light = 0;
  for (const lamp of world.map.lamps) {
    light = Math.max(light, 1 - distance(lamp, at) / (lamp.radius * 1.25));
  }
  return light;
}

/** 疑似 3D の景色。遠いものから順に板を描く。三人称の画面と監視カメラで使う */
export function drawPerspective(g: Graphics, frame: Frame, view: View): void {
  const { world, viewer, alpha } = frame;
  const { shell } = world.config;
  const { camera, range, from: me } = view;
  const { screen, flatness } = camera;
  /** 自分の近くほど明るく、遠いほど暗闇に溶ける */
  const ownLight = (at: Point): number =>
    Math.max(0, 1 - (distance(me, at) / (range * 1.1)) ** 1.5);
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

  /** 開いている扉の枠。破られたら、上の横木がなくなる */
  const addDoorFrame = (door: Door): void => {
    const half = world.map.tileSize / 2 - DOOR_FRAME / 2;
    const across = door.isEastWest ? { x: 0, y: half } : { x: half, y: 0 };
    const ends = [1, -1].map((side) =>
      camera.project({
        x: door.x + across.x * side,
        y: door.y + across.y * side,
      }),
    );
    const [a, b] = ends;
    if (a == null || b == null) return;
    const color = dim(COLORS.door, Math.max(0.25, lightAt(door)));
    boards.push({
      depth: (a.depth + b.depth) / 2,
      draw: () => {
        for (const p of [a, b]) {
          const width = DOOR_FRAME * p.scale;
          const height = WALL_HEIGHT * p.scale;
          g.rect(p.x - width / 2, p.groundY - height, width, height);
          g.fill(color);
        }
        if (door.state.kind === "broken") return;
        const up = (p: Projected, height: number): number[] => [
          p.x,
          p.groundY - height * p.scale,
        ];
        const low = WALL_HEIGHT - DOOR_FRAME * 2;
        g.poly([
          ...up(a, WALL_HEIGHT),
          ...up(b, WALL_HEIGHT),
          ...up(b, low),
          ...up(a, low),
        ]).fill(color);
      },
    });
  };

  g.clear()
    .rect(0, screen.horizon, screen.width, screen.height - screen.horizon)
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
  g.rect(0, 0, screen.width, screen.horizon).fill(COLORS.night);
  const from = (value: number): number =>
    Math.ceil((value - range) / SPECKLE_SPACING) * SPECKLE_SPACING;
  for (let y = from(me.y); y < me.y + range; y += SPECKLE_SPACING) {
    for (let x = from(me.x); x < me.x + range; x += SPECKLE_SPACING) {
      const light = ownLight({ x, y });
      if (light < 0.1) continue;
      const p = camera.project({ x, y });
      if (p === null || p.x < 0 || p.x > screen.width) continue;
      g.rect(p.x, p.groundY, p.scale * 1.2, Math.max(1, p.scale * 0.35));
      g.fill({ color: COLORS.speckle, alpha: light * 0.5 });
    }
  }

  for (let x = 0; x < screen.width; x += COLUMN_WIDTH) {
    const wall = camera.wallAt(world, x + COLUMN_WIDTH / 2);
    boards.push({
      depth: wall.depth,
      draw: () => {
        const { top, bottom } = camera.wallSpan(wall.depth);
        const shade = wall.isSideFace ? 1 : 0.72;
        const lamp = lampLight(world, wall.at);
        // 扉は板を並べた赤さび色。壁と見分けられるように
        const along = wall.isSideFace ? wall.at.y : wall.at.x;
        const isPlank = Math.floor(along / 8) % 2 === 0;
        const door = isPlank ? COLORS.door : COLORS.doorSeam;
        const base = wall.isDoor ? door : COLORS.wall;
        const color = mix(base, COLORS.light, lamp * 0.6);
        const light = Math.max(DARKEST, lightAt(wall.at) * shade * 0.6);
        g.rect(x, top, COLUMN_WIDTH, bottom - top).fill(dim(color, light));
      },
    });
  }

  for (const door of world.doors) {
    if (door.state.kind !== "closed") addDoorFrame(door);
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
    if (view.canSee(money)) addMoney(money, money.value);
  }
  for (const enemy of world.enemies) {
    const at = bodyAt(enemy, alpha);
    if (!view.canSee(at)) continue;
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
    if (player.status.kind !== "outside") continue;
    const isMe = player.id === viewer.id;
    if (isMe || view.canSee(bodyAt(player, alpha))) {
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
    if (!view.canSee(effect)) continue;
    add(effect, (p) => {
      drawEffect(g, effect, p, shell.radius);
    });
  }

  boards.sort((a, b) => b.depth - a.depth);
  for (const board of boards) board.draw();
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
