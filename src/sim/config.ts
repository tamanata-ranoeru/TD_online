import {
  BARREL,
  BASE,
  BOMB,
  BOMB_RACK,
  CHAIN,
  COIN_PICKUP_RADIUS,
  ENEMIES,
  ENEMY_GROUP_INTERVAL_MULTIPLIER_BY_PLAYERS,
  ENEMY_HP_MULTIPLIER_BY_PLAYERS,
  KNOCKBACK,
  MAX_ENEMIES,
  PLAYER,
  SHOP,
  SPAWN_MARGIN,
  STAGE_LAYOUT,
  THROW,
  TILE_SIZE,
  UPGRADES,
  WAVES,
} from "../data";

/**
 * sim が使う数値のまとめ。本番は data の値、テストでは好きな値を渡す
 * (docs/ARCHITECTURE.md の「数値は data に置く」)
 */
export type SimConfig = {
  /** 地形。マップの大きさは、マスの数 × マスの大きさ */
  stage: { tileSize: number; layout: readonly string[] };
  player: typeof PLAYER;
  throwing: typeof THROW;
  coinPickupRadius: number;
  bomb: typeof BOMB;
  barrel: typeof BARREL;
  knockback: typeof KNOCKBACK;
  chain: typeof CHAIN;
  rack: typeof BOMB_RACK;
  enemies: typeof ENEMIES;
  maxEnemies: number;
  hpMultiplierByPlayers: readonly number[];
  groupIntervalMultiplierByPlayers: readonly number[];
  waves: typeof WAVES;
  spawnMargin: number;
  base: typeof BASE;
  upgrades: typeof UPGRADES;
  shop: typeof SHOP;
};

export function defaultConfig(): SimConfig {
  return {
    stage: { tileSize: TILE_SIZE, layout: STAGE_LAYOUT },
    player: PLAYER,
    throwing: THROW,
    coinPickupRadius: COIN_PICKUP_RADIUS,
    bomb: BOMB,
    barrel: BARREL,
    knockback: KNOCKBACK,
    chain: CHAIN,
    rack: BOMB_RACK,
    enemies: ENEMIES,
    maxEnemies: MAX_ENEMIES,
    hpMultiplierByPlayers: ENEMY_HP_MULTIPLIER_BY_PLAYERS,
    groupIntervalMultiplierByPlayers:
      ENEMY_GROUP_INTERVAL_MULTIPLIER_BY_PLAYERS,
    waves: WAVES,
    spawnMargin: SPAWN_MARGIN,
    base: BASE,
    upgrades: UPGRADES,
    shop: SHOP,
  };
}
