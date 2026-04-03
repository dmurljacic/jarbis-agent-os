from __future__ import annotations

import json
import sys

from _bootstrap import bootstrap_repo_root


bootstrap_repo_root()


def emit(payload: dict, exit_code: int = 0):
    print(json.dumps(payload))
    raise SystemExit(exit_code)


def main():
    if len(sys.argv) < 2:
        emit({"ok": False, "error": "Missing bridge action."}, 1)

    action = sys.argv[1]
    raw = sys.stdin.read().strip() or "{}"

    try:
        body = json.loads(raw)
    except json.JSONDecodeError as exc:
        emit({"ok": False, "error": f"Invalid JSON input: {exc}"}, 1)

    try:
        from integrations.google_calendar_client import GoogleCalendarClient
    except ModuleNotFoundError as exc:
        emit({
            "ok": False,
            "error": f"Google Calendar Python dependency is missing in the active environment: {exc.name}",
        }, 1)
    except Exception as exc:
        emit({"ok": False, "error": f"Google Calendar client unavailable: {exc}"}, 1)

    try:
        client = GoogleCalendarClient()
    except Exception as exc:
        emit({"ok": False, "error": f"Failed to initialize Google Calendar client: {exc}"}, 1)

    try:
        if action == "list-calendars":
            calendars = client.list_calendars()
            emit({
                "ok": True,
                "calendars": [
                    {
                        "id": item.get("id"),
                        "summary": item.get("summary"),
                        "summaryOverride": item.get("summaryOverride"),
                        "description": item.get("description"),
                        "primary": item.get("primary", False),
                        "accessRole": item.get("accessRole"),
                        "backgroundColor": item.get("backgroundColor"),
                        "foregroundColor": item.get("foregroundColor"),
                        "selected": item.get("selected", True),
                        "hidden": item.get("hidden", False),
                    }
                    for item in calendars
                ],
            })

        if action == "list-events":
            events = client.list_events(
                calendar_id=body.get("calendarId"),
                time_min=body.get("timeMin"),
                time_max=body.get("timeMax"),
                max_results=int(body.get("maxResults", 250)),
            )
            emit({"ok": True, "events": events})

        if action == "create-event":
            event = client.create_event(body.get("event", {}), calendar_id=body.get("calendarId"))
            emit({"ok": True, "event": event})

        emit({"ok": False, "error": f"Unknown bridge action: {action}"}, 1)
    except Exception as exc:
        emit({"ok": False, "error": str(exc)}, 1)


if __name__ == "__main__":
    main()
