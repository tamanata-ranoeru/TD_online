// @ts-check
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

/** 他のフォルダの中身を直接 import する道(index.ts を通さない道)をふさぐ */
const deepImport = {
  regex: "^(\\.\\./)+(data|sim|net|render|ui)/.+",
  message:
    "フォルダをまたぐ import は、そのフォルダの index.ts から行う(CLAUDE.md)",
};

/**
 * @param {string[]} folders import してはいけないフォルダ
 * @param {string[]} packages import してはいけないパッケージ
 */
const forbid = (folders, packages = []) => ({
  "no-restricted-imports": [
    "error",
    {
      paths: packages.map((name) => ({
        name,
        message: "依存の向きに反する(CLAUDE.md)",
      })),
      patterns: [
        deepImport,
        ...folders.map((folder) => ({
          regex: `^(\\.\\./)+${folder}(/|$)`,
          message: `${folder} を import できない(CLAUDE.md の依存の向き)`,
        })),
      ],
    },
  ],
});

/** sim で使うとブラウザごとに結果がずれうるもの(docs/CODING_STYLE.md) */
const nondeterministic = [
  ["Math", "random", "シード付きの乱数を使う"],
  ["Date", "now", "時間は tick で数える"],
  ["performance", "now", "時間は tick で数える"],
  ...[
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "atan2",
    "sinh",
    "cosh",
    "tanh",
    "exp",
    "log",
    "pow",
  ].map((name) => ["Math", name, "事前に計算した表を使う"]),
].map(([object, property, why]) => ({
  object,
  property,
  message: `sim では使わない。${why}(docs/CODING_STYLE.md)`,
}));

export default defineConfig(
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.js"] },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: globals.browser,
    },
  },
  {
    // 型の取り決め: オブジェクトの形は type で書く(docs/CODING_STYLE.md)
    rules: {
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
    },
  },
  {
    // この設定ファイル自体は型の検査をしない(Node の型を入れないため)
    files: ["eslint.config.js"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },

  // 依存の向き
  {
    files: ["src/data/**/*.ts"],
    rules: forbid(
      ["sim", "net", "render", "ui", "main"],
      ["pixi.js", "peerjs"],
    ),
  },
  {
    files: ["src/sim/**/*.ts"],
    rules: {
      ...forbid(["net", "render", "ui", "main"], ["pixi.js", "peerjs"]),
      "no-restricted-properties": ["error", ...nondeterministic],
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "navigator",
          "localStorage",
          "sessionStorage",
          "requestAnimationFrame",
          "setTimeout",
          "setInterval",
        ].map((name) => ({
          name,
          message: "sim はブラウザに依存しない(Node 上でテストする)",
        })),
      ],
    },
  },
  {
    files: ["src/net/**/*.ts"],
    rules: forbid(["render", "ui", "main"], ["pixi.js"]),
  },
  {
    files: ["src/render/**/*.ts"],
    rules: forbid(["net", "ui", "main"], ["peerjs"]),
  },
  {
    files: ["src/ui/**/*.ts"],
    rules: forbid(["net", "render", "main"], ["pixi.js", "peerjs"]),
  },
  {
    files: ["src/main.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { ...deepImport, regex: "^\\./(data|sim|net|render|ui)/.+" },
          ],
        },
      ],
    },
  },

  prettier,
);
