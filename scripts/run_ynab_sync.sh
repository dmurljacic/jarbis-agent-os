#!/bin/bash

set -euo pipefail

PROJECT_ROOT="/Users/dmurljacic/jarbis"
PYTHON_BIN="$PROJECT_ROOT/venv/bin/python3"
SYNC_SCRIPT="$PROJECT_ROOT/scripts/sync_ynab_to_gcal.py"
LOG_DIR="$PROJECT_ROOT/logs"

mkdir -p "$LOG_DIR"

timestamp() {
  /bin/date +"%Y-%m-%dT%H:%M:%S%z"
}

finish() {
  local status=$?
  if [[ $status -eq 0 ]]; then
    echo "$(timestamp) [jarbis-ynab-sync] success"
  else
    echo "$(timestamp) [jarbis-ynab-sync] failed status=$status" >&2
  fi
  exit $status
}

trap finish EXIT

echo "$(timestamp) [jarbis-ynab-sync] start"

if [[ ! -x "$PYTHON_BIN" ]]; then
  echo "$(timestamp) [jarbis-ynab-sync] error: missing Python interpreter at $PYTHON_BIN" >&2
  exit 1
fi

if [[ ! -f "$SYNC_SCRIPT" ]]; then
  echo "$(timestamp) [jarbis-ynab-sync] error: missing sync script at $SYNC_SCRIPT" >&2
  exit 1
fi

cd "$PROJECT_ROOT"
"$PYTHON_BIN" "$SYNC_SCRIPT"
