import { Container, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import {
  canSeeFromSeat,
  castRay,
  tileCenter,
  type Point,
  type World,
} from "../sim";
import {
  COLORS,
  bagRadius,
  bodyAt,
  moneyRadius,
  playerColor,
  type Frame,
} from "./common";
import { EFFECT_SECONDS } from "./effects";
import { createMonitor } from "./monitor";

const RADAR = {
  back: 0x0a2415,
  wall: 0x03100a,
  seen: 0x3ddc84,
  open: 0x4fb8d8,
  closed: 0xff9a3c,
  broken: 0x3a4a44,
};
/** 見えている範囲の形を作る、光の筋の間隔(ラジアン) */
const RAY_STEP = 0.07;

/** 画面の左に地図、右に監視カメラを置く */
const MAP_BOX = { x: 2, y: 62, width: 276, height: 154 };
const MONITOR_AT = { x: 282, y: 65 };

const mapScale = (world: World): number =>
  Math.min(MAP_BOX.width / world.map.width, MAP_BOX.height / world.map.height);

/** 基準の解像度での位置を、マップの位置に直す。マップの外なら null */
export function commanderPointAt(world: World, at: Point): Point | null {
  const scale = mapScale(world);
  const { width, height } = world.map;
  const x = (at.x - MAP_BOX.x) / scale;
  const y = (at.y - MAP_BOX.y) / scale;
  return x < 0 || y < 0 || x > width || y > height ? null : { x, y };
}

/** at から見える範囲の形。壁で切り取る */
function seenShape(
  world: World,
  at: Point,
  middle: number,
  halfAngle: number,
  range: number,
): Point[] {
  const shape: Point[] = [];
  const count = Math.ceil((halfAngle * 2) / RAY_STEP);
  for (let i = 0; i <= count; i++) {
    const angle = middle - halfAngle + (halfAngle * 2 * i) / count;
    const ray = { x: Math.cos(angle), y: Math.sin(angle) };
    const far = castRay(world.map, at, ray, range);
    shape.push({ x: at.x + ray.x * far, y: at.y + ray.y * far });
  }
  return shape;
}

/**
 * 司令席。古いレーダーのような緑の画面で、壁・扉・仲間はいつも見える。
 * お金と敵は、明かりの下と、仲間の周りと、仲間が見ている所だけ見える。ニセ金袋の正体もわかる
 */
export function createCommanderView() {
  const layer = new Container();
  const g = new Graphics();
  const monitor = createMonitor();
  monitor.layer.position.copyFrom(MONITOR_AT);
  layer.addChild(g, monitor.layer);

  return {
    layer,
    /** この扉の監視カメラをしばらく映す */
    watch: (tile: number): void => {
      monitor.watch(tile);
    },
    reset: (): void => {
      monitor.reset();
    },
    draw(frame: Frame): void {
      const { world, alpha, effects } = frame;
      const watched = monitor.draw(frame);
      const { map } = world;
      const { shell, vision } = world.config;
      const scale = mapScale(world);
      const { x: left, y: top } = MAP_BOX;
      const at = (p: Point): Point => ({
        x: left + p.x * scale,
        y: top + p.y * scale,
      });

      g.clear().rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).fill(RADAR.wall);
      g.rect(left, top, map.width * scale, map.height * scale).fill(RADAR.back);
      for (const lamp of map.lamps) {
        const lit = seenShape(world, lamp, 0, Math.PI, lamp.radius);
        g.poly(lit.map(at)).fill({ color: COLORS.light, alpha: 0.22 });
      }
      for (const player of world.players) {
        if (player.status.kind !== "outside") continue;
        const eye = bodyAt(player, alpha);
        const near = at(eye);
        g.circle(near.x, near.y, vision.seatRadius * scale);
        g.fill({ color: RADAR.seen, alpha: 0.13 });
        const facing = Math.atan2(player.facingY, player.facingX);
        const { halfAngle, range } = vision;
        const seen = seenShape(world, eye, facing, halfAngle, range);
        g.poly([eye, ...seen].map(at)).fill({ color: RADAR.seen, alpha: 0.22 });
      }
      const size = map.tileSize * scale;
      map.walls.forEach((isWall, tile) => {
        if (!isWall) return;
        const p = at(tileCenter(map, tile));
        g.rect(p.x - size / 2, p.y - size / 2, size, size).fill(RADAR.wall);
      });
      // 仲間の周りの円が、地図の外へはみ出した分を隠す
      const bottom = top + map.height * scale;
      const rightEdge = left + map.width * scale;
      g.rect(0, 0, SCREEN_WIDTH, top)
        .rect(0, bottom, SCREEN_WIDTH, SCREEN_HEIGHT - bottom)
        .rect(0, 0, left, SCREEN_HEIGHT)
        .rect(rightEdge, 0, SCREEN_WIDTH - rightEdge, SCREEN_HEIGHT)
        .fill(RADAR.wall);
      for (const door of world.doors) {
        const p = at(door);
        // 通路をふさぐ向きの棒。閉まっているときは太い
        const thick = door.state.kind === "closed" ? size * 0.7 : size * 0.25;
        const [w, h] = door.isEastWest ? [thick, size] : [size, thick];
        const isHit = door.state.kind === "closed" && door.state.isHit;
        const color =
          door.state.kind === "broken"
            ? RADAR.broken
            : door.state.kind === "open"
              ? RADAR.open
              : isHit && world.tick % 4 < 2
                ? 0xffffff
                : RADAR.closed;
        g.rect(p.x - w / 2, p.y - h / 2, w, h).fill(color);
        if (door.tile === watched?.tile) {
          g.rect(p.x - size / 2 - 1, p.y - size / 2 - 1, size + 2, size + 2);
          g.stroke({ color: 0xffffff, width: 1 });
        }
      }
      const nest = at(map.nest);
      g.circle(nest.x, nest.y, map.nest.radius * scale)
        .fill({ color: RADAR.seen, alpha: 0.25 })
        .stroke({ color: RADAR.seen, width: 1 });
      for (const money of world.money) {
        if (!canSeeFromSeat(world, money)) continue;
        const p = at(money);
        g.circle(p.x, p.y, moneyRadius(money.value) * 0.55).fill(COLORS.money);
      }
      for (const enemy of world.enemies) {
        const body = bodyAt(enemy, alpha);
        if (!canSeeFromSeat(world, body)) continue;
        const p = at(body);
        if (enemy.kind === "collector") {
          g.rect(p.x - 2, p.y - 8, 4, 10)
            .fill(0xff5cf4)
            .stroke({ color: 0xffffff, width: 0.5 });
        } else {
          // 口を開けた金袋。正体がわかるように
          g.circle(p.x, p.y, 3)
            .fill(COLORS.money)
            .poly([p.x - 3, p.y, p.x + 3, p.y - 2, p.x + 3, p.y + 2])
            .fill(0xff5cf4);
        }
      }
      for (const player of world.players) {
        if (player.status.kind !== "outside") continue;
        const p = at(bodyAt(player, alpha));
        const bag = bagRadius(player.carried) * 0.5;
        if (bag > 0) g.circle(p.x + 3, p.y - 1, bag).fill(0xc9a24a);
        g.circle(p.x, p.y, 2.5)
          .fill(playerColor(player.id))
          .poly([
            p.x + player.headingX * 6,
            p.y + player.headingY * 6,
            p.x - player.headingY * 2,
            p.y + player.headingX * 2,
            p.x + player.headingY * 2,
            p.y - player.headingX * 2,
          ])
          .fill(playerColor(player.id));
      }
      for (const s of world.shells) {
        const p = at(s);
        g.circle(p.x, p.y, shell.radius * scale)
          .fill({ color: COLORS.shell, alpha: 0.3 })
          .stroke({ color: COLORS.shell, width: 1 });
      }
      for (const mark of world.marks) {
        const p = at(mark);
        g.poly([p.x, p.y, p.x - 3, p.y - 6, p.x + 3, p.y - 6]).fill(
          COLORS.mark,
        );
      }
      for (const effect of effects) {
        const p = at(effect);
        const fade = 1 - effect.age / EFFECT_SECONDS;
        const isExplosion = effect.kind === "explosion";
        g.circle(p.x, p.y, isExplosion ? shell.radius * scale : 5).fill({
          color: isExplosion ? COLORS.explosion : playerColor(effect.playerId),
          alpha: fade,
        });
      }
    },
  };
}
