import type { Application } from "pixi.js";
import { SCREEN_WIDTH } from "../data";
import type { GameEvent, Point, World } from "../sim";
import { commanderPointAt, createCommanderView } from "./commander";
import { createEffects } from "./effects";
import { createThirdPersonView } from "./third-person";

export type Scene = {
  /**
   * viewerId の人の画面を描く。司令なら地図と監視カメラ、外なら三人称。yaw はカメラの向き。
   * alpha は、前の tick から今の tick までのどこを描くか(0〜1)
   */
  draw(
    world: World,
    viewerId: number,
    yaw: number,
    alpha: number,
    elapsedSeconds: number,
  ): void;
  addEvents(events: readonly GameEvent[]): void;
  /** 新しい試合の前に、残っている演出を消す */
  reset(): void;
  /** 司令席で、この扉の監視カメラをしばらく映す */
  watchDoor(tile: number): void;
  /** 司令席の画面で押した場所の、マップの位置。マップの外なら null */
  mapPointAt(world: World, clientX: number, clientY: number): Point | null;
};

/** sim の世界を読んで描く。世界は書き換えない。試作の絵は四角と丸だけ(docs/specs/mvp.md) */
export function createScene(app: Application): Scene {
  const views = {
    thirdPerson: createThirdPersonView(),
    commander: createCommanderView(),
  };
  for (const { layer } of Object.values(views)) {
    layer.visible = false;
    app.stage.addChild(layer);
  }
  const effects = createEffects();

  return {
    addEvents(events) {
      effects.add(events);
    },
    reset() {
      effects.clear();
      views.commander.reset();
    },
    draw(world, viewerId, yaw, alpha, elapsedSeconds) {
      const viewer = world.players.find((p) => p.id === viewerId);
      if (viewer === undefined) return;
      const shown =
        viewer.status.kind === "seated" ? "commander" : "thirdPerson";
      for (const [name, { layer }] of Object.entries(views)) {
        layer.visible = name === shown;
      }
      const list = effects.advance(elapsedSeconds);
      views[shown].draw({
        world,
        viewer,
        yaw,
        alpha,
        effects: list,
        elapsedSeconds,
      });
    },
    watchDoor(tile) {
      views.commander.watch(tile);
    },
    mapPointAt(world, clientX, clientY) {
      const rect = app.canvas.getBoundingClientRect();
      const scale = SCREEN_WIDTH / rect.width;
      return commanderPointAt(world, {
        x: (clientX - rect.left) * scale,
        y: (clientY - rect.top) * scale,
      });
    },
  };
}
