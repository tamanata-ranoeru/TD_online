import { Container, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import { canSee, type Point } from "../sim";
import {
  COLORS,
  bagRadius,
  bodyAt,
  dim,
  facingAngle,
  fakeMoneyTwitch,
  footsteps,
  moneyRadius,
  playerColor,
  type Frame,
} from "./common";
import { EFFECT_SECONDS, hop } from "./effects";

/** 目の高さ(ドット)。マーモットなので低い */
const EYE_HEIGHT = 11;
/** これより近いものは描かない(大きさが無限になるため) */
const NEAR = 4;
const HORIZON = SCREEN_HEIGHT * 0.45;
/** 地面の点の間隔 */
const SPECKLE_SPACING = 20;
/** 巣穴の明かりは、視界の外の遠くからでも見える */
const NEST_LIGHT_RANGE = 700;
const NEST_POSTS = 12;

/** 画面のどこに、何倍で見えるか */
type Projected = { x: number; groundY: number; scale: number; depth: number };

/** 疑似 3D の一人称。敵もお金も、いつもこちらを向く板で描く */
export function createFirstPersonView() {
  const layer = new Container();
  const g = new Graphics();
  layer.addChild(g);

  return {
    layer,
    draw(frame: Frame): void {
      const { world, viewer, alpha } = frame;
      const { vision, map, shell } = world.config;
      const me = bodyAt(viewer, alpha);
      const angle = facingAngle(viewer, alpha);
      const ahead = { x: Math.cos(angle), y: Math.sin(angle) };
      const focal = SCREEN_WIDTH / 2 / Math.tan(vision.halfAngle);

      const project = (at: Point): Projected | null => {
        const dx = at.x - me.x;
        const dy = at.y - me.y;
        const depth = dx * ahead.x + dy * ahead.y;
        if (depth < NEAR) return null;
        const side = dy * ahead.x - dx * ahead.y;
        const scale = focal / depth;
        return {
          x: SCREEN_WIDTH / 2 + side * scale,
          groundY: HORIZON + EYE_HEIGHT * scale,
          scale,
          depth,
        };
      };
      /** 遠いほど暗闇に溶ける */
      const light = (depth: number): number =>
        Math.max(0, 1 - (depth / vision.range) ** 2);

      g.clear()
        .rect(0, 0, SCREEN_WIDTH, HORIZON)
        .fill(COLORS.night)
        .rect(0, HORIZON, SCREEN_WIDTH, SCREEN_HEIGHT - HORIZON)
        .fill(COLORS.ground);

      // 地面の点。進んでいることがわかるように
      const from = (value: number): number =>
        Math.ceil((value - vision.range) / SPECKLE_SPACING) * SPECKLE_SPACING;
      for (let y = from(me.y); y < me.y + vision.range; y += SPECKLE_SPACING) {
        for (
          let x = from(me.x);
          x < me.x + vision.range;
          x += SPECKLE_SPACING
        ) {
          if (x < 0 || y < 0 || x > map.width || y > map.height) continue;
          const p = project({ x, y });
          if (p === null) continue;
          const size = Math.min(6, p.scale * 0.8);
          g.rect(p.x, p.groundY, size * 1.5, size * 0.5).fill({
            color: COLORS.seen,
            alpha: light(p.depth) * 0.7,
          });
        }
      }

      // 遠いものから順に描く
      const boards: { depth: number; draw: () => void }[] = [];
      const add = (
        at: Point,
        draw: (p: Projected, brightness: number) => void,
      ): void => {
        const p = project(at);
        if (p === null) return;
        const brightness = light(p.depth);
        boards.push({
          depth: p.depth,
          draw: () => {
            draw(p, brightness);
          },
        });
      };

      for (const rock of map.rocks) {
        add(rock, (p, b) => {
          if (b === 0) return;
          const r = rock.radius * p.scale;
          g.roundRect(p.x - r, p.groundY - r * 1.4, r * 2, r * 1.4, r * 0.4)
            .fill(dim(COLORS.rock, b))
            .stroke({ color: dim(COLORS.rockEdge, b), width: 1 });
        });
      }
      for (let i = 0; i < NEST_POSTS; i++) {
        const a = (i / NEST_POSTS) * Math.PI * 2;
        const { nest } = map;
        const post = {
          x: nest.x + Math.cos(a) * nest.radius,
          y: nest.y + Math.sin(a) * nest.radius,
        };
        add(post, (p) => {
          const b = Math.max(0.15, 1 - p.depth / NEST_LIGHT_RANGE);
          const h = Math.max(3, 14 * p.scale);
          const w = Math.max(1, 2 * p.scale);
          g.rect(p.x - w / 2, p.groundY - h, w, h)
            .fill({ color: COLORS.nest, alpha: b })
            .circle(p.x, p.groundY - h, Math.max(1, 2 * p.scale))
            .fill({ color: COLORS.nestLight, alpha: b });
        });
      }
      const addMoney = (at: Point, value: number, shift = 0): void => {
        add(at, (p, b) => {
          const r = moneyRadius(value) * p.scale;
          g.circle(p.x + shift * p.scale, p.groundY - r, r)
            .fill(dim(COLORS.money, 0.2 + b * 0.8))
            .circle(p.x + shift * p.scale, p.groundY - r, r * 0.6)
            .fill(dim(0xb8860b, 0.2 + b * 0.8));
        });
      };
      for (const money of world.money) {
        if (canSee(world, viewer, money)) addMoney(money, money.value);
      }
      for (const enemy of world.enemies) {
        const at = bodyAt(enemy, alpha);
        if (!canSee(world, viewer, at)) continue;
        if (enemy.kind === "fakeMoney") {
          addMoney(
            at,
            world.config.fakeMoney.value,
            fakeMoneyTwitch(frame, at) * 0.5,
          );
          continue;
        }
        add(at, (p, b) => {
          // 異様に背が高い。目だけは暗闇の中でも光る
          const w = 12 * p.scale;
          const h = 46 * p.scale;
          const eye = Math.max(1, 1.6 * p.scale);
          const top = p.groundY - h;
          g.rect(p.x - w / 2, top, w, h)
            .fill(dim(COLORS.collector, 0.4 + b * 0.6))
            .rect(p.x - w * 0.3, top + h * 0.08, eye, eye)
            .rect(p.x + w * 0.3 - eye, top + h * 0.08, eye, eye)
            .fill(COLORS.collectorEye);
        });
      }
      for (const other of world.players) {
        if (other.id === viewer.id || other.status.kind === "dead") continue;
        const at = bodyAt(other, alpha);
        if (!canSee(world, viewer, at)) continue;
        add(at, (p, b) => {
          const brightness = 0.2 + b * 0.8;
          const r = 5 * p.scale;
          const bag = bagRadius(other.carried) * p.scale;
          if (bag > 0) {
            g.circle(p.x + r, p.groundY - r - bag * 0.6, bag).fill(
              dim(0xc9a24a, brightness),
            );
          }
          g.ellipse(p.x, p.groundY - r * 1.2, r, r * 1.2).fill(
            dim(playerColor(other.id), brightness),
          );
        });
      }
      for (const s of world.shells) {
        add(s, (p) => {
          const w = shell.radius * p.scale;
          const progress = 1 - s.ticksLeft / shell.flightTicks;
          const flat = (EYE_HEIGHT / p.depth) * w;
          g.ellipse(p.x, p.groundY, w, flat)
            .fill({ color: COLORS.shell, alpha: 0.2 })
            .stroke({ color: COLORS.shell, width: 1 })
            .ellipse(p.x, p.groundY, w * progress, flat * progress)
            .fill({ color: COLORS.shell, alpha: 0.3 });
        });
      }
      for (const mark of world.marks) {
        add(mark, (p) => {
          g.rect(p.x - 1, 0, 2, p.groundY).fill({
            color: COLORS.mark,
            alpha: 0.6,
          });
        });
      }
      for (const effect of frame.effects) {
        const isExplosion = effect.kind === "explosion";
        if (!isExplosion && !canSee(world, viewer, effect)) continue;
        add(effect, (p) => {
          const fade = 1 - effect.age / EFFECT_SECONDS;
          const r = (isExplosion ? shell.radius : 5) * p.scale;
          const y =
            p.groundY - (isExplosion ? 0 : hop(effect.age) * 40 * p.scale);
          g.circle(p.x, y, r).fill({
            color: isExplosion ? 0xffb347 : playerColor(effect.playerId),
            alpha: fade * 0.8,
          });
        });
      }
      boards.sort((a, b) => b.depth - a.depth);
      for (const board of boards) board.draw();

      // 足音。前なら画面の上、横なら左右、後ろなら下の縁が揺らぐ
      for (const step of footsteps(frame)) {
        const turn = step.angle - angle;
        g.circle(
          SCREEN_WIDTH / 2 + (Math.sin(turn) * SCREEN_WIDTH) / 2,
          SCREEN_HEIGHT / 2 - (Math.cos(turn) * SCREEN_HEIGHT) / 2,
          50,
        ).fill({ color: 0xb08ad0, alpha: step.strength * 0.35 });
      }
    },
  };
}
