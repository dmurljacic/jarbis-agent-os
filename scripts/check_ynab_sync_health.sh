#!/bin/bash

set -euo pipefail

LABEL="com.david.jarbis.ynab-sync"
PROJECT_ROOT="/Users/dmurljacic/jarbis"
OUT_LOG="$PROJECT_ROOT/logs/ynab_sync.log"
ERR_LOG="$PROJECT_ROOT/logs/ynab_sync.err.log"

echo "LaunchAgent status for $LABEL"
launchctl list | grep "$LABEL" || echo "not loaded"
echo

echo "Last 20 lines of $OUT_LOG"
if [[ -f "$OUT_LOG" ]]; then
  tail -n 20 "$OUT_LOG"
else
  echo "log file not found"
fi
echo

echo "Last 20 lines of $ERR_LOG"
if [[ -f "$ERR_LOG" ]]; then
  tail -n 20 "$ERR_LOG"
else
  echo "error log file not found"
fi
