import os
from datetime import date, timedelta
from dateutil.relativedelta import relativedelta

from agents.finance_ynab import YnabClient, _pick_budget_id, _money


def _since_days(days: int) -> str:
    return (date.today() - timedelta(days=days)).isoformat()


def cashflow(days: int = 30) -> dict:
    """
    Returns inflow/outflow/net for last N days based on transactions.
    """
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    since = _since_days(days)
    txns = client.transactions(budget_id, since_date=since)

    inflow = 0
    outflow = 0
    for t in txns:
        amt = t["amount"]
        if amt > 0:
            inflow += amt
        elif amt < 0:
            outflow += (-amt)

    return {"days": days, "since": since, "inflow": inflow, "outflow": outflow, "net": inflow - outflow}


def savings_rate(days: int = 30) -> str:
    cf = cashflow(days=days)
    inflow = cf["inflow"]
    outflow = cf["outflow"]
    net = cf["net"]

    if inflow <= 0:
        return f"Savings rate (last {days} days): can't compute (no inflow)."

    rate = net / inflow
    return "\n".join(
        [
            f"Savings rate (last {days} days, since {cf['since']})",
            f"- Inflow:  {_money(inflow)}",
            f"- Outflow: {_money(-outflow)}",
            f"- Net:     {_money(net)}",
            f"- Savings rate: {rate*100:.1f}%",
        ]
    )


def fire_projection(
    target_dollars: float = 7_000_000,
    current_dollars: float = 0.0,
    annual_return: float = 0.07,
    annual_contrib_dollars: float = 0.0,
) -> str:
    """
    Simple FIRE projection using annual compounding.
    You can wire real 'current_dollars' and 'annual_contrib_dollars' later.
    """
    if target_dollars <= 0:
        return "Target must be > 0."
    if annual_return < -0.5:
        return "Annual return seems too low."

    years = 0
    value = current_dollars
    r = annual_return

    # cap iterations to avoid infinite loops
    while value < target_dollars and years < 200:
        value = value * (1 + r) + annual_contrib_dollars
        years += 1

    if value < target_dollars:
        return "Projection didn't reach target within 200 years. Check inputs."

    end_year = date.today().year + years
    return "\n".join(
        [
            "FIRE projection (simple annual compounding)",
            f"- Target: ${target_dollars:,.0f}",
            f"- Current: ${current_dollars:,.0f}",
            f"- Annual contribution: ${annual_contrib_dollars:,.0f}",
            f"- Assumed annual return: {r*100:.1f}%",
            f"- Estimated time: {years} years (≈ {end_year})",
        ]
    )


def _get_category_map() -> dict[str, dict]:
    """
    Build a lookup of category name -> category dict (from YNAB categories).
    """
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    groups = client.categories(budget_id)

    m = {}
    for g in groups:
        for c in g.get("categories", []):
            name = c.get("name") or ""
            m[name.lower()] = c
    return m


def alerts(
    restaurant_threshold_pct: float = 0.80,
    costco_month_threshold_dollars: float = 500.0,
    mortgage_day_of_month: int = 10,
) -> str:
    """
    Lightweight alerts:
    - Restaurants & Takeout available vs budgeted threshold
    - Costco spend this month threshold
    - Mortgage funded by day X
    """
    lines = ["Alerts:"]
    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)

    # categories (current month envelope values)
    cat_map = _get_category_map()

    # 1) Restaurants threshold
    rest = None
    for k in cat_map.keys():
        if "restaurants" in k:
            rest = cat_map[k]
            break

    if rest:
        bud = rest.get("budgeted", 0)
        act = rest.get("activity", 0)  # usually negative for spending
        spent = -act if act < 0 else 0
        if bud > 0:
            pct = spent / bud
            if pct >= restaurant_threshold_pct:
                lines.append(f"- ⚠️ Restaurants: {_money(-spent)} spent of {_money(bud)} ({pct*100:.0f}%)")
            else:
                lines.append(f"- ✅ Restaurants: {_money(-spent)} of {_money(bud)} ({pct*100:.0f}%)")
        else:
            lines.append(f"- ℹ️ Restaurants: budgeted {_money(bud)}; activity {_money(act)}; available {_money(rest.get('balance',0))}")
    else:
        lines.append("- ℹ️ Restaurants category not found.")

    # 2) Costco spend this month
    since = date.today().replace(day=1).isoformat()
    txns = client.transactions(budget_id, since_date=since)
    costco_total = 0
    for t in txns:
        payee = (t.get("payee_name") or "").lower()
        amt = t["amount"]
        if amt < 0 and "costco" in payee:
            costco_total += (-amt)

    costco_dollars = costco_total / 1000.0
    if costco_dollars >= costco_month_threshold_dollars:
        lines.append(f"- ⚠️ Costco MTD: {_money(-costco_total)} (threshold ${costco_month_threshold_dollars:,.0f})")
    else:
        lines.append(f"- ✅ Costco MTD: {_money(-costco_total)} (threshold ${costco_month_threshold_dollars:,.0f})")

    # 3) Mortgage funded by day X
    today = date.today()
    mort = None
    for k in cat_map.keys():
        if "mortgage" in k:
            mort = cat_map[k]
            break

    if mort:
        avail = mort.get("balance", 0)
        if today.day >= mortgage_day_of_month and avail <= 0:
            lines.append(f"- ⚠️ Mortgage not funded by day {mortgage_day_of_month}. Available {_money(avail)}")
        else:
            lines.append(f"- ✅ Mortgage available {_money(avail)} (day {today.day})")
    else:
        lines.append("- ℹ️ Mortgage category not found.")

    return "\n".join(lines)


def weekly_briefing() -> str:
    """
    Weekly briefing (actually: last 7 + last 30 + alerts + top payees last 7).
    """
    cf7 = cashflow(7)
    cf30 = cashflow(30)

    client = YnabClient(os.getenv("YNAB_TOKEN", "").strip())
    budget_id = _pick_budget_id(client)
    txns7 = client.transactions(budget_id, since_date=_since_days(7))

    by_payee = {}
    for t in txns7:
        amt = t["amount"]
        if amt < 0:
            payee = (t.get("payee_name") or "Unknown").strip()
            by_payee[payee] = by_payee.get(payee, 0) + (-amt)

    top = sorted(by_payee.items(), key=lambda x: x[1], reverse=True)[:8]

    lines = []
    lines.append(f"Weekly finance briefing (today {date.today().isoformat()})")
    lines.append("")
    lines.append(f"Last 7 days (since {cf7['since']}): inflow {_money(cf7['inflow'])}, outflow {_money(-cf7['outflow'])}, net {_money(cf7['net'])}")
    lines.append(f"Last 30 days (since {cf30['since']}): inflow {_money(cf30['inflow'])}, outflow {_money(-cf30['outflow'])}, net {_money(cf30['net'])}")
    lines.append("")
    lines.append(alerts())
    lines.append("")
    lines.append("Top spending payees (last 7 days):")
    if not top:
        lines.append("- (none)")
    else:
        for payee, amt in top:
            lines.append(f"- {payee}: {_money(-amt)}")

    return "\n".join(lines)
