#!/usr/bin/env bash

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
venv_python="$repo_root/.venv/bin/python"
frontend_dir="$repo_root/frontend"
backend_dir="$repo_root/src/python"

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
  echo "create it first with: python3 -m venv .venv" >&2
  exit 1
fi

if [[ ! -f "$frontend_dir/package.json" ]]; then
  echo "missing frontend/package.json" >&2
  exit 1
fi

if [[ ! -d "$frontend_dir/node_modules" ]]; then
  echo "missing frontend/node_modules" >&2
  echo "install frontend dependencies first with: cd frontend && npm install" >&2
  exit 1
fi

if ! "$venv_python" -c 'import fastapi, uvicorn' >/dev/null 2>&1; then
  echo "missing FastAPI/Uvicorn in .venv" >&2
  echo "install them first with: .venv/bin/python -m pip install \"fastapi[standard]\"" >&2
  exit 1
fi

if [[ ! -f "$shared_lib" ]]; then
  echo "shared library not found at $shared_lib" >&2
  echo "build it first with: make shared" >&2
  exit 1
fi

backend_pid=""
frontend_pid=""

cleanup() {
  if [[ -n "$backend_pid" ]] && kill -0 "$backend_pid" >/dev/null 2>&1; then
    kill "$backend_pid" >/dev/null 2>&1 || true
  fi
  if [[ -n "$frontend_pid" ]] && kill -0 "$frontend_pid" >/dev/null 2>&1; then
    kill "$frontend_pid" >/dev/null 2>&1 || true
  fi
}

handle_exit() {
  cleanup
}

handle_interrupt() {
  cleanup
  exit 130
}

trap handle_exit EXIT
trap handle_interrupt INT TERM

(
  cd "$backend_dir"
  exec "$venv_python" -m uvicorn server:app --host 127.0.0.1 --port 8000
) &
backend_pid=$!

(
  cd "$frontend_dir"
  exec npm run dev -- --host 127.0.0.1
) &
frontend_pid=$!

echo "backend:  http://127.0.0.1:8000"
echo "frontend: http://127.0.0.1:5173"
echo "press Ctrl+C to stop both"

while true; do
  if ! kill -0 "$backend_pid" >/dev/null 2>&1; then
    wait "$backend_pid"
    exit_code=$?
    break
  fi

  if ! kill -0 "$frontend_pid" >/dev/null 2>&1; then
    wait "$frontend_pid"
    exit_code=$?
    break
  fi

  sleep 1
done

exit "$exit_code"
