#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT_PATH="${1:-$ROOT_DIR/project_bundle.json}"
PROFILE="full"
COPY_TO_CLIPBOARD=""

shift_count=0
if [[ $# -gt 0 ]]; then
  shift_count=1
fi
shift "$shift_count" || true

for arg in "$@"; do
  case "$arg" in
    --copy)
      COPY_TO_CLIPBOARD="--copy"
      ;;
    --backend-only)
      PROFILE="backend-only"
      ;;
    *)
      printf 'Unknown option: %s\n' "$arg" >&2
      exit 1
      ;;
  esac
done

cd "$ROOT_DIR"

bundle_stream_full() {
  rg --files -0 \
    -g '!frontend/node_modules/**' \
    -g '!frontend/dist/**' \
    -g '!.venv/**' \
    -g '!build/**' \
    -g '!.git/**' \
    -g '!*.png' \
    -g '!*.jpg' \
    -g '!*.jpeg' \
    -g '!*.gif' \
    -g '!*.pdf' \
    -g '!*.dylib' \
    -g '!*.so' \
    -g '!*.o' \
    -g '!*.pyc' \
    | while IFS= read -r -d '' file_path; do
      printf '<<<FILE:%s>>>\n' "$file_path"
      cat "$file_path"
      printf '\n<<<END_FILE:%s>>>\n' "$file_path"
    done
}

bundle_stream_backend() {
  local files=(
    "include/evaluator7.h"
    "include/monte_carlo.h"
    "src/monte_carlo.c"
    "tools/generate_tables.c"
    "src/python/poker_api.py"
    "src/python/server.py"
  )

  for file_path in "${files[@]}"; do
    printf '<<<FILE:%s>>>\n' "$file_path"
    cat "$file_path"
    printf '\n<<<END_FILE:%s>>>\n' "$file_path"
  done
}

if [[ "$PROFILE" == "backend-only" ]]; then
  bundle_stream_backend | jq -Rs . > "$OUTPUT_PATH"
else
  bundle_stream_full | jq -Rs . > "$OUTPUT_PATH"
fi

if [[ "$COPY_TO_CLIPBOARD" == "--copy" ]]; then
  pbcopy < "$OUTPUT_PATH"
  printf 'Bundled %s project files to %s and copied them to the clipboard.\n' "$PROFILE" "$OUTPUT_PATH"
else
  printf 'Bundled %s project files to %s\n' "$PROFILE" "$OUTPUT_PATH"
fi
