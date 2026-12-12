import { Texture } from "pixi.js";

/**
 * 仮の絵。素材ができるまで、小さなドット絵をコードで描いて使う。
 * 本物の素材(assets/sprites)ができたら、ここを読み込みに差し替える
 */

type Paint = (x: number, y: number, color: string) => void;

function pixelTexture(
  width: number,
  height: number,
  draw: (paint: Paint) => void,
): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("canvas の 2D が使えない");
  draw((x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  });
  const texture = Texture.from(canvas);
  texture.source.scaleMode = "nearest";
  return texture;
}

/** 文字の並びで描く。'.' は透明 */
function fromRows(rows: string[], palette: Record<string, string>): Texture {
  const width = Math.max(...rows.map((row) => row.length));
  return pixelTexture(width, rows.length, (paint) => {
    rows.forEach((row, y) => {
      // 絵の文字は ASCII だけなので、1 文字ずつに分けてよい
      Array.from(row).forEach((char, x) => {
        const color = palette[char];
        if (color !== undefined) paint(x, y, color);
      });
    });
  });
}

/** 丸い体。縁取り・体・つや・目 */
function blob(
  radius: number,
  colors: { outline: string; body: string; shine: string },
  isAngry: boolean,
): Texture {
  const size = radius * 2 + 1;
  return pixelTexture(size, size, (paint) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - radius, y - radius);
        if (d > radius + 0.3) continue;
        paint(x, y, d > radius - 0.9 ? colors.outline : colors.body);
      }
    }
    const shine = Math.max(1, Math.round(radius / 3));
    paint(radius - shine, radius - shine - 1, colors.shine);
    paint(radius - shine - 1, radius - shine, colors.shine);
    const eyeY = radius;
    const eyeDx = Math.max(1, Math.round(radius / 2.5));
    for (const dx of [-eyeDx, eyeDx]) {
      paint(radius + dx, eyeY, "#ffffff");
      paint(radius + dx, eyeY + 1, "#101018");
    }
    if (isAngry) {
      paint(radius - eyeDx - 1, eyeY - 1, colors.outline);
      paint(radius + eyeDx + 1, eyeY - 1, colors.outline);
    }
  });
}

export type Textures = ReturnType<typeof createTextures>;

export function createTextures() {
  return {
    /** 白で描いて、プレイヤーごとの色を tint で付ける */
    player: fromRows(
      [
        "...KKKKK...",
        "..KWWWWWK..",
        ".KWWWWWWWK.",
        ".KWEWWWEWK.",
        ".KWEWWWEWK.",
        "..KWWWWWK..",
        ".KKWWWWWKK.",
        "KWKWWWWWKWK",
        "K.KWWWWWK.K",
        "..KWWKWWK..",
        "..KWK.KWK..",
        "..KK...KK..",
      ],
      { K: "#1a1a24", W: "#ffffff", E: "#1a1a24" },
    ),
    smallEnemy: blob(
      5,
      { outline: "#1d4d2a", body: "#4fbf5a", shine: "#b6f5a8" },
      false,
    ),
    bigEnemy: blob(
      9,
      { outline: "#3b1d4d", body: "#9a4fc0", shine: "#e2b6f5" },
      true,
    ),
    bomb: fromRows(
      [
        "....Y..",
        "...Y...",
        "..KKK..",
        ".KKKKK.",
        "KKWKKKK",
        "KWKKKKK",
        "KKKKKKK",
        ".KKKKK.",
        "..KKK..",
      ],
      { K: "#22222c", W: "#8a8aa0", Y: "#ffcc33" },
    ),
    coin: fromRows([".YYY.", "YyWyY", "YyyyY", "YyyyY", ".YYY."], {
      Y: "#b8860b",
      y: "#ffd84a",
      W: "#fff6c0",
    }),
    base: fromRows(
      [
        "K.K.K......K.K.K",
        "KSKSK......KSKSK",
        "KSSSKKKKKKKKSSSK",
        "KSSSSSSSSSSSSSSK",
        "KSsSSSsSSSsSSSsK",
        "KSSSSSSSSSSSSSSK",
        "KSSSsSSKKSSsSSSK",
        "KSSSSSKDDKSSSSSK",
        "KSsSSSKDDKSSSsSK",
        "KSSSSSKDDKSSSSSK",
        "KKKKKKKKKKKKKKKK",
      ],
      { K: "#1a1a24", S: "#8c95a8", s: "#6b7386", D: "#5a3a22" },
    ),
    rackSlot: fromRows(["KKKKKKKKK", "K.......K", "K.......K", "KKKKKKKKK"], {
      K: "#4a4030",
    }),
    shadow: pixelTexture(9, 3, (paint) => {
      for (let x = 1; x < 8; x++) paint(x, 0, "#00000066");
      for (let x = 0; x < 9; x++) paint(x, 1, "#00000088");
      for (let x = 1; x < 8; x++) paint(x, 2, "#00000066");
    }),
  };
}
