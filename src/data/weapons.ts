import { seconds } from "./game-config";

export const WEAPON_KINDS = [
  "sword",
  "spear",
  "flamethrower",
  "shamoji",
] as const;

export type WeaponKind = (typeof WEAPON_KINDS)[number];

/** 攻撃(武器と体当たり)の性能 */
export type AttackSpec = {
  /** 1 回当たったときに減る体力 */
  damage: number;
  /** 体の縁から、判定が届く距離 */
  reach: number;
  /** 判定の扇形の、片側の角度(ラジアン) */
  halfAngle: number;
  /** 判定が残る時間。ボタンを押している間だけの武器では使わない */
  activeTicks: number;
  /** ボタンを押している間ずっと判定が出る(火炎放射器など) */
  isHeld: boolean;
  /** 判定の向きが体の向きについて回るか。false なら攻撃した瞬間の向きで固定 */
  followsFacing: boolean;
  /** 1 回の攻撃で、同じ相手に当たる回数の上限 */
  hitsPerTarget: number;
  /** 同じ相手に続けて当たるときの間隔 */
  hitIntervalTicks: number;
  /** 攻撃が終わってから、次の攻撃ができるまで */
  cooldownTicks: number;
  /** 当たった相手を押す強さ(1 tick あたりの速さ) */
  knockback: number;
};

export type WeaponSpec = AttackSpec & {
  /** 画面に出す名前 */
  label: string;
};

const degrees = (value: number): number => (value * Math.PI) / 180;

/** 強さには大きな差をつける(docs/specs/concept.md の「核になる仕組み」) */
export const WEAPONS: Record<WeaponKind, WeaponSpec> = {
  sword: {
    label: "伝説の剣",
    damage: 45,
    reach: 22,
    halfAngle: degrees(70),
    activeTicks: seconds(0.25),
    isHeld: false,
    followsFacing: false,
    hitsPerTarget: 1,
    hitIntervalTicks: 0,
    cooldownTicks: seconds(0.5),
    knockback: 4,
  },
  spear: {
    label: "槍",
    damage: 30,
    reach: 34,
    halfAngle: degrees(15),
    activeTicks: seconds(0.5),
    isHeld: false,
    followsFacing: false,
    hitsPerTarget: 1,
    hitIntervalTicks: 0,
    cooldownTicks: seconds(0.6),
    knockback: 3,
  },
  flamethrower: {
    label: "火炎放射器",
    damage: 4,
    reach: 28,
    halfAngle: degrees(25),
    activeTicks: 0,
    isHeld: true,
    followsFacing: true,
    hitsPerTarget: Infinity,
    hitIntervalTicks: seconds(0.1),
    cooldownTicks: 0,
    knockback: 0.5,
  },
  shamoji: {
    label: "しゃもじ",
    damage: 8,
    reach: 12,
    halfAngle: degrees(50),
    activeTicks: seconds(0.2),
    isHeld: false,
    followsFacing: false,
    hitsPerTarget: 1,
    hitIntervalTicks: 0,
    cooldownTicks: seconds(0.5),
    knockback: 2,
  },
};

/** 位置取りの間の体当たり。体力は減らさず、押すだけ */
export const PUSH: AttackSpec = {
  damage: 0,
  reach: 10,
  halfAngle: degrees(60),
  activeTicks: seconds(0.2),
  isHeld: false,
  followsFacing: false,
  hitsPerTarget: 1,
  hitIntervalTicks: 0,
  cooldownTicks: seconds(1.5),
  knockback: 6,
};

/** 最初の山札。人数より多く入れる */
const INITIAL_DECK: WeaponKind[] = [
  "sword",
  "spear",
  "spear",
  "flamethrower",
  "shamoji",
  "shamoji",
];

export const DECK = {
  initial: INITIAL_DECK,
  /** 勝者に見せる、追加する武器の候補の数 */
  candidates: 3,
};
