import {
  ARENA,
  ASSIST,
  ENEMIES,
  EXPLOSION,
  KNOCK,
  MATCH,
  PLAYER,
  REKINDLE,
  ROLL,
  WAVE,
} from "../data";

const DEFAULT_CONFIG = {
  arena: ARENA,
  player: PLAYER,
  assist: ASSIST,
  explosion: EXPLOSION,
  roll: ROLL,
  rekindle: REKINDLE,
  enemies: ENEMIES,
  knock: KNOCK,
  wave: WAVE,
  match: MATCH,
};

/** 世界を作るときの数値。テストでは本番の値に頼らないよう差し替える */
export type SimConfig = typeof DEFAULT_CONFIG;

export const defaultConfig = (): SimConfig => structuredClone(DEFAULT_CONFIG);
