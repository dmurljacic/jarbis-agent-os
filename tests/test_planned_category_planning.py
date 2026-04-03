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

from services.money_calendar_sync import sync_planned_spending_to_ynab


class FakeGoogleCalendarClient:
    def __init__(self):
        self.events = []
        self.saved_metadata = []

    def list_events(self, calendar_id=None, **_kwargs):
        return [dict(event) for event in self.events if calendar_id is None or event.get("calendar_id") == calendar_id]

    def save_money_event_metadata(self, event_id, *, ynab_transaction_id, calendar_id=None):
        self.saved_metadata.append({
            "event_id": event_id,
            "ynab_transaction_id": ynab_transaction_id,
            "calendar_id": calendar_id,
        })


class FakeYNABClient:
    def __init__(self, *, category_groups=None, accounts=None, payees=None, scheduled=None, transactions=None):
        self._category_groups = category_groups or []
        self._accounts = accounts or []
        self._payees = payees or []
        self._scheduled = scheduled or []
        self._transactions = transactions or []
        self.created_transactions = []
        self.created_scheduled_transactions = []

    def list_payees(self):
        return {"data": {"payees": list(self._payees)}}

    def get_accounts(self):
        return {"data": {"accounts": list(self._accounts)}}

    def get_categories(self):
        return {"data": {"category_groups": list(self._category_groups)}}

    def get_scheduled_transactions(self):
        return {"data": {"scheduled_transactions": list(self._scheduled)}}

    def get_transactions(self, since_date=None):
        _ = since_date
        return {"data": {"transactions": list(self._transactions)}}

    def create_transaction(self, payload):
        self.created_transactions.append(dict(payload))
        created = {
            "id": f"txn_{len(self.created_transactions)}",
            "date": payload["date"],
            "amount": payload["amount"],
            "payee_name": payload.get("payee_name", ""),
            "category_id": payload.get("category_id", ""),
            "category_name": "Buy Tires",
            "memo": payload.get("memo", ""),
            "cleared": payload.get("cleared", "uncleared"),
            "approved": payload.get("approved", False),
        }
        self._transactions.append(created)
        return {"data": {"transaction": created}}

    def create_scheduled_transaction(self, payload):
        self.created_scheduled_transactions.append(dict(payload))
        raise AssertionError("synthetic target path should not create scheduled transactions")

    def update_scheduled_transaction(self, *_args, **_kwargs):
        raise AssertionError("update should not be called in these tests")

    def delete_scheduled_transaction(self, *_args, **_kwargs):
        raise AssertionError("delete should not be called in these tests")


class PlannedCategoryPlanningTests(unittest.TestCase):
    def test_target_category_creates_synthetic_planned_event(self):
        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_1", "name": "Checking"}],
            category_groups=[{
                "name": "True Expenses",
                "categories": [{
                    "id": "cat_tires",
                    "name": "Buy Tires",
                    "goal_type": "TB",
                    "goal_target": 120000,
                    "goal_target_date": "2026-10-15",
                    "goal_percentage_complete": 25,
                    "goal_under_funded": 90000,
                    "goal_snoozed_at": "",
                }],
            }],
        )

        output = io.StringIO()
        with redirect_stdout(output):
            sync_planned_spending_to_ynab(gcal, ynab, [], "planned-spending")

        self.assertEqual(len(ynab.created_transactions), 1)
        self.assertEqual(len(ynab.created_scheduled_transactions), 0)
        payload = ynab.created_transactions[0]
        self.assertEqual(payload["date"], "2026-10-15")
        self.assertEqual(payload["amount"], -90000)
        self.assertIn("AUTO-GENERATED FROM YNAB TARGET", payload["memo"])
        self.assertEqual(payload["payee_name"], "Buy Tires")
        self.assertIn("YNAB CATEGORIES PULLED: 1", output.getvalue())
        self.assertIn("SYNTHETIC EVENTS CREATED: 1", output.getvalue())
        self.assertIn("SYNTHETIC PLANNED EVENT: Buy Tires | $90.00 | 2026-10-15", output.getvalue())
        self.assertIn("CREATED: Buy Tires", output.getvalue())
        self.assertEqual(gcal.saved_metadata, [])

    def test_existing_matching_spend_prevents_duplicate_synthetic_placeholder(self):
        gcal = FakeGoogleCalendarClient()
        ynab = FakeYNABClient(
            accounts=[{"id": "acct_1", "name": "Checking"}],
            category_groups=[{
                "name": "True Expenses",
                "categories": [{
                    "id": "cat_tires",
                    "name": "Buy Tires",
                    "goal_type": "TB",
                    "goal_target": 120000,
                    "goal_target_date": "2026-10-15",
                    "goal_percentage_complete": 25,
                    "goal_under_funded": 90000,
                    "goal_snoozed_at": "",
                }],
            }],
            scheduled=[{
                "id": "sched_existing",
                "date_next": "2026-10-16",
                "amount": -90000,
                "category_id": "cat_tires",
                "category_name": "Buy Tires",
                "memo": "",
            }],
        )

        sync_planned_spending_to_ynab(gcal, ynab, [], "planned-spending")

        self.assertEqual(len(ynab.created_transactions), 0)
        self.assertEqual(len(ynab.created_scheduled_transactions), 0)


if __name__ == "__main__":
    unittest.main()
