import type { SimConfig } from "./config";
import type { GameMap } from "./map";
import type { Rng } from "./rng";

export type Point = { x: number; y: number };
export type Circle = Point & { radius: number };

/** 動くもの。描画の補間のため、前の tick の位置も持つ */
export type Body = Point & { prevX: number; prevY: number };

/** outside: 外(巣穴の中を歩いているときも含む)、seated: 司令席(夜の間ずっと)、dead: 復活待ち */
export type PlayerStatus =
  | { kind: "outside" }
  | { kind: "seated" }
  | { kind: "dead"; ticksLeft: number };

export type Player = Body & {
  id: number;
  /** 見ている向き(長さ 1)。操作している人ではカメラの向き */
  facingX: number;
  facingY: number;
  /** 体の向き(最後に進んだ向き) */
  headingX: number;
  headingY: number;
  status: PlayerStatus;
  /** 持っている額。持ち帰るまでは自分のものではない */
  carried: number;
  /** この夜に持ち帰った額 */
  banked: number;
};

export type PlayerPosition = Pick<Player, "x" | "y" | "facingX" | "facingY">;

export type Money = Point & { id: number; value: number };

export type Collector = Body & {
  kind: "collector";
  id: number;
  /** 追っている人。いなければ null */
  targetId: number | null;
  /** 止まっている残りの時間 */
  restLeft: number;
  /** 追う人がいないときに向かう所 */
  wanderTo: Point;
};

export type FakeMoney = Body & { kind: "fakeMoney"; id: number };

export type Enemy = Collector | FakeMoney;

/** 扉を置ける通路のマス */
export type Doorway = Point & {
  tile: number;
  /** 通路が東西に通っているか(違えば南北) */
  isEastWest: boolean;
};

export type DoorState =
  | { kind: "open" }
  /** strength は、あとどれだけ叩かれると破られるか */
  | { kind: "closed"; ticksLeft: number; strength: number; isHit: boolean }
  /** 破られて、しばらく閉められない */
  | { kind: "broken"; ticksLeft: number };

export type Door = Doorway & { state: DoorState };

/** 夜のあいだに、これから現れる敵 */
export type Arrival = { kind: Enemy["kind"]; ticksLeft: number };

export type Shell = Point & {
  id: number;
  shooterId: number;
  ticksLeft: number;
};

export type Mark = Point & { id: number; ticksLeft: number };

export type DeathCause =
  | { kind: "collector" }
  | { kind: "fakeMoney" }
  | { kind: "shell"; shooterId: number };

/** その tick に起きたこと。演出と知らせに使う */
export type GameEvent =
  | { kind: "picked"; playerId: number; value: number }
  | { kind: "banked"; playerId: number; value: number }
  | {
      kind: "died";
      playerId: number;
      cause: DeathCause;
      dropped: number;
      x: number;
      y: number;
    }
  | { kind: "respawned"; playerId: number }
  | { kind: "doorBroken"; x: number; y: number }
  | { kind: "exploded"; x: number; y: number }
  | { kind: "repelled"; enemy: Enemy["kind"]; x: number; y: number }
  | { kind: "forfeited"; playerId: number; value: number };

export type Phase =
  { kind: "night"; ticksLeft: number } | { kind: "won" } | { kind: "lost" };

/**
 * solo: 1 台だけで遊ぶ。全部をこの画面で決める。
 * host: ホスト。ホストが決めるものを決めて配る。
 * client: 参加者。自分の動きだけ決め、残りはホストから受け取る(試作の段階 2 で作る)
 */
export type Role = "solo" | "host" | "client";

export type World = {
  config: SimConfig;
  role: Role;
  map: GameMap;
  /** この夜の司令。1 人で遊ぶときはいない */
  commanderId: number | null;
  doors: Door[];
  /** この画面で操作するプレイヤーの番号 */
  localIds: number[];
  rng: Rng;
  tick: number;
  phase: Phase;
  players: Player[];
  /** ほかの画面から届いた位置。次の tick で反映する */
  remotePositions: Map<number, PlayerPosition>;
  money: Money[];
  enemies: Enemy[];
  arrivals: Arrival[];
  shells: Shell[];
  /** 次に撃てるまでの残り */
  shellCooldown: number;
  marks: Mark[];
  nextId: number;
  events: GameEvent[];
};

/** 1 人分の、その tick の操作 */
export type PlayerInput = {
  /** -1〜1 */
  moveX: number;
  moveY: number;
  /** 見る向き(長さ 1)。なければ進む方向を見る */
  facing?: Point;
  /** 体の向き(長さ 1)。なければ進む方向。後ずさりのときだけ進む方向と違う */
  heading?: Point;
};

/** 押したときに 1 回だけ起きる操作 */
export type PlayerCommand =
  /** 扉を開け閉めする */
  | { kind: "door"; tile: number }
  | { kind: "fire"; x: number; y: number }
  | { kind: "mark"; x: number; y: number };
