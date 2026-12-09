# ゲーム: TD_online

2〜4人の協力型タワーディフェンス。ブラウザで遊ぶ。プレイヤー同士は P2P で通信する。

## 技術スタック

- TypeScript(ゲームエンジンは使わない)、ビルドは Vite
- 描画: PixiJS(WebGL)。敵 1000 体規模を想定
- 通信: WebRTC DataChannel(接続の仲介は PeerJS)
- 同期: ホストが判定する方式。ゲームの計算はホストだけが行い、他のプレイヤーは操作を送る
  - 敵の位置は毎回送らない。ホストは「出現(時刻・経路・速さ)」「ダメージ」「撃破」などの出来事を配り、各ブラウザが敵の位置を計算する
  - ずれの補正用に、全体の状態をときどき配る
- タワーの攻撃対象は、マップをマス目に区切って近くの敵だけを探す(全部の敵との距離を毎回測らない)
- テスト: Vitest

## フォルダ

```
TD_online/
├── .devcontainer/      開発コンテナの設定。ツールは Dockerfile の [個別] 欄に追加する
├── docs/
│   ├── ARCHITECTURE.md 設計(コマンドとイベント、sim・net・render の役割)
│   ├── CODING_STYLE.md コーディング規約(コードを書く前に読む)
│   └── specs/          仕様書。最初に作る範囲は specs/mvp.md
├── STYLE_GUIDE.md      このゲームの絵と音のルール
├── assets/             素材。Vite の publicDir にしてそのまま配信する
│   ├── sprites/        画像(一覧は CATALOG.md)
│   └── audio/          音(一覧は CATALOG.md)
├── index.html
└── src/
    ├── main.ts         入口。sim・net・render・ui を組み立てる
    ├── data/           タワー・敵・ステージの数値(コードではなくデータ)
    ├── sim/            ゲームの計算。tick で進む世界、敵、タワー、所持金、操作の検証
    ├── net/            通信。PeerJS の接続、ホスト側、参加者側、メッセージ定義(messages.ts)
    ├── render/         PixiJS での描画。sim の状態を読んで絵にするだけ
    └── ui/             ロビー・所持金表示などの画面(DOM)
```

### 依存の向き

- `sim` は `data` 以外の何にも依存しない(PixiJS・PeerJS・DOM を import しない)
- `net`・`render`・`ui` は `sim` を使ってよいが、お互いを import しない
- これらをつなぐのは `main.ts` だけ
- フォルダをまたぐ import は、そのフォルダの `index.ts` から行う

## 開発コマンド

<!-- エンジンが決まったら書く。例:
- 実行: godot --path .
- テスト: godot --headless -s addons/gut/gut_cmdln.gd
-->

## このプロジェクト固有のルール

- API キーは `.devcontainer/.env` に書く。このファイルは git に入れない(項目を増やしたら `.env.example` にも追記する)
- シェルスクリプトの改行は LF のままにする(`.gitattributes` で指定済み。CRLF だとコンテナ内で動かない)
- Claude Code の個人設定は `.claude/settings.local.json` に書く(git に入れない)
- ゲームの計算(`src/sim/`)は描画・通信から切り離し、ブラウザなしで Node 上でテストできるようにする

## ゲームのルール

- マップは全員で共有する。どのプレイヤーもマップのどこにでもタワーを置ける
- お金はプレイヤーごとに別々に持つ
