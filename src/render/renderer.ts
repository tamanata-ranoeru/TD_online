import { Application } from "pixi.js";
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
 * container に収まる整数倍の大きさでキャンバスを作り、絵を整数倍に拡大して描く。
 * 小さなキャンバスを CSS で拡大すると、位置が基準の解像度の 1 ドット単位に丸められ、
 * 動きがガタガタに見える。拡大後の大きさで描けば、位置は画面の 1 ピクセル単位で動ける
 * (rules.md: 見た目はドット絵だが、動きはマス目に縛られない)。
 * 絵がぼけないよう、テクスチャは nearest で拡大する(sprites.ts)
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
    // 拡大後の画面のピクセルに合わせて丸める。にじみを防ぐため
    roundPixels: true,
    resolution: 1,
  });
  container.appendChild(app.canvas);

  const fit = (): void => {
    const scale = integerScale(container.clientWidth, container.clientHeight);
    app.renderer.resize(SCREEN_WIDTH * scale, SCREEN_HEIGHT * scale);
    app.stage.scale.set(scale);
  };
  fit();
  window.addEventListener("resize", fit);

  return app;
}
