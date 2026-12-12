import {
  Container,
  Graphics,
  Sprite,
  Text,
  type Application,
  type Texture,
} from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH, TICK_RATE } from "../data";
import {
  bombBlast,
  flightPosition,
  rackSlotPosition,
  throwPreview,
  type Body,
  type GameEvent,
  type Player,
  type Terrain,
  type World,
} from "../sim";
import { createEffects } from "./effects";
import { createOverlay, type View } from "./overlay";
import type { Textures } from "./sprites";

/** プレイヤーごとの色(STYLE_GUIDE.md のスカーフの色: 赤・青・黄・緑) */
const PLAYER_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];
const playerColor = (id: number): number =>
  PLAYER_COLORS[id % PLAYER_COLORS.length] ?? 0xffffff;

/** 予兆の間に、体がふくらむ大きさ */
const TELEGRAPH_GROW = 0.5;

/** 投げる先の点線の点の数 */
const PREVIEW_DOTS = 9;
/** 置いてある爆弾の爆発の範囲を出し始める、残りの秒数 */
const BLAST_WARNING_SECONDS = 1.2;

/** 画面が自分を追いかける速さ(1 フレームで残りの距離のこの割合だけ近づく) */
const CAMERA_FOLLOW = 0.2;
/** 画面の外の爆発でも揺らす、画面の縁からの距離 */
const SHAKE_MARGIN = 60;

/** 種の山がいちばん小さくなったときの大きさ(体力 0 のとき) */
const BASE_MIN_SCALE = 0.6;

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

/** 地面と壁。地形は変わらないので 1 回だけ描く */
function drawTerrain(ground: Graphics, terrain: Terrain): void {
  const { tileSize, cols, rows } = terrain;
  ground.clear();
  ground.rect(0, 0, terrain.width, terrain.height).fill(0x4f7a3a);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (terrain.walls[r * cols + c] === 1) continue;
      const x = c * tileSize;
      const y = r * tileSize;
      // 床: 少し色を変えたマスと、草の点。画面が動いているのがわかるように
      if ((c + r) % 2 === 0) {
        ground.rect(x, y, tileSize, tileSize).fill(0x4a7336);
      }
      const seed = (c * 73 + r * 151) % 97;
      ground
        .rect(x + (seed % 17), y + ((seed * 7) % 17), 1, 2)
        .fill(0x6b9a4a)
        .rect(x + ((seed * 3) % 15) + 2, y + ((seed * 5) % 13) + 4, 1, 1)
        .fill(0x3a5c2a);
    }
  }
  // 壁(岩): 影・本体・明るい縁
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (terrain.walls[r * cols + c] !== 1) continue;
      const x = c * tileSize;
      const y = r * tileSize;
      ground
        .rect(x, y + 2, tileSize, tileSize - 2)
        .fill(0x2a2a22)
        .rect(x, y, tileSize, tileSize - 2)
        .fill(0x8a8070)
        .rect(x, y, tileSize, 2)
        .fill(0xb0a690)
        .rect(x + 4, y + 7, 3, 2)
        .fill(0x6e6656)
        .rect(x + 12, y + 11, 4, 2)
        .fill(0x6e6656);
    }
  }
}

export type Scene = {
  /** viewerId は、この画面で操作している人。画面はその人を追いかけ、投げる先の印もその人の分だけ出す */
  draw(world: World, alpha: number, viewerId: number): void;
  addEvents(events: readonly GameEvent[]): void;
};

/** sim の世界を読んで描く。世界は書き換えない */
export function createScene(app: Application, textures: Textures): Scene {
  /** マップ全体。カメラに合わせて動かす */
  const root = new Container();
  app.stage.addChild(root);

  const ground = new Graphics();
  let drawnTerrain: Terrain | null = null;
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

  /** 画面に固定して描くもの。カメラでは動かさない */
  const overlay = createOverlay(Math.max(1, app.stage.scale.x));
  app.stage.addChild(overlay.layer);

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

  let camera: { x: number; y: number } | null = null;
  let lastView: View = {
    x: 0,
    y: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  };

  const drawShadow = (key: number, x: number, y: number, z: number): void => {
    if (z <= 0.5) return;
    const shadow = shadowPool.get(key);
    shadow.position.set(x, y + 3);
  };

  /** 点滅の色。残りが少ないほど速く赤く光る */
  const fuseTint = (world: World, fuseLeft: number): number => {
    const period = Math.max(2, Math.floor(fuseLeft / 6));
    return Math.floor(world.tick / period) % 2 === 0 ? 0xff5050 : 0xffffff;
  };

  const drawFuseLabel = (
    id: number,
    fuseLeft: number,
    x: number,
    y: number,
  ): void => {
    const label = fusePool.get(id);
    label.text = String(Math.ceil(fuseLeft / TICK_RATE));
    label.position.set(x, y - 9);
  };

  const drawPlayer = (world: World, player: Player, alpha: number): void => {
    if (player.life.kind === "dead") return;
    const { x, y, z } = screenPosition(player, alpha);
    const container = playerPool.get(player.id);
    container.position.set(x, y - z - 2);
    container.zIndex = y;
    const [body, aim] = container.children;
    if (body instanceof Sprite) {
      body.tint = playerColor(player.id);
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
    const color = preview.isExplosive ? 0xff8c2a : 0xd0d8e8;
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

  /** 画面が映す範囲。自分を追いかけ、マップの端で止まる。死んでいる間は拠点へ */
  const updateCamera = (
    world: World,
    alpha: number,
    viewerId: number,
  ): View => {
    const viewer = world.players.find((p) => p.id === viewerId);
    const target =
      viewer === undefined || viewer.life.kind === "dead"
        ? world.base
        : screenPosition(viewer, alpha);
    const { width, height } = world.terrain;
    const goal = {
      x: Math.min(
        Math.max(target.x - SCREEN_WIDTH / 2, 0),
        width - SCREEN_WIDTH,
      ),
      y: Math.min(
        Math.max(target.y - SCREEN_HEIGHT / 2, 0),
        height - SCREEN_HEIGHT,
      ),
    };
    camera ??= { ...goal };
    camera.x += (goal.x - camera.x) * CAMERA_FOLLOW;
    camera.y += (goal.y - camera.y) * CAMERA_FOLLOW;
    return {
      x: camera.x,
      y: camera.y,
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
    };
  };

  return {
    addEvents(events) {
      // 画面の外で起きた爆発では揺らさない
      const view = lastView;
      const isNear = (x: number, y: number): boolean =>
        x > view.x - SHAKE_MARGIN &&
        y > view.y - SHAKE_MARGIN &&
        x < view.x + view.width + SHAKE_MARGIN &&
        y < view.y + view.height + SHAKE_MARGIN;
      effects.add(events, isNear);
      overlay.add(events);
    },

    draw(world, alpha, viewerId) {
      if (drawnTerrain !== world.terrain) {
        drawTerrain(ground, world.terrain);
        drawnTerrain = world.terrain;
        camera = null;
      }
      marks.clear();
      arcs.clear();

      const { base } = world;
      const ratio = Math.max(0, base.hp / world.config.base.hp);
      baseSprite.position.set(base.x, base.y);
      // 種が盗まれるほど山が小さくなる
      baseSprite.scale.set(lerp(BASE_MIN_SCALE, 1, ratio));
      const barWidth = 50;
      const barY = base.y - world.config.base.radius - 8;
      baseBar
        .clear()
        .rect(base.x - barWidth / 2, barY, barWidth, 3)
        .fill(0x3a1010)
        .rect(base.x - barWidth / 2, barY, barWidth * ratio, 3)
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
          enemy.kind === "bomber" ? textures.bomberEnemy : textures.smallEnemy;
        sprite.position.set(x, y - z);
        sprite.zIndex = y + z;
        sprite.tint = 0xffffff;
        drawShadow(enemy.id, x, y, z);
        if (enemy.fuseLeft !== null) {
          sprite.tint = fuseTint(world, enemy.fuseLeft);
          drawFuseLabel(enemy.id, enemy.fuseLeft, x, y - z);
        }
      }

      for (const bomb of world.bombs) {
        const { x, y, z } = screenPosition(bomb, alpha);
        const sprite = bombPool.get(bomb.id);
        sprite.texture =
          bomb.kind === "barrel" ? textures.barrel : textures.bomb;
        sprite.position.set(x, y - z);
        sprite.zIndex = y + z + 1;
        drawShadow(bomb.id, x, y, z);
        sprite.tint = 0xffffff;
        if (bomb.fuseLeft !== null) {
          sprite.tint = fuseTint(world, bomb.fuseLeft);
          drawFuseLabel(bomb.id, bomb.fuseLeft, x, y - z);
          // 爆発が近づいたら、巻き込む範囲を出す(逃げる・巻き込む判断のため)
          if (bomb.fuseLeft <= BLAST_WARNING_SECONDS * TICK_RATE && z <= 0.5) {
            const radius =
              bomb.kind === "barrel"
                ? world.config.barrel.explosionRadius
                : bombBlast(world, bomb.ownerId).radius;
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

      const view = updateCamera(world, alpha, viewerId);
      lastView = view;
      const shake = effects.draw();
      // 拡大後の 1 ピクセル単位に丸める。丸めないと、ドット絵が揺れて見える
      const scale = Math.max(1, app.stage.scale.x);
      root.position.set(
        Math.round((shake.x - view.x) * scale) / scale,
        Math.round((shake.y - view.y) * scale) / scale,
      );
      overlay.draw(world, view, viewerId, playerColor);
    },
  };
}
