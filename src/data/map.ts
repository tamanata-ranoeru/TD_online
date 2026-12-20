import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./game-config";

const WIDTH = SCREEN_WIDTH * 3;
const HEIGHT = SCREEN_HEIGHT * 3;

/** 試作のマップ。巣穴は真ん中。岩は通れないが、視界は遮らない */
export const MAP = {
  width: WIDTH,
  height: HEIGHT,
  nest: { x: WIDTH / 2, y: HEIGHT / 2, radius: 36 },
  rocks: [
    { x: 560, y: 300, radius: 20 },
    { x: 890, y: 290, radius: 24 },
    { x: 590, y: 530, radius: 24 },
    { x: 860, y: 545, radius: 18 },
    { x: 720, y: 170, radius: 26 },
    { x: 700, y: 660, radius: 22 },
    { x: 400, y: 190, radius: 26 },
    { x: 390, y: 420, radius: 22 },
    { x: 420, y: 650, radius: 26 },
    { x: 1040, y: 160, radius: 22 },
    { x: 1060, y: 400, radius: 26 },
    { x: 1030, y: 660, radius: 24 },
    { x: 190, y: 290, radius: 26 },
    { x: 200, y: 560, radius: 24 },
    { x: 1250, y: 270, radius: 24 },
    { x: 1260, y: 550, radius: 28 },
  ],
};
