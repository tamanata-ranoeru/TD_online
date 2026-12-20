import { describe, expect, it } from "vitest";
import { defaultConfig } from "./config";
import { createMap } from "./map";
import { createRng } from "./rng";

describe("迷路", () => {
  it("どのシードでも、すべての通路が巣穴とつながり、外周は壁", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const map = createMap(defaultConfig(), createRng(seed));
      map.walls.forEach((isWall, tile) => {
        expect(isWall).toBe((map.depths[tile] ?? -1) < 0);
        const col = tile % map.cols;
        const row = Math.floor(tile / map.cols);
        const isEdge =
          col === 0 ||
          row === 0 ||
          col === map.cols - 1 ||
          row === map.rows - 1;
        if (isEdge) expect(isWall).toBe(true);
      });
      expect(map.lamps.length).toBeGreaterThan(5);
    }
  });

  it("シードが違えば地形も違う", () => {
    const walls = (seed: number) =>
      createMap(defaultConfig(), createRng(seed)).walls;
    expect(walls(1)).toEqual(walls(1));
    expect(walls(1)).not.toEqual(walls(2));
  });
});
