import { seconds } from "./game-config";

export type UpgradeKind =
  | "moveSpeed"
  | "throwDistance"
  | "landingImpact"
  | "bombPower"
  | "selfDestructPower"
  | "respawnTime"
  | "baseRepair";

/** 強化の種類の一覧(候補を選ぶときに使う) */
export const UPGRADE_KINDS: readonly UpgradeKind[] = [
  "moveSpeed",
  "throwDistance",
  "landingImpact",
  "bombPower",
  "selfDestructPower",
  "respawnTime",
  "baseRepair",
];

export type UpgradeDef = {
  name: string;
  description: string;
  /** 1 回目の値段 */
  cost: number;
  /** 買うたびに上がる値段 */
  costStep: number;
  /** 1 段階あたりの効き目(倍率の増え方。拠点の修理は回復量) */
  amount: number;
};

export const UPGRADES: Record<UpgradeKind, UpgradeDef> = {
  moveSpeed: {
    name: "移動の速さ",
    description: "速く走れる",
    cost: 5,
    costStep: 3,
    amount: 0.3,
  },
  throwDistance: {
    name: "投げる距離",
    description: "遠くまで投げられる",
    cost: 5,
    costStep: 3,
    amount: 0.3,
  },
  landingImpact: {
    name: "着地の衝撃",
    description: "投げた敵・味方の着地が強くなる",
    cost: 5,
    costStep: 3,
    amount: 0.5,
  },
  bombPower: {
    name: "爆弾の威力",
    description: "爆弾の威力と範囲が上がる",
    cost: 8,
    costStep: 4,
    amount: 0.35,
  },
  selfDestructPower: {
    name: "自爆の威力",
    description: "自爆の威力と範囲が上がる",
    cost: 5,
    costStep: 3,
    amount: 0.4,
  },
  respawnTime: {
    name: "早い復活",
    description: "復活までの時間が短くなる",
    cost: 6,
    costStep: 3,
    amount: 0.2,
  },
  baseRepair: {
    name: "拠点の修理",
    description: "拠点の体力が回復する",
    cost: 6,
    costStep: 2,
    amount: 10,
  },
};

export const SHOP = {
  /** 強化の時間の長さ */
  durationTicks: seconds(25),
  /** 一度に出る候補の数 */
  candidates: 3,
  /** 引き直しの値段 */
  rerollCost: 2,
  /** 復活までの時間は、これより短くしない(元の時間に対する割合) */
  minRespawnRatio: 0.3,
};
