import {
  ARENA,
  ASSIST,
  ENEMIES,
  EXPLOSION,
  HITSTOP,
  MATCH,
  PLAYER,
  ROLL,
  TOWER,
  WAVE,
} from "../data";

const DEFAULT_CONFIG = {
  arena: ARENA,
  player: PLAYER,
  assist: ASSIST,
  explosion: EXPLOSION,
  roll: ROLL,
  hitstop: HITSTOP,
  enemies: ENEMIES,
  wave: WAVE,
  match: MATCH,
  tower: TOWER,
};

/** 世界を作るときの数値。テストでは本番の値に頼らないよう差し替える */
export type SimConfig = typeof DEFAULT_CONFIG;

export const defaultConfig = (): SimConfig => structuredClone(DEFAULT_CONFIG);
