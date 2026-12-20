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

const RADAR = { back: 0x0a2415, wall: 0x03100a, seen: 0x3ddc84 };
/** 見えている範囲の形を作る、光の筋の間隔(ラジアン) */
const RAY_STEP = 0.07;

const mapScale = (world: World): number =>
  Math.min(SCREEN_WIDTH / world.map.width, SCREEN_HEIGHT / world.map.height);

/** 基準の解像度での位置を、マップの位置に直す。マップの外なら null */
export function commanderPointAt(world: World, at: Point): Point | null {
  const scale = mapScale(world);
  const { width, height } = world.map;
  const x = (at.x - (SCREEN_WIDTH - width * scale) / 2) / scale;
  const y = (at.y - (SCREEN_HEIGHT - height * scale) / 2) / scale;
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
 * 司令席。古いレーダーのような緑の画面で、壁と仲間はいつも見える。
 * お金と敵は、明かりの下と、外の仲間が見ている所だけ見える。ニセ金袋の正体もわかる
 */
export function createCommanderView() {
  const layer = new Container();
  const g = new Graphics();
  layer.addChild(g);

  return {
    layer,
    draw({ world, alpha, effects }: Frame): void {
      const { map } = world;
      const { shell, vision } = world.config;
      const scale = mapScale(world);
      const left = (SCREEN_WIDTH - map.width * scale) / 2;
      const top = (SCREEN_HEIGHT - map.height * scale) / 2;
      const at = (p: Point): Point => ({
        x: left + p.x * scale,
        y: top + p.y * scale,
      });

      g.clear().rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).fill(RADAR.back);
      for (const lamp of map.lamps) {
        const lit = seenShape(world, lamp, 0, Math.PI, lamp.radius);
        g.poly(lit.map(at)).fill({ color: COLORS.light, alpha: 0.22 });
      }
      for (const player of world.players) {
        if (player.status.kind !== "outside") continue;
        const eye = bodyAt(player, alpha);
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
