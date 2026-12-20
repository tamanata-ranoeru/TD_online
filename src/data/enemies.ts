import { perSecond, seconds } from "./game-config";

/** 取り立て屋。一番お金を持っている人を追う */
export const COLLECTOR = {
  radius: 9,
  /** 追っていないときの速さ(1 tick あたり) */
  wanderSpeed: perSecond(35),
  /** 追う速さ。相手の持っている額に比例して上がる。プレイヤーは秒速 95 */
  chaseSpeed: perSecond(55),
  chaseSpeedPerMoney: perSecond(0.16),
  maxChaseSpeed: perSecond(125),
  /** 相手が持ち帰るか死んだ後、止まっている時間 */
  restTicks: seconds(3),
  /** 夜が始まってから現れるまでと、追い払われてから戻るまで */
  firstAppearTicks: seconds(20),
  returnTicks: seconds(15),
  /** 足音(前触れ)が届く距離 */
  omenRange: 260,
};

/** ニセ金袋。大金に化けて待ち、触ると噛みつく */
export const FAKE_MONEY = {
  radius: 5,
  count: 2,
  /** 化ける額 */
  value: 100,
  /** 現れる場所の、巣穴からの距離 */
  minDistance: 250,
  maxDistance: 900,
  /** 噛みついた後・追い払われた後、別の場所に現れるまで */
  returnTicks: seconds(20),
  /** かすかに動くのが見える距離 */
  omenRange: 60,
};
