import io
import sys
import types
import unittest
from contextlib import redirect_stdout


if "google" not in sys.modules:
    google = types.ModuleType("google")
    google_auth = types.ModuleType("google.auth")
    google_auth_transport = types.ModuleType("google.auth.transport")
    google_auth_transport_requests = types.ModuleType("google.auth.transport.requests")
    google_auth_transport_requests.Request = object
    google_oauth2 = types.ModuleType("google.oauth2")
    google_oauth2_credentials = types.ModuleType("google.oauth2.credentials")

    class _Credentials:
        valid = True
        expired = False
        refresh_token = None

        @classmethod
        def from_authorized_user_file(cls, *_args, **_kwargs):
            return cls()

        def refresh(self, *_args, **_kwargs):
            return None

        def to_json(self):
            return "{}"

    google_oauth2_credentials.Credentials = _Credentials
    googleapiclient = types.ModuleType("googleapiclient")
    googleapiclient_discovery = types.ModuleType("googleapiclient.discovery")
    googleapiclient_discovery.build = lambda *_args, **_kwargs: object()
    google_auth_oauthlib = types.ModuleType("google_auth_oauthlib")
    google_auth_oauthlib_flow = types.ModuleType("google_auth_oauthlib.flow")

    class _InstalledAppFlow:
        @classmethod
        def from_client_secrets_file(cls, *_args, **_kwargs):
            return cls()

        def run_local_server(self, *_args, **_kwargs):
            return _Credentials()

    google_auth_oauthlib_flow.InstalledAppFlow = _InstalledAppFlow

    sys.modules["google"] = google
    sys.modules["google.auth"] = google_auth
    sys.modules["google.auth.transport"] = google_auth_transport
    sys.modules["google.auth.transport.requests"] = google_auth_transport_requests
    sys.modules["google.oauth2"] = google_oauth2
    sys.modules["google.oauth2.credentials"] = google_oauth2_credentials
    sys.modules["googleapiclient"] = googleapiclient
    sys.modules["googleapiclient.discovery"] = googleapiclient_discovery
    sys.modules["google_auth_oauthlib"] = google_auth_oauthlib
    sys.modules["google_auth_oauthlib.flow"] = google_auth_oauthlib_flow

if "dotenv" not in sys.modules:
    dotenv = types.ModuleType("dotenv")
    dotenv.load_dotenv = lambda *_args, **_kwargs: None
    sys.modules["dotenv"] = dotenv

if "requests" not in sys.modules:
    requests = types.ModuleType("requests")
    requests.get = lambda *_args, **_kwargs: None
    requests.post = lambda *_args, **_kwargs: None
    requests.put = lambda *_args, **_kwargs: None
    requests.delete = lambda *_args, **_kwargs: None
    sys.modules["requests"] = requests

from services.money_calendar_sync import (
    build_calendar_event_for_target,
    build_calendar_event_for_ynab_item,
    sync_planned_spending_to_ynab,
    sync_ynab_targets_to_calendar,
    sync_ynab_to_output_calendar,
)


class FakeGoogleCalendarClient:
    def __init__(self):
        self.events = []
        self.created_count = 0
        self.updated_count = 0
        self.deleted_count = 0
        self.fail_save_metadata = False

    def list_events(self, calendar_id=None, **_kwargs):
        return [dict(event) for event in self.events if calendar_id is None or event.get("calendar_id") == calendar_id]

    def get_event(self, event_id, calendar_id=None):
        for event in self.events:
            if event["id"] == event_id and (calendar_id is None or event.get("calendar_id") == calendar_id):
                return dict(event)
        raise KeyError(event_id)

    def update_event(self, event_id, body, calendar_id=None):
        for index, event in enumerate(self.events):
            if event["id"] == event_id and (calendar_id is None or event.get("calendar_id") == calendar_id):
                updated = dict(body)
                updated["id"] = event_id
                updated["calendar_id"] = calendar_id
                self.events[index] = updated
                self.updated_count += 1
                return dict(updated)
        raise KeyError(event_id)

    def create_event(self, body, calendar_id=None):
        event_id = f"event_{len(self.events) + 1}"
        created = dict(body)
        created["id"] = event_id
        created["calendar_id"] = calendar_id
        self.events.append(created)
        self.created_count += 1
        return dict(created)

    def delete_event(self, event_id, calendar_id=None):
        self.events = [event for event in self.events if not (event["id"] == event_id and (calendar_id is None or event.get("calendar_id") == calendar_id))]
        self.deleted_count += 1

    def save_money_event_metadata(self, event_id, *, ynab_transaction_id, calendar_id=None):
        if self.fail_save_metadata:
            raise RuntimeError("metadata update failed")

        current = self.get_event(event_id, calendar_id=calendar_id)
        description = current.get("description", "") or ""
        if "[JARBIS_SYNCED]" not in description:
            suffix = f"---\n[JARBIS_SYNCED]\nynab_transaction_id={ynab_transaction_id}"
            description = f"{description.rstrip()}\n" if description.strip() else ""
            description = f"{description}{suffix}"
        current["description"] = description
        current.setdefault("extendedProperties", {})
        current["extendedProperties"]["private"] = {
            **(current["extendedProperties"].get("private") or {}),
            "jarbis_synced": "true",
            "ynab_transaction_id": ynab_transaction_id,
        }
        return self.update_event(event_id, current, calendar_id=calendar_id)


class FakeYNABClient:
    def __init__(self, scheduled=None, transactions=None, category_groups=None, accounts=None, payees=None):
        self._scheduled = scheduled or []
        self._transactions = transactions or []
        self._category_groups = category_groups or []
        self._accounts = accounts or []
        self._payees = payees or []
        self.created_transactions = []
        self.created_scheduled_transactions = []
        self.updated_scheduled_transactions = []
        self.deleted_scheduled_transaction_ids = []

    def get_scheduled_transactions(self):
        return {"data": {"scheduled_transactions": list(self._scheduled)}}

    def get_transactions(self, since_date=None):
        _ = since_date
        return {"data": {"transactions": list(self._transactions)}}

    def get_categories(self):
        return {"data": {"category_groups": list(self._category_groups)}}

    def get_accounts(self):
        return {"data": {"accounts": list(self._accounts)}}

    def list_payees(self):
        return {"data": {"payees": list(self._payees)}}

    def create_transaction(self, transaction):
        created = {
            "id": f"txn_{len(self._transactions) + 1}",
            "date": transaction["date"],
            "amount": transaction["amount"],
            "payee_name": transaction.get("payee_name", ""),
            "category_name": transaction.get("category_name", ""),
            "account_name": transaction.get("account_name", ""),
            "memo": transaction.get("memo", ""),
            "cleared": transaction.get("cleared", "uncleared"),
            "approved": transaction.get("approved", False),
        }
        self._transactions.append(created)
        self.created_transactions.append(dict(transaction))
        return {"data": {"transaction": created}}

    def create_scheduled_transaction(self, scheduled_transaction):
        created = {
            "id": f"sched_{len(self._scheduled) + 1}",
            "date_next": scheduled_transaction["date_first"],
            "frequency": scheduled_transaction["frequency"],
            "amount": scheduled_transaction["amount"],
            "payee_name": scheduled_transaction.get("payee_name", ""),
            "category_name": scheduled_transaction.get("category_name", ""),
            "account_name": scheduled_transaction.get("account_name", ""),
            "memo": scheduled_transaction.get("memo", ""),
        }
        self._scheduled.append(created)
        self.created_scheduled_transactions.append(dict(scheduled_transaction))
        return {"data": {"scheduled_transaction": created}}

    def update_scheduled_transaction(self, scheduled_transaction_id, scheduled_transaction):
        for index, existing in enumerate(self._scheduled):
            if existing.get("id") != scheduled_transaction_id:
                continue
            updated = {
                **existing,
                "date_next": scheduled_transaction["date_first"],
                "frequency": scheduled_transaction["frequency"],
                "amount": scheduled_transaction["amount"],
                "payee_name": scheduled_transaction.get("payee_name", existing.get("payee_name", "")),
                "category_name": scheduled_transaction.get("category_name", existing.get("category_name", "")),
                "account_name": scheduled_transaction.get("account_name", existing.get("account_name", "")),
                "memo": scheduled_transaction.get("memo", existing.get("memo", "")),
            }
            self._scheduled[index] = updated
            self.updated_scheduled_transactions.append({
                "id": scheduled_transaction_id,
                "payload": dict(scheduled_transaction),
            })
            return {"data": {"scheduled_transaction": updated}}
        raise KeyError(scheduled_transaction_id)

    def delete_scheduled_transaction(self, scheduled_transaction_id):
        self.deleted_scheduled_transaction_ids.append(scheduled_transaction_id)
        self._scheduled = [item for item in self._scheduled if item.get("id") != scheduled_transaction_id]
        return {"data": {"scheduled_transaction_id": scheduled_transaction_id}}


class MoneyCalendarSyncTests(unittest.TestCase):
    def test_planned_spending_pipe_title_creates_transaction(self):
        gcal = FakeGoogleCalendarClient()
        gcal.events = [{
            "id": "planned_1",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Checking | Dining Out",
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )
        records = []

        buffer = io.StringIO()
        with redirect_stdout(buffer):
            stats = sync_planned_spending_to_ynab(
                gcal,
                ynab,
                records,
                "planned-spending",
                calendar_name="Planned Spending",
            )

        self.assertEqual(stats["events_read"], 1)
        self.assertEqual(stats["created"], 1)
        self.assertEqual(stats["skipped"], 0)
        self.assertEqual(stats["incomplete"], 0)
        self.assertEqual(stats["errors"], 0)
        self.assertEqual(len(ynab.created_transactions), 1)
        self.assertEqual(len(ynab.created_scheduled_transactions), 0)
        payload = ynab.created_transactions[0]
        self.assertEqual(payload["date"], "2026-04-10")
        self.assertEqual(payload["amount"], -75000)
        self.assertEqual(payload["account_id"], "acct_checking")
        self.assertEqual(payload["category_id"], "cat_dining")
        self.assertEqual(payload["payee_name"], "Dinner Reservation")
        self.assertIn("Original event title: Dinner Reservation | $75 | One Time | Checking | Dining Out", payload["memo"])
        self.assertIn("Source calendar: Planned Spending", payload["memo"])
        synced_event = gcal.get_event("planned_1", calendar_id="planned-spending")
        self.assertIn("[JARBIS_SYNCED]", synced_event["description"])
        self.assertEqual(synced_event["extendedProperties"]["private"]["jarbis_synced"], "true")
        self.assertIn("CREATED:", buffer.getvalue())
        self.assertIn("MARKED SYNCED:", buffer.getvalue())
        self.assertIn("SUMMARY:", buffer.getvalue())

    def test_planned_spending_duplicate_event_is_skipped(self):
        gcal = FakeGoogleCalendarClient()
        gcal.events = [{
            "id": "planned_1",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Checking | Dining Out",
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )
        records = []

        sync_planned_spending_to_ynab(
            gcal,
            ynab,
            records,
            "planned-spending",
            calendar_name="Planned Spending",
        )
        second = sync_planned_spending_to_ynab(
            gcal,
            ynab,
            records,
            "planned-spending",
            calendar_name="Planned Spending",
        )

        self.assertEqual(len(ynab.created_transactions), 1)
        self.assertEqual(len(ynab.created_scheduled_transactions), 0)
        self.assertEqual(second["created"], 0)
        self.assertEqual(second["skipped"], 1)
        self.assertEqual(second["errors"], 0)

    def test_planned_spending_invalid_pipe_title_is_incomplete(self):
        gcal = FakeGoogleCalendarClient()
        gcal.events = [{
            "id": "planned_bad",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Checking",
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )

        stats = sync_planned_spending_to_ynab(
            gcal,
            ynab,
            [],
            "planned-spending",
            calendar_name="Planned Spending",
        )

        self.assertEqual(stats["created"], 0)
        self.assertEqual(stats["incomplete"], 1)
        self.assertEqual(stats["errors"], 0)

    def test_planned_spending_unmatched_account_or_category_is_error(self):
        gcal = FakeGoogleCalendarClient()
        gcal.events = [{
            "id": "planned_error",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Missing Account | Dining Out",
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )

        stats = sync_planned_spending_to_ynab(
            gcal,
            ynab,
            [],
            "planned-spending",
            calendar_name="Planned Spending",
        )

        self.assertEqual(stats["created"], 0)
        self.assertEqual(stats["incomplete"], 0)
        self.assertEqual(stats["errors"], 1)

    def test_planned_spending_marked_synced_event_is_skipped(self):
        gcal = FakeGoogleCalendarClient()
        gcal.events = [{
            "id": "planned_synced",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Checking | Dining Out",
            "description": "---\n[JARBIS_SYNCED]\nynab_transaction_id=txn_1",
            "extendedProperties": {"private": {"jarbis_synced": "true", "ynab_transaction_id": "txn_1"}},
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )

        stats = sync_planned_spending_to_ynab(
            gcal,
            ynab,
            [],
            "planned-spending",
            calendar_name="Planned Spending",
        )

        self.assertEqual(stats["created"], 0)
        self.assertEqual(stats["skipped"], 1)
        self.assertEqual(len(ynab.created_transactions), 0)
        self.assertEqual(len(ynab.created_scheduled_transactions), 0)

    def test_planned_spending_metadata_write_failure_logs_warning_and_continues(self):
        gcal = FakeGoogleCalendarClient()
        gcal.fail_save_metadata = True
        gcal.events = [{
            "id": "planned_1",
            "calendar_id": "planned-spending",
            "summary": "Dinner Reservation | $75 | One Time | Checking | Dining Out",
            "start": {"date": "2026-04-10"},
        }]
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_checking", "name": "Checking"}],
            category_groups=[{
                "name": "Everyday",
                "categories": [{"id": "cat_dining", "name": "Dining Out"}],
            }],
        )
        buffer = io.StringIO()

        with redirect_stdout(buffer):
            stats = sync_planned_spending_to_ynab(
                gcal,
                ynab,
                [],
                "planned-spending",
                calendar_name="Planned Spending",
            )

        self.assertEqual(stats["created"], 1)
        self.assertIn("WARNING:", buffer.getvalue())

    def test_build_target_calendar_event_includes_target_details(self):
        target = {
            "id": "cat_123",
            "name": "Car Tires",
            "goal_type": "TB",
            "goal_target": 1200.0,
            "goal_target_date": "2026-10-15",
            "goal_target_month": "",
            "goal_percentage_complete": 25.0,
            "goal_under_funded": 900.0,
            "goal_snoozed_at": "",
            "target_date": "2026-10-15",
            "sync_key": "target:cat_123",
        }

        event = build_calendar_event_for_target(target)

        self.assertEqual(event["summary"], "Car Tires target - $1,200.00")
        self.assertIn("Category: Car Tires", event["description"])
        self.assertIn("Percent complete: 25%", event["description"])
        self.assertIn("Underfunded amount: $900.00", event["description"])
        self.assertEqual(event["extendedProperties"]["private"]["jarbis_sync_key"], "target:cat_123")

    def test_build_calendar_event_includes_detail_and_sync_metadata(self):
        item = {
            "kind": "transaction",
            "sync_key": "transaction:txn_123",
            "txn": {
                "id": "txn_123",
                "date": "2026-03-25",
                "amount": -125000,
                "payee_name": "Whole Foods",
                "category_name": "Groceries",
                "account_name": "Checking",
                "memo": "Weekly groceries",
                "cleared": "cleared",
                "approved": True,
            },
        }
        record = {
            "ownership_state": "ynab_authoritative",
            "planned_spending_event_id": "",
            "ynab_transaction_id": "txn_123",
            "ynab_scheduled_transaction_id": "",
        }

        event = build_calendar_event_for_ynab_item(item, record)

        self.assertIn("Groceries", event["summary"])
        self.assertIn("-$125.00", event["summary"])
        self.assertIn("Account: Checking", event["description"])
        self.assertIn("Memo: Weekly groceries", event["description"])
        self.assertIn("Transaction id: txn_123", event["description"])
        self.assertEqual(
            event["extendedProperties"]["private"]["jarbis_sync_key"],
            "transaction:txn_123",
        )

    def test_sync_is_idempotent_when_calendar_event_already_matches(self):
        scheduled = [{
            "id": "sched_1",
            "date_next": "2026-04-01",
            "frequency": "monthly",
            "amount": -50000,
            "payee_name": "Internet",
            "category_name": "Utilities",
            "account_name": "Checking",
            "memo": "",
        }]
        transactions = [{
            "id": "txn_1",
            "date": "2026-03-25",
            "amount": -25000,
            "payee_name": "Coffee Shop",
            "category_name": "Eating Out",
            "account_name": "Checking",
            "memo": "Team coffee",
            "cleared": "cleared",
            "approved": True,
        }]
        records = []
        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(scheduled=scheduled, transactions=transactions)
        options = {
            "sync_scheduled_transactions": True,
            "sync_posted_transactions": True,
            "include_pending_if_supported": True,
            "allowed_account_names": set(),
            "allowed_category_names": set(),
            "posted_transaction_lookback_days": 30,
            "dry_run": False,
            "orphan_event_action": "delete",
        }

        first = sync_ynab_to_output_calendar(
            gcal,
            ynab,
            records,
            "ynab-transactions",
            "ynab-scheduled",
            options=options,
        )
        second = sync_ynab_to_output_calendar(
            gcal,
            ynab,
            records,
            "ynab-transactions",
            "ynab-scheduled",
            options=options,
        )

        self.assertEqual(first["created"], 2)
        self.assertEqual(second["created"], 0)
        self.assertEqual(second["updated"], 0)
        self.assertEqual(second["duplicates_prevented"], 2)
        self.assertEqual(first["transactions_calendar"]["created"], 1)
        self.assertEqual(first["scheduled_calendar"]["created"], 1)
        self.assertEqual(gcal.created_count, 2)
        self.assertEqual(gcal.updated_count, 0)
        self.assertEqual(len(gcal.events), 2)
        self.assertEqual(len([event for event in gcal.events if event["calendar_id"] == "ynab-transactions"]), 1)
        self.assertEqual(len([event for event in gcal.events if event["calendar_id"] == "ynab-scheduled"]), 1)

    def test_sync_updates_existing_event_when_transaction_changes(self):
        original_transaction = {
            "id": "txn_99",
            "date": "2026-03-20",
            "amount": -40000,
            "payee_name": "Electric Company",
            "category_name": "Utilities",
            "account_name": "Checking",
            "memo": "",
            "cleared": "uncleared",
            "approved": True,
        }
        updated_transaction = dict(original_transaction)
        updated_transaction["amount"] = -55000
        updated_transaction["memo"] = "Adjusted bill"

        records = []
        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(scheduled=[], transactions=[original_transaction])
        options = {
            "sync_scheduled_transactions": True,
            "sync_posted_transactions": True,
            "include_pending_if_supported": True,
            "allowed_account_names": set(),
            "allowed_category_names": set(),
            "posted_transaction_lookback_days": 30,
            "dry_run": False,
            "orphan_event_action": "delete",
        }

        first = sync_ynab_to_output_calendar(
            gcal,
            ynab,
            records,
            "ynab-transactions",
            "ynab-scheduled",
            options=options,
        )
        self.assertEqual(first["created"], 1)

        ynab_updated = FakeYNABClient(scheduled=[], transactions=[updated_transaction])
        second = sync_ynab_to_output_calendar(
            gcal,
            ynab_updated,
            records,
            "ynab-transactions",
            "ynab-scheduled",
            options=options,
        )

        self.assertEqual(second["updated"], 1)
        self.assertEqual(gcal.updated_count, 1)
        self.assertIn("-$55.00", gcal.events[0]["summary"])
        self.assertIn("Adjusted bill", gcal.events[0]["description"])
        self.assertEqual(gcal.events[0]["calendar_id"], "ynab-transactions")

    def test_posted_and_scheduled_items_route_to_separate_calendars(self):
        scheduled = [{
            "id": "sched_10",
            "date_next": "2026-04-05",
            "frequency": "monthly",
            "amount": -8200,
            "payee_name": "Spotify",
            "category_name": "Subscriptions",
            "account_name": "Checking",
            "memo": "",
        }]
        transactions = [{
            "id": "txn_10",
            "date": "2026-03-25",
            "amount": -9950,
            "payee_name": "Trader Joe's",
            "category_name": "Groceries",
            "account_name": "Checking",
            "memo": "",
            "cleared": "cleared",
            "approved": True,
        }]

        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(scheduled=scheduled, transactions=transactions)
        stats = sync_ynab_to_output_calendar(
            gcal,
            ynab,
            [],
            "ynab-transactions",
            "ynab-scheduled",
            options={
                "sync_scheduled_transactions": True,
                "sync_posted_transactions": True,
                "include_pending_if_supported": True,
                "allowed_account_names": set(),
                "allowed_category_names": set(),
                "posted_transaction_lookback_days": 30,
                "dry_run": False,
                "orphan_event_action": "delete",
            },
        )

        self.assertEqual(stats["transactions_calendar"]["created"], 1)
        self.assertEqual(stats["scheduled_calendar"]["created"], 1)
        transaction_events = [event for event in gcal.events if event["calendar_id"] == "ynab-transactions"]
        scheduled_events = [event for event in gcal.events if event["calendar_id"] == "ynab-scheduled"]
        self.assertEqual(len(transaction_events), 1)
        self.assertEqual(len(scheduled_events), 1)
        self.assertIn("Trader Joe", transaction_events[0]["summary"])
        self.assertIn("Spotify", scheduled_events[0]["summary"])

    def test_target_categories_create_events_and_non_targets_are_skipped(self):
        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(category_groups=[{
            "name": "True Expenses",
            "categories": [
                {
                    "id": "cat_tires",
                    "name": "Car Tires",
                    "goal_type": "TB",
                    "goal_target": 1200000,
                    "goal_target_date": "2026-10-15",
                    "goal_percentage_complete": 25,
                    "goal_under_funded": 900000,
                    "goal_snoozed_at": "",
                },
                {
                    "id": "cat_misc",
                    "name": "Misc",
                    "goal_type": None,
                    "goal_target": None,
                    "goal_target_date": "",
                    "goal_target_month": "",
                },
            ],
        }])

        stats = sync_ynab_targets_to_calendar(
            gcal,
            ynab,
            "ynab-targets",
            options={"dry_run": False, "sync_category_targets": True},
        )

        self.assertEqual(stats["scanned"], 2)
        self.assertEqual(stats["targets_found"], 1)
        self.assertEqual(stats["created"], 1)
        self.assertEqual(len(gcal.events), 1)
        self.assertEqual(gcal.events[0]["calendar_id"], "ynab-targets")
        self.assertIn("Car Tires target - $1,200.00", gcal.events[0]["summary"])
        self.assertEqual(gcal.events[0]["extendedProperties"]["private"]["jarbis_sync_key"], "target:cat_tires")

    def test_target_sync_is_idempotent_and_updates_when_details_change(self):
        base_groups = [{
            "name": "True Expenses",
            "categories": [{
                "id": "cat_tires",
                "name": "Car Tires",
                "goal_type": "TB",
                "goal_target": 1200000,
                "goal_target_date": "2026-10-15",
                "goal_percentage_complete": 25,
                "goal_under_funded": 900000,
                "goal_snoozed_at": "",
            }],
        }]
        updated_groups = [{
            "name": "True Expenses",
            "categories": [{
                "id": "cat_tires",
                "name": "Car Tires",
                "goal_type": "TB",
                "goal_target": 1400000,
                "goal_target_date": "2026-10-15",
                "goal_percentage_complete": 40,
                "goal_under_funded": 840000,
                "goal_snoozed_at": "",
            }],
        }]

        gcal = FakeGoogleCalendarClient()
        first = sync_ynab_targets_to_calendar(
            gcal,
            FakeYNABClient(category_groups=base_groups),
            "ynab-targets",
            options={"dry_run": False, "sync_category_targets": True},
        )
        second = sync_ynab_targets_to_calendar(
            gcal,
            FakeYNABClient(category_groups=base_groups),
            "ynab-targets",
            options={"dry_run": False, "sync_category_targets": True},
        )
        third = sync_ynab_targets_to_calendar(
            gcal,
            FakeYNABClient(category_groups=updated_groups),
            "ynab-targets",
            options={"dry_run": False, "sync_category_targets": True},
        )

        self.assertEqual(first["created"], 1)
        self.assertEqual(second["duplicates_prevented"], 1)
        self.assertEqual(third["updated"], 1)
        self.assertIn("$1,400.00", gcal.events[0]["summary"])
        self.assertIn("Percent complete: 40%", gcal.events[0]["description"])


if __name__ == "__main__":
    unittest.main()
