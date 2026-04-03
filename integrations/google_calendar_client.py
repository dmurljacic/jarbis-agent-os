import os
from datetime import datetime, timedelta, UTC

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

from services.config import *

SCOPES = ["https://www.googleapis.com/auth/calendar"]


class GoogleCalendarClient:
    def __init__(self):
        self.client_secret_path = os.getenv("GOOGLE_CLIENT_SECRET_PATH")
        self.token_path = os.getenv("GOOGLE_TOKEN_PATH", "secrets/google_token.json")
        self.personal_calendar_id = os.getenv("GOOGLE_PERSONAL_CALENDAR_ID", "primary")
        self.ynab_transactions_calendar_id = os.getenv("GOOGLE_YNAB_TRANSACTIONS_CALENDAR_ID") or os.getenv("GOOGLE_YNAB_CALENDAR_ID") or os.getenv("GOOGLE_MONEY_CALENDAR_ID")
        self.ynab_scheduled_calendar_id = os.getenv("GOOGLE_YNAB_SCHEDULED_CALENDAR_ID")
        self.ynab_targets_calendar_id = os.getenv("GOOGLE_YNAB_TARGETS_CALENDAR_ID")
        self.planned_spending_calendar_id = os.getenv("GOOGLE_PLANNED_SPENDING_CALENDAR_ID")
        self.ynab_transactions_calendar_name = os.getenv("YNAB_TRANSACTIONS_CALENDAR_NAME") or os.getenv("YNAB_CALENDAR_NAME", "YNAB Transactions")
        self.ynab_scheduled_calendar_name = os.getenv("YNAB_SCHEDULED_CALENDAR_NAME", "YNAB Scheduled")
        self.ynab_targets_calendar_name = os.getenv("YNAB_TARGETS_CALENDAR_NAME", "YNAB Targets")
        self.planned_spending_calendar_name = os.getenv("PLANNED_SPENDING_CALENDAR_NAME", "Planned Spending")
        self.auto_create_missing_calendars = os.getenv("GOOGLE_CALENDAR_AUTO_CREATE", "").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        self.ynab_calendar_id = self.ynab_transactions_calendar_id
        self.ynab_calendar_name = self.ynab_transactions_calendar_name
        self.money_calendar_id = self.ynab_transactions_calendar_id

        if not self.client_secret_path:
            raise ValueError("Missing GOOGLE_CLIENT_SECRET_PATH")

        self.service = self._build_service()
        self._resolve_planned_spending_calendar()

    def _build_service(self):
        creds = None

        if os.path.exists(self.token_path):
            creds = Credentials.from_authorized_user_file(self.token_path, SCOPES)

        if not creds or not creds.valid:
            if creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
            else:
                flow = InstalledAppFlow.from_client_secrets_file(
                    self.client_secret_path,
                    SCOPES,
                )
                creds = flow.run_local_server(port=0)

            token_dir = os.path.dirname(self.token_path)
            if token_dir:
                os.makedirs(token_dir, exist_ok=True)

            with open(self.token_path, "w") as token_file:
                token_file.write(creds.to_json())

        return build("calendar", "v3", credentials=creds)

    def _resolve_planned_spending_calendar(self):
        print(f"planned_spending_calendar_name={self.planned_spending_calendar_name}")
        print(f"planned_spending_calendar_id={self.planned_spending_calendar_id or ''}")

        if self.planned_spending_calendar_id:
            return

        calendar = self.find_calendar_by_summary("Planned Spending")
        if calendar:
            self.planned_spending_calendar_id = calendar.get("id")
            print(f"planned_spending_calendar_id={self.planned_spending_calendar_id}")
            return

        print("Planned Spending calendar not found")
        raise ValueError("Planned Spending calendar not found")

    def list_upcoming_events(self, calendar_id=None, max_results=10):
        calendar_id = calendar_id or self.personal_calendar_id
        now = datetime.now(UTC).isoformat().replace("+00:00", "Z")

        events_result = self.service.events().list(
            calendarId=calendar_id,
            timeMin=now,
            maxResults=max_results,
            singleEvents=True,
            orderBy="startTime",
        ).execute()

        return events_result.get("items", [])

    def list_events(self, calendar_id=None, time_min=None, time_max=None, max_results=250):
        calendar_id = calendar_id or self.personal_calendar_id
        results = []
        page_token = None

        while True:
            batch_size = min(max_results - len(results), 2500) if max_results else 2500
            if batch_size <= 0:
                break

            params = {
                "calendarId": calendar_id,
                "singleEvents": True,
                "orderBy": "startTime",
                "maxResults": batch_size,
            }

            if time_min:
                params["timeMin"] = time_min
            if time_max:
                params["timeMax"] = time_max
            if page_token:
                params["pageToken"] = page_token

            events_result = self.service.events().list(**params).execute()
            results.extend(events_result.get("items", []))
            page_token = events_result.get("nextPageToken")
            if not page_token or (max_results and len(results) >= max_results):
                break

        return results[:max_results] if max_results else results

    def list_calendars(self):
        results = []
        page_token = None

        while True:
            response = self.service.calendarList().list(pageToken=page_token).execute()
            results.extend(response.get("items", []))
            page_token = response.get("nextPageToken")
            if not page_token:
                break

        return results

    def find_calendar_by_summary(self, summary: str):
        target = (summary or "").strip().lower()
        if not target:
            return None

        for calendar in self.list_calendars():
            if (calendar.get("summary") or "").strip().lower() == target:
                return calendar
        return None

    def create_calendar(self, summary: str, timezone: str = "America/New_York"):
        body = {
            "summary": summary,
            "timeZone": timezone,
        }
        return self.service.calendars().insert(body=body).execute()

    def ensure_calendar(self, summary: str, preferred_calendar_id: str | None = None, create_if_missing: bool = False):
        if preferred_calendar_id:
            return preferred_calendar_id

        calendar = self.find_calendar_by_summary(summary)
        if calendar:
            return calendar.get("id")

        if not create_if_missing:
            return None

        created = self.create_calendar(summary)
        return created.get("id")

    def get_event(self, event_id, calendar_id=None):
        calendar_id = calendar_id or self.personal_calendar_id
        return self.service.events().get(
            calendarId=calendar_id,
            eventId=event_id,
        ).execute()

    def update_event(self, event_id, body, calendar_id=None):
        calendar_id = calendar_id or self.personal_calendar_id
        return self.service.events().update(
            calendarId=calendar_id,
            eventId=event_id,
            body=body,
        ).execute()

    def create_event(self, body, calendar_id=None):
        calendar_id = calendar_id or self.personal_calendar_id
        return self.service.events().insert(
            calendarId=calendar_id,
            body=body,
        ).execute()

    def delete_event(self, event_id, calendar_id=None):
        calendar_id = calendar_id or self.personal_calendar_id
        return self.service.events().delete(
            calendarId=calendar_id,
            eventId=event_id,
        ).execute()

    def save_money_event_metadata(self, event_id: str, *, ynab_transaction_id: str, calendar_id: str | None = None):
        calendar_id = calendar_id or self.personal_calendar_id
        event = self.get_event(event_id, calendar_id=calendar_id)

        description = event.get("description", "") or ""
        private = (((event.get("extendedProperties") or {}).get("private")) or {}).copy()

        if "[JARBIS_SYNCED]" not in description:
            marker_lines = [
                "---",
                "[JARBIS_SYNCED]",
                f"ynab_transaction_id={ynab_transaction_id}",
            ]
            description = f"{description.rstrip()}\n" if description.strip() else ""
            description = f"{description}{chr(10).join(marker_lines)}"

        private["jarbis_synced"] = "true"
        private["ynab_transaction_id"] = ynab_transaction_id

        event["description"] = description
        event["extendedProperties"] = event.get("extendedProperties", {})
        event["extendedProperties"]["private"] = private
        return self.update_event(event_id, event, calendar_id=calendar_id)

    def create_one_day_event(self, summary, date_str, description="", calendar_id=None):
        calendar_id = calendar_id or self.money_calendar_id or self.personal_calendar_id

        start_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        end_date = start_date + timedelta(days=1)

        event = {
            "summary": summary,
            "description": description,
            "start": {"date": start_date.isoformat()},
            "end": {"date": end_date.isoformat()},
        }

        return self.create_event(event, calendar_id=calendar_id)


if __name__ == "__main__":
    client = GoogleCalendarClient()

    print("Upcoming PERSONAL calendar events:")
    events = client.list_upcoming_events(
        calendar_id=client.personal_calendar_id,
        max_results=5,
    )
    for event in events:
        start = event["start"].get("dateTime", event["start"].get("date"))
        print("-", start, "|", event.get("summary"))
