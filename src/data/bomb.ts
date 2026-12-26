import { perSecond, seconds } from "./game-config";

export const BOMB = {
  radius: 4,
  speed: perSecond(165),
  /** 次の爆弾を転がせるまでの時間 */
  cooldownTicks: seconds(0.8),
};

/** 爆風。敵と味方で同じ数値を使う(docs/specs/concept.md の「爆風」) */
export const BLAST = {
  radius: 40,
  /** 吹き飛ぶ距離。どこで受けても同じ */
  launchDistance: 78,
  flightTicks: seconds(0.55),
  /** 着地したとき、体の大きさに加えて、これだけ広く相手を巻き込む */
  landingReach: 6,
};
