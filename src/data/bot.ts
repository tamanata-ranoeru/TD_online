import { seconds } from "./game-config";

/** 自動で動くマーモット(操作していない 2 匹と ?bot=1) */
export const BOT = {
  /** 1 回の外出で、これだけ持ったら帰る(この範囲から毎回選ぶ) */
  minGreed: 40,
  maxGreed: 320,
  /** 夜明けに間に合うよう、余分に見ておく時間。短めにして、たまに間に合わないようにする */
  returnMarginTicks: seconds(0.5),
  /** 同じ行き先をあきらめるまで */
  giveUpTicks: seconds(12),
};
