import argparse

from _bootstrap import bootstrap_repo_root


bootstrap_repo_root()

from services.money_calendar_sync import sync_ynab_output_only


def main():
    parser = argparse.ArgumentParser(description="Sync YNAB posted transactions, scheduled transactions, and enabled category targets into their Google Calendars.")
    parser.add_argument("--dry-run", action="store_true", help="Compute creates, updates, and deletes without writing to Google Calendar or the sync store.")
    parser.add_argument("--posted-only", action="store_true", help="Sync only posted transactions.")
    parser.add_argument("--scheduled-only", action="store_true", help="Sync only scheduled transactions.")
    parser.add_argument("--lookback-days", type=int, default=None, help="Override the posted transaction lookback window in days.")
    parser.add_argument("--exclude-pending", action="store_true", help="Skip pending or unapproved posted transactions when supported by YNAB.")
    parser.add_argument("--allowed-account", action="append", default=[], help="Limit sync to one or more account names. Repeat for multiple accounts.")
    parser.add_argument("--allowed-category", action="append", default=[], help="Limit sync to one or more category names. Repeat for multiple categories.")
    args = parser.parse_args()

    options = {
        "dry_run": args.dry_run,
    }

    if args.posted_only:
        options["sync_scheduled_transactions"] = False
        options["sync_posted_transactions"] = True
    elif args.scheduled_only:
        options["sync_scheduled_transactions"] = True
        options["sync_posted_transactions"] = False

    if args.lookback_days is not None:
        options["posted_transaction_lookback_days"] = max(0, args.lookback_days)
    if args.exclude_pending:
        options["include_pending_if_supported"] = False
    if args.allowed_account:
        options["allowed_account_names"] = set(args.allowed_account)
    if args.allowed_category:
        options["allowed_category_names"] = set(args.allowed_category)

    sync_ynab_output_only(options=options)


if __name__ == "__main__":
    main()
