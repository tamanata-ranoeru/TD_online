import type { EnemyType } from "../data";
import type { SimConfig } from "./config";
import type { Rng } from "./rng";

export type Point = { x: number; y: number };

export type Body = Point & {
  /** 1 tick 前の位置。描画が間をなめらかにつなぐため */
  prevX: number;
  prevY: number;
  /** 転がる、または弾かれている速さ。歩いている間は 0 */
  vx: number;
  vy: number;
  radius: number;
};

export type PlayerStats = {
  enemiesDowned: number;
  /** 自分が転がしたせいで、火が消えた仲間の数 */
  friendsDowned: number;
  revives: number;
  downs: number;
  /** 続けて敵を倒した爆発の、いちばん長い回数 */
  bestChain: number;
};

/**
 * - walking: 歩いている。敵に触れると火が消える
 * - rolling: 転がっている。倒れない
 * - down: 火が消えて動けない
 * - lit: 火がつき直して転がっている。当たるか止まると、爆発して起き上がる
 */
export type PlayerMode = "walking" | "rolling" | "down" | "lit";

export type Player = Body & {
  id: number;
  mode: PlayerMode;
  /** 向き。次に爆発したときに転がる方向 */
  angle: number;
  /** 1 tick 前の向き */
  prevAngle: number;
  /** 同じ向きに回り続けている時間。右回りは正、左回りは負 */
  turning: number;
  /** 爆発のボタンを覚えておく残り時間 */
  buffer: number;
  /** 今すぐ出せる爆発の数 */
  charges: number;
  /** 続けて爆発できるまでの残り時間 */
  gap: number;
  /** 次の 1 回が溜まるまでの残り時間と、その始まりの長さ */
  recharge: number;
  rechargeTotal: number;
  /** 倒れない時間の残り */
  grace: number;
  /** 火がついてからの時間 */
  litTicks: number;
  /** 自分を転がした仲間。しばらく残り、倒れたときに誰のせいかを言う */
  blame: { id: number; ticks: number } | null;
  /** 続けて敵を倒している爆発の回数 */
  chain: number;
  stats: PlayerStats;
};

export type Enemy = Body & {
  id: number;
  type: EnemyType;
  /** 弾かれて、歩き出すまでの残り時間 */
  knocked: number;
};

/** 次の群れ。x, y は画面の端の、現れる場所 */
export type NextWave = Point & { tick: number };

export type PlayerInput = {
  /** 回る向き。左は -1、右は 1、回らなければ 0 */
  turn: number;
  /** 向いているほうへ歩く */
  isForward: boolean;
  /** この tick に爆発のボタンを押したか */
  isFirePressed: boolean;
};

export type GameEvent = Point &
  (
    | { kind: "exploded"; playerId: number; kills: number }
    /** 爆発の準備ができた */
    | { kind: "ready"; playerId: number }
    /** 準備ができていないのに押した */
    | { kind: "fizzled"; playerId: number }
    /** 壁や柱で跳ね返った */
    | { kind: "bounced" }
    /** 敵を弾いた */
    | { kind: "knocked"; playerId: number }
    /** 味方どうしがぶつかった */
    | { kind: "clashed" }
    | { kind: "enemyDown"; byId: number }
    /** byId は、群れへ転がした仲間。いなければ null */
    | { kind: "playerDown"; playerId: number; byId: number | null }
    | { kind: "lit"; playerId: number; byId: number }
    | { kind: "revived"; playerId: number; byId: number }
  );

export type Outcome = "playing" | "won" | "lost";

export type World = {
  config: SimConfig;
  rng: Rng;
  tick: number;
  outcome: Outcome;
  players: Player[];
  enemies: Enemy[];
  nextWave: NextWave;
  nextId: number;
  /** この tick に起きたこと。描画と表示が読む */
  events: GameEvent[];
};
