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

/** 巣穴と種の山(拠点)。土の山に巣穴の口と、ひまわりの種 */
function seedPile(radius: number): Texture {
  const size = radius * 2 + 1;
  return pixelTexture(size, size, (paint) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - radius, y - radius);
        if (d > radius + 0.3) continue;
        const isEdge = d > radius - 1.2;
        // 上が明るい土の山
        const light = (radius - (y - radius)) / (radius * 2);
        const body =
          light > 0.6 ? "#b08a5a" : light > 0.35 ? "#9a7548" : "#7d5c38";
        paint(x, y, isEdge ? "#3d2a18" : body);
      }
    }
    // 巣穴の口
    const holeY = Math.round(radius * 1.35);
    for (let y = -4; y <= 4; y++) {
      for (let x = -7; x <= 7; x++) {
        if ((x * x) / 49 + (y * y) / 16 > 1) continue;
        paint(radius + x, holeY + y, y < -2 ? "#3d2a18" : "#1a120a");
      }
    }
    // ひまわりの種(決まった位置に散らす)
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996;
      const r = Math.sqrt(i / 26) * radius * 0.75;
      const sx = Math.round(radius + Math.cos(angle) * r);
      const sy = Math.round(radius * 0.8 + Math.sin(angle) * r * 0.7);
      if (Math.hypot(sx - radius, sy - holeY) < 9) continue;
      paint(sx, sy, "#1e1e24");
      paint(sx, sy + 1, "#e8e4d8");
    }
  });
}

export type Textures = ReturnType<typeof createTextures>;

export function createTextures() {
  return {
    /** ハムスター。白で描いて、プレイヤーごとの色を tint で付ける */
    player: fromRows(
      [
        "..KK....KK..",
        ".KPWK..KWPK.",
        ".KWWWKKWWWK.",
        "KWWWWWWWWWWK",
        "KWWEWWWWEWWK",
        "KWCWWKKWWCWK",
        "KWWWWWWWWWWK",
        ".KWWWWWWWWK.",
        ".KWWWWWWWWK.",
        "..KWKKKKWK..",
        "..KK....KK..",
      ],
      { K: "#1a1a24", W: "#ffffff", E: "#1a1a24", P: "#ffc0c8", C: "#ffb0b0" },
    ),
    /** 子分のネズミ。青みがかった灰色、ピンクの長いしっぽ、緑の風呂敷 */
    smallEnemy: fromRows(
      [
        ".KK..........",
        "KPPK...KKKK..",
        "KPGGK.KFfFFK.",
        ".KGGGKFFFfFK.",
        "KEGGGGKFfFFK.",
        "KGGGGGGKKKK..",
        "NKGGGGGGGGK..",
        ".KKGGGGKGGKTT",
        "..KK..KK.KK.T",
      ],
      {
        K: "#1a1a24",
        G: "#7f8fa6",
        P: "#f4a7b9",
        E: "#101018",
        N: "#f4a7b9",
        F: "#3f9b4a",
        f: "#d8f0c8",
        T: "#f4a7b9",
      },
    ),
    /** 爆弾ネズミ。背中に黒くて丸い爆弾 */
    bomberEnemy: fromRows(
      [
        ".........Y...",
        ".KK.....Y....",
        "KPPK...KKK...",
        "KPGGK.KBBBK..",
        ".KGGGKBWBBBK.",
        "KEGGGGKBBBBK.",
        "KGGGGGGKBBK..",
        "NKGGGGGGGGK..",
        ".KKGGGGKGGKTT",
        "..KK..KK.KK.T",
      ],
      {
        K: "#1a1a24",
        G: "#7f8fa6",
        P: "#f4a7b9",
        E: "#101018",
        N: "#f4a7b9",
        B: "#26262e",
        W: "#8a8aa0",
        Y: "#ffcc33",
        T: "#f4a7b9",
      },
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
    /** ネズミ団の火薬樽 */
    barrel: fromRows(
      [
        ".KKKKKKKKK.",
        "KbbbbbbbbbK",
        "KKKKKKKKKKK",
        "KbbbRRRbbbK",
        "KbbRRbRRbbK",
        "KbbbRRRbbbK",
        "KKKKKKKKKKK",
        "KbbbbbbbbbK",
        ".KKKKKKKKK.",
      ],
      { K: "#3a2414", b: "#a0642c", R: "#d83a2a" },
    ),
    /** お金(ひまわりの種) */
    coin: fromRows(
      ["..K..", ".KWK.", "KWKWK", "KWKWK", "KWKWK", ".KWK.", "..K.."],
      { K: "#1e1e24", W: "#e8e4d8" },
    ),
    base: seedPile(32),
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
