import {
  BASE,
  BOMB,
  BOMB_RACK,
  COIN_PICKUP_RADIUS,
  ENEMIES,
  ENEMY_GROUP_INTERVAL_MULTIPLIER_BY_PLAYERS,
  ENEMY_HP_MULTIPLIER_BY_PLAYERS,
  MAX_ENEMIES,
  PLAYER,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SHOP,
  SPAWN_MARGIN,
  THROW,
  UPGRADES,
  WAVES,
} from "../data";

/**
 * sim が使う数値のまとめ。本番は data の値、テストでは好きな値を渡す
 * (docs/ARCHITECTURE.md の「数値は data に置く」)
 */
export type SimConfig = {
  field: { width: number; height: number };
  player: typeof PLAYER;
  throwing: typeof THROW;
  coinPickupRadius: number;
  bomb: typeof BOMB;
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
    field: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT },
    player: PLAYER,
    throwing: THROW,
    coinPickupRadius: COIN_PICKUP_RADIUS,
    bomb: BOMB,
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
