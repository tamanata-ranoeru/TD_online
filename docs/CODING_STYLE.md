# コーディング規約

TypeScript で一般的な書き方にそろえる。機械で確認できることはツールに任せ、この文書にはツールで確認できないことだけを書く。

## ツールで守ること

| 対象 | ツール | 設定 |
|---|---|---|
| 型の厳しさ | TypeScript | `tsconfig.json` で `strict: true`、`noUncheckedIndexedAccess: true` |
| 書き方の誤り | ESLint(typescript-eslint) | `strictTypeChecked` と `stylisticTypeChecked` |
| 見た目(インデント・引用符など) | Prettier | 既定値のまま(2 スペース、ダブルクォート、セミコロンあり) |

- 見た目の好みは議論しない。Prettier の出力に従う
- ESLint の警告を無視するときは、理由をコメントに書く: `// eslint-disable-next-line <規則名> -- 理由`
- コミット前に `npm run lint` と `npm test` が通ること

## 名前の付け方

| 対象 | 書き方 | 例 |
|---|---|---|
| 変数・関数・メソッド | camelCase | `dealWeapons`, `attackCount` |
| クラス・型・interface・enum | PascalCase | `Player`, `WeaponKind` |
| 定数(モジュール直下の変わらない値) | UPPER_SNAKE_CASE | `MAX_PLAYERS`, `TICK_RATE` |
| ファイル | kebab-case | `enemy-spawner.ts` |
| 真偽値 | `is` / `has` / `can` で始める | `isAlive`, `canAfford` |

- 略語も単語として扱う: `PeerId`, `httpUrl`(`PeerID`, `HTTPURL` にしない)
- interface に `I` を付けない(`IPlayer` にしない)

## 型

- `any` を使わない。わからない値は `unknown` で受けて、確かめてから使う
- 通信で受け取ったデータは、型を確かめてから使う(壊れたデータで落ちないため。チート対策ではない)
- 型アサーション(`as`)と non-null アサーション(`!`)はなるべく使わない
- オブジェクトの形は `type` で書く。クラスに実装させる約束事だけ `interface` にする
- 種類で分かれるデータは、`kind` などの共通の項目で区別する型(判別共用体)にする

  ```ts
  type GameEvent =
    | { kind: "hit"; attackerId: PlayerId; targetId: PlayerId; pushX: number; pushY: number; tick: number }
    | { kind: "eliminated"; playerId: PlayerId; reason: "attack" | "outOfCircle"; tick: number }
    | { kind: "circleChosen"; size: "large" | "medium" | "small"; insideIds: PlayerId[]; tick: number };
  ```

- `enum` は使わず、文字列リテラルの共用体か `as const` のオブジェクトにする

## モジュール

- `export default` を使わず、名前付き export にする
- 1 ファイル 1 つの役割にする。目安は 300 行まで
- import は相対パスで書き、フォルダをまたぐときはそのフォルダの `index.ts` から取り込む

## 書き方

- `const` を基本にし、再代入するときだけ `let`。`var` は使わない
- 比較は `===` / `!==`
- 非同期は `async` / `await` で書く。Promise を放置しない(ESLint の `no-floating-promises` が見張る)
- 早めに `return` して、入れ子を浅くする
- コメントには「なぜそうしたか」を書く。「何をしているか」はコードで伝える
- 公開する関数・型には、必要なら TSDoc(`/** ... */`)で説明を書く

## このゲーム固有の決まり

### シミュレーションと描画・通信を分ける

- `src/sim/` はゲームの計算だけを置く。PixiJS・PeerJS・DOM を import しない
- `src/sim/` のコードは Node 上で Vitest でテストできること

### 同じ入力から同じ結果を出す

テストと試合の記録の再現のため(`docs/ARCHITECTURE.md`)。ブラウザどうしで結果をそろえるためではない(そろえるものはホストが決めて配る)。

- 時間は固定の刻み(tick)で進める。`Date.now()` や `requestAnimationFrame` の経過時間をシミュレーションに使わない
- 乱数は `Math.random()` を使わず、シード付きの乱数を使う
- 三角関数は使ってよい

### 数値をコードに直接書かない

- 調整しうる数値(速さ・時間・武器の性能・円の大きさ・得点など)は `src/data/` に置き、名前を付けて使う
- コードに直接書いてよいのは、0・1 や配列の添字のように意味が自明なものだけ

### 通信

- 送るメッセージは判別共用体で定義し、1 か所(`src/net/messages.ts`)にまとめる
- 送るメッセージは `docs/NETWORK.md` の一覧に従う。一覧にないものを足すときは、先に一覧を直す
- 誰が決めるかは `docs/ARCHITECTURE.md` に従う
  - 本人が決めるもの(自分の位置)は、ホストは確かめずにそのまま受け入れる
  - ホストが決めるもの(武器・当たり判定・円の中にいたか・得点)は、ホストが判定する。これはルールどおりに決めるためで、チート対策ではない
- チートは防がない。友達同士で遊ぶ前提なので、不正な報告を見つける仕組みは作らない

## テスト

方針は `docs/TESTING.md`。

- テストファイルは対象と同じフォルダに `*.test.ts` で置く
- `src/sim/` に手を入れたら、そのテストを書く
