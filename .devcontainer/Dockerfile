FROM mcr.microsoft.com/devcontainers/base:ubuntu

# ---- [共通] Claude の環境が動く条件 ----
# python3: Obsidian 記録 Hook / tzdata: 日本時間 / git: プラグインの取得
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
       python3 tzdata git \
    && rm -rf /var/lib/apt/lists/*
# uv / uvx: Python 製 MCP サーバー(ElevenLabs など)の起動
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

# ---- [個別] このプロジェクトで使うツール ----
# 例: 音声の変換
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
# 例: Godot を使う場合はここでダウンロードして /usr/local/bin に置く
