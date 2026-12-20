import { perSecond, seconds } from "./game-config";

/** 取り立て屋。一番お金を持っている人を、道をたどって追う */
export const COLLECTOR = {
  radius: 9,
  /** 追っていないときの速さ(1 tick あたり) */
  wanderSpeed: perSecond(40),
  /** 追う速さ。相手の持っている額に比例して上がる。プレイヤー(秒速 95)とほぼ互角まで */
  chaseSpeed: perSecond(58),
  chaseSpeedPerMoney: perSecond(0.09),
  maxChaseSpeed: perSecond(93),
  /** 相手が持ち帰るか死んだ後、止まっている時間 */
  restTicks: seconds(3),
  /** 夜が始まってから、1 体ずつ現れる時間 */
  appearTicks: [seconds(20), seconds(80), seconds(140)],
  /** 追い払われてから戻るまで */
  returnTicks: seconds(15),
  /** 心音(前触れ)が聞こえる距離。方向はわからない */
  heartbeatRange: 300,
};

/** ニセ金袋。大金に化けて待ち、触ると噛みつく */
export const FAKE_MONEY = {
  radius: 5,
  count: 3,
  /** 化ける額 */
  value: 100,
  /** 現れる場所の深さ(お金と同じ測り方) */
  minDepth: 0.45,
  maxDepth: 1,
  /** 噛みついた後・追い払われた後、別の場所に現れるまで */
  returnTicks: seconds(20),
  /** かすかに動くのが見える距離 */
  omenRange: 60,
};
