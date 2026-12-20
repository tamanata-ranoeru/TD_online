import { seconds } from "./game-config";

/** 司令が開け閉めする扉 */
export const DOOR = {
  count: 26,
  /** 扉どうしの間隔 */
  spacing: 70,
  /** 同時に閉めておける数。超えると、先に閉めたものが開く */
  maxClosed: 2,
  /** 閉めてから勝手に開くまで。仲間をずっと閉じ込められないように */
  closedTicks: seconds(10),
  /** 取り立て屋が 1 体で叩いて、破るまでにかかる時間 */
  strengthTicks: seconds(4),
  /** 破られてから、また閉められるまで */
  repairTicks: seconds(15),
};

/** 扉に付いた監視カメラ。司令席の画面に映す */
export const CCTV = {
  range: 230,
  height: 27,
  /** 自分で選んだ扉を映し続ける秒数。過ぎると、仲間に近い扉へ自動で切り替わる */
  holdSeconds: 5,
};

/** 司令の稼ぎ。仲間が持ち帰った額に対する割合。仲間の分は減らない */
export const COMMANDER = { cut: 0.2 };
