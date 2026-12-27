import type { SimConfig } from "./config";
import type { Rng } from "./rng";

export type Point = { x: number; y: number };

/** 吹き飛んでいる間の様子。宙に浮いていて、何にも当たらない */
export type Flight = {
  from: Point;
  to: Point;
  elapsed: number;
  duration: number;
  /** 爆弾を転がした人 */
  launchedBy: number;
};

/** 爆風で飛ぶもの。敵も味方も同じ */
export type Body = Point & {
  /** 1 tick 前の位置。描画が間をなめらかにつなぐため */
  prevX: number;
  prevY: number;
  radius: number;
  flight: Flight | null;
  isDown: boolean;
};

export type PlayerStats = {
  enemiesDowned: number;
  /** 自分の爆弾で倒した仲間の数 */
  friendsDowned: number;
  revives: number;
  downs: number;
};

export type Player = Body & {
  kind: "player";
  id: number;
  angle: number;
  cooldown: number;
  /** 倒れない時間の残り */
  grace: number;
  stats: PlayerStats;
};

export type Enemy = Body & {
  kind: "enemy";
  id: number;
  /** 仲間とはぐれて、怖がって逃げている */
  isFleeing: boolean;
};

export type Bomb = Point & {
  id: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  ownerId: number;
  /** 転がした人の体から離れたか。離れるまでは本人に当たらない */
  hasLeftOwner: boolean;
};

/** 次の群れ。x, y は画面の端の、現れる場所 */
export type NextWave = Point & { tick: number };

export type PlayerInput = {
  /** 押している間は、回るのをやめて、向いているほうへ進む */
  isMoving: boolean;
  /** この tick に爆弾のボタンを押したか */
  isFirePressed: boolean;
};

export type DownCause =
  | { kind: "enemy" }
  /** 爆風で飛び、ぶつかった。withPlayerId はぶつかった相手の味方(敵なら null) */
  | { kind: "crash"; byId: number; withPlayerId: number | null };

export type GameEvent =
  | { kind: "exploded"; x: number; y: number; ownerId: number }
  | { kind: "bounced"; x: number; y: number }
  | { kind: "enemyDown"; x: number; y: number; byId: number }
  | {
      kind: "playerDown";
      x: number;
      y: number;
      playerId: number;
      cause: DownCause;
    }
  | {
      kind: "revived";
      x: number;
      y: number;
      playerId: number;
      byId: number;
    };

export type Outcome = "playing" | "won" | "lost";

export type World = {
  config: SimConfig;
  rng: Rng;
  tick: number;
  outcome: Outcome;
  players: Player[];
  enemies: Enemy[];
  bombs: Bomb[];
  nextWave: NextWave;
  /** 逃げきって、次の群れに加わる敵の数 */
  returningEnemies: number;
  nextId: number;
  /** この tick に起きたこと。描画と表示が読む */
  events: GameEvent[];
};
