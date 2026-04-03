#!/bin/bash
set -e

cd "$HOME/jarbis"

# Load env vars (YNAB_TOKEN, YNAB_BUDGET_ID, etc.)
set -a
source .env
set +a

source venv/bin/activate

python -c "from agents.finance_plus import weekly_briefing; print(weekly_briefing())" >> logs/weekly_brief.log 2>&1
