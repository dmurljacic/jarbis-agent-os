import os
import re
import requests
from datetime import date, timedelta

YNAB_API = "https://api.ynab.com/v1"


class YnabClient:
    def __init__(self, token: str):
        if not token:
            raise ValueError("Missing YNAB_TOKEN")
        self.session = requests.Session()
        self.session.headers.update({"Authorization": f"Bearer {token}"})

    def _get(self, path: str, params: dict | None = None) -> dict:
        r = self.session.get(f"{YNAB_API}{path}", params=params, timeout=60)
        r.raise_for_status()
        return r.json()["data"]

    def budgets(self) -> list[dict]:
        return self._get("/budgets")["budgets"]

    def categories(self, budget_id: str) -> list[dict]:
        return self._get(f"/budgets/{budget_id}/categories")["category_groups"]

    def transactions(self, budget_id: str, since_date: str | None = None) -> list[dict]:
        params = {"since_date": since_date} if since_date else None
        return self._get(f"/budgets/{budget_id}/transactions", params=params)["transactions"]


def _money(milliunits: int) -> str:
    sign = "-" if milliunits < 0 else ""
    v = abs(milliunits) / 1000.0
    return f"{sign}${v:,.2f}"


def _pick_budget_id(client: YnabClient) -> str:
    env_id = os.getenv("YNAB_BUDGET_ID", "").strip()
    if env_id:
        return env_id
    budgets = client.budgets()
    if not budgets:
        raise RuntimeError("No YNAB budgets found.")
    return budgets[0]["id"]


def _clean_name(s: str) -> str:
    # removes trailing punctuation like ?, !, ., commas, etc
    return s.strip().strip("?!.,:;").strip()


def _find_category(groups: list[dict], category_name: str) -> dict | None:
    needle = _clean_name(category_name).lower()
    best = None
    for g in groups:
        for c in g.get("categories", []):
            name = (c.get("name") or "")
            if name.lower() == needle:
                return c
            if needle and needle in name.lower():
                best = best or c
    return best


def list_budgets() -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budgets = client.budgets()
    lines = ["YNAB Budgets:"]
    for b in budgets:
        lines.append(f"- {b['name']}  (id: {b['id']})")
    lines.append("\nTip: set YNAB_BUDGET_ID in .env to pin one budget.")
    return "\n".join(lines)


def category_balance(category_name: str) -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    groups = client.categories(budget_id)

    needle = _clean_name(category_name).lower()
    matches = []
    for g in groups:
        for c in g.get("categories", []):
            if needle in c["name"].lower():
                matches.append((g["name"], c["name"], c["balance"], c["budgeted"], c["activity"]))

    if not matches:
        return f"No category match found for '{category_name}'. Try a different name."

    out = [f"Category matches for '{category_name}':"]
    for group, name, bal, bud, act in matches[:10]:
        out.append(f"- [{group}] {name}: balance {_money(bal)} | budgeted {_money(bud)} | activity {_money(act)}")
    return "\n".join(out)


def category_status(category_name: str) -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    groups = client.categories(budget_id)
    cat = _find_category(groups, category_name)

    if not cat:
        return f"No category match found for '{category_name}'."

    bal = cat.get("balance", 0)
    bud = cat.get("budgeted", 0)
    act = cat.get("activity", 0)

    return "\n".join(
        [
            f"Category status: {cat.get('name')}",
            f"- Budgeted:  {_money(bud)}",
            f"- Activity:  {_money(act)}",
            f"- Available: {_money(bal)}",
        ]
    )


def summary(days: int = 30) -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    since = (date.today() - timedelta(days=days)).isoformat()
    txns = client.transactions(budget_id, since_date=since)

    inflow = 0
    outflow = 0
    by_payee = {}

    for t in txns:
        amt = t["amount"]
        payee = (t.get("payee_name") or "Unknown").strip()
        if amt > 0:
            inflow += amt
        else:
            outflow += (-amt)
            by_payee[payee] = by_payee.get(payee, 0) + (-amt)

    top = sorted(by_payee.items(), key=lambda x: x[1], reverse=True)[:8]

    lines = [
        f"YNAB Summary (last {days} days, since {since})",
        f"- Inflow:  {_money(inflow)}",
        f"- Outflow: {_money(-outflow)}",
        "",
        "Top spending payees:",
    ]
    for payee, amt in top:
        lines.append(f"- {payee}: {_money(-amt)}")
    return "\n".join(lines)


def dashboard(days: int = 30) -> str:
    """
    Dashboard defaults to last 30 days (NOT month-to-date).
    """
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)

    since = (date.today() - timedelta(days=days)).isoformat()
    txns = client.transactions(budget_id, since_date=since)

    inflow = 0
    outflow = 0
    by_category = {}

    for t in txns:
        amt = t["amount"]
        cat = (t.get("category_name") or "Uncategorized").strip()
        if amt > 0:
            inflow += amt
        else:
            outflow += (-amt)
            by_category[cat] = by_category.get(cat, 0) + (-amt)

    top = sorted(by_category.items(), key=lambda x: x[1], reverse=True)[:8]
    net = inflow - outflow

    lines = [
        f"Finance Dashboard (last {days} days, since {since})",
        f"- Inflow:   {_money(inflow)}",
        f"- Outflow:  {_money(-outflow)}",
        f"- Net:      {_money(net)}",
        "",
        "Top spending categories:",
    ]
    for cat, amt in top:
        lines.append(f"- {cat}: {_money(-amt)}")
    return "\n".join(lines)


def recent_transactions(days: int = 14, limit: int = 20) -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    since = (date.today() - timedelta(days=days)).isoformat()
    txns = client.transactions(budget_id, since_date=since)

    txns_sorted = sorted(txns, key=lambda t: t.get("date", ""), reverse=True)[:limit]

    lines = [f"Recent transactions (last {days} days, up to {limit}):"]
    for t in txns_sorted:
        amt = _money(t["amount"])
        lines.append(f"- {t['date']} | {amt} | {t.get('payee_name') or 'Unknown'} | {t.get('memo') or ''}".rstrip())
    return "\n".join(lines)


def payee_spend(payee_contains: str = "costco", days: int = 90) -> str:
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)

    since = (date.today() - timedelta(days=days)).isoformat()
    txns = client.transactions(budget_id, since_date=since)

    needle = _clean_name(payee_contains).lower()
    total = 0
    matches = []

    for t in txns:
        payee = (t.get("payee_name") or "").strip()
        amt = t["amount"]
        if amt < 0 and needle in payee.lower():
            total += (-amt)
            matches.append(t)

    matches = sorted(matches, key=lambda t: t.get("date", ""), reverse=True)[:10]

    lines = [
        f"Spend at payees matching '{payee_contains}' (last {days} days, since {since})",
        f"- Total: {_money(-total)}",
        "",
        "Most recent matches:",
    ]
    if not matches:
        lines.append("- (none)")
    else:
        for t in matches:
            lines.append(f"- {t['date']} | {_money(t['amount'])} | {t.get('payee_name') or 'Unknown'}")
    return "\n".join(lines)


def afford(amount_dollars: float, category_name: str) -> str:
    category_name = _clean_name(category_name)

    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    groups = client.categories(budget_id)
    cat = _find_category(groups, category_name)

    if not cat:
        return f"I couldn't find a category matching '{category_name}'. Try /finance category <name> to search."

    available = cat.get("balance", 0)  # milliunits
    needed = int(round(amount_dollars * 1000))

    ok = available >= needed
    remaining = available - needed

    lines = [
        f"Affordability check: {_money(needed)} from '{cat.get('name')}'",
        f"- Available: {_money(available)}",
        f"- After purchase: {_money(remaining)}",
        f"- Result: {'✅ YES' if ok else '❌ NO'}",
    ]
    if not ok:
        lines.append("Tip: move money into this category or choose a different category.")
    return "\n".join(lines)


def parse_money(text: str) -> float | None:
    m = re.search(r"\$?\s*([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)(?:\.(\d{1,2}))?", text)
    if not m:
        return None
    whole = m.group(1).replace(",", "")
    cents = m.group(2) or "0"
    return float(f"{whole}.{cents}")
