import { Container, Graphics, Text, type Application } from "pixi.js";
import { circleRadius, type GameEvent, type Player, type World } from "../sim";

/** プレイヤーの色。ui の呼び名(赤・青・黄・緑)とそろえる */
const PLAYER_COLORS = [0xe0503c, 0x3c78e0, 0xe0c83c, 0x3cb45a];
const OUT_COLOR = 0x5a5a64;
const RING_COLOR = 0xc8d2e6;
const CHOSEN_COLOR = 0xf07850;
const WEAPON_COLOR = 0xffb43c;
const FENCE_COLOR = 0xb4a078;
const FENCE_TOP_COLOR = 0xe6d2a0;
/** フェンスの高さ(画面上で上へずらす量)と、杭の数 */
const FENCE_HEIGHT = 6;
const FENCE_POSTS = 48;
/** 発表の時間のうち、フェンスがせり上がるのにかける割合 */
const FENCE_RISE_PART = 0.6;
/** 当たったときの光が消えるまで */
const SPARK_SECONDS = 0.25;

export type Scene = {
  /** alpha: 前の tick と今の tick の間のどこを描くか(0〜1) */
  draw(world: World, myId: number, alpha: number, elapsedSeconds: number): void;
  addEvents(events: readonly GameEvent[]): void;
  reset(): void;
};

const colorOf = (id: number): number =>
  PLAYER_COLORS[id % PLAYER_COLORS.length] ?? 0xffffff;

/** 自分の武器は、公開されるまで「?」にする(docs/ARCHITECTURE.md の render) */
const isRevealed = (world: World): boolean =>
  world.phase.kind !== "positioning";

/** 見下ろしの 2D で描く。試作なので四角と丸だけ(docs/specs/mvp.md) */
export function createScene(app: Application): Scene {
  const graphics = new Graphics();
  const labels = new Container();
  app.stage.addChild(graphics, labels);
  const texts: Text[] = [];
  let sparks: { x: number; y: number; age: number }[] = [];

  const textFor = (index: number): Text => {
    const existing = texts[index];
    if (existing !== undefined) return existing;
    const text = new Text({
      text: "",
      style: { fontFamily: "monospace", fontSize: 8, fill: 0xffffff },
    });
    text.anchor.set(0.5, 1);
    labels.addChild(text);
    texts[index] = text;
    return text;
  };

  /**
   * 円の縁のフェンス。height は 0〜1 で、せり上がる途中を表す。
   * 見下ろしなので、上の縁を画面の上へずらして高さに見せる
   */
  const drawFence = (
    cx: number,
    cy: number,
    r: number,
    height: number,
  ): void => {
    const lift = FENCE_HEIGHT * height;
    graphics.circle(cx, cy, r).stroke({ width: 1, color: FENCE_COLOR });
    if (lift <= 0) return;
    for (let i = 0; i < FENCE_POSTS; i++) {
      const angle = (i * Math.PI * 2) / FENCE_POSTS;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      graphics
        .moveTo(x, y)
        .lineTo(x, y - lift)
        .stroke({ width: 1, color: FENCE_COLOR });
    }
    graphics
      .circle(cx, cy - lift, r)
      .stroke({ width: 1, color: FENCE_TOP_COLOR });
  };

  const drawCircles = (world: World): void => {
    const { center, radius, choices } = world.config.arena;
    const phase = world.phase;
    if (phase.kind === "positioning") {
      for (const size of choices) {
        const r = radius[size];
        graphics.circle(center.x, center.y, r).stroke({
          width: 1,
          color: RING_COLOR,
          alpha: 0.5,
        });
      }
      return;
    }
    if (phase.kind === "matchOver") return;
    const size =
      phase.kind === "reveal" || phase.kind === "combat" ? phase.size : null;
    const r =
      phase.kind === "combat"
        ? phase.radius
        : size === null
          ? null
          : circleRadius(world, size);
    if (r === null) return;
    graphics
      .circle(center.x, center.y, r)
      .fill({ color: CHOSEN_COLOR, alpha: 0.15 })
      .stroke({ width: 1, color: CHOSEN_COLOR, alpha: 0.9 });
    // 戦闘になるとき(戦う人が 2 人以上)だけ、円の縁にフェンスが立つ
    const fighterCount = world.players.filter(
      (player) => player.role === "fighter",
    ).length;
    if (fighterCount < 2) return;
    const risen =
      phase.kind === "reveal"
        ? Math.min(
            1,
            (1 - phase.ticksLeft / world.config.round.revealTicks) /
              FENCE_RISE_PART,
          )
        : 1;
    drawFence(center.x, center.y, r, risen);
  };

  const drawAttack = (
    world: World,
    player: Player,
    x: number,
    y: number,
  ): void => {
    const attack = player.attack;
    if (attack === null) return;
    const spec = world.config.weapons[player.weapon];
    const reach = spec.reach + world.config.player.radius;
    const angle = Math.atan2(attack.dirY, attack.dirX);
    graphics
      .moveTo(x, y)
      .arc(x, y, reach, angle - spec.halfAngle, angle + spec.halfAngle)
      .lineTo(x, y)
      .fill({
        color: WEAPON_COLOR,
        alpha: 0.35,
      });
  };

  const drawPlayer = (
    world: World,
    player: Player,
    myId: number,
    alpha: number,
  ): void => {
    const { radius, maxHp } = world.config.player;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    const isOut = player.out !== null;
    const isWatching =
      world.phase.kind === "combat" && player.role === "bystander";
    drawAttack(world, player, x, y);
    graphics.circle(x, y, radius).fill({
      color: isOut ? OUT_COLOR : colorOf(player.id),
      alpha: isWatching ? 0.5 : 1,
    });
    if (player.id === myId) {
      graphics.circle(x, y, radius + 2).stroke({ width: 1, color: 0xffffff });
    }
    // 向き
    graphics
      .moveTo(x, y)
      .lineTo(
        x + player.facingX * (radius + 3),
        y + player.facingY * (radius + 3),
      )
      .stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
    // 戦う人の体力
    const showsHp =
      player.role === "fighter" &&
      (world.phase.kind === "combat" || world.phase.kind === "result");
    if (showsHp) {
      const width = radius * 2 + 4;
      const left = x - width / 2;
      const top = y + radius + 3;
      graphics.rect(left, top, width, 2).fill({ color: 0x000000, alpha: 0.6 });
      graphics
        .rect(left, top, (width * Math.max(0, player.hp)) / maxHp, 2)
        .fill({ color: 0x78dc78 });
    }
    const label = textFor(player.id);
    const isHidden = player.id === myId && !isRevealed(world);
    label.text = isHidden ? "?" : world.config.weapons[player.weapon].label;
    label.position.set(x, y - radius - 2);
    label.alpha = isOut || isWatching ? 0.5 : 1;
  };

  return {
    draw(world, myId, alpha, elapsedSeconds) {
      graphics.clear();
      // 文字は拡大した画面の解像度で作る。基準の解像度のまま拡大するとにじむため
      const scale = app.stage.scale.x;
      for (const text of texts) {
        if (text.resolution !== scale) text.resolution = scale;
      }
      drawCircles(world);
      for (const player of world.players)
        drawPlayer(world, player, myId, alpha);
      for (let i = world.players.length; i < texts.length; i++) {
        const text = texts[i];
        if (text !== undefined) text.text = "";
      }
      sparks = sparks.filter((spark) => {
        spark.age += elapsedSeconds;
        if (spark.age >= SPARK_SECONDS) return false;
        const t = spark.age / SPARK_SECONDS;
        graphics
          .circle(spark.x, spark.y, 4 + t * 8)
          .stroke({ width: 2, color: 0xffffff, alpha: 1 - t });
        return true;
      });
    },
    addEvents(events) {
      for (const event of events) {
        if (event.kind === "hit")
          sparks.push({ x: event.x, y: event.y, age: 0 });
      }
    },
    reset() {
      sparks = [];
    },
  };
}
