import argparse

from dotenv import load_dotenv
load_dotenv()

import os
from _bootstrap import bootstrap_repo_root


print("ENV KEY LOADED:", bool(os.getenv("YNAB_API_KEY")))
print("ENV BUDGET LOADED:", bool(os.getenv("YNAB_BUDGET_ID")))
bootstrap_repo_root()

from services.money_calendar_sync import sync_money_calendars


def main():
    parser = argparse.ArgumentParser(description="Sync Planned Spending and YNAB calendars.")
    parser.add_argument("--planned-only", action="store_true", help="Run only Planned Spending -> YNAB sync.")
    parser.add_argument("--skip-output-sync", action="store_true", help="Skip YNAB Transactions and YNAB Scheduled calendar sync.")
    parser.add_argument("--skip-target-sync", action="store_true", help="Skip YNAB Targets calendar sync.")
    args = parser.parse_args()

    print("CALLING PLANNED SPENDING SYNC")
    sync_money_calendars({
        "planned_only": args.planned_only,
        "skip_output_sync": args.skip_output_sync,
        "skip_target_sync": args.skip_target_sync,
    })


if __name__ == "__main__":
    main()
