import {
  COLLECTOR,
  COMMANDER,
  DOOR,
  FAKE_MONEY,
  LAMP,
  MAP,
  MARK,
  MONEY,
  NIGHT,
  PLAYER,
  SHELL,
  VISION,
} from "../data";

const DEFAULT_CONFIG = {
  player: PLAYER,
  vision: VISION,
  map: MAP,
  lamp: LAMP,
  door: DOOR,
  commander: COMMANDER,
  night: NIGHT,
  money: MONEY,
  shell: SHELL,
  mark: MARK,
  collector: COLLECTOR,
  fakeMoney: FAKE_MONEY,
};

/** 世界を作るときの数値。テストでは本番の値に頼らないよう差し替える */
export type SimConfig = typeof DEFAULT_CONFIG;

export const defaultConfig = (): SimConfig => structuredClone(DEFAULT_CONFIG);
