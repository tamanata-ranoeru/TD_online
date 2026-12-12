#!/usr/bin/env bash
# [共通] コンテナ作成時に一度だけ実行: Claude の環境が動く条件を確認する
set -uo pipefail
echo "== post-create =="

# Claude Code 本体(ネイティブ版)。~/.local/bin に vscode ユーザーの持ち物として入るので自動更新が効く
# (devcontainer の feature は root で npm に入れるため、自動更新が失敗する)
if [ ! -x "$HOME/.local/bin/claude" ]; then
  echo "== Claude Code をインストール"
  curl -fsSL https://claude.ai/install.sh | bash || echo "WARN: Claude Code のインストールに失敗しました"
fi
export PATH="$HOME/.local/bin:$PATH"

for cmd in claude python3 uvx git; do
  if command -v "$cmd" >/dev/null 2>&1; then echo "OK: $cmd"; else echo "WARN: $cmd が見つかりません"; fi
done

vault="${OBSIDIAN_VAULT:-/vault}"
if [ -d "$vault" ] && [ -w "$vault" ]; then
  mkdir -p "$vault/${OBSIDIAN_LOG_SUBDIR:-09_Claude_Logs}"
  echo "OK: Obsidian vault -> $vault"
else
  echo "WARN: $vault に書き込めません(ホストの OBSIDIAN_GAME_VAULT を確認)"
fi

for key in PIXELLAB_SECRET ELEVENLABS_API_KEY; do
  if [ -n "${!key:-}" ]; then echo "OK: $key"; else echo "WARN: $key が未設定(.devcontainer/.env)"; fi
done
