#!/usr/bin/env bash

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
venv_python="$repo_root/.venv/bin/python"

case "$(uname -s)" in
  Darwin)
    shared_ext="dylib"
    ;;
  *)
    shared_ext="so"
    ;;
esac

shared_lib="$repo_root/build/libpoker_core.$shared_ext"

if [[ ! -x "$venv_python" ]]; then
  echo "missing virtual environment at $repo_root/.venv" >&2
  exit 1
fi

if [[ ! -f "$shared_lib" ]]; then
  echo "shared library not found at $shared_lib" >&2
  echo "build it first with: make shared" >&2
  exit 1
fi

cd "$repo_root/src/python"
exec "$venv_python" -m uvicorn server:app --host 0.0.0.0 --port "${PORT:-8000}"
