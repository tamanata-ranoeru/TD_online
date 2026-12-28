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
  it("始まりは、向いているほうが画面の上になる", () => {
    for (const angle of [0, 1, 4]) {
      const target = {
        x: 100,
        y: 80,
        angle,
        isRolling: false,
        blownAngle: null,
      };
      const view = createCamera().update(target, FRAME);
      const ahead = toScreen(
        view,
        100 + Math.cos(angle) * 10,
        80 + Math.sin(angle) * 10,
      );
      expect(ahead.x).toBeCloseTo(view.anchor.x);
      expect(ahead.y).toBeCloseTo(view.anchor.y - 10);
    }
  });

  it("回ると、画面は遅れてゆっくり付いてくる", () => {
    const camera = createCamera();
    const start = {
      x: 100,
      y: 80,
      angle: 0,
      isRolling: false,
      blownAngle: null,
    };
    const before = camera.update(start, FRAME).rotation;
    const turned = { ...start, angle: 1 };
    let view = camera.update(turned, FRAME);
    expect(before - view.rotation).toBeGreaterThan(0);
    expect(before - view.rotation).toBeLessThan(0.1);
    for (let i = 0; i < 240; i++) view = camera.update(turned, FRAME);
    expect(before - view.rotation).toBeCloseTo(1);
  });

  it("転がっている間は、向きは止まり、位置は遅れて付いていく", () => {
    const camera = createCamera();
    const start = {
      x: 100,
      y: 80,
      angle: 0,
      isRolling: false,
      blownAngle: null,
    };
    const before = camera.update(start, FRAME);
    const rolling = {
      x: 150,
      y: 80,
      angle: 2,
      isRolling: true,
      blownAngle: null,
    };
    const first = camera.update(rolling, FRAME);
    expect(first.rotation).toBeCloseTo(before.rotation);
    expect(first.x).toBeGreaterThan(100);
    expect(first.x).toBeLessThan(110);
    let later = first;
    for (let i = 0; i < 20; i++) later = camera.update(rolling, FRAME);
    expect(later.x).toBeGreaterThan(first.x + 20);
    expect(later.rotation).toBeCloseTo(before.rotation);
  });

  it("仲間に飛ばされると、止まるまで、飛ばされた向きへ回る。跳ね返っても変えない", () => {
    const camera = createCamera();
    const start = {
      x: 200,
      y: 80,
      angle: 0,
      isRolling: false,
      blownAngle: null,
    };
    const before = camera.update(start, FRAME).rotation;
    const flying = { ...start, isRolling: true };
    let view = camera.update({ ...flying, blownAngle: Math.PI / 2 }, FRAME);
    expect(before - view.rotation).toBeGreaterThan(0);
    expect(before - view.rotation).toBeLessThan(0.08);
    for (let i = 0; i < 60; i++) view = camera.update(flying, FRAME);
    expect(before - view.rotation).toBeGreaterThan(1.4);
    expect(before - view.rotation).toBeLessThan(Math.PI / 2);
    for (let i = 0; i < 240; i++) view = camera.update(start, FRAME);
    expect(before - view.rotation).toBeCloseTo(0);
  });

  it("止まると、今の位置と向きに追いつく", () => {
    const camera = createCamera();
    camera.update(
      { x: 100, y: 80, angle: 0, isRolling: false, blownAngle: null },
      FRAME,
    );
    const rolling = {
      x: 150,
      y: 90,
      angle: 2,
      isRolling: true,
      blownAngle: null,
    };
    const during = camera.update(rolling, FRAME);
    const stopped = { ...rolling, isRolling: false, blownAngle: null };
    let after = camera.update(stopped, FRAME);
    expect(Math.abs(after.rotation - during.rotation)).toBeLessThan(0.5);
    for (let i = 0; i < 300; i++) after = camera.update(stopped, FRAME);
    expect(after.x).toBeCloseTo(150);
    expect(after.rotation).toBeCloseTo(-2 - Math.PI / 2);
  });

  it("転がって遠くへ行っても、画面の外へは出ない", () => {
    const camera = createCamera();
    camera.update(
      { x: 100, y: 80, angle: 0, isRolling: false, blownAngle: null },
      FRAME,
    );
    const far = { x: 450, y: 80, angle: 0, isRolling: true, blownAngle: null };
    const at = toScreen(camera.update(far, FRAME), far.x, far.y);
    expect(at.y).toBeCloseTo(36);
  });
});
