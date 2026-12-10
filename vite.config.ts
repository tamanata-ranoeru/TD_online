import { defineConfig } from "vitest/config";

export default defineConfig({
  // 素材は assets/ に置き、そのまま配信する(CLAUDE.md)
  publicDir: "assets",
  server: {
    // コンテナの外(ホストのブラウザ)から見られるよう、すべての IPv4/IPv6 で待ち受ける。
    // 既定の localhost だと Node が IPv6(::1)だけで待ち受け、VS Code のポート転送(IPv4)が届かない
    host: true,
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
