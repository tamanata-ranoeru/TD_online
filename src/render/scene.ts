import type { Application } from "pixi.js";
import { SCREEN_WIDTH } from "../data";
import type { GameEvent, Point, World } from "../sim";
import { commanderPointAt, createCommanderView } from "./commander";
import { createEffects } from "./effects";
import { createFirstPersonView } from "./first-person";
import { createTopDownView } from "./top-down";

export type Scene = {
  /**
   * viewerId の人の画面を描く。司令席にいればマップ全体、外なら view の見え方。
   * alpha は、前の tick から今の tick までのどこを描くか(0〜1)
   */
  draw(
    world: World,
    viewerId: number,
    view: "topDown" | "firstPerson",
    alpha: number,
    elapsedSeconds: number,
  ): void;
  addEvents(events: readonly GameEvent[]): void;
  /** 新しい試合の前に、残っている演出を消す */
  reset(): void;
  /** 司令席の画面で押した場所の、マップの位置。マップの外なら null */
  mapPointAt(world: World, clientX: number, clientY: number): Point | null;
};

/** sim の世界を読んで描く。世界は書き換えない。試作の絵は四角と丸だけ(docs/specs/mvp.md) */
export function createScene(app: Application): Scene {
  const views = {
    topDown: createTopDownView(),
    firstPerson: createFirstPersonView(),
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
    },
    draw(world, viewerId, view, alpha, elapsedSeconds) {
      const viewer = world.players.find((p) => p.id === viewerId);
      if (viewer === undefined) return;
      const shown = viewer.status.kind === "seated" ? "commander" : view;
      for (const [name, { layer }] of Object.entries(views)) {
        layer.visible = name === shown;
      }
      const list = effects.advance(elapsedSeconds);
      views[shown].draw({ world, viewer, alpha, effects: list });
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
