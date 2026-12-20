import { Container, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import type { Point, World } from "../sim";
import {
  COLORS,
  bagRadius,
  bodyAt,
  moneyRadius,
  playerColor,
  type Frame,
} from "./common";
import { EFFECT_SECONDS } from "./effects";

const RADAR = { back: 0x04140b, line: 0x0f3d22, bright: 0x3ddc84 };
const GRID = 6;

const mapScale = (world: World): number =>
  Math.min(
    SCREEN_WIDTH / world.config.map.width,
    SCREEN_HEIGHT / world.config.map.height,
  );

/** 基準の解像度での位置を、マップの位置に直す。マップの外なら null */
export function commanderPointAt(world: World, at: Point): Point | null {
  const scale = mapScale(world);
  const { width, height } = world.config.map;
  const x = (at.x - (SCREEN_WIDTH - width * scale) / 2) / scale;
  const y = (at.y - (SCREEN_HEIGHT - height * scale) / 2) / scale;
  return x < 0 || y < 0 || x > width || y > height ? null : { x, y };
}

/** 司令席。古いレーダーのような緑の画面で、マップ全体と敵の正体が見える */
export function createCommanderView() {
  const layer = new Container();
  const g = new Graphics();
  layer.addChild(g);

  return {
    layer,
    draw({ world, alpha, effects }: Frame): void {
      const { map, shell } = world.config;
      const scale = mapScale(world);
      const left = (SCREEN_WIDTH - map.width * scale) / 2;
      const top = (SCREEN_HEIGHT - map.height * scale) / 2;
      const at = (p: Point): Point => ({
        x: left + p.x * scale,
        y: top + p.y * scale,
      });

      g.clear().rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).fill(RADAR.back);
      for (let i = 1; i < GRID; i++) {
        g.rect((SCREEN_WIDTH * i) / GRID, 0, 1, SCREEN_HEIGHT)
          .rect(0, (SCREEN_HEIGHT * i) / GRID, SCREEN_WIDTH, 1)
          .fill(RADAR.line);
      }
      for (const rock of map.rocks) {
        const p = at(rock);
        g.circle(p.x, p.y, rock.radius * scale).fill(RADAR.line);
      }
      const nest = at(map.nest);
      g.circle(nest.x, nest.y, map.nest.radius * scale)
        .fill({ color: RADAR.bright, alpha: 0.25 })
        .stroke({ color: RADAR.bright, width: 1 });
      for (const money of world.money) {
        const p = at(money);
        g.circle(p.x, p.y, moneyRadius(money.value) * 0.55).fill(COLORS.money);
      }
      for (const enemy of world.enemies) {
        const p = at(bodyAt(enemy, alpha));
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
            p.x + player.facingX * 6,
            p.y + player.facingY * 6,
            p.x - player.facingY * 2,
            p.y + player.facingX * 2,
            p.x + player.facingY * 2,
            p.y - player.facingX * 2,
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
          color: isExplosion ? 0xffb347 : playerColor(effect.playerId),
          alpha: fade,
        });
      }
    },
  };
}
