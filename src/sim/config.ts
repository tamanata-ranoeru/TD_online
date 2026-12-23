import {
  AIM,
  ARENA,
  BOT,
  DECK,
  PLAYER,
  PUSH,
  ROUND,
  SCORE,
  WEAPONS,
} from "../data";

const DEFAULT_CONFIG = {
  player: PLAYER,
  aim: AIM,
  arena: ARENA,
  round: ROUND,
  score: SCORE,
  weapons: WEAPONS,
  push: PUSH,
  deck: DECK,
  bot: BOT,
};

/** 世界を作るときの数値。テストでは本番の値に頼らないよう差し替える */
export type SimConfig = typeof DEFAULT_CONFIG;

export const defaultConfig = (): SimConfig => structuredClone(DEFAULT_CONFIG);
