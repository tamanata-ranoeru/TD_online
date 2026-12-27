# ゲーム: TD_online

**企画を作り直し、試作で確かめているところ。** 企画とルールは `docs/specs/concept.md` を正とする。`docs/` のほかの文書と `STYLE_GUIDE.md` には前の企画の内容が残っているので、食い違ったら `concept.md` に従う。

複数人で協力するパーティーゲーム。**押し寄せる大群から 2 分間生き残れ。爆弾を転がして、敵も仲間も吹き飛ばせ。全員倒れたら終わり。**
コンセプトは **「爆弾で飛び回り、助けようとして裏目に出るのを、みんなで笑う」**。ルールに迷ったら、**普通に遊んでいて笑える事故が起きる** ほうを選ぶ。最適な手順を探す真面目なゲームに寄せない。
PC とスマホのブラウザで遊ぶ。最初の試作は、1 台のキーボードを複数人で囲んで遊ぶ(通信なし)。本番は 1 人 1 台で、プレイヤー同士は P2P で通信する。テーマとタイトルは未定(リポジトリの名前は TD_online のまま)。

## 技術スタック

- TypeScript(ゲームエンジンは使わない)、ビルドは Vite
- 描画: PixiJS(WebGL)
- 通信: WebRTC DataChannel(接続の仲介は PeerJS)
  - 接続の形はスター型(星形)。ホストが中心になり、参加者はホストとだけつながる。参加者同士はつながない
  - 参加者同士のやり取りも、すべてホストを経由する
  - ICE(接続経路の探索)に使う STUN・TURN は Cloudflare のものを使う。PeerJS の `config.iceServers` に渡す
    - STUN: `stun:stun.cloudflare.com:3478`(認証不要)
    - TURN: Cloudflare Realtime の TURN。認証情報は有効期限付きで、Cloudflare の API で発行する。試作には入れず、後で追加する
    - TURN を発行する API トークンはブラウザのコードに入れない。小さなサーバー(Cloudflare Workers など)で発行して、ブラウザはそこから受け取る
    - 配信者モードのホストは TURN の中継だけを使い、IP アドレスを参加者に見せない(`docs/specs/rules.md` の「安全と通信のトラブル」)。TURN は配信向けの機能より前に入れる
- 同期: 新しい企画での分担は未定。試作で笑えると分かってから決める(`docs/ARCHITECTURE.md` と `docs/NETWORK.md` は前の企画のもの)
  - チートは防がない(友達同士で遊ぶ前提)
- 見た目はドット絵だが、動きはマス目に縛られず自由に動く。画面は横長で、基準の解像度は 480×270(整数倍で拡大)
- 試作は見下ろしの 2D。sim は平面で計算し、立体に見せるのは render だけ
- 当たり判定は、素直に全部の組み合わせを調べる。1 つの関数にまとめておく
- テスト: Vitest

## フォルダ

```
TD_online/
├── .devcontainer/      開発コンテナの設定。ツールは Dockerfile の [個別] 欄に追加する
├── docs/
│   ├── ARCHITECTURE.md 設計(誰が何を決めるか、sim・net・render の役割)
│   ├── NETWORK.md      送るメッセージの一覧と送り方
│   ├── CODING_STYLE.md コーディング規約(コードを書く前に読む)
│   ├── TESTING.md      テストの方針
│   ├── TODO.md         やることの一覧
│   └── specs/          仕様書。企画と遊びのルールは specs/concept.md、部屋・配信・安全・売り方は specs/rules.md
├── STYLE_GUIDE.md      このゲームの絵と音のルール
├── assets/             素材。Vite の publicDir にしてそのまま配信する
│   ├── sprites/        画像(一覧は CATALOG.md)
│   └── audio/          音(一覧は CATALOG.md)
├── index.html
└── src/
    ├── main.ts         入口。sim・net・render・ui を組み立てる
    ├── data/           プレイヤー・爆弾・敵・群れの数値(コードではなくデータ)
    ├── sim/            ゲームの計算。tick で進む世界、プレイヤー、爆弾、爆風、敵、当たり判定
    ├── net/            通信。PeerJS の接続、ホスト側、参加者側、メッセージ定義(messages.ts)
    ├── render/         PixiJS での描画。sim の状態を読んで絵にするだけ
    └── ui/             タイトル・残り時間・結果などの画面(DOM)
```

### 依存の向き

- `sim` は `data` 以外の何にも依存しない(PixiJS・PeerJS・DOM を import しない)
- `net`・`render`・`ui` は `sim` を使ってよいが、お互いを import しない
- これらをつなぐのは `main.ts` だけ
- フォルダをまたぐ import は、そのフォルダの `index.ts` から行う

## 開発コマンド

- コマンドは `package.json` の scripts を見る。コミット前に `npm run lint` と `npm test` を通す
- 依存の向き(上の「依存の向き」)と、sim で `Math.random`・`Date.now` を使わない決まりは、ESLint(`eslint.config.js`)が見張る
- Markdown(`docs/` など)は Prettier の対象外。表を手で整えるため

## このプロジェクト固有のルール

- API キーは `.devcontainer/.env` に書く。このファイルは git に入れない(項目を増やしたら `.env.example` にも追記する)
- シェルスクリプトの改行は LF のままにする(`.gitattributes` で指定済み。CRLF だとコンテナ内で動かない)
- Claude Code の個人設定は `.claude/settings.local.json` に書く(git に入れない)
- ゲームの計算(`src/sim/`)は描画・通信から切り離し、ブラウザなしで Node 上でテストできるようにする

## ゲームのルール

詳しくは `docs/specs/concept.md`。確定したルールはまだない。【案】は変えやすく作り、「未決定」は推測で決めずに質問する。

- 全員で協力し、2 分間を耐え抜けば勝ち。全員が倒れたら負け。守る拠点、お金、強化はない
- 操作は 2 ボタンだけ。自機は止まっている間ずっと回転し、1 つ目を押している間は向いているほうへ進む。2 つ目で爆弾を転がす
- 爆弾は敵か味方に当たると爆発する。壁では跳ね返る
- 爆風は敵も味方も吹き飛ばすだけ。飛んだ先で誰かにぶつかると、ぶつかったもの同士が倒れる。**敵と味方で爆風の扱いを変えない**
- 倒れた味方は、仲間がタッチすると復活する
- 調整しうる数値はすべて `src/data/` に置く(コードに直接書かない)
