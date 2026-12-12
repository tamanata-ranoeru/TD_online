import { perSecond, seconds } from "./game-config";

/** プレイヤーの数値。強化で変わるものは、強化前の値 */
export const PLAYER = {
  radius: 5,
  /** 移動の速さ(1 tick あたり) */
  speed: perSecond(95),
  /** 中心どうしの距離がこれ以下の物をつかめる。敵にぶつかる距離より長くする(rules.md) */
  grabRange: 17,
  /** 持っている物を描く・置く、頭の上の高さ */
  carryHeight: 9,
  /** 投げる距離 */
  throwDistance: 65,
  /** 振りかぶり。この間は止まる */
  windupTicks: seconds(0.15),
  /** 自爆の予兆。この間は動けない */
  telegraphTicks: seconds(0.5),
  /** 自爆の範囲と、敵へのダメージ */
  selfDestructRadius: 28,
  selfDestructDamage: 3,
  /** 自爆してから復活するまで */
  respawnTicks: seconds(3),
  /** 復活直後の無敵 */
  invincibleTicks: seconds(2),
  /** つかまれてから、抜け出せるようになるまで(この間の連打は数えない) */
  escapeLockTicks: seconds(2),
  /** 抜け出すのに必要な連打の回数 */
  escapePresses: 6,
};

/** 投げた物の飛び方(爆弾・敵・味方に共通) */
export const THROW = {
  /** 投げてから着地するまで */
  flightTicks: seconds(0.45),
  /** 放物線のいちばん高いところ */
  arcHeight: 24,
  /** 投げられた敵が着地したときの、自分と周りの敵へのダメージ */
  enemyLandingDamage: 2,
  enemyLandingRadius: 16,
  /** 投げられた味方が着地したときの、周りの敵へのダメージ(着地の衝撃) */
  playerLandingDamage: 2,
  playerLandingRadius: 18,
};

/** お金を拾える距離(プレイヤーの半径に足す) */
export const COIN_PICKUP_RADIUS = 4;
