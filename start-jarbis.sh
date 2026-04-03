#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UI_DIR="${UI_DIR:-$ROOT_DIR/ui}"
POCKETBASE_HOST="${POCKETBASE_HOST:-127.0.0.1}"
POCKETBASE_PORT="${POCKETBASE_PORT:-8090}"
BACKEND_HOST="${BACKEND_HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
BACKEND_APP="${BACKEND_APP:-api.server:app}"
UI_HOST="${UI_HOST:-127.0.0.1}"
UI_PORT="${UI_PORT:-3000}"
LOG_DIR="${LOG_DIR:-$ROOT_DIR/logs/dev}"

PIDS=()
NAMES=()
LOGS=()

say() {
  printf '%s\n' "$*"
}

fail() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

require_file() {
  local path="$1"
  local hint="$2"
  if [ ! -e "$path" ]; then
    fail "$hint ($path)"
  fi
}

require_executable() {
  local path="$1"
  local hint="$2"
  if [ ! -x "$path" ]; then
    fail "$hint ($path)"
  fi
}

resolve_pocketbase_dir() {
  if [ -n "${POCKETBASE_DIR:-}" ]; then
    printf '%s\n' "$POCKETBASE_DIR"
    return
  fi

  if [ -x "$ROOT_DIR/pocketbase/pocketbase" ]; then
    printf '%s\n' "$ROOT_DIR/pocketbase"
    return
  fi

  if [ -x "$HOME/tools/pocketbase/pocketbase" ]; then
    printf '%s\n' "$HOME/tools/pocketbase"
    return
  fi

  printf '%s\n' "$ROOT_DIR/pocketbase"
}

detect_python() {
  if [ -x "$ROOT_DIR/venv/bin/python" ]; then
    printf '%s\n' "$ROOT_DIR/venv/bin/python"
    return
  fi

  if [ -x "$ROOT_DIR/.venv/bin/python" ]; then
    printf '%s\n' "$ROOT_DIR/.venv/bin/python"
    return
  fi

  if command -v python3 >/dev/null 2>&1; then
    command -v python3
    return
  fi

  fail "No Python interpreter found. Create venv/bin/python or .venv/bin/python, or install python3."
}

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM

  if [ "${#PIDS[@]}" -gt 0 ]; then
    say ""
    say "Stopping services..."
    local pid
    for pid in "${PIDS[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        kill "$pid" 2>/dev/null || true
      fi
    done
    sleep 1
    for pid in "${PIDS[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    done
  fi

  exit "$exit_code"
}

start_service() {
  local name="$1"
  local log_path="$2"
  shift 2

  say "Starting $name..."
  "$@" >"$log_path" 2>&1 &
  PIDS+=("$!")
  NAMES+=("$name")
  LOGS+=("$log_path")
}

monitor_services() {
  while true; do
    local index=0
    while [ "$index" -lt "${#PIDS[@]}" ]; do
      local pid="${PIDS[$index]}"
      if ! kill -0 "$pid" 2>/dev/null; then
        say ""
        say "${NAMES[$index]} stopped unexpectedly."
        say "Check ${LOGS[$index]} for details."
        exit 1
      fi
      index=$((index + 1))
    done
    sleep 2
  done
}

trap cleanup EXIT INT TERM

require_file "$UI_DIR/package.json" "Expected the Next.js app in ui/"
require_file "$ROOT_DIR/api/server.py" "Expected the Python backend entrypoint at api/server.py"

POCKETBASE_DIR="$(resolve_pocketbase_dir)"
POCKETBASE_BIN="${POCKETBASE_BIN:-$POCKETBASE_DIR/pocketbase}"
POCKETBASE_DATA_DIR="${POCKETBASE_DATA_DIR:-$POCKETBASE_DIR/pb_data}"

require_executable "$POCKETBASE_BIN" "PocketBase binary not found or not executable. Put it at pocketbase/pocketbase, keep it at ~/tools/pocketbase/pocketbase, or set POCKETBASE_BIN."

if ! command -v npm >/dev/null 2>&1; then
  fail "npm is required to start the UI."
fi

mkdir -p "$LOG_DIR" "$POCKETBASE_DATA_DIR"

PYTHON_BIN="$(detect_python)"
POCKETBASE_LOG="$LOG_DIR/pocketbase.log"
BACKEND_LOG="$LOG_DIR/backend.log"
UI_LOG="$LOG_DIR/ui.log"

start_service "PocketBase" "$POCKETBASE_LOG" \
  bash -lc "cd \"$POCKETBASE_DIR\" && exec \"$POCKETBASE_BIN\" serve --dir \"$POCKETBASE_DATA_DIR\" --http \"${POCKETBASE_HOST}:${POCKETBASE_PORT}\""

start_service "Python backend" "$BACKEND_LOG" \
  bash -lc "cd \"$ROOT_DIR\" && exec \"$PYTHON_BIN\" -m uvicorn \"$BACKEND_APP\" --reload --host \"$BACKEND_HOST\" --port \"$BACKEND_PORT\""

start_service "Next.js UI" "$UI_LOG" \
  bash -lc "cd \"$UI_DIR\" && exec npm run dev -- --hostname \"$UI_HOST\" --port \"$UI_PORT\""

say ""
say "Jarbis dev stack is starting..."
say "PocketBase bin:  $POCKETBASE_BIN"
say "PocketBase data: $POCKETBASE_DATA_DIR"
say "PocketBase: http://${POCKETBASE_HOST}:${POCKETBASE_PORT}"
say "Backend:    http://${BACKEND_HOST}:${BACKEND_PORT}"
say "UI:         http://${UI_HOST}:${UI_PORT}"
say ""
say "Logs:"
say "  PocketBase: $POCKETBASE_LOG"
say "  Backend:    $BACKEND_LOG"
say "  UI:         $UI_LOG"
say ""
say "Press Ctrl+C to stop everything."

monitor_services
