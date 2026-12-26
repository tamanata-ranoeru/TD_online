import { Container, Graphics, Text, type Application } from "pixi.js";
import { ARENA, BLAST, SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import type { Body, GameEvent, Player, World } from "../sim";

/** 赤・青・黄・緑。ui の呼び名と同じ並び */
const PLAYER_COLORS = [0xff5a5a, 0x5aa9ff, 0xffd84a, 0x6be36b];
const colorOf = (id: number): number => PLAYER_COLORS[id] ?? 0xffffff;

const FLOOR = 0x1c2433;
const WALL = 0x46536e;
const ENEMY = 0xb58ae6;
const ENEMY_SCARED = 0xe9dcff;

/** 飛ぶ高さ(見た目だけ) */
const FLIGHT_HEIGHT = 26;
/** 爆発で画面が揺れる大きさ。続けて起きても、これを超えない */
const SHAKE = { perBlast: 2.5, max: 5, decayPerSecond: 14 };
/** 続けて倒した数をまとめて出すまでの間(秒) */
const COMBO_GAP = 0.35;
const COMBO_MIN = 3;

type Effect = {
  age: number;
  life: number;
  draw: (g: Graphics, t: number) => void;
};
type Popup = { text: Text; age: number };

export type Scene = {
  reset(): void;
  addEvents(events: readonly GameEvent[]): void;
  /** alpha は次の tick までの進み具合(0〜1)、elapsed は前の描画からの秒数 */
  draw(world: World | null, alpha: number, elapsed: number): void;
};

export function createScene(app: Application): Scene {
  const root = new Container();
  const g = new Graphics();
  const popups = new Container();
  root.addChild(g, popups);
  app.stage.addChild(root);

  let effects: Effect[] = [];
  let popupList: Popup[] = [];
  let shake = 0;
  let time = 0;
  const noCombo = { count: 0, x: 0, y: 0, idle: 0 };
  let combo = { ...noCombo };

  const addPopup = (
    label: string,
    x: number,
    y: number,
    color: number,
    size: number,
  ): void => {
    const text = new Text({
      text: label,
      style: {
        fontFamily: "monospace",
        fontSize: size,
        fontWeight: "bold",
        fill: color,
        stroke: { color: 0x000000, width: 3 },
      },
      resolution: 4,
    });
    text.anchor.set(0.5);
    text.position.set(x, y);
    popups.addChild(text);
    popupList.push({ text, age: 0 });
  };

  const addBurst = (
    x: number,
    y: number,
    color: number,
    count: number,
    reach: number,
  ): void => {
    // 見た目だけなので、sim の乱数は使わない
    const bits = Array.from({ length: count }, () => ({
      angle: Math.random() * Math.PI * 2,
      far: reach * (0.4 + Math.random() * 0.6),
    }));
    effects.push({
      age: 0,
      life: 0.4,
      draw: (target, t) => {
        for (const { angle, far } of bits) {
          const size = 3 * (1 - t);
          target
            .rect(
              x + Math.cos(angle) * far * t - size / 2,
              y + Math.sin(angle) * far * t - size / 2,
              size,
              size,
            )
            .fill(color);
        }
      },
    });
  };

  const addEvent = (event: GameEvent): void => {
    const { x, y } = event;
    switch (event.kind) {
      case "exploded":
        shake = Math.min(SHAKE.max, shake + SHAKE.perBlast);
        effects.push({
          age: 0,
          life: 0.3,
          draw: (target, t) => {
            target
              .circle(x, y, BLAST.radius * Math.sqrt(t))
              .fill({ color: 0xffa63d, alpha: 0.45 * (1 - t) })
              .stroke({ color: 0xfff1b8, width: 3 * (1 - t), alpha: 1 - t });
          },
        });
        addBurst(x, y, 0xffd27a, 14, BLAST.radius * 1.3);
        return;
      case "enemyDown":
        addBurst(x, y, ENEMY, 7, 22);
        combo = { count: combo.count + 1, x, y, idle: 0 };
        return;
      case "playerDown":
        addBurst(x, y, colorOf(event.playerId), 18, 36);
        addPopup("ぎゃっ", x, y - 12, colorOf(event.playerId), 10);
        return;
      case "revived":
        effects.push({
          age: 0,
          life: 0.4,
          draw: (target, t) => {
            target.circle(x, y, 6 + 18 * t).stroke({
              color: colorOf(event.playerId),
              width: 2,
              alpha: 1 - t,
            });
          },
        });
        return;
      case "bounced":
        addBurst(x, y, 0xffffff, 3, 8);
        return;
    }
  };

  /** 影・着地点の印・宙に浮いた位置。敵と味方で同じ */
  const place = (body: Body, alpha: number): { x: number; y: number } => {
    const x = body.prevX + (body.x - body.prevX) * alpha;
    const ground = body.prevY + (body.y - body.prevY) * alpha;
    const { flight } = body;
    if (flight === null) return { x, y: ground };
    const t = Math.min(1, (flight.elapsed + alpha) / flight.duration);
    g.ellipse(x, ground + 3, body.radius * 0.8, body.radius * 0.4).fill({
      color: 0x000000,
      alpha: 0.4,
    });
    return { x, y: ground - Math.sin(t * Math.PI) * FLIGHT_HEIGHT };
  };

  const drawPlayer = (player: Player, alpha: number): void => {
    const color = colorOf(player.id);
    if (player.flight !== null) {
      const { to } = player.flight;
      g.circle(to.x, to.y, player.radius + BLAST.landingReach).stroke({
        color,
        width: 1.5,
        alpha: 0.9,
      });
    }
    const { x, y } = place(player, alpha);
    const r = player.radius;
    if (player.isDown) {
      g.ellipse(x, y, r * 1.3, r * 0.7)
        .fill({ color, alpha: 0.45 })
        .stroke({ color, width: 1 });
      // 助けてほしい人が、群れの中でも見つかるように
      const pulse = (time * 1.2) % 1;
      g.circle(x, y, 8 + pulse * 10).stroke({
        color,
        width: 1.5,
        alpha: 1 - pulse,
      });
      return;
    }
    const isBlinking = player.grace > 0 && Math.floor(time * 12) % 2 === 0;
    const spin = player.flight === null ? 0 : time * 18;
    const angle = player.angle + spin;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    g.circle(x, y, r)
      .fill({ color, alpha: isBlinking ? 0.35 : 1 })
      .stroke({ color: 0xffffff, width: 1 });
    // 向き。次の爆弾が用意できていれば、先に爆弾が見える
    g.moveTo(x + dx * r, y + dy * r)
      .lineTo(x + dx * (r + 5), y + dy * (r + 5))
      .stroke({ color: 0xffffff, width: 2 });
    if (player.cooldown === 0) {
      g.circle(x + dx * (r + 6), y + dy * (r + 6), 3)
        .fill(0x111111)
        .stroke({ color: 0xffffff, width: 1 });
    }
  };

  const drawWorld = (world: World, alpha: number): void => {
    const { wall } = ARENA;
    g.rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).fill(WALL);
    g.rect(wall, wall, SCREEN_WIDTH - wall * 2, SCREEN_HEIGHT - wall * 2).fill(
      FLOOR,
    );

    const { nextWave } = world;
    if (nextWave.tick - world.tick <= world.config.wave.warningTicks) {
      const beat = 0.5 + 0.5 * Math.sin(time * 14);
      g.circle(nextWave.x, nextWave.y, 16 + beat * 6).fill({
        color: 0xff4040,
        alpha: 0.35 + beat * 0.35,
      });
    }

    for (const enemy of world.enemies) {
      const { x, y } = place(enemy, alpha);
      const shiver = enemy.isFleeing ? Math.sin(time * 60) * 0.8 : 0;
      const r = enemy.radius;
      g.roundRect(x - r + shiver, y - r, r * 2, r * 2, 2)
        .fill(enemy.isFleeing ? ENEMY_SCARED : ENEMY)
        .stroke({ color: 0x3b2458, width: 1 });
      g.rect(x - 3 + shiver, y - 2, 2, 2).fill(0x20122f);
      g.rect(x + 1 + shiver, y - 2, 2, 2).fill(0x20122f);
    }

    for (const bomb of world.bombs) {
      const x = bomb.prevX + (bomb.x - bomb.prevX) * alpha;
      const y = bomb.prevY + (bomb.y - bomb.prevY) * alpha;
      g.circle(x, y, world.config.bomb.radius)
        .fill(0x0c0c10)
        .stroke({ color: colorOf(bomb.ownerId), width: 1.5 });
    }
    // 倒れた人を下に、立っている人を上に描く
    for (const player of world.players)
      if (player.isDown) drawPlayer(player, alpha);
    for (const player of world.players)
      if (!player.isDown) drawPlayer(player, alpha);
  };

  const updateCombo = (elapsed: number): void => {
    if (combo.count === 0) return;
    combo.idle += elapsed;
    if (combo.idle < COMBO_GAP) return;
    if (combo.count >= COMBO_MIN) {
      const size = Math.min(26, 10 + combo.count);
      addPopup(`${String(combo.count)}匹!`, combo.x, combo.y, 0xffffff, size);
    }
    combo = { ...noCombo };
  };

  const updatePopups = (elapsed: number): void => {
    for (const popup of popupList) {
      popup.age += elapsed;
      popup.text.y -= elapsed * 16;
      popup.text.alpha = Math.min(1, 2 - popup.age * 2);
    }
    for (const popup of popupList.filter(({ age }) => age >= 1)) {
      popup.text.destroy();
    }
    popupList = popupList.filter(({ age }) => age < 1);
  };

  return {
    reset() {
      effects = [];
      for (const { text } of popupList) text.destroy();
      popupList = [];
      shake = 0;
      combo = { ...noCombo };
    },
    addEvents(events) {
      events.forEach(addEvent);
    },
    draw(world, alpha, elapsed) {
      time += elapsed;
      g.clear();
      if (world === null) return;
      drawWorld(world, alpha);

      for (const effect of effects) {
        effect.age += elapsed;
        effect.draw(g, Math.min(1, effect.age / effect.life));
      }
      effects = effects.filter(({ age, life }) => age < life);
      updateCombo(elapsed);
      updatePopups(elapsed);

      shake = Math.max(0, shake - SHAKE.decayPerSecond * elapsed);
      root.position.set(
        (Math.random() - 0.5) * shake * 2,
        (Math.random() - 0.5) * shake * 2,
      );
    },
  };
}
