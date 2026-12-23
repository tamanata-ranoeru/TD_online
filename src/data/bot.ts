/** 1 台で試すときの、自動で動く相手(docs/specs/mvp.md) */
export const BOT = {
  /** 位置取りで向かう場所の、中心からの距離の上限 */
  maxTargetRadius: 130,
  /** 位置取りの間に、近くの相手へ体当たりする確率(1 tick あたり) */
  pushChance: 0.03,
  /** 戦闘中、円の半径のこの割合より外に出そうなら、中心へ戻る */
  stayInsideRatio: 0.8,
};
