# ゲーム: TD_online

<!-- 1〜2行でゲームの概要を書く。例: 16x16 ドットのオンライン対戦タワーディフェンス。Godot 4 で開発。 -->

## フォルダ

- `.devcontainer/` 開発コンテナの設定。ツールは `Dockerfile` の [個別] 欄に追加する
- `docs/specs/` 仕様書
- `assets/sprites/` 画像素材(一覧は `assets/sprites/CATALOG.md`)
- `assets/audio/` 音素材(一覧は `assets/audio/CATALOG.md`)
- `STYLE_GUIDE.md` このゲームの絵と音のルール

## 開発コマンド

<!-- エンジンが決まったら書く。例:
- 実行: godot --path .
- テスト: godot --headless -s addons/gut/gut_cmdln.gd
-->

## このプロジェクト固有のルール

- API キーは `.devcontainer/.env` に書く。このファイルは git に入れない(項目を増やしたら `.env.example` にも追記する)
- シェルスクリプトの改行は LF のままにする(`.gitattributes` で指定済み。CRLF だとコンテナ内で動かない)
- Claude Code の個人設定は `.claude/settings.local.json` に書く(git に入れない)

<!-- 例: 敵キャラは必ず 4 方向。通信の形式は変えない。 -->
