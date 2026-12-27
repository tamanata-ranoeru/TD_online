import { describe, expect, it } from "vitest";
import { createCamera, type View } from "./camera";

const FRAME = 1 / 60;

/** 世界の (x, y) が、画面のどこに映るか */
const toScreen = (
  view: View,
  x: number,
  y: number,
): { x: number; y: number } => {
  const dx = x - view.x;
  const dy = y - view.y;
  const cos = Math.cos(view.rotation);
  const sin = Math.sin(view.rotation);
  return {
    x: view.anchor.x + dx * cos - dy * sin,
    y: view.anchor.y + dx * sin + dy * cos,
  };
};

describe("createCamera", () => {
  it("歩いている間は、向いているほうが画面の上になる", () => {
    const camera = createCamera();
    for (const angle of [0, 1, 4]) {
      const target = { x: 100, y: 80, angle, isRolling: false };
      const view = camera.update(target, FRAME);
      const ahead = toScreen(
        view,
        100 + Math.cos(angle) * 10,
        80 + Math.sin(angle) * 10,
      );
      expect(ahead.x).toBeCloseTo(view.anchor.x);
      expect(ahead.y).toBeCloseTo(view.anchor.y - 10);
    }
  });

  it("転がっている間は画面が動かず、止まると追いつく", () => {
    const camera = createCamera();
    const start = { x: 100, y: 80, angle: 0, isRolling: false };
    const before = camera.update(start, FRAME);
    const rolling = { x: 150, y: 90, angle: 2, isRolling: true };
    const during = camera.update(rolling, FRAME);
    expect(during.x).toBeCloseTo(before.x);
    expect(during.y).toBeCloseTo(before.y);
    expect(during.rotation).toBeCloseTo(before.rotation);

    const stopped = { ...rolling, isRolling: false };
    let after = camera.update(stopped, FRAME);
    expect(after.rotation).toBeCloseTo(before.rotation, 0);
    for (let i = 0; i < 120; i++) after = camera.update(stopped, FRAME);
    expect(after.x).toBeCloseTo(150);
    expect(after.rotation).toBeCloseTo(-2 - Math.PI / 2);
  });

  it("転がって遠くへ行っても、画面の外へは出ない", () => {
    const camera = createCamera();
    camera.update({ x: 100, y: 80, angle: 0, isRolling: false }, FRAME);
    const far = { x: 450, y: 80, angle: 0, isRolling: true };
    const at = toScreen(camera.update(far, FRAME), far.x, far.y);
    expect(at.y).toBeCloseTo(36);
  });
});
