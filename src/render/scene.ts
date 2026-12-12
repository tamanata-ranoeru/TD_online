import {
  Container,
  Graphics,
  Sprite,
  Text,
  type Application,
  type Texture,
} from "pixi.js";
import {
  bombBlast,
  flightPosition,
  rackSlotPosition,
  throwPreview,
  type Body,
  type GameEvent,
  type Player,
  type World,
} from "../sim";
import { TICK_RATE } from "../data";
import { createEffects } from "./effects";
import type { Textures } from "./sprites";

/** プレイヤーごとの色(自分がわかるように) */
const PLAYER_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];

/** 予兆の間に、体がふくらむ大きさ */
const TELEGRAPH_GROW = 0.5;

/** 投げる先の点線の点の数 */
const PREVIEW_DOTS = 9;
/** 置いてある爆弾の爆発の範囲を出し始める、残りの秒数 */
const BLAST_WARNING_SECONDS = 1.2;

const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

/** 補間した位置。y は高さのぶん上に描く */
function screenPosition(body: Body, alpha: number) {
  const x = lerp(body.prevX, body.x, alpha);
  const y = lerp(body.prevY, body.y, alpha);
  const z = lerp(body.prevZ, body.z, alpha);
  return { x, y, z };
}

/** id ごとに Sprite を使い回す。消えた id の Sprite は外す */
function createPool<T extends Container>(
  layer: Container,
  create: () => T,
): { get(id: number): T; sweep(): void } {
  const items = new Map<number, T>();
  const seen = new Set<number>();
  return {
    get(id) {
      seen.add(id);
      let item = items.get(id);
      if (item === undefined) {
        item = create();
        items.set(id, item);
        layer.addChild(item);
      }
      return item;
    },
    sweep() {
      for (const [id, item] of items) {
        if (seen.has(id)) continue;
        item.destroy();
        items.delete(id);
      }
      seen.clear();
    },
  };
}

function centered(texture: Texture): Sprite {
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5);
  return sprite;
}

export type Scene = {
  /** viewerId は、この画面で操作している人。投げる先の印はその人の分だけ出す */
  draw(world: World, alpha: number, viewerId: number): void;
  addEvents(events: readonly GameEvent[]): void;
};

/** sim の世界を読んで描く。世界は書き換えない */
export function createScene(app: Application, textures: Textures): Scene {
  const root = new Container();
  app.stage.addChild(root);

  const ground = new Graphics();
  root.addChild(ground);
  const shadows = new Container();
  const statics = new Container();
  const coins = new Container();
  /** 地面に描く印(投げる先・爆発の範囲) */
  const marks = new Graphics();
  const actors = new Container();
  actors.sortableChildren = true;
  const labels = new Container();
  /** 宙に描く印(投げる先の点線)。キャラクターより手前 */
  const arcs = new Graphics();
  root.addChild(shadows, statics, coins, marks, actors, labels, arcs);
  const effects = createEffects();
  root.addChild(effects.layer);

  const baseSprite = centered(textures.base);
  const baseBar = new Graphics();
  statics.addChild(baseSprite, baseBar);
  const rackSprites: { frame: Sprite; bomb: Sprite }[] = [];

  const shadowPool = createPool(shadows, () => centered(textures.shadow));
  const coinPool = createPool(coins, () => centered(textures.coin));
  const enemyPool = createPool(actors, () => centered(textures.smallEnemy));
  const bombPool = createPool(actors, () => centered(textures.bomb));
  const fusePool = createPool(
    labels,
    () =>
      new Text({
        text: "",
        style: { fontFamily: "monospace", fontSize: 8, fill: 0xffffff },
        anchor: 0.5,
      }),
  );
  const playerPool = createPool(actors, () => {
    const body = centered(textures.player);
    const aim = new Graphics().circle(0, 0, 1).fill(0xffffff);
    aim.label = "aim";
    const container = new Container();
    container.addChild(body, aim);
    return container;
  });

  const drawShadow = (key: number, x: number, y: number, z: number): void => {
    if (z <= 0.5) return;
    const shadow = shadowPool.get(key);
    shadow.position.set(x, y + 3);
  };

  const drawPlayer = (world: World, player: Player, alpha: number): void => {
    if (player.life.kind === "dead") return;
    const { x, y, z } = screenPosition(player, alpha);
    const container = playerPool.get(player.id);
    container.position.set(x, y - z - 2);
    container.zIndex = y;
    const [body, aim] = container.children;
    if (body instanceof Sprite) {
      body.tint = PLAYER_COLORS[player.id % PLAYER_COLORS.length] ?? 0xffffff;
      body.scale.set(1);
      body.alpha = 1;
      if (player.life.kind === "telegraph") {
        const total = world.config.player.telegraphTicks;
        const progress = 1 - player.life.ticksLeft / total;
        body.scale.set(1 + TELEGRAPH_GROW * progress);
        if (Math.floor(world.tick / 2) % 2 === 0) body.tint = 0xffffff;
      } else if (
        player.invincibleLeft > 0 &&
        Math.floor(world.tick / 2) % 2 === 0
      ) {
        body.alpha = 0.4;
      }
    }
    aim?.position.set(player.facingX * 9, player.facingY * 9 + 2);
  };

  /** 持っている物を今投げたら、どこに落ちてどこまで巻き込むか */
  const drawThrowPreview = (
    world: World,
    player: Player,
    alpha: number,
  ): void => {
    const preview = throwPreview(world, player);
    if (preview === null) return;
    // 本体は補間した位置に描くので、印も同じだけずらす
    const shown = screenPosition(player, alpha);
    const dx = shown.x - player.x;
    const dy = shown.y - player.y;
    const { flight } = preview;
    const color = preview.isBomb ? 0xff8c2a : 0xd0d8e8;
    for (let i = 1; i < PREVIEW_DOTS; i += 1) {
      const at = flightPosition(
        world,
        flight,
        flight.startTick + (flight.durationTicks * i) / PREVIEW_DOTS,
      );
      arcs
        .rect(Math.round(at.x + dx), Math.round(at.y + dy - at.z), 1, 1)
        .fill({ color: 0xffffff, alpha: 0.8 });
    }
    const toX = flight.toX + dx;
    const toY = flight.toY + dy;
    marks
      .circle(toX, toY, preview.impactRadius)
      .fill({ color, alpha: 0.12 })
      .circle(toX, toY, preview.impactRadius)
      .stroke({ color, width: 1, alpha: 0.6 })
      .circle(toX, toY, 2)
      .stroke({ color: 0xffffff, width: 1, alpha: 0.9 });
  };

  return {
    addEvents(events) {
      effects.add(events);
    },

    draw(world, alpha, viewerId) {
      const { width, height } = world.config.field;
      marks.clear();
      arcs.clear();
      ground.clear().rect(0, 0, width, height).fill(0x1b2433);
      for (let gx = 0; gx < width; gx += 24) {
        ground.rect(gx, 0, 1, height).fill({ color: 0x223047 });
      }
      for (let gy = 0; gy < height; gy += 24) {
        ground.rect(0, gy, width, 1).fill({ color: 0x223047 });
      }

      const { base } = world;
      baseSprite.position.set(base.x, base.y);
      const barWidth = 30;
      const ratio = Math.max(0, base.hp / world.config.base.hp);
      baseBar
        .clear()
        .rect(base.x - barWidth / 2, base.y - 14, barWidth, 3)
        .fill(0x3a1010)
        .rect(base.x - barWidth / 2, base.y - 14, barWidth * ratio, 3)
        .fill(ratio > 0.3 ? 0x51cf66 : 0xff6b6b);

      world.rack.forEach((slot, index) => {
        let sprites = rackSprites[index];
        if (sprites === undefined) {
          sprites = {
            frame: centered(textures.rackSlot),
            bomb: centered(textures.bomb),
          };
          statics.addChild(sprites.frame, sprites.bomb);
          rackSprites[index] = sprites;
        }
        const at = rackSlotPosition(world, index);
        sprites.frame.position.set(at.x, at.y + 3);
        sprites.bomb.position.set(at.x, at.y - 1);
        sprites.bomb.visible = slot.isFilled;
      });

      for (const coin of world.coins) {
        const bob = Math.round(Math.sin((world.tick + coin.id) / 3));
        coinPool.get(coin.id).position.set(coin.x, coin.y + bob);
      }

      for (const enemy of world.enemies) {
        const { x, y, z } = screenPosition(enemy, alpha);
        const sprite = enemyPool.get(enemy.id);
        sprite.texture =
          enemy.kind === "big" ? textures.bigEnemy : textures.smallEnemy;
        sprite.position.set(x, y - z);
        sprite.zIndex = y + z;
        drawShadow(enemy.id, x, y, z);
      }

      for (const bomb of world.bombs) {
        const { x, y, z } = screenPosition(bomb, alpha);
        const sprite = bombPool.get(bomb.id);
        sprite.position.set(x, y - z);
        sprite.zIndex = y + z + 1;
        drawShadow(bomb.id, x, y, z);
        sprite.tint = 0xffffff;
        if (bomb.fuseLeft !== null) {
          // 残りが少ないほど速く赤く光る
          const period = Math.max(2, Math.floor(bomb.fuseLeft / 6));
          if (Math.floor(world.tick / period) % 2 === 0) sprite.tint = 0xff5050;
          const label = fusePool.get(bomb.id);
          label.text = String(Math.ceil(bomb.fuseLeft / TICK_RATE));
          label.position.set(x, y - z - 9);
          // 爆発が近づいたら、巻き込む範囲を出す(逃げる・巻き込む判断のため)
          if (bomb.fuseLeft <= BLAST_WARNING_SECONDS * TICK_RATE && z <= 0.5) {
            const { radius } = bombBlast(world, bomb.ownerId);
            marks
              .circle(x, y, radius)
              .stroke({ color: 0xff5050, width: 1, alpha: 0.7 });
          }
        }
      }

      for (const player of world.players) drawPlayer(world, player, alpha);
      const viewer = world.players.find((p) => p.id === viewerId);
      if (viewer !== undefined) drawThrowPreview(world, viewer, alpha);

      shadowPool.sweep();
      coinPool.sweep();
      enemyPool.sweep();
      bombPool.sweep();
      fusePool.sweep();
      playerPool.sweep();

      const shake = effects.draw();
      root.position.set(shake.x, shake.y);
    },
  };
}
