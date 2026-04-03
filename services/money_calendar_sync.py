from __future__ import annotations

import hashlib
import json
import os
import re
from calendar import monthrange
from datetime import UTC, datetime, timedelta
from difflib import SequenceMatcher
from pathlib import Path
import unicodedata

from integrations.google_calendar_client import GoogleCalendarClient
from integrations.ynab_client import YNABClient, dollars_to_milliunits, ynab_amount_to_dollars


SYNC_STORE_PATH = Path(os.getenv("JARBIS_MONEY_SYNC_STORE", "data/money_calendar_sync.json"))
DEFAULT_LOOKAHEAD_DAYS = int(os.getenv("JARBIS_MONEY_SYNC_LOOKAHEAD_DAYS", "365"))
DEFAULT_LOOKBACK_DAYS = int(os.getenv("JARBIS_MONEY_SYNC_LOOKBACK_DAYS", "365"))
DEFAULT_OUTPUT_MAX_RESULTS = int(os.getenv("JARBIS_YNAB_CALENDAR_MAX_RESULTS", "5000"))
FULL_HISTORY_ENABLED = os.getenv("JARBIS_YNAB_CALENDAR_FULL_HISTORY", "true").strip().lower() not in {"0", "false", "no", "off"}
OUTPUT_SINCE_DATE = os.getenv("JARBIS_YNAB_OUTPUT_SINCE_DATE", "").strip()
TITLE_FORMAT = os.getenv("YNAB_CALENDAR_TITLE_FORMAT", "category_payee_amount").strip().lower()
PLANNED_ACCOUNT_ENV_KEYS = ("YNAB_PLANNED_SPENDING_ACCOUNT_NAME", "YNAB_DEFAULT_ACCOUNT_NAME")
METADATA_PREFIX = "jarbis_"
DEFAULT_SYNC_SCHEDULED_TRANSACTIONS = os.getenv("YNAB_SYNC_SCHEDULED_TRANSACTIONS", "true").strip().lower() not in {"0", "false", "no", "off"}
DEFAULT_SYNC_POSTED_TRANSACTIONS = os.getenv("YNAB_SYNC_POSTED_TRANSACTIONS", "true").strip().lower() not in {"0", "false", "no", "off"}
DEFAULT_INCLUDE_PENDING_IF_SUPPORTED = os.getenv("YNAB_INCLUDE_PENDING_TRANSACTIONS", "true").strip().lower() not in {"0", "false", "no", "off"}
DEFAULT_POSTED_LOOKBACK_DAYS = int(os.getenv("YNAB_POSTED_TRANSACTION_LOOKBACK_DAYS", str(DEFAULT_LOOKBACK_DAYS)))
DEFAULT_ALLOWED_ACCOUNT_NAMES = {value.strip().lower() for value in os.getenv("YNAB_ALLOWED_ACCOUNT_NAMES", "").split(",") if value.strip()}
DEFAULT_ALLOWED_CATEGORY_NAMES = {value.strip().lower() for value in os.getenv("YNAB_ALLOWED_CATEGORY_NAMES", "").split(",") if value.strip()}
DEFAULT_SYNC_CATEGORY_TARGETS = os.getenv("YNAB_SYNC_CATEGORY_TARGETS", "true").strip().lower() not in {"0", "false", "no", "off"}
DEFAULT_ORPHAN_EVENT_ACTION = os.getenv("YNAB_ORPHAN_EVENT_ACTION", "delete").strip().lower() or "delete"
DEFAULT_DRY_RUN = os.getenv("YNAB_CALENDAR_DRY_RUN", "false").strip().lower() in {"1", "true", "yes", "on"}
ENABLE_CATEGORY_PLANNING = os.getenv("ENABLE_CATEGORY_PLANNING", "true").strip().lower() not in {"0", "false", "no", "off"}
ACCOUNT_FUZZY_THRESHOLD = 0.82
CATEGORY_FUZZY_THRESHOLD = 0.88
ACCOUNT_ALIASES = {
    "chase freedom": "Credit Card",
}
CATEGORY_ALIASES = {
    "restaurants takeout": "🍽️ Restaurants & Takeout",
    "dining out": "🍽️ Restaurants & Takeout",
}


def now_z() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


def build_output_sync_options(overrides: dict | None = None) -> dict:
    options = {
        "sync_scheduled_transactions": DEFAULT_SYNC_SCHEDULED_TRANSACTIONS,
        "sync_posted_transactions": DEFAULT_SYNC_POSTED_TRANSACTIONS,
        "include_pending_if_supported": DEFAULT_INCLUDE_PENDING_IF_SUPPORTED,
        "posted_transaction_lookback_days": DEFAULT_POSTED_LOOKBACK_DAYS,
        "allowed_account_names": set(DEFAULT_ALLOWED_ACCOUNT_NAMES),
        "allowed_category_names": set(DEFAULT_ALLOWED_CATEGORY_NAMES),
        "sync_category_targets": DEFAULT_SYNC_CATEGORY_TARGETS,
        "dry_run": DEFAULT_DRY_RUN,
        "orphan_event_action": DEFAULT_ORPHAN_EVENT_ACTION,
        "planned_only": False,
        "skip_output_sync": False,
        "skip_target_sync": False,
    }
    if overrides:
        options.update(overrides)

    options["allowed_account_names"] = {value.strip().lower() for value in options.get("allowed_account_names", set()) if value}
    options["allowed_category_names"] = {value.strip().lower() for value in options.get("allowed_category_names", set()) if value}
    options["orphan_event_action"] = options.get("orphan_event_action", "delete") or "delete"
    return options


def format_currency(amount: float, *, signed: bool = False) -> str:
    if signed:
        sign = "+" if amount >= 0 else "-"
        return f"{sign}${abs(amount):,.2f}"
    return f"${amount:,.2f}"


def log_event(event_type: str, **fields):
    payload = {
        "ts": now_z(),
        "event": event_type,
        **fields,
    }
    print(json.dumps(payload, sort_keys=True, default=str))


def load_sync_store() -> dict:
    default = {"records": [], "jobs": [], "version": 2}

    if not SYNC_STORE_PATH.exists():
        return default

    try:
        return json.loads(SYNC_STORE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return default


def save_sync_store(store: dict):
    SYNC_STORE_PATH.parent.mkdir(parents=True, exist_ok=True)
    SYNC_STORE_PATH.write_text(json.dumps(store, indent=2), encoding="utf-8")


def ensure_record_defaults(record: dict) -> dict:
    next_record = {
        "id": record.get("id") or f"sync_{hash_payload({'seed': now_z(), 'planned': record.get('planned_spending_event_id', '')})[:10]}",
        "planned_spending_event_id": record.get("planned_spending_event_id", ""),
        "ynab_scheduled_transaction_id": record.get("ynab_scheduled_transaction_id", ""),
        "ynab_transaction_id": record.get("ynab_transaction_id", ""),
        "ynab_calendar_event_id": record.get("ynab_calendar_event_id", ""),
        "sync_state": record.get("sync_state", "pending"),
        "ownership_state": record.get("ownership_state", "planned_intent"),
        "last_synced_at": record.get("last_synced_at", ""),
        "planned_fingerprint": record.get("planned_fingerprint", ""),
        "ynab_placeholder_fingerprint": record.get("ynab_placeholder_fingerprint", ""),
        "ynab_final_fingerprint": record.get("ynab_final_fingerprint", ""),
        "ynab_calendar_fingerprint": record.get("ynab_calendar_fingerprint", ""),
        "planned_event_deleted": bool(record.get("planned_event_deleted", False)),
        "sync_key": record.get("sync_key", ""),
    }
    return next_record


def store_records(store: dict) -> list[dict]:
    store.setdefault("records", [])
    store["records"] = [ensure_record_defaults(record) for record in store["records"]]
    return store["records"]


def store_jobs(store: dict) -> list[dict]:
    store.setdefault("jobs", [])
    return store["jobs"]


def append_sync_job(store: dict, *, job_type: str, status: str, item_count: int, warnings: list[str] | None = None, errors: list[str] | None = None, notes: str = "", started_at: str | None = None):
    jobs = store_jobs(store)
    completed_at = now_z()
    jobs.append({
        "id": f"job_{hash_payload({'type': job_type, 'completed_at': completed_at, 'count': item_count})[:10]}",
        "job_type": job_type,
        "provider": "ynab",
        "started_at": started_at or completed_at,
        "completed_at": completed_at,
        "status": status,
        "item_count": item_count,
        "warnings": warnings or [],
        "errors": errors or [],
        "notes": notes,
    })
    store["jobs"] = jobs[-25:]


def find_record(records: list[dict], **criteria) -> dict | None:
    for record in records:
        if all(record.get(key, "") == value for key, value in criteria.items() if value):
            return record
    return None


def remove_marker_lines(text: str) -> str:
    if not text:
        return ""

    kept = []
    for line in text.splitlines():
        if not line.strip().lower().startswith(METADATA_PREFIX):
            kept.append(line)
    return "\n".join(kept).strip()


def parse_metadata_lines(text: str) -> dict:
    result = {}
    if not text:
        return result

    for line in text.splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        key = key.strip().lower()
        if key.startswith(METADATA_PREFIX):
            result[key] = value.strip()
    return result


def parse_event_metadata(event: dict) -> dict:
    metadata = {}
    extended = (event.get("extendedProperties") or {}).get("private") or {}
    for key, value in extended.items():
        normalized = key.strip().lower()
        if not normalized.startswith(METADATA_PREFIX):
            normalized = f"{METADATA_PREFIX}{normalized}"
        metadata[normalized] = str(value).strip()

    metadata.update(parse_metadata_lines(event.get("description", "")))
    return metadata


def is_calendar_event_marked_synced(event: dict) -> bool:
    description = event.get("description", "") or ""
    if "[JARBIS_SYNCED]" in description:
        return True
    private = (((event.get("extendedProperties") or {}).get("private")) or {})
    return str(private.get("jarbis_synced", "")).strip().lower() == "true"


def is_lunch_debug_event(event: dict) -> bool:
    return "NYC with Corey & Jori" in (event.get("summary", "") or "")


def lunch_debug(enabled: bool, line: str):
    if enabled:
        print(line)


def parse_amount(text: str):
    if not text:
        return None

    match = re.search(r"-?\$?\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", text)
    if not match:
        return None

    raw = match.group(0).replace("$", "").replace(",", "").strip()
    try:
        return float(raw)
    except ValueError:
        return None


def parse_key_value_lines(text: str) -> dict:
    result = {}
    if not text:
        return result

    for line in text.splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        result[key.strip().lower()] = value.strip()

    return result


def normalize_frequency(value: str | None) -> str:
    if not value:
        return "never"

    normalized = value.strip().lower()
    aliases = {
        "one time": "never",
        "one-time": "never",
        "once": "never",
        "biweekly": "every_other_week",
        "bi-weekly": "every_other_week",
        "quarterly": "every_3_months",
        "annually": "yearly",
    }
    normalized = aliases.get(normalized, normalized)

    allowed = {
        "never",
        "daily",
        "weekly",
        "every_other_week",
        "twice_a_month",
        "every_4_weeks",
        "monthly",
        "every_other_month",
        "every_3_months",
        "every_4_months",
        "twice_a_year",
        "yearly",
        "every_other_year",
    }

    return normalized if normalized in allowed else "never"


def recurrence_from_event(event: dict) -> str:
    recurrence = event.get("recurrence") or []
    for item in recurrence:
        if "RRULE:" not in item:
            continue

        rule = item.split("RRULE:", 1)[1]
        parts = {}
        for pair in rule.split(";"):
            if "=" in pair:
                key, value = pair.split("=", 1)
                parts[key] = value

        freq = (parts.get("FREQ") or "").upper()
        interval = int(parts.get("INTERVAL", "1") or "1")

        if freq == "DAILY":
            return "daily" if interval == 1 else "every_4_weeks"
        if freq == "WEEKLY":
            return "weekly" if interval == 1 else "every_other_week"
        if freq == "MONTHLY":
            if interval == 1:
                return "monthly"
            if interval == 2:
                return "every_other_month"
            if interval == 3:
                return "every_3_months"
            if interval == 4:
                return "every_4_months"
        if freq == "YEARLY":
            return "yearly" if interval == 1 else "every_other_year"

    return "never"


def event_start_date(event: dict) -> str | None:
    start = event.get("start", {})
    if "date" in start:
        return start["date"]
    if "dateTime" in start:
        return start["dateTime"][:10]
    return None


def parse_iso_date(value: str | None):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def end_of_month(base_date):
    last_day = monthrange(base_date.year, base_date.month)[1]
    return base_date.replace(day=last_day)


def infer_payee(title: str) -> str:
    if not title:
        return ""

    cleaned = re.sub(r"\$[0-9,]+(?:\.[0-9]{1,2})?", "", title).strip(" |-")
    parts = [part.strip() for part in cleaned.split("|") if part.strip()]
    return parts[0] if parts else cleaned


def first_env_value(keys: tuple[str, ...]) -> str:
    for key in keys:
        value = os.getenv(key, "").strip()
        if value:
            return value
    return ""


def extract_planned_fields(event: dict) -> dict:
    title = (event.get("summary") or "").strip()
    description = (event.get("description") or "").strip()
    parsed = parse_key_value_lines(description)

    return {
        "title": title,
        "description": description,
        "date": parsed.get("date") or event_start_date(event) or "",
        "amount": parse_amount(parsed.get("amount")) or parse_amount(title) or parse_amount(description),
        "category": parsed.get("category", ""),
        "payee": parsed.get("payee") or infer_payee(title),
        "account": parsed.get("account") or first_env_value(PLANNED_ACCOUNT_ENV_KEYS),
        "notes": parsed.get("notes") or parsed.get("memo") or description,
        "frequency": normalize_frequency(parsed.get("frequency") or recurrence_from_event(event)),
    }


def target_remaining_amount(target: dict) -> float:
    under_funded = float(target.get("goal_under_funded") or 0)
    if under_funded > 0:
        return under_funded
    return float(target.get("goal_target") or 0)


def synthetic_target_event_id(target: dict, *, date_value: str, amount: float) -> str:
    return f"target::{target.get('id', '')}::{date_value}::{amount:.2f}"


def build_synthetic_target_events(category_groups: list[dict], accounts: list[dict], *, today) -> list[dict]:
    synthetic_events = []
    categories = flatten_categories(category_groups)
    print(f"YNAB CATEGORIES PULLED: {len(categories)}")

    default_account = first_env_value(PLANNED_ACCOUNT_ENV_KEYS)
    if not default_account and accounts:
        default_account = (accounts[0].get("name") or "").strip()
    today_date = today.date()
    month_end = end_of_month(today_date).isoformat()

    for category in categories:
        target = normalize_ynab_target_category(category)
        if not target:
            continue

        due_date = parse_iso_date(target.get("target_date", ""))
        upcoming_due = bool(due_date and due_date >= today_date)
        remaining_amount = target_remaining_amount(target)
        if remaining_amount <= 0 and not upcoming_due:
            continue

        event_date = due_date.isoformat() if due_date else month_end
        notes = (
            "AUTO-GENERATED FROM YNAB TARGET; "
            f"category_id={target.get('id', '')}; "
            f"goal_type={target.get('goal_type', '')}; "
            f"goal_target={target.get('goal_target', 0.0)}; "
            f"goal_under_funded={target.get('goal_under_funded', 0.0)}; "
            f"target_date={target.get('target_date', '') or 'end_of_month'}"
        )
        description_lines = [
            f"Amount: {format_currency(remaining_amount)}",
            f"Category: {target.get('name', '')}",
            f"Date: {event_date}",
            "Frequency: one time",
            f"Notes: {notes}",
        ]
        if default_account:
            description_lines.insert(3, f"Account: {default_account}")

        synthetic_event = {
            "id": synthetic_target_event_id(target, date_value=event_date, amount=remaining_amount),
            "summary": target.get("name", ""),
            "description": "\n".join(description_lines),
            "start": {"date": event_date},
            "end": {"date": event_date},
            "synthetic_target": True,
            "target_category_id": target.get("id", ""),
        }
        synthetic_events.append(synthetic_event)
        print(
            "SYNTHETIC PLANNED EVENT: "
            f"{synthetic_event['summary']} | "
            f"{format_currency(remaining_amount)} | "
            f"{event_date}"
        )

    print(f"SYNTHETIC EVENTS CREATED: {len(synthetic_events)}")
    return synthetic_events


def hash_payload(payload: dict) -> str:
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def planned_fingerprint(fields: dict) -> str:
    return hash_payload({
        "title": fields.get("title", ""),
        "date": fields.get("date", ""),
        "amount": fields.get("amount"),
        "category": fields.get("category", ""),
        "payee": fields.get("payee", ""),
        "account": fields.get("account", ""),
        "frequency": fields.get("frequency", "never"),
    })


def scheduled_fingerprint(txn: dict) -> str:
    return hash_payload({
        "date_next": txn.get("date_next", ""),
        "frequency": txn.get("frequency", ""),
        "amount": txn.get("amount"),
        "payee_name": txn.get("payee_name", ""),
        "category_name": txn.get("category_name", ""),
        "memo": remove_marker_lines(txn.get("memo", "")),
    })


def transaction_fingerprint(txn: dict) -> str:
    return hash_payload({
        "date": txn.get("date", ""),
        "amount": txn.get("amount"),
        "payee_name": txn.get("payee_name", ""),
        "category_name": txn.get("category_name", ""),
        "memo": remove_marker_lines(txn.get("memo", "")),
        "cleared": txn.get("cleared", ""),
    })


def normalize_match_text(value: str | None) -> str:
    if not value:
        return ""

    normalized = unicodedata.normalize("NFKD", value)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = ascii_only.lower().strip()
    cleaned = cleaned.replace("&", " and ")
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    cleaned = re.sub(r"\band\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def build_lookup_by_name(items: list[dict], key: str = "name") -> dict:
    lookup = {}
    for item in items:
        name = (item.get(key) or "").strip().lower()
        if name:
            lookup[name] = item
    return lookup


def build_named_candidates(items: list[dict], *, key: str = "name", group_key: str | None = None) -> list[dict]:
    candidates = []
    seen = set()
    for item in items:
        base_name = (item.get(key) or "").strip()
        if not base_name:
            continue

        names = [base_name]
        group_name = (item.get(group_key) or "").strip() if group_key else ""
        if group_name:
            names.append(f"{group_name}: {base_name}")

        for display_name in names:
            raw_key = display_name.lower()
            normalized_key = normalize_match_text(display_name)
            dedupe_key = (raw_key, normalized_key, item.get("id", ""))
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            candidates.append({
                "display_name": display_name,
                "raw_key": raw_key,
                "normalized_key": normalized_key,
                "item": item,
            })
    return candidates


def build_category_lookup(category_groups: list[dict]) -> dict:
    lookup = {}
    for group in category_groups:
        group_name = (group.get("name") or "").strip()
        for category in group.get("categories", []):
            category_name = (category.get("name") or "").strip()
            if not category_name:
                continue
            lookup[category_name.lower()] = category
            if group_name:
                lookup[f"{group_name}: {category_name}".lower()] = category
    return lookup


def resolve_named_match(
    raw_value: str | None,
    *,
    candidates: list[dict],
    threshold: float,
    aliases: dict[str, str] | None = None,
) -> tuple[dict | None, float, list[tuple[str, float]], str]:
    raw_input = (raw_value or "").strip()
    if not raw_input:
        return None, 0.0, [], "missing"

    raw_lower = raw_input.lower()
    normalized_input = normalize_match_text(raw_input)

    for candidate in candidates:
        if candidate["raw_key"] == raw_lower:
            return candidate["item"], 1.0, [], "exact_raw"

    for candidate in candidates:
        if normalized_input and candidate["normalized_key"] == normalized_input:
            return candidate["item"], 1.0, [], "exact_normalized"

    alias_target = (aliases or {}).get(normalized_input)
    if alias_target:
        alias_raw = alias_target.strip().lower()
        alias_normalized = normalize_match_text(alias_target)
        for candidate in candidates:
            if candidate["raw_key"] == alias_raw or candidate["normalized_key"] == alias_normalized:
                return candidate["item"], 1.0, [], "alias"

    scored_candidates = []
    if normalized_input:
        for candidate in candidates:
            score = SequenceMatcher(None, normalized_input, candidate["normalized_key"]).ratio()
            scored_candidates.append((score, candidate))
        scored_candidates.sort(key=lambda item: item[0], reverse=True)

    top_candidates = [
        (candidate["display_name"], round(score, 3))
        for score, candidate in scored_candidates[:3]
    ]

    if scored_candidates and scored_candidates[0][0] >= threshold:
        return scored_candidates[0][1]["item"], scored_candidates[0][0], top_candidates, "fuzzy"

    best_score = scored_candidates[0][0] if scored_candidates else 0.0
    return None, best_score, top_candidates, "none"


def planned_marker_lines(planned_event_id: str, fingerprint: str, ownership_state: str) -> list[str]:
    return [
        f"{METADATA_PREFIX}planned_spending_event_id: {planned_event_id}",
        f"{METADATA_PREFIX}planned_fingerprint: {fingerprint}",
        f"{METADATA_PREFIX}ownership_state: {ownership_state}",
    ]


def build_placeholder_memo(fields: dict, planned_event_id: str, fingerprint: str) -> str:
    base_notes = remove_marker_lines(fields.get("notes", ""))
    lines = []
    if base_notes:
        lines.append(base_notes)
        lines.append("")
    lines.extend(planned_marker_lines(planned_event_id, fingerprint, "planned_intent"))
    return "\n".join(lines).strip()


def build_transaction_memo(fields: dict) -> str:
    lines = []
    title = (fields.get("title") or "").strip()
    calendar_name = (fields.get("calendar_name") or "").strip()
    notes = remove_marker_lines(fields.get("notes", ""))
    if title:
        lines.append(f"Original event title: {title}")
    if calendar_name:
        lines.append(f"Source calendar: {calendar_name}")
    if notes:
        if lines:
            lines.append("")
        lines.append(notes)
    return "\n".join(lines).strip()


def metadata_from_ynab_txn(txn: dict) -> dict:
    return parse_metadata_lines(txn.get("memo", ""))


def find_existing_placeholder_txn(
    scheduled_transactions: list[dict],
    planned_event_id: str,
) -> dict | None:
    for txn in scheduled_transactions:
        # Metadata is written into the memo so placeholders can be rediscovered even if the JSON link store is missing.
        metadata = metadata_from_ynab_txn(txn)
        if metadata.get(f"{METADATA_PREFIX}planned_spending_event_id") == planned_event_id:
            return txn
    return None


def matches_category(txn: dict, payload: dict, fields: dict) -> bool:
    target_category_id = payload.get("category_id", "")
    if target_category_id and txn.get("category_id") == target_category_id:
        return True
    return (txn.get("category_name") or "").strip().lower() == (fields.get("category") or "").strip().lower()


def matches_amount(txn: dict, payload: dict) -> bool:
    return txn.get("amount") == payload.get("amount")


def matches_date_within_one_day(txn_date_value: str | None, desired_date_value: str | None) -> bool:
    txn_date = parse_iso_date(txn_date_value)
    desired_date = parse_iso_date(desired_date_value)
    if not txn_date or not desired_date:
        return False
    return abs((txn_date - desired_date).days) <= 1


def find_matching_existing_spend(
    scheduled_transactions: list[dict],
    transactions: list[dict],
    *,
    fields: dict,
    payload: dict,
    exclude_scheduled_id: str = "",
):
    for txn in scheduled_transactions:
        if exclude_scheduled_id and txn.get("id") == exclude_scheduled_id:
            continue
        if not matches_amount(txn, payload):
            continue
        if not matches_category(txn, payload, fields):
            continue
        if matches_date_within_one_day(txn.get("date_next"), fields.get("date")):
            return "scheduled", txn

    for txn in transactions:
        if not matches_amount(txn, payload):
            continue
        if not matches_category(txn, payload, fields):
            continue
        if matches_date_within_one_day(txn.get("date"), fields.get("date")):
            return "transaction", txn

    return None, None


def resolve_calendar(gcal: GoogleCalendarClient, summary: str, preferred_calendar_id: str | None):
    if preferred_calendar_id:
        return preferred_calendar_id, False

    calendar = gcal.find_calendar_by_summary(summary)
    if calendar:
        return calendar.get("id"), False

    if not gcal.auto_create_missing_calendars:
        return None, False

    created = gcal.create_calendar(summary)
    return created.get("id"), True


def ensure_calendars(gcal: GoogleCalendarClient) -> dict:
    planned_id, planned_created = resolve_calendar(
        gcal,
        gcal.planned_spending_calendar_name,
        gcal.planned_spending_calendar_id,
    )
    ynab_transactions_id, ynab_transactions_created = resolve_calendar(
        gcal,
        gcal.ynab_transactions_calendar_name,
        gcal.ynab_transactions_calendar_id,
    )
    ynab_scheduled_id, ynab_scheduled_created = resolve_calendar(
        gcal,
        gcal.ynab_scheduled_calendar_name,
        gcal.ynab_scheduled_calendar_id,
    )
    ynab_targets_id, ynab_targets_created = resolve_calendar(
        gcal,
        gcal.ynab_targets_calendar_name,
        gcal.ynab_targets_calendar_id,
    )

    if planned_created:
        log_event("calendar_created", calendar_name=gcal.planned_spending_calendar_name, calendar_id=planned_id)
    if ynab_transactions_created:
        log_event("calendar_created", calendar_name=gcal.ynab_transactions_calendar_name, calendar_id=ynab_transactions_id)
    if ynab_scheduled_created:
        log_event("calendar_created", calendar_name=gcal.ynab_scheduled_calendar_name, calendar_id=ynab_scheduled_id)
    if ynab_targets_created:
        log_event("calendar_created", calendar_name=gcal.ynab_targets_calendar_name, calendar_id=ynab_targets_id)
    if not planned_id:
        log_event(
            "calendar_not_found",
            calendar_name=gcal.planned_spending_calendar_name,
            instruction="Create the calendar manually or set GOOGLE_CALENDAR_AUTO_CREATE=true.",
        )
    if not ynab_transactions_id:
        log_event(
            "calendar_not_found",
            calendar_name=gcal.ynab_transactions_calendar_name,
            instruction="Create the calendar manually or set GOOGLE_CALENDAR_AUTO_CREATE=true.",
        )
    if not ynab_scheduled_id:
        log_event(
            "calendar_not_found",
            calendar_name=gcal.ynab_scheduled_calendar_name,
            instruction="Create the calendar manually or set GOOGLE_CALENDAR_AUTO_CREATE=true.",
        )
    if not ynab_targets_id:
        log_event(
            "calendar_not_found",
            calendar_name=gcal.ynab_targets_calendar_name,
            instruction="Create the calendar manually or set GOOGLE_CALENDAR_AUTO_CREATE=true.",
        )

    return {
        "planned_spending_calendar_id": planned_id,
        "ynab_transactions_calendar_id": ynab_transactions_id,
        "ynab_scheduled_calendar_id": ynab_scheduled_id,
        "ynab_targets_calendar_id": ynab_targets_id,
    }


def build_placeholder_payload(fields: dict, account_lookup: dict, category_lookup: dict, payee_lookup: dict, planned_event_id: str, fingerprint: str, *, matched_account: dict | None = None, matched_category: dict | None = None) -> dict | None:
    account = matched_account or account_lookup.get((fields.get("account") or "").strip().lower())
    if not account:
        log_event(
            "calendar_parse_warning",
            planned_spending_event_id=planned_event_id,
            reason="missing_or_unknown_account",
            account=fields.get("account", ""),
        )
        return None

    payload = {
        "account_id": account["id"],
        "date_first": fields["date"],
        "frequency": fields.get("frequency", "never"),
        "amount": dollars_to_milliunits(-(abs(fields["amount"]))),
        "memo": build_placeholder_memo(fields, planned_event_id, fingerprint),
    }

    payee = payee_lookup.get((fields.get("payee") or "").strip().lower())
    category = matched_category or category_lookup.get((fields.get("category") or "").strip().lower())

    if payee:
        payload["payee_id"] = payee["id"]
    if category:
        payload["category_id"] = category["id"]

    return payload


def build_transaction_payload(fields: dict, account_lookup: dict, category_lookup: dict, *, matched_account: dict | None = None, matched_category: dict | None = None) -> dict | None:
    account = matched_account or account_lookup.get((fields.get("account") or "").strip().lower())
    if not account:
        log_event(
            "calendar_parse_warning",
            planned_spending_event_id=fields.get("event_id", ""),
            reason="missing_or_unknown_account",
            account=fields.get("account", ""),
        )
        return None

    category = matched_category or category_lookup.get((fields.get("category") or "").strip().lower())
    if not category:
        log_event(
            "calendar_parse_warning",
            planned_spending_event_id=fields.get("event_id", ""),
            reason="missing_or_unknown_category",
            category=fields.get("category", ""),
        )
        return None

    return {
        "account_id": account["id"],
        "date": fields["date"],
        "amount": dollars_to_milliunits(-(abs(fields["amount"]))),
        "payee_name": fields.get("payee") or "",
        "category_id": category["id"],
        "memo": build_transaction_memo(fields),
        "cleared": "uncleared",
        "approved": False,
    }


def materially_edited_in_ynab(record: dict, scheduled_txn: dict | None, actual_txn: dict | None) -> bool:
    if actual_txn:
        return True
    if not scheduled_txn:
        return False
    last_placeholder = record.get("ynab_placeholder_fingerprint", "")
    if not last_placeholder:
        return False
    return scheduled_fingerprint(scheduled_txn) != last_placeholder


def upsert_record(records: list[dict], record: dict) -> dict:
    if not record.get("id"):
        record["id"] = f"sync_{hash_payload({'planned': record.get('planned_spending_event_id', ''), 'ynab': record.get('ynab_scheduled_transaction_id', ''), 'now': now_z()})[:10]}"

    existing = find_record(records, id=record["id"])
    if existing:
        existing.update(ensure_record_defaults(record))
        return existing

    next_record = ensure_record_defaults(record)
    records.append(next_record)
    return next_record


def sync_planned_spending_to_ynab(
    gcal: GoogleCalendarClient,
    ynab: YNABClient,
    records: list[dict],
    planned_calendar_id: str | None,
    calendar_name: str = "Planned Spending",
):
    print("RUNNING PLANNED SPENDING SYNC")
    print(f"PLANNED SPENDING CALENDAR ID: {planned_calendar_id}")
    print(f"DRY RUN: {DEFAULT_DRY_RUN}")
    if not planned_calendar_id:
        print("NO PLANNED SPENDING CALENDAR FOUND")
        return {"events_read": 0, "created": 0, "skipped": 0, "incomplete": 0, "errors": 0}

    stats = {"events_read": 0, "created": 0, "skipped": 0, "incomplete": 0, "errors": 0}

    now = datetime.now(UTC)
    later = now + timedelta(days=DEFAULT_LOOKAHEAD_DAYS)
    events = gcal.list_events(
        calendar_id=planned_calendar_id,
        time_min=now.isoformat().replace("+00:00", "Z"),
        time_max=later.isoformat().replace("+00:00", "Z"),
        max_results=1000,
    )
    print(f"PLANNED SPENDING EVENTS FOUND: {len(events)}")

    payees = ynab.list_payees().get("data", {}).get("payees", [])
    accounts = ynab.get_accounts().get("data", {}).get("accounts", [])
    category_groups = ynab.get_categories().get("data", {}).get("category_groups", [])
    synthetic_events = build_synthetic_target_events(category_groups, accounts, today=now) if ENABLE_CATEGORY_PLANNING else []
    scheduled_transactions = ynab.get_scheduled_transactions().get("data", {}).get("scheduled_transactions", [])
    transactions = ynab.get_transactions(
        since_date=(now - timedelta(days=DEFAULT_LOOKBACK_DAYS)).date().isoformat(),
    ).get("data", {}).get("transactions", [])
    events = list(events) + synthetic_events
    stats["events_read"] = len(events)

    payee_lookup = build_lookup_by_name(payees, key="name")
    account_lookup = build_lookup_by_name(accounts, key="name")
    category_lookup = build_category_lookup(category_groups)
    account_candidates = build_named_candidates(accounts, key="name")
    category_candidates = build_named_candidates(flatten_categories(category_groups), key="name", group_key="category_group_name")

    scheduled_by_id = {txn.get("id"): txn for txn in scheduled_transactions if txn.get("id")}
    actual_by_scheduled_id = {
        txn.get("scheduled_transaction_id"): txn
        for txn in transactions
        if txn.get("scheduled_transaction_id")
    }

    seen_event_ids = set()

    for event in events:
        print(f"PLANNED SPENDING EVENT TITLE: {event.get('summary', '')}")
        lunch_debug_enabled = is_lunch_debug_event(event)
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG raw_title={event.get('summary', '')}")
        planned_event_id = event.get("id", "")
        if not planned_event_id:
            continue

        seen_event_ids.add(planned_event_id)
        raw_title = (event.get("summary", "") or "").strip()
        if not event.get("synthetic_target") and "|" in raw_title:
            parts = [p.strip() for p in event.get("summary", "").split("|")]

            if len(parts) != 5:
                print(f"PARSE ERROR parts={parts}")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=incomplete")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=invalid_planned_spending_format")
                log_event(
                    "calendar_parse_warning",
                    planned_spending_event_id=planned_event_id,
                    reason="invalid_planned_spending_format",
                    title=raw_title,
                )
                stats["incomplete"] += 1
                continue

            name, amount_str, frequency, account_name, category_name = parts
            amount = float(amount_str.replace("$", "").replace(",", "").strip())
            print(
                f"PARSED EVENT -> name={name}, amount={amount}, "
                f"account={account_name}, category={category_name}"
            )
            fields = {
                "title": raw_title,
                "description": (event.get("description") or "").strip(),
                "date": event_start_date(event) or "",
                "amount": amount,
                "category": category_name.strip(),
                "payee": name.strip(),
                "account": account_name.strip(),
                "notes": (event.get("description") or "").strip(),
                "frequency": normalize_frequency(frequency.strip()),
            }
        else:
            fields = extract_planned_fields(event)
        fields["calendar_name"] = calendar_name
        fields["event_id"] = planned_event_id
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG parsed_name={fields.get('payee')}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG parsed_amount={fields.get('amount')}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG parsed_frequency={fields.get('frequency')}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG parsed_account={fields.get('account')}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG parsed_category={fields.get('category')}")
        if not (fields.get("account") or "").strip():
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=missing_account_name")
            log_event(
                "calendar_parse_warning",
                planned_spending_event_id=planned_event_id,
                reason="missing_account_name",
                title=raw_title,
            )
            continue
        normalized_account_name = normalize_match_text(fields.get("account"))
        normalized_category_name = normalize_match_text(fields.get("category"))
        matched_account, account_score, account_candidates_top3, account_match_type = resolve_named_match(
            fields.get("account"),
            candidates=account_candidates,
            threshold=ACCOUNT_FUZZY_THRESHOLD,
            aliases=ACCOUNT_ALIASES,
        )
        matched_category, category_score, category_candidates_top3, category_match_type = resolve_named_match(
            fields.get("category"),
            candidates=category_candidates,
            threshold=CATEGORY_FUZZY_THRESHOLD,
            aliases=CATEGORY_ALIASES,
        )
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG normalized_account={normalized_account_name}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG normalized_category={normalized_category_name}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG account_match={matched_account}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG account_score={account_score}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG category_match={matched_category}")
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG category_score={category_score}")
        if lunch_debug_enabled and account_match_type not in {"exact_raw", "exact_normalized"}:
            print(f"LUNCH DEBUG account_candidates={account_candidates_top3}")
        if lunch_debug_enabled and category_match_type not in {"exact_raw", "exact_normalized"}:
            print(f"LUNCH DEBUG category_candidates={category_candidates_top3}")
        already_synced = is_calendar_event_marked_synced(event)
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG already_synced={already_synced}")
        if already_synced:
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=already_marked_synced")
            print(f"SKIPPED: {fields.get('title', '')} (already marked synced)")
            stats["skipped"] += 1
            continue
        if not fields.get("date") or fields.get("amount") is None:
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=incomplete")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=missing_required_fields")
            log_event(
                "calendar_parse_warning",
                planned_spending_event_id=planned_event_id,
                reason="missing_required_fields",
                missing=["date" if not fields.get("date") else "", "amount" if fields.get("amount") is None else ""],
            )
            print(f"INCOMPLETE: {fields.get('title', '')} (missing required fields)")
            stats["incomplete"] += 1
            continue

        planned_hash = planned_fingerprint(fields)
        record = find_record(records, planned_spending_event_id=planned_event_id)
        if not record:
            record = upsert_record(records, {"planned_spending_event_id": planned_event_id})
        record["planned_event_deleted"] = False

        linked_scheduled = scheduled_by_id.get(record.get("ynab_scheduled_transaction_id", ""))
        if not linked_scheduled:
            linked_scheduled = find_existing_placeholder_txn(scheduled_transactions, planned_event_id)
            if linked_scheduled:
                record["ynab_scheduled_transaction_id"] = linked_scheduled.get("id", "")

        actual_txn = actual_by_scheduled_id.get(record.get("ynab_scheduled_transaction_id", ""))
        if actual_txn:
            record["ynab_transaction_id"] = actual_txn.get("id", "")

        if linked_scheduled and materially_edited_in_ynab(record, linked_scheduled, actual_txn):
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=ynab_transaction_finalized")
            record["ownership_state"] = "ynab_authoritative"
            record["sync_state"] = "finalized"
            record["ynab_final_fingerprint"] = transaction_fingerprint(actual_txn) if actual_txn else scheduled_fingerprint(linked_scheduled)
            record["planned_fingerprint"] = planned_hash
            record["last_synced_at"] = now_z()
            log_event(
                "ynab_transaction_finalized",
                planned_spending_event_id=planned_event_id,
                ynab_scheduled_transaction_id=record.get("ynab_scheduled_transaction_id", ""),
                ynab_transaction_id=record.get("ynab_transaction_id", ""),
            )
            continue

        if linked_scheduled and record.get("ownership_state") == "ynab_authoritative":
            if record.get("planned_fingerprint") != planned_hash:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=skipped_overwrite_due_to_ownership")
                log_event(
                    "skipped_overwrite_due_to_ownership",
                    planned_spending_event_id=planned_event_id,
                    ynab_scheduled_transaction_id=record.get("ynab_scheduled_transaction_id", ""),
                )
            else:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=ownership_authoritative_unchanged")
            record["planned_fingerprint"] = planned_hash
            record["last_synced_at"] = now_z()
            continue

        is_synthetic_target = bool(event.get("synthetic_target"))
        is_one_time_event = not is_synthetic_target and fields.get("frequency") == "never"
        if is_synthetic_target or is_one_time_event:
            payload = build_transaction_payload(
                fields,
                account_lookup=account_lookup,
                category_lookup=category_lookup,
                matched_account=matched_account,
                matched_category=matched_category,
            )
        else:
            payload = build_placeholder_payload(
                fields,
                account_lookup=account_lookup,
                category_lookup=category_lookup,
                payee_lookup=payee_lookup,
                planned_event_id=planned_event_id,
                fingerprint=planned_hash,
                matched_account=matched_account,
                matched_category=matched_category,
            )
        if not payload:
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG duplicate_found=False")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=error")
            if not matched_account:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=missing_or_unknown_account")
            elif not matched_category:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=missing_or_unknown_category")
            else:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=payload_build_failed")
            print(
                f"ERROR: {fields.get('title', '')} "
                f"({ 'missing_or_unknown_account' if not matched_account else 'missing_or_unknown_category' if not matched_category else 'payload_build_failed' })"
            )
            stats["errors"] += 1
            continue

        match_kind, match_txn = find_matching_existing_spend(
            scheduled_transactions,
            transactions,
            fields=fields,
            payload=payload,
            exclude_scheduled_id=linked_scheduled.get("id", "") if linked_scheduled else "",
        )
        duplicate_found = bool(match_txn)
        lunch_debug(lunch_debug_enabled, f"LUNCH DEBUG duplicate_found={duplicate_found}")
        if match_txn:
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=existing_amount_date_category_match")
            log_event(
                "duplicate_prevented",
                planned_spending_event_id=planned_event_id,
                matched_kind=match_kind,
                matched_id=match_txn.get("id", ""),
                action="existing_amount_date_category_match",
            )
            print(f"SKIPPED: {fields.get('title', '')} (matching YNAB item already exists)")
            stats["skipped"] += 1
            continue

        if is_synthetic_target:
            existing_transaction = next(
                (txn for txn in transactions if txn.get("id") == record.get("ynab_transaction_id", "")),
                None,
            )
            if existing_transaction:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=existing_transaction_record_match")
                log_event(
                    "duplicate_prevented",
                    planned_spending_event_id=planned_event_id,
                    ynab_transaction_id=existing_transaction.get("id", ""),
                    action="existing_transaction_record_match",
                )
                print(f"SKIPPED: {fields.get('title', '')} (existing linked YNAB transaction)")
                stats["skipped"] += 1
                continue

            result = ynab.create_transaction(payload)
            created = result.get("data", {}).get("transaction", {})
            record["ynab_transaction_id"] = created.get("id", "")
            record["sync_state"] = "finalized"
            record["ownership_state"] = "ynab_authoritative"
            record["planned_fingerprint"] = planned_hash
            record["ynab_final_fingerprint"] = transaction_fingerprint(created) if created else ""
            record["last_synced_at"] = now_z()
            print(
                f"CREATED: {fields.get('title', '')} "
                f"(synthetic target transaction {record.get('ynab_transaction_id', '')})"
            )
            log_event(
                "planned_transaction_created",
                planned_spending_event_id=planned_event_id,
                ynab_transaction_id=record["ynab_transaction_id"],
                synthetic_target=True,
            )
            stats["created"] += 1
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=created")
            continue

        if is_one_time_event:
            if lunch_debug_enabled:
                scheduled_payload = build_placeholder_payload(
                    fields,
                    account_lookup=account_lookup,
                    category_lookup=category_lookup,
                    payee_lookup=payee_lookup,
                    planned_event_id=planned_event_id,
                    fingerprint=planned_hash,
                    matched_account=matched_account,
                    matched_category=matched_category,
                )
                print("LUNCH DEBUG scheduled_payload=", scheduled_payload)
                print(
                    "LUNCH DEBUG scheduled_frequency="
                    f"{scheduled_payload.get('frequency') if scheduled_payload else None}"
                )

            existing_transaction = next(
                (txn for txn in transactions if txn.get("id") == record.get("ynab_transaction_id", "")),
                None,
            )
            if existing_transaction:
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=skipped")
                lunch_debug(lunch_debug_enabled, "LUNCH DEBUG reason=existing_transaction_record_match")
                log_event(
                    "duplicate_prevented",
                    planned_spending_event_id=planned_event_id,
                    ynab_transaction_id=existing_transaction.get("id", ""),
                    action="existing_transaction_record_match",
                )
                print(f"SKIPPED: {fields.get('title', '')} (existing linked YNAB transaction)")
                stats["skipped"] += 1
                continue

            result = ynab.create_transaction(payload)
            created = result.get("data", {}).get("transaction", {})
            record["ynab_transaction_id"] = created.get("id", "")
            record["sync_state"] = "finalized"
            record["ownership_state"] = "ynab_authoritative"
            record["planned_fingerprint"] = planned_hash
            record["ynab_final_fingerprint"] = transaction_fingerprint(created) if created else ""
            record["last_synced_at"] = now_z()
            print(
                f"CREATED: {fields.get('title', '')} "
                f"(one-time transaction {record.get('ynab_transaction_id', '')})"
            )
            log_event(
                "planned_transaction_created",
                planned_spending_event_id=planned_event_id,
                ynab_transaction_id=record["ynab_transaction_id"],
                one_time=True,
            )
            stats["created"] += 1
            if planned_event_id:
                try:
                    gcal.save_money_event_metadata(
                        planned_event_id,
                        ynab_transaction_id=record["ynab_transaction_id"],
                        calendar_id=planned_calendar_id,
                    )
                    print(f"MARKED SYNCED: {fields.get('title', '')}")
                except Exception as exc:
                    print(f"WARNING: Failed to mark synced for {fields.get('title', '')}: {exc}")
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=created")
            continue

        if linked_scheduled:
            result = ynab.update_scheduled_transaction(linked_scheduled["id"], payload)
            updated = result.get("data", {}).get("scheduled_transaction", linked_scheduled)
            record["ynab_scheduled_transaction_id"] = updated.get("id", linked_scheduled.get("id", ""))
            record["sync_state"] = "placeholder_updated"
            record["planned_fingerprint"] = planned_hash
            record["ynab_placeholder_fingerprint"] = scheduled_fingerprint(updated)
            record["ownership_state"] = "planned_intent"
            record["last_synced_at"] = now_z()
            log_event(
                "duplicate_prevented",
                planned_spending_event_id=planned_event_id,
                ynab_scheduled_transaction_id=record["ynab_scheduled_transaction_id"],
                action="updated_existing_placeholder",
            )
            stats["created"] += 1
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=created")
        else:
            if lunch_debug_enabled:
                print("LUNCH DEBUG scheduled_payload=", payload)
                print(f"LUNCH DEBUG scheduled_frequency={payload.get('frequency')}")
            result = ynab.create_scheduled_transaction(payload)
            created = result.get("data", {}).get("scheduled_transaction", {})
            record["ynab_scheduled_transaction_id"] = created.get("id", "")
            record["sync_state"] = "placeholder_created"
            record["planned_fingerprint"] = planned_hash
            record["ynab_placeholder_fingerprint"] = scheduled_fingerprint(created) if created else ""
            record["ownership_state"] = "planned_intent"
            record["last_synced_at"] = now_z()
            log_event(
                "placeholder_transaction_created",
                planned_spending_event_id=planned_event_id,
                ynab_scheduled_transaction_id=record["ynab_scheduled_transaction_id"],
            )
            stats["created"] += 1
            lunch_debug(lunch_debug_enabled, "LUNCH DEBUG outcome=created")

    for record in records:
        planned_event_id = record.get("planned_spending_event_id", "")
        if not planned_event_id or planned_event_id in seen_event_ids:
            continue

        scheduled_txn_id = record.get("ynab_scheduled_transaction_id", "")
        if not scheduled_txn_id:
            continue

        record["planned_event_deleted"] = True
        if record.get("ownership_state") == "planned_intent":
            try:
                ynab.delete_scheduled_transaction(scheduled_txn_id)
                record["sync_state"] = "cancelled"
                record["ynab_scheduled_transaction_id"] = ""
                record["last_synced_at"] = now_z()
                log_event(
                    "placeholder_transaction_removed",
                    planned_spending_event_id=planned_event_id,
                    ynab_scheduled_transaction_id=scheduled_txn_id,
                )
            except Exception as exc:
                log_event(
                    "calendar_parse_warning",
                    planned_spending_event_id=planned_event_id,
                    ynab_scheduled_transaction_id=scheduled_txn_id,
                    reason=f"failed_to_remove_placeholder:{exc}",
                )
        else:
            log_event(
                "skipped_overwrite_due_to_ownership",
                planned_spending_event_id=planned_event_id,
                ynab_scheduled_transaction_id=scheduled_txn_id,
                reason="planned_event_deleted_but_ynab_finalized",
            )

    print(
        "SUMMARY: "
        f"events read={stats['events_read']} "
        f"created={stats['created']} "
        f"skipped={stats['skipped']} "
        f"incomplete={stats['incomplete']} "
        f"errors={stats['errors']}"
    )
    return stats


def build_ynab_output_items(records: list[dict], scheduled_transactions: list[dict], transactions: list[dict], options: dict | None = None) -> list[dict]:
    options = options or build_output_sync_options()
    actual_by_scheduled_id = {
        txn.get("scheduled_transaction_id"): txn
        for txn in transactions
        if txn.get("scheduled_transaction_id")
    }

    items = []
    seen_keys = set()

    for txn in transactions:
        txn_id = txn.get("id", "")
        if not txn_id:
            continue
        if not transaction_passes_filters("transaction", txn, options):
            continue
        sync_key = f"transaction:{txn_id}"
        items.append({"kind": "transaction", "sync_key": sync_key, "txn": txn})
        seen_keys.add(sync_key)

    for txn in scheduled_transactions:
        scheduled_id = txn.get("id", "")
        if not scheduled_id or scheduled_id in actual_by_scheduled_id:
            continue
        if not transaction_passes_filters("scheduled", txn, options):
            continue
        sync_key = f"scheduled:{scheduled_id}"
        if sync_key in seen_keys:
            continue
        items.append({"kind": "scheduled", "sync_key": sync_key, "txn": txn})
        seen_keys.add(sync_key)

    return items


def transaction_is_pending(txn: dict) -> bool:
    approved = txn.get("approved")
    return approved is False


def transaction_passes_filters(kind: str, txn: dict, options: dict) -> bool:
    if kind == "scheduled" and not options.get("sync_scheduled_transactions", True):
        return False
    if kind == "transaction" and not options.get("sync_posted_transactions", True):
        return False

    if kind == "transaction" and not options.get("include_pending_if_supported", True) and transaction_is_pending(txn):
        return False

    allowed_accounts = options.get("allowed_account_names", set())
    if allowed_accounts:
        account_name = (txn.get("account_name") or "").strip().lower()
        if account_name not in allowed_accounts:
            return False

    allowed_categories = options.get("allowed_category_names", set())
    if allowed_categories:
        category_name = (txn.get("category_name") or "").strip().lower()
        if category_name not in allowed_categories:
            return False

    return True


def ynab_item_status(kind: str, txn: dict) -> str:
    if kind == "scheduled":
        return "scheduled"
    return txn.get("cleared") or "posted"


def format_ynab_summary(kind: str, txn: dict, amount: float, category: str, payee: str) -> str:
    _ = kind, txn
    signed_amount = format_currency(amount, signed=True)
    memo = remove_marker_lines(txn.get("memo", "")).strip()
    payee_or_memo = payee if payee and payee != "YNAB transaction" else (memo or category or "YNAB transaction")
    if TITLE_FORMAT == "payee_amount":
        return f"{payee_or_memo} - {signed_amount}"
    if TITLE_FORMAT == "income_amount":
        return f"{'Income' if amount >= 0 else payee_or_memo} - {signed_amount}"
    if amount >= 0:
        return f"Income - {payee_or_memo} - {signed_amount}"
    return f"{category} - {payee_or_memo} - {signed_amount}"


def output_transactions_since_date(options: dict | None = None) -> str | None:
    options = options or build_output_sync_options()
    if OUTPUT_SINCE_DATE:
        return OUTPUT_SINCE_DATE
    if FULL_HISTORY_ENABLED:
        return None
    return (datetime.now(UTC) - timedelta(days=int(options.get("posted_transaction_lookback_days", DEFAULT_POSTED_LOOKBACK_DAYS)))).date().isoformat()


def build_calendar_event_for_ynab_item(item: dict, record: dict | None) -> dict:
    txn = item["txn"]
    kind = item["kind"]
    amount = ynab_amount_to_dollars(txn.get("amount", 0))
    payee = txn.get("payee_name") or ""
    category = txn.get("category_name") or "Uncategorized"
    account = txn.get("account_name") or "Unknown account"
    date_value = txn.get("date_next") if kind == "scheduled" else txn.get("date")
    status = ynab_item_status(kind, txn)
    ownership_state = record.get("ownership_state") if record else "ynab_authoritative"
    scheduled_state = "scheduled" if kind == "scheduled" else "posted"
    summary = format_ynab_summary(kind, txn, amount, category, payee)
    memo = remove_marker_lines(txn.get("memo", ""))
    transfer_display = txn.get("transfer_account_name") or ""
    scheduled_frequency = txn.get("frequency", "") if kind == "scheduled" else ""
    pending = "yes" if transaction_is_pending(txn) else "no"
    ynab_transaction_id = (record or {}).get("ynab_transaction_id", txn.get("id", "") if kind == "transaction" else "")
    ynab_scheduled_transaction_id = (record or {}).get("ynab_scheduled_transaction_id", txn.get("id", "") if kind == "scheduled" else txn.get("scheduled_transaction_id", ""))
    metadata = {
        f"{METADATA_PREFIX}source_provider": "ynab",
        f"{METADATA_PREFIX}source_of_truth": "ynab",
        f"{METADATA_PREFIX}sync_key": item["sync_key"],
        f"{METADATA_PREFIX}ownership_state": ownership_state,
        f"{METADATA_PREFIX}planned_spending_event_id": (record or {}).get("planned_spending_event_id", ""),
        f"{METADATA_PREFIX}ynab_scheduled_transaction_id": ynab_scheduled_transaction_id,
        f"{METADATA_PREFIX}ynab_transaction_id": ynab_transaction_id,
    }
    description_lines = [
        f"Title: {summary}",
        f"Amount: {format_currency(amount, signed=True)}",
        f"Direction: {'income' if amount >= 0 else 'expense'}",
        f"Payee: {payee or 'Unspecified'}",
        f"Category: {category}",
        f"Account: {account}",
        f"Date: {date_value}",
        f"Status: {scheduled_state}",
        f"Cleared: {status}",
        f"Scheduled: {'yes' if kind == 'scheduled' else 'no'}",
        f"Pending: {pending}",
        f"Memo: {memo}",
        f"Transfer: {transfer_display or 'No'}",
        f"Scheduled frequency: {scheduled_frequency or 'n/a'}",
        f"Transaction id: {ynab_transaction_id or 'n/a'}",
        f"Scheduled transaction id: {ynab_scheduled_transaction_id or 'n/a'}",
    ]
    description_lines.extend([f"{key}: {value}" for key, value in metadata.items()])

    start_date = datetime.strptime(date_value, "%Y-%m-%d").date()
    end_date = start_date + timedelta(days=1)

    return {
        "summary": summary,
        "description": "\n".join(description_lines).strip(),
        "start": {"date": start_date.isoformat()},
        "end": {"date": end_date.isoformat()},
        "extendedProperties": {
            "private": metadata,
        },
    }


def output_stats_bucket(calendar_name: str, calendar_id: str | None) -> dict:
    return {
        "calendar_name": calendar_name,
        "calendar_id": calendar_id,
        "items": 0,
        "created": 0,
        "updated": 0,
        "deleted": 0,
        "skipped": 0,
        "duplicates_prevented": 0,
    }


def target_stats_bucket(calendar_name: str, calendar_id: str | None) -> dict:
    return {
        "calendar_name": calendar_name,
        "calendar_id": calendar_id,
        "targets_found": 0,
        "created": 0,
        "updated": 0,
        "deleted": 0,
        "skipped": 0,
        "duplicates_prevented": 0,
        "scanned": 0,
    }


def flatten_categories(category_groups: list[dict]) -> list[dict]:
    categories = []
    for group in category_groups:
        if group.get("deleted"):
            continue
        for category in group.get("categories", []):
            next_category = dict(category)
            next_category.setdefault("category_group_name", group.get("name", ""))
            categories.append(next_category)
    return categories


def resolve_target_date(goal_target_date: str | None, goal_target_month: str | None) -> str:
    if goal_target_date:
        return goal_target_date
    if not goal_target_month:
        return ""

    normalized = goal_target_month.strip()
    if re.fullmatch(r"\d{4}-\d{2}", normalized):
        year, month = normalized.split("-", 1)
        last_day = monthrange(int(year), int(month))[1]
        return f"{year}-{month}-{last_day:02d}"
    return ""


def normalize_ynab_target_category(category: dict) -> dict | None:
    if category.get("hidden") or category.get("deleted"):
        return None

    category_id = (category.get("id") or "").strip()
    name = (category.get("name") or "").strip()
    if not category_id or not name:
        return None

    goal_target = category.get("goal_target")
    goal_target_date = (category.get("goal_target_date") or "").strip()
    goal_target_month = (category.get("goal_target_month") or "").strip()
    goal_type = (category.get("goal_type") or category.get("target_type") or "").strip()

    if goal_target in (None, "") and not goal_target_date and not goal_target_month and not goal_type:
        return None

    target_date = resolve_target_date(goal_target_date, goal_target_month)
    if not target_date:
        return None

    return {
        "id": category_id,
        "name": name,
        "goal_type": goal_type or "unspecified",
        "goal_target": ynab_amount_to_dollars(goal_target or 0),
        "goal_target_date": goal_target_date,
        "goal_target_month": goal_target_month,
        "goal_percentage_complete": float(category.get("goal_percentage_complete") or 0),
        "goal_under_funded": ynab_amount_to_dollars(category.get("goal_under_funded") or 0),
        "goal_snoozed_at": (category.get("goal_snoozed_at") or "").strip(),
        "target_date": target_date,
        "sync_key": f"target:{category_id}",
    }


def build_calendar_event_for_target(target: dict) -> dict:
    amount = target.get("goal_target", 0.0)
    percent_complete = target.get("goal_percentage_complete", 0.0)
    under_funded = target.get("goal_under_funded", 0.0)
    target_date = target.get("target_date", "")
    metadata = {
        f"{METADATA_PREFIX}source_provider": "ynab",
        f"{METADATA_PREFIX}source_of_truth": "ynab",
        f"{METADATA_PREFIX}sync_key": target["sync_key"],
        f"{METADATA_PREFIX}ynab_category_id": target["id"],
        f"{METADATA_PREFIX}ynab_goal_target_date": target.get("goal_target_date", ""),
        f"{METADATA_PREFIX}ynab_goal_target_month": target.get("goal_target_month", ""),
    }
    description_lines = [
        f"Category: {target['name']}",
        f"Target type: {target.get('goal_type', 'unspecified')}",
        f"Target amount: {format_currency(amount)}",
        f"Target date: {target.get('goal_target_date') or target.get('goal_target_month') or target_date or 'n/a'}",
        f"Percent complete: {percent_complete:.0f}%",
        f"Underfunded amount: {format_currency(under_funded)}",
        f"Snoozed: {'yes' if target.get('goal_snoozed_at') else 'no'}",
        f"Snoozed at: {target.get('goal_snoozed_at') or 'n/a'}",
        f"Category id: {target['id']}",
    ]
    description_lines.extend([f"{key}: {value}" for key, value in metadata.items()])

    start_date = datetime.strptime(target_date, "%Y-%m-%d").date()
    end_date = start_date + timedelta(days=1)

    return {
        "summary": f"{target['name']} target - {format_currency(amount)}",
        "description": "\n".join(description_lines).strip(),
        "start": {"date": start_date.isoformat()},
        "end": {"date": end_date.isoformat()},
        "extendedProperties": {
            "private": metadata,
        },
    }


def sync_ynab_to_output_calendar(
    gcal: GoogleCalendarClient,
    ynab: YNABClient,
    records: list[dict],
    ynab_transactions_calendar_id: str | None,
    ynab_scheduled_calendar_id: str | None,
    options: dict | None = None,
):
    options = build_output_sync_options(options)
    now = datetime.now(UTC)
    lookback_days = int(options.get("posted_transaction_lookback_days", DEFAULT_POSTED_LOOKBACK_DAYS))
    later = now + timedelta(days=DEFAULT_LOOKAHEAD_DAYS) if not FULL_HISTORY_ENABLED else None
    time_min = None if FULL_HISTORY_ENABLED else (now - timedelta(days=lookback_days)).isoformat().replace("+00:00", "Z")
    time_max = later.isoformat().replace("+00:00", "Z") if later else None
    per_calendar = {
        "transactions": output_stats_bucket("YNAB Transactions", ynab_transactions_calendar_id),
        "scheduled": output_stats_bucket("YNAB Scheduled", ynab_scheduled_calendar_id),
    }

    existing_events_by_calendar = {
        "transactions": {},
        "scheduled": {},
    }

    if ynab_transactions_calendar_id:
        existing_events = gcal.list_events(
            calendar_id=ynab_transactions_calendar_id,
            time_min=time_min,
            time_max=time_max,
            max_results=DEFAULT_OUTPUT_MAX_RESULTS,
        )
        for event in existing_events:
            metadata = parse_event_metadata(event)
            sync_key = metadata.get(f"{METADATA_PREFIX}sync_key")
            if sync_key:
                existing_events_by_calendar["transactions"][sync_key] = event

    if ynab_scheduled_calendar_id:
        existing_events = gcal.list_events(
            calendar_id=ynab_scheduled_calendar_id,
            time_min=time_min,
            time_max=time_max,
            max_results=DEFAULT_OUTPUT_MAX_RESULTS,
        )
        for event in existing_events:
            metadata = parse_event_metadata(event)
            sync_key = metadata.get(f"{METADATA_PREFIX}sync_key")
            if sync_key:
                existing_events_by_calendar["scheduled"][sync_key] = event

    scheduled_transactions = ynab.get_scheduled_transactions().get("data", {}).get("scheduled_transactions", []) if options.get("sync_scheduled_transactions", True) else []
    transactions = ynab.get_transactions(
        since_date=output_transactions_since_date(options),
    ).get("data", {}).get("transactions", []) if options.get("sync_posted_transactions", True) else []
    scanned = len(scheduled_transactions) + len(transactions)
    items = build_ynab_output_items(records, scheduled_transactions, transactions, options=options)
    active_sync_keys = set()
    stats = {
        "items": len(items),
        "created": 0,
        "updated": 0,
        "deleted": 0,
        "skipped": max(scanned - len(items), 0),
        "duplicates_prevented": 0,
        "scanned": scanned,
        "dry_run": bool(options.get("dry_run", False)),
        "transactions_calendar": per_calendar["transactions"],
        "scheduled_calendar": per_calendar["scheduled"],
    }

    log_event(
        "ynab_calendar_sync_started",
        scheduled_scanned=len(scheduled_transactions),
        posted_scanned=len(transactions),
        eligible_items=len(items),
        dry_run=stats["dry_run"],
        include_pending=bool(options.get("include_pending_if_supported", True)),
        posted_calendar_id=ynab_transactions_calendar_id,
        scheduled_calendar_id=ynab_scheduled_calendar_id,
    )

    active_sync_keys = {
        "transactions": set(),
        "scheduled": set(),
    }

    for item in items:
        txn = item["txn"]
        sync_key = item["sync_key"]
        calendar_kind = "scheduled" if item["kind"] == "scheduled" else "transactions"
        target_calendar_id = ynab_scheduled_calendar_id if calendar_kind == "scheduled" else ynab_transactions_calendar_id
        target_stats = per_calendar[calendar_kind]
        target_stats["items"] += 1
        active_sync_keys[calendar_kind].add(sync_key)

        if not target_calendar_id:
            stats["skipped"] += 1
            target_stats["skipped"] += 1
            log_event("calendar_not_found", sync_key=sync_key, calendar_kind=calendar_kind, reason="missing_target_calendar")
            continue

        record = None
        if item["kind"] == "scheduled":
            record = find_record(records, ynab_scheduled_transaction_id=txn.get("id", ""))
        else:
            record = find_record(records, ynab_transaction_id=txn.get("id", ""))
            if not record and txn.get("scheduled_transaction_id"):
                record = find_record(records, ynab_scheduled_transaction_id=txn.get("scheduled_transaction_id", ""))
                if record:
                    record["ynab_transaction_id"] = txn.get("id", "")
                    record["ownership_state"] = "ynab_authoritative"
                    record["sync_state"] = "finalized"
                    record["ynab_final_fingerprint"] = transaction_fingerprint(txn)

        if not record:
            record = upsert_record(records, {
                "sync_key": sync_key,
                "ownership_state": "ynab_authoritative",
                "sync_state": "calendar_synced",
                "ynab_scheduled_transaction_id": txn.get("id", "") if item["kind"] == "scheduled" else txn.get("scheduled_transaction_id", ""),
                "ynab_transaction_id": txn.get("id", "") if item["kind"] == "transaction" else "",
            })

        body = build_calendar_event_for_ynab_item(item, record)
        calendar_fingerprint = hash_payload(body)
        existing_event = existing_events_by_calendar[calendar_kind].get(sync_key)
        stored_event_id = record.get("ynab_calendar_event_id", "") if record.get("sync_key") == sync_key else ""
        stored_fingerprint = record.get("ynab_calendar_fingerprint", "") if record.get("sync_key") == sync_key else ""
        event_id = stored_event_id or (existing_event or {}).get("id", "")

        if event_id and stored_fingerprint == calendar_fingerprint:
            record["ynab_calendar_event_id"] = event_id
            record["sync_key"] = sync_key
            record["last_synced_at"] = now_z()
            stats["duplicates_prevented"] += 1
            target_stats["duplicates_prevented"] += 1
            log_event("duplicate_prevented", sync_key=sync_key, ynab_calendar_event_id=event_id, action="calendar_event_unchanged")
            continue

        if event_id:
            if stats["dry_run"]:
                record["ynab_calendar_event_id"] = event_id
                log_event("ynab_calendar_event_created_or_updated", action="dry_run_update", sync_key=sync_key, ynab_calendar_event_id=event_id, calendar_kind=calendar_kind)
            else:
                current = gcal.get_event(event_id, calendar_id=target_calendar_id)
                current.update(body)
                updated = gcal.update_event(event_id, current, calendar_id=target_calendar_id)
                record["ynab_calendar_event_id"] = updated.get("id", event_id)
            stats["updated"] += 1
            target_stats["updated"] += 1
            if not stats["dry_run"]:
                log_event("ynab_calendar_event_created_or_updated", action="updated", sync_key=sync_key, ynab_calendar_event_id=record["ynab_calendar_event_id"], calendar_kind=calendar_kind, calendar_id=target_calendar_id)
        else:
            if stats["dry_run"]:
                log_event("ynab_calendar_event_created_or_updated", action="dry_run_create", sync_key=sync_key, calendar_kind=calendar_kind, calendar_id=target_calendar_id)
                record["ynab_calendar_event_id"] = record.get("ynab_calendar_event_id", "")
            else:
                created = gcal.create_event(body, calendar_id=target_calendar_id)
                record["ynab_calendar_event_id"] = created.get("id", "")
            stats["created"] += 1
            target_stats["created"] += 1
            if not stats["dry_run"]:
                log_event("ynab_calendar_event_created_or_updated", action="created", sync_key=sync_key, ynab_calendar_event_id=record["ynab_calendar_event_id"], calendar_kind=calendar_kind, calendar_id=target_calendar_id)

        record["sync_key"] = sync_key
        record["ynab_calendar_fingerprint"] = calendar_fingerprint
        record["last_synced_at"] = now_z()
        if item["kind"] == "transaction":
            record["ownership_state"] = "ynab_authoritative"
            record["sync_state"] = "finalized"
            record["ynab_final_fingerprint"] = transaction_fingerprint(txn)
        else:
            record["sync_state"] = "calendar_synced"

    for calendar_kind, existing_event_by_sync_key in existing_events_by_calendar.items():
        target_calendar_id = ynab_scheduled_calendar_id if calendar_kind == "scheduled" else ynab_transactions_calendar_id
        target_stats = per_calendar[calendar_kind]
        for sync_key, event in existing_event_by_sync_key.items():
            if sync_key in active_sync_keys[calendar_kind]:
                continue
            try:
                if not stats["dry_run"]:
                    gcal.delete_event(event.get("id"), calendar_id=target_calendar_id)
                stats["deleted"] += 1
                target_stats["deleted"] += 1
                log_event(
                    "ynab_calendar_event_deleted",
                    sync_key=sync_key,
                    ynab_calendar_event_id=event.get("id"),
                    calendar_kind=calendar_kind,
                    action="dry_run_delete" if stats["dry_run"] else "deleted",
                )
            except Exception as exc:
                log_event("calendar_parse_warning", sync_key=sync_key, reason=f"failed_to_delete_stale_output_event:{exc}", calendar_kind=calendar_kind)

            record = find_record(records, sync_key=sync_key)
            if record:
                record["ynab_calendar_event_id"] = ""
                record["ynab_calendar_fingerprint"] = ""
                record["last_synced_at"] = now_z()

    log_event("ynab_calendar_sync_finished", **stats)
    return stats


def sync_ynab_targets_to_calendar(
    gcal: GoogleCalendarClient,
    ynab: YNABClient,
    ynab_targets_calendar_id: str | None,
    options: dict | None = None,
):
    options = build_output_sync_options(options)
    stats = target_stats_bucket("YNAB Targets", ynab_targets_calendar_id)
    stats["dry_run"] = bool(options.get("dry_run", False))

    if not options.get("sync_category_targets", True):
        return stats
    if not ynab_targets_calendar_id:
        return stats

    category_groups = ynab.get_categories().get("data", {}).get("category_groups", [])
    categories = flatten_categories(category_groups)
    stats["scanned"] = len(categories)
    targets = [target for category in categories if (target := normalize_ynab_target_category(category))]
    stats["targets_found"] = len(targets)

    existing_events = gcal.list_events(
        calendar_id=ynab_targets_calendar_id,
        max_results=DEFAULT_OUTPUT_MAX_RESULTS,
    )
    existing_event_by_sync_key = {}
    for event in existing_events:
        metadata = parse_event_metadata(event)
        sync_key = metadata.get(f"{METADATA_PREFIX}sync_key")
        if sync_key:
            existing_event_by_sync_key[sync_key] = event

    active_sync_keys = set()

    log_event(
        "ynab_target_calendar_sync_started",
        scanned=stats["scanned"],
        targets_found=stats["targets_found"],
        calendar_id=ynab_targets_calendar_id,
        dry_run=stats["dry_run"],
    )

    for target in targets:
        sync_key = target["sync_key"]
        active_sync_keys.add(sync_key)
        body = build_calendar_event_for_target(target)
        fingerprint = hash_payload(body)
        existing_event = existing_event_by_sync_key.get(sync_key)
        if existing_event and hash_payload({
            "summary": existing_event.get("summary", ""),
            "description": existing_event.get("description", ""),
            "start": existing_event.get("start", {}),
            "end": existing_event.get("end", {}),
            "extendedProperties": existing_event.get("extendedProperties", {}),
        }) == fingerprint:
            stats["duplicates_prevented"] += 1
            log_event("duplicate_prevented", sync_key=sync_key, calendar_kind="targets", action="calendar_event_unchanged", ynab_calendar_event_id=existing_event.get("id"))
            continue

        if existing_event:
            if not stats["dry_run"]:
                current = gcal.get_event(existing_event["id"], calendar_id=ynab_targets_calendar_id)
                current.update(body)
                gcal.update_event(existing_event["id"], current, calendar_id=ynab_targets_calendar_id)
            stats["updated"] += 1
            log_event(
                "ynab_calendar_event_created_or_updated",
                action="dry_run_update" if stats["dry_run"] else "updated",
                sync_key=sync_key,
                calendar_kind="targets",
                ynab_calendar_event_id=existing_event.get("id", ""),
                calendar_id=ynab_targets_calendar_id,
            )
        else:
            created_id = ""
            if not stats["dry_run"]:
                created = gcal.create_event(body, calendar_id=ynab_targets_calendar_id)
                created_id = created.get("id", "")
            stats["created"] += 1
            log_event(
                "ynab_calendar_event_created_or_updated",
                action="dry_run_create" if stats["dry_run"] else "created",
                sync_key=sync_key,
                calendar_kind="targets",
                ynab_calendar_event_id=created_id,
                calendar_id=ynab_targets_calendar_id,
            )

    for sync_key, event in existing_event_by_sync_key.items():
        if not sync_key.startswith("target:") or sync_key in active_sync_keys:
            continue
        if not stats["dry_run"]:
            gcal.delete_event(event.get("id"), calendar_id=ynab_targets_calendar_id)
        stats["deleted"] += 1
        log_event(
            "ynab_calendar_event_deleted",
            sync_key=sync_key,
            calendar_kind="targets",
            ynab_calendar_event_id=event.get("id"),
            action="dry_run_delete" if stats["dry_run"] else "deleted",
        )

    stats["skipped"] = max(stats["scanned"] - stats["targets_found"], 0)
    log_event("ynab_target_calendar_sync_finished", **stats)
    return stats


def sync_money_calendars(options: dict | None = None):
    options = build_output_sync_options(options)
    planned_only = bool(options.get("planned_only"))
    skip_output_sync = bool(options.get("skip_output_sync")) or planned_only
    skip_target_sync = bool(options.get("skip_target_sync")) or planned_only
    options["planned_only"] = planned_only
    options["skip_output_sync"] = skip_output_sync
    options["skip_target_sync"] = skip_target_sync
    started_at = now_z()
    store = load_sync_store()
    try:
        gcal = GoogleCalendarClient()
        ynab = YNABClient.from_env()
        records = store_records(store)
        calendars = ensure_calendars(gcal)
        planned_enabled = bool(calendars["planned_spending_calendar_id"]) and not bool(options.get("dry_run"))
        transactions_enabled = bool(calendars["ynab_transactions_calendar_id"]) and not skip_output_sync
        scheduled_enabled = bool(calendars["ynab_scheduled_calendar_id"]) and not skip_output_sync
        targets_enabled = bool(calendars["ynab_targets_calendar_id"]) and not skip_target_sync and bool(options.get("sync_category_targets", True))
        planned_sync_ran = False

        print("MODE planned_only:", options.get("planned_only"))
        print("MODE skip_output_sync:", options.get("skip_output_sync"))
        print("MODE skip_target_sync:", options.get("skip_target_sync"))
        print("CALENDAR AUDIT")
        print(
            f"* Planned Spending: Google Calendar -> YNAB | "
            f"enabled={planned_enabled} | "
            f"calendar_id={calendars['planned_spending_calendar_id']}"
        )
        print(
            f"* YNAB Transactions: YNAB -> Google Calendar | "
            f"enabled={transactions_enabled} | "
            f"calendar_id={calendars['ynab_transactions_calendar_id']}"
        )
        print(
            f"* YNAB Scheduled: YNAB -> Google Calendar | "
            f"enabled={scheduled_enabled} | "
            f"calendar_id={calendars['ynab_scheduled_calendar_id']}"
        )
        print(
            f"* YNAB Targets: YNAB -> Google Calendar | "
            f"enabled={targets_enabled} | "
            f"calendar_id={calendars['ynab_targets_calendar_id']}"
        )

        if not options.get("dry_run"):
            planned_sync_ran = True
            sync_planned_spending_to_ynab(
                gcal=gcal,
                ynab=ynab,
                records=records,
                planned_calendar_id=calendars["planned_spending_calendar_id"],
            )
        if skip_output_sync:
            output_stats = {
                "items": 0,
                "created": 0,
                "updated": 0,
                "deleted": 0,
                "skipped": 0,
                "duplicates_prevented": 0,
                "scanned": 0,
                "dry_run": bool(options.get("dry_run", False)),
                "transactions_calendar": output_stats_bucket("YNAB Transactions", calendars["ynab_transactions_calendar_id"]),
                "scheduled_calendar": output_stats_bucket("YNAB Scheduled", calendars["ynab_scheduled_calendar_id"]),
            }
        else:
            output_stats = sync_ynab_to_output_calendar(
                gcal=gcal,
                ynab=ynab,
                records=records,
                ynab_transactions_calendar_id=calendars["ynab_transactions_calendar_id"],
                ynab_scheduled_calendar_id=calendars["ynab_scheduled_calendar_id"],
                options=options,
            )
        if skip_target_sync:
            target_stats = target_stats_bucket("YNAB Targets", calendars["ynab_targets_calendar_id"])
            target_stats["dry_run"] = bool(options.get("dry_run", False))
        else:
            target_stats = sync_ynab_targets_to_calendar(
                gcal=gcal,
                ynab=ynab,
                ynab_targets_calendar_id=calendars["ynab_targets_calendar_id"],
                options=options,
            )

        for record in records:
            record["last_synced_at"] = record.get("last_synced_at") or now_z()

        if not options.get("dry_run"):
            append_sync_job(
                store,
                job_type="full_money_sync",
                status="success",
                item_count=output_stats["items"] + target_stats["targets_found"],
                notes=f"YNAB calendars refreshed {output_stats['items']} transactions and {target_stats['targets_found']} targets.",
                started_at=started_at,
            )
            save_sync_store(store)
        print("PLANNED SPENDING SYNC RAN:", planned_sync_ran)
        return {
            **output_stats,
            "targets_calendar": target_stats,
        }
    except Exception as exc:
        if not options.get("dry_run"):
            append_sync_job(
                store,
                job_type="full_money_sync",
                status="error",
                item_count=0,
                errors=[str(exc)],
                notes="Full money calendar sync failed.",
                started_at=started_at,
            )
            save_sync_store(store)
        raise


def sync_planned_spending_only():
    started_at = now_z()
    store = load_sync_store()
    try:
        gcal = GoogleCalendarClient()
        ynab = YNABClient.from_env()
        records = store_records(store)
        calendars = ensure_calendars(gcal)
        sync_planned_spending_to_ynab(
            gcal=gcal,
            ynab=ynab,
            records=records,
            planned_calendar_id=calendars["planned_spending_calendar_id"],
        )
        append_sync_job(
            store,
            job_type="planned_spending_sync",
            status="success",
            item_count=len(records),
            notes="Planned Spending placeholders were reviewed against YNAB.",
            started_at=started_at,
        )
        save_sync_store(store)
    except Exception as exc:
        append_sync_job(
            store,
            job_type="planned_spending_sync",
            status="error",
            item_count=0,
            errors=[str(exc)],
            notes="Planned Spending sync failed.",
            started_at=started_at,
        )
        save_sync_store(store)
        raise


def sync_ynab_output_only(options: dict | None = None):
    options = build_output_sync_options(options)
    started_at = now_z()
    store = load_sync_store()
    try:
        gcal = GoogleCalendarClient()
        ynab = YNABClient.from_env()
        records = store_records(store)
        calendars = ensure_calendars(gcal)
        output_stats = sync_ynab_to_output_calendar(
            gcal=gcal,
            ynab=ynab,
            records=records,
            ynab_transactions_calendar_id=calendars["ynab_transactions_calendar_id"],
            ynab_scheduled_calendar_id=calendars["ynab_scheduled_calendar_id"],
            options=options,
        )
        target_stats = sync_ynab_targets_to_calendar(
            gcal=gcal,
            ynab=ynab,
            ynab_targets_calendar_id=calendars["ynab_targets_calendar_id"],
            options=options,
        )
        if not options.get("dry_run"):
            append_sync_job(
                store,
                job_type="ynab_output_sync",
                status="success",
                item_count=output_stats["items"] + target_stats["targets_found"],
                notes=f"YNAB output calendars refreshed {output_stats['items']} posted or scheduled transactions plus {target_stats['targets_found']} targets.",
                started_at=started_at,
            )
            save_sync_store(store)
        return {
            **output_stats,
            "targets_calendar": target_stats,
        }
    except Exception as exc:
        if not options.get("dry_run"):
            append_sync_job(
                store,
                job_type="ynab_output_sync",
                status="error",
                item_count=0,
                errors=[str(exc)],
                notes="YNAB output calendar sync failed.",
                started_at=started_at,
            )
            save_sync_store(store)
        raise
