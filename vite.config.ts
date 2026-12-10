import { defineConfig } from "vitest/config";

export default defineConfig({
  // 素材は assets/ に置き、そのまま配信する(CLAUDE.md)
  publicDir: "assets",
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
