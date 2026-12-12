import { Container, Graphics, Text } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import type { GameEvent, World } from "../sim";

/** 連鎖の文字の色。数が大きいほど派手に */
const CHAIN_COLORS = [
  { count: 2, color: 0xffffff },
  { count: 4, color: 0xffd43b },
  { count: 7, color: 0xff922b },
  { count: 10, color: 0xff3b6b },
];
/** 連鎖の数が増えたときに、文字をふくらませる大きさ */
const CHAIN_POP = 1.8;
/** 連鎖が途切れてから文字が消えるまで(描画のフレーム数) */
const CHAIN_FADE_FRAMES = 40;

/** 画面の外を知らせる矢印を出す、画面の縁からの距離 */
const ARROW_INSET = 7;
/** 敵の群れの矢印は、方向をこの数に分けてまとめる */
const ENEMY_SECTORS = 16;

export type View = { x: number; y: number; width: number; height: number };

/** 画面に固定して描くもの: 連鎖の数、画面の外を知らせる矢印 */
export function createOverlay(textResolution: number) {
  const layer = new Container();
  const arrows = new Graphics();
  const chainText = new Text({
    text: "",
    style: {
      fontFamily: "monospace",
      fontSize: 22,
      fontWeight: "bold",
      fill: 0xffffff,
      stroke: { color: 0x1a1a24, width: 4 },
    },
    anchor: 0.5,
    resolution: textResolution,
  });
  chainText.position.set(SCREEN_WIDTH / 2, 48);
  chainText.alpha = 0;
  layer.addChild(arrows, chainText);

  let pop = 1;
  let fade = 0;

  const chainColor = (count: number): number => {
    let color = 0xffffff;
    for (const step of CHAIN_COLORS)
      if (count >= step.count) color = step.color;
    return color;
  };

  /** 画面の中心から (dx, dy) の向きへ伸ばした線が、画面の縁(内側)と交わる点 */
  const edgePoint = (dx: number, dy: number) => {
    const halfW = SCREEN_WIDTH / 2 - ARROW_INSET;
    const halfH = SCREEN_HEIGHT / 2 - ARROW_INSET;
    const t = Math.min(
      dx === 0 ? Infinity : halfW / Math.abs(dx),
      dy === 0 ? Infinity : halfH / Math.abs(dy),
    );
    return { x: SCREEN_WIDTH / 2 + dx * t, y: SCREEN_HEIGHT / 2 + dy * t };
  };

  const drawArrow = (
    dx: number,
    dy: number,
    size: number,
    color: number,
  ): void => {
    const length = Math.hypot(dx, dy);
    if (length === 0) return;
    const ux = dx / length;
    const uy = dy / length;
    const at = edgePoint(ux, uy);
    const back = { x: at.x - ux * size * 1.6, y: at.y - uy * size * 1.6 };
    arrows
      .poly([
        at.x,
        at.y,
        back.x - uy * size,
        back.y + ux * size,
        back.x + uy * size,
        back.y - ux * size,
      ])
      .fill({ color, alpha: 0.9 })
      .stroke({ color: 0x1a1a24, width: 1 });
  };

  const isOutside = (view: View, x: number, y: number): boolean =>
    x < view.x ||
    y < view.y ||
    x > view.x + view.width ||
    y > view.y + view.height;

  return {
    layer,

    add(events: readonly GameEvent[]): void {
      for (const event of events) {
        if (event.kind !== "chain") continue;
        chainText.text = `${String(event.count)} 連鎖!`;
        chainText.style.fill = chainColor(event.count);
        pop = CHAIN_POP + Math.min(1, event.count / 15);
        fade = CHAIN_FADE_FRAMES;
      }
    },

    draw(
      world: World,
      view: View,
      viewerId: number,
      playerColor: (id: number) => number,
    ): void {
      // 連鎖: 増えた瞬間にふくらみ、途切れたら消えていく
      pop += (1 - pop) * 0.25;
      chainText.scale.set(pop);
      if (world.chain.count === 0 && fade > 0) fade -= 1;
      chainText.alpha = Math.min(1, fade / (CHAIN_FADE_FRAMES / 2));

      arrows.clear();
      const centerX = view.x + view.width / 2;
      const centerY = view.y + view.height / 2;

      // 画面の外の敵の群れ。方向ごとにまとめ、近くて多いほど大きく
      const counts = new Array<number>(ENEMY_SECTORS).fill(0);
      const nearest = new Array<number>(ENEMY_SECTORS).fill(Infinity);
      for (const enemy of world.enemies) {
        if (!isOutside(view, enemy.x, enemy.y)) continue;
        const dx = enemy.x - centerX;
        const dy = enemy.y - centerY;
        const angle = Math.atan2(dy, dx);
        const sector =
          Math.round((angle / (Math.PI * 2)) * ENEMY_SECTORS + ENEMY_SECTORS) %
          ENEMY_SECTORS;
        counts[sector] = (counts[sector] ?? 0) + 1;
        nearest[sector] = Math.min(
          nearest[sector] ?? Infinity,
          Math.hypot(dx, dy),
        );
      }
      counts.forEach((count, sector) => {
        if (count === 0) return;
        const angle = (sector / ENEMY_SECTORS) * Math.PI * 2;
        const distance = nearest[sector] ?? Infinity;
        const closeness = Math.max(0, 1 - distance / 600);
        const size = 2 + Math.min(4, count / 5) + closeness * 2;
        drawArrow(Math.cos(angle), Math.sin(angle), size, 0xff4b4b);
      });

      // 画面の外の味方。予兆が出ていたら点滅
      for (const player of world.players) {
        if (player.id === viewerId || player.life.kind === "dead") continue;
        if (!isOutside(view, player.x, player.y)) continue;
        const isBlinking =
          player.life.kind === "telegraph" &&
          Math.floor(world.tick / 2) % 2 === 0;
        drawArrow(
          player.x - centerX,
          player.y - centerY,
          3,
          isBlinking ? 0xffffff : playerColor(player.id),
        );
      }

      // 画面の外の拠点
      if (isOutside(view, world.base.x, world.base.y)) {
        drawArrow(world.base.x - centerX, world.base.y - centerY, 4, 0xc8a070);
      }
    },
  };
}
