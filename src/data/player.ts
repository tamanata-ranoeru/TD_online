import { perSecond } from "./game-config";

/** プレイヤーの数値 */
export const PLAYER = {
  radius: 6,
  /** 移動の速さ(1 tick あたり) */
  speed: perSecond(70),
  /** 体力。戦闘のたびに満タンに戻る */
  maxHp: 100,
  /** 押されたときの勢いが、1 tick ごとに残る割合 */
  friction: 0.82,
};

/** 攻撃と体当たりの向きの自動補正(docs/specs/rules.md の「操作」) */
export const AIM = {
  /** 向いている方向から、この角度(片側)までにいる相手へ向きを直す */
  halfAngle: (35 * Math.PI) / 180,
  /** 届く距離より、これだけ遠い相手まで補正の対象にする */
  extraRange: 16,
};

/** 1 台で試すときの人数(docs/specs/mvp.md) */
export const SOLO_PLAYERS = 4;
