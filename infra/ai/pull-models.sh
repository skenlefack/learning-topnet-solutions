#!/usr/bin/env bash
# Downloads the models of models.txt into the running AI server (container ai-ollama).
# Usage: infra/ai/pull-models.sh [model ...]   (no argument: every model of models.txt)
set -euo pipefail

cd "$(dirname "$0")"
if [ "$#" -gt 0 ]; then
  models=("$@")
else
  mapfile -t models < <(grep -vE '^\s*(#|$)' models.txt | tr -d '\r')
fi

for model in "${models[@]}"; do
  echo "==> $model"
  docker exec ai-ollama ollama pull "$model"
done
docker exec ai-ollama ollama list
