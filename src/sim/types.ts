import type { EnemyType } from "../data";
import type { SimConfig } from "./config";
import type { Rng } from "./rng";

export type Point = { x: number; y: number };

export type Body = Point & {
  /** 1 tick 前の位置。描画が間をなめらかにつなぐため */
  prevX: number;
  prevY: number;
  radius: number;
};

export type PlayerStats = {
  enemiesDowned: number;
  /** 自分が転がしたせいで、火が消えた仲間の数 */
  friendsDowned: number;
  revives: number;
  downs: number;
};

/**
 * - walking: 歩いているか、ボタンを押して止まっている。敵に触れると火が消える
 * - rolling: 転がっている。倒れない
 * - down: 火が消えて動けない
 * - lit: 仲間の爆風で火がついて、飛ばされている。倒れない。止まった瞬間に誘爆する
 */
export type PlayerMode = "walking" | "rolling" | "down" | "lit";

export type Player = Body & {
  id: number;
  /** 転がる速さ。歩いている間は 0 */
  vx: number;
  vy: number;
  /** 歩く速さ。ブレーキで滑る間は、向きと違うほうへ進む。転がっている間は使わない */
  walkVx: number;
  walkVy: number;
  mode: PlayerMode;
  /** 向き。次に爆発したときに転がる方向 */
  angle: number;
  /** 1 tick 前の向き */
  prevAngle: number;
  /** 同じ向きに回り続けている時間。右回りは正、左回りは負 */
  turning: number;
  /** 1 tick 前に、爆発のボタンを押していたか */
  wasFireHeld: boolean;
  /** ボタンを押して、その場で構えている。離すと爆発する。飛ばされたり倒れたりすると解ける */
  isHolding: boolean;
  /** 離したボタンを覚えておく残り時間 */
  buffer: number;
  /** 爆発の前兆の残り時間。前兆の間でなければ 0 */
  windup: number;
  /** 今すぐ出せる爆発の数 */
  charges: number;
  /** 続けて爆発できるまでの残り時間 */
  gap: number;
  /** 次の 1 回が溜まるまでの残り時間。満タンなら 0 */
  recharge: number;
  /** ヒットストップの残り時間。その場で固まり、敵にも爆風にも当たらない */
  hitstop: number;
  /** 倒れない時間の残り */
  grace: number;
  /** 最後に関わった連鎖の番号。同じ連鎖で 2 回は誘爆しないため。なければ null */
  chain: number | null;
  /** 火が消えていたところに、火をつけてくれた仲間。誘爆すると起き上がる。いなければ null */
  helperId: number | null;
  /** 自分を転がした仲間。しばらく残り、倒れたときに誰のせいかを言う */
  blame: { id: number; ticks: number } | null;
  stats: PlayerStats;
};

export type Enemy = Body & {
  id: number;
  type: EnemyType;
};

/** 守るタワー。場所と大きさは config.tower にある */
export type Tower = {
  hp: number;
  /** この tick に敵に削られたか */
  isAttacked: boolean;
};

/** 次の群れ。x, y は画面の端の、現れる場所 */
export type NextWave = Point & { tick: number };

export type PlayerInput = {
  /** 回る向き。左は -1、右は 1、回らなければ 0 */
  turn: number;
  /** 爆発のボタンを押しているか。押している間は止まり、離すと爆発する */
  isFireHeld: boolean;
};

export type GameEvent = Point &
  (
    | { kind: "exploded"; playerId: number; kills: number; radius: number }
    /** 爆発 1 回分が溜まった */
    | { kind: "ready"; playerId: number }
    /** 残りがないのに離した */
    | { kind: "fizzled"; playerId: number }
    /** 壁や柱で跳ね返った */
    | { kind: "bounced" }
    /** 転がる体で敵を倒した。enemyDown も一緒に出る */
    | { kind: "rammed"; playerId: number }
    /** 味方どうしがぶつかった */
    | { kind: "clashed" }
    | { kind: "enemyDown"; byId: number }
    /** byId は、群れへ転がした仲間。いなければ null */
    | { kind: "playerDown"; playerId: number; byId: number | null }
    | { kind: "towerDown" }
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
  tower: Tower;
  nextWave: NextWave;
  nextId: number;
  /** この tick に起きたこと。描画と表示が読む */
  events: GameEvent[];
};
