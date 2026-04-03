from _bootstrap import bootstrap_repo_root


bootstrap_repo_root()

from services.money_calendar_sync import sync_money_calendars


def main():
    sync_money_calendars()


if __name__ == "__main__":
    main()
