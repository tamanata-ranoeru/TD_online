import { ARENA, BLAST, BOMB, ENEMY, MATCH, PLAYER, WAVE } from "../data";

const DEFAULT_CONFIG = {
  arena: ARENA,
  player: PLAYER,
  bomb: BOMB,
  blast: BLAST,
  enemy: ENEMY,
  wave: WAVE,
  match: MATCH,
};

/** 世界を作るときの数値。テストでは本番の値に頼らないよう差し替える */
export type SimConfig = typeof DEFAULT_CONFIG;

export const defaultConfig = (): SimConfig => structuredClone(DEFAULT_CONFIG);
