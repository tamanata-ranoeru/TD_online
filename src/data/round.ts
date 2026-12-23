import { perSecond, seconds } from "./game-config";

/** ラウンドの時間(docs/specs/rules.md の「1 ラウンドの流れ」) */
export const ROUND = {
  positioningTicks: seconds(30),
  /** 円の発表と武器の公開を見せる時間。この間は誰も動けない */
  revealTicks: seconds(2.5),
  /** 戦闘が始まってから、円が縮み始めるまで */
  shrinkStartTicks: seconds(15),
  shrinkSpeed: perSecond(5),
  /** 円(フェンス)はこれより小さくならない */
  minRadius: 12,
  /** 戦闘の打ち切り。残った人のうち体力の多い人が勝つ */
  combatMaxTicks: seconds(40),
  /** 結果を見せる時間 */
  resultTicks: seconds(3),
  /** 勝者が追加する武器を選ぶ時間。過ぎたら 1 つ目の候補にする */
  choiceTicks: seconds(10),
};

/** 得点と優勝(docs/specs/rules.md の「得点」) */
export const SCORE = {
  /** 円に残った人数ごとの、勝者の得点。添字が人数。表より多いときは「人数 - 1」 */
  winnerPoints: [0, 1, 1, 2, 3],
  /** 負けた人が失う点 */
  loserPenalty: 1,
  winScore: 5,
  maxRounds: 10,
};
