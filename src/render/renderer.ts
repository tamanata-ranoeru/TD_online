import { Application, Graphics } from "pixi.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";

/** 画面に収まる最大の整数倍。最低でも 1 倍 */
export function integerScale(
  availableWidth: number,
  availableHeight: number,
): number {
  return Math.max(
    1,
    Math.floor(
      Math.min(availableWidth / SCREEN_WIDTH, availableHeight / SCREEN_HEIGHT),
    ),
  );
}

/**
 * 基準の解像度で描くキャンバスを作り、container に収まる整数倍で拡大して表示する。
 * 拡大は CSS(image-rendering: pixelated)に任せ、ドット絵をぼかさない。
 */
export async function createRenderer(
  container: HTMLElement,
): Promise<Application> {
  const app = new Application();
  await app.init({
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    background: "#10141f",
    antialias: false,
    roundPixels: true,
    resolution: 1,
  });
  container.appendChild(app.canvas);

  const fit = (): void => {
    const scale = integerScale(container.clientWidth, container.clientHeight);
    app.canvas.style.width = `${String(SCREEN_WIDTH * scale)}px`;
    app.canvas.style.height = `${String(SCREEN_HEIGHT * scale)}px`;
  };
  fit();
  window.addEventListener("resize", fit);

  // 仮の拠点。動作確認用で、後で本物の描画に置き換える
  const base = new Graphics()
    .rect(0, SCREEN_HEIGHT - 12, SCREEN_WIDTH, 12)
    .fill("#3a6ea5");
  app.stage.addChild(base);

  return app;
}
