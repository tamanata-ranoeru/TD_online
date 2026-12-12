#!/usr/bin/env bash
# [共通] claude-env のプラグインが無ければ入れる
# 新しい PC で初めてコンテナを作ったときだけ、VS Code が接続した後に手で実行する:
#   bash .devcontainer/post-attach.sh
# (Git の認証情報が使えるのは接続後のため。インストール済みなら何もしない)
set -uo pipefail

repo="${CLAUDE_ENV_REPO:-}"
market="${CLAUDE_ENV_MARKETPLACE:-claude-env}"
plugins="${CLAUDE_ENV_PLUGINS:-}"

if [ -z "$repo" ] || [[ "$repo" == *YOUR_ACCOUNT* ]]; then
  echo "INFO: CLAUDE_ENV_REPO が未設定のため、プラグインのインストールを省略しました"
  exit 0
fi
command -v claude >/dev/null 2>&1 || { echo "WARN: claude が見つかりません"; exit 0; }

installed="$(claude plugin list 2>/dev/null || true)"

if ! claude plugin marketplace list 2>/dev/null | grep -q "$market"; then
  echo "== claude-env を登録: $market"
  claude plugin marketplace add "$repo" || { echo "WARN: 登録に失敗しました(Git の認証情報を確認)"; exit 0; }
fi

for p in $plugins; do
  if echo "$installed" | grep -q "$p@$market"; then
    echo "OK: $p@$market はインストール済み"
  else
    echo "== インストール: $p@$market"
    claude plugin install "$p@$market" --scope user || echo "WARN: $p のインストールに失敗しました"
  fi
done
