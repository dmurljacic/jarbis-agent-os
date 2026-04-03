import json
import os
import re
from datetime import datetime

import requests
from dotenv import load_dotenv

from agents.finance_ynab import (
    list_budgets,
    summary as finance_summary,
    category_balance,
    recent_transactions,
    dashboard as finance_dashboard,
    payee_spend,
    afford,
    category_status,
    parse_money,
)

from agents.finance_plus import savings_rate, fire_projection, alerts, weekly_briefing
from agents.cooking import (
    list_recipes,
    add_recipe,
    suggest as suggest_recipes,
    grocery_add,
    grocery_list as show_grocery_list,
    grocery_clear,
    costco_optimize,
)
from agents.meal_planner import plan_5_dinners, grocery_add_from_plan
from agents.voice import speak, is_macos

load_dotenv()

def normalize_ollama_base_url(value):
    trimmed = value.rstrip("/")
    if trimmed.endswith("/api/generate"):
        return trimmed[: -len("/api/generate")]
    if trimmed.endswith("/api/chat"):
        return trimmed[: -len("/api/chat")]
    return trimmed


MODEL = os.getenv("JARBIS_MODEL") or os.getenv("OLLAMA_MODEL", "llama3.2")
OLLAMA_BASE_URL = normalize_ollama_base_url(os.getenv("OLLAMA_URL", "http://127.0.0.1:11434"))
MEMORY_PATH = os.getenv("JARBIS_MEMORY", "data/memory.json")


def load_memory():
    if os.path.exists(MEMORY_PATH):
        with open(MEMORY_PATH, "r") as f:
            return json.load(f)
    return {"facts": [], "notes": [], "settings": {"voice": False}}


def save_memory(memory):
    os.makedirs(os.path.dirname(MEMORY_PATH), exist_ok=True)
    with open(MEMORY_PATH, "w") as f:
        json.dump(memory, f, indent=2)


def chat_ollama(prompt, context=""):
    messages = []
    if context.strip():
        messages.append({"role": "system", "content": context})
    messages.append({"role": "user", "content": prompt})

    r = requests.post(
        f"{OLLAMA_BASE_URL}/api/chat",
        json={"model": MODEL, "messages": messages, "stream": False},
        timeout=300,
    )
    r.raise_for_status()
    data = r.json()
    return data["message"]["content"]


# ---------------- Finance (slash commands) ----------------


def handle_finance_command(user):
    """
    Commands:
      /finance budgets
      /finance summary [days]
      /finance dashboard [days]      (defaults to 30)
      /finance category <name>
      /finance status <name>
      /finance txns [days]
      /finance costco [days]
      /finance payee <contains> [days]
      /finance afford <amount> <category>
      /finance savings [days]
      /finance alerts
      /finance weekly
      /finance fire <target> <current> <annual_contrib> <return>
        Example: /finance fire 7000000 500000 60000 0.07
    """
    parts = user.split()

    if len(parts) == 1:
        return (
            "Try:\n"
            "- /finance budgets\n"
            "- /finance summary [days]\n"
            "- /finance dashboard [days]\n"
            "- /finance category <name>\n"
            "- /finance status <name>\n"
            "- /finance txns [days]\n"
            "- /finance costco [days]\n"
            "- /finance payee <contains> [days]\n"
            "- /finance afford <amount> <category>\n"
            "- /finance savings [days]\n"
            "- /finance alerts\n"
            "- /finance weekly\n"
            "- /finance fire <target> <current> <annual_contrib> <return>\n"
            "  Example: /finance fire 7000000 500000 60000 0.07"
        )

    cmd = parts[1].lower()

    if cmd == "budgets":
        return list_budgets()

    if cmd == "summary":
        days = int(parts[2]) if len(parts) > 2 else 30
        return finance_summary(days=days)

    if cmd == "dashboard":
        days = int(parts[2]) if len(parts) > 2 else 30
        return finance_dashboard(days=days)

    if cmd == "category":
        name = " ".join(parts[2:]).strip()
        if not name:
            return "Usage: /finance category <name>"
        return category_balance(name)

    if cmd == "status":
        name = " ".join(parts[2:]).strip()
        if not name:
            return "Usage: /finance status <category name>"
        return category_status(name)

    if cmd in ("txns", "transactions"):
        days = int(parts[2]) if len(parts) > 2 else 14
        return recent_transactions(days=days)

    if cmd == "costco":
        days = int(parts[2]) if len(parts) > 2 else 90
        return payee_spend("costco", days=days)

    if cmd == "payee":
        if len(parts) < 3:
            return "Usage: /finance payee <contains> [days]"
        needle = parts[2]
        days = int(parts[3]) if len(parts) > 3 else 90
        return payee_spend(needle, days=days)

    if cmd == "afford":
        if len(parts) < 4:
            return "Usage: /finance afford <amount> <category name>"
        amount = parse_money(parts[2])
        category = " ".join(parts[3:]).strip()
        if amount is None:
            return "Couldn't parse amount. Example: /finance afford 1200 Furniture"
        return afford(amount, category)

    if cmd == "savings":
        days = int(parts[2]) if len(parts) > 2 else 30
        return savings_rate(days=days)

    if cmd == "alerts":
        return alerts()

    if cmd == "weekly":
        return weekly_briefing()

    if cmd == "fire":
        if len(parts) < 6:
            return (
                "Usage: /finance fire <target> <current> <annual_contrib> <return>\n"
                "Example: /finance fire 7000000 500000 60000 0.07"
            )
        target = float(parts[2])
        current = float(parts[3])
        contrib = float(parts[4])
        r = float(parts[5])
        return fire_projection(
            target_dollars=target,
            current_dollars=current,
            annual_contrib_dollars=contrib,
            annual_return=r,
        )

    return "Unknown finance command. Type /finance for help."


def maybe_handle_finance_nl(user):
    """
    Natural language routing for common finance intents.
    """
    u = user.lower().strip()

    # Costco spend
    if "costco" in u and any(w in u for w in ["spend", "spent", "how much"]):
        days = 90
        m = re.search(r"last\s+(\d+)\s+days", u)
        if m:
            days = int(m.group(1))
        return payee_spend("costco", days=days)

    # Dashboard
    if any(w in u for w in ["dashboard", "overview", "snapshot"]):
        days = 30
        m = re.search(r"last\s+(\d+)\s+days", u)
        if m:
            days = int(m.group(1))
        return finance_dashboard(days=days)

    # Weekly briefing
    if "weekly" in u and any(w in u for w in ["brief", "summary", "recap"]):
        return weekly_briefing()

    # Savings rate
    if "savings rate" in u:
        days = 30
        m = re.search(r"last\s+(\d+)\s+days", u)
        if m:
            days = int(m.group(1))
        return savings_rate(days=days)

    # Summary
    if any(phrase in u for phrase in ["how much did we spend", "spend in the last", "spent in the last"]):
        days = 30
        m = re.search(r"last\s+(\d+)\s+days", u)
        if m:
            days = int(m.group(1))
        return finance_summary(days=days)

    # Category status
    if any(phrase in u for phrase in ["how are we doing on", "how are we doing with", "status of"]):
        m = re.search(r"\bon\s+(.+)$", user, re.IGNORECASE)
        if m:
            return category_status(m.group(1).strip())

    # Afford
    if "can i afford" in u:
        amt = parse_money(user)
        m = re.search(r"\bfrom\s+(.+)$", user, re.IGNORECASE)
        cat = m.group(1).strip() if m else "Ready to Assign"
        if amt is not None:
            return afford(amt, cat)

    return None


# ---------------- Cooking (slash commands) ----------------


def handle_cook_command(user):
    """
    Commands:
      /cook recipes
      /cook add <name>         (prompts for ingredients/steps)
      /cook suggest <comma separated ingredients>
      /cook grocery add <items...>
      /cook grocery list
      /cook grocery clear
      /cook grocery addfromplan
      /cook costco
      /cook plan [YYYY-MM-DD]  (creates 5-dinner plan optimized for Sunday prep)
    """
    parts = user.split()
    if len(parts) == 1:
        return (
            "Try:\n"
            "- /cook recipes\n"
            "- /cook add <name>\n"
            "- /cook suggest chicken, rice, broccoli\n"
            "- /cook grocery add milk, eggs\n"
            "- /cook grocery list\n"
            "- /cook grocery clear\n"
            "- /cook grocery addfromplan\n"
            "- /cook costco\n"
            "- /cook plan [YYYY-MM-DD]"
        )

    cmd = parts[1].lower()

    if cmd == "recipes":
        return list_recipes()

    if cmd == "add":
        name = " ".join(parts[2:]).strip()
        if not name:
            return "Usage: /cook add <recipe name>"
        ing = input("Ingredients (comma separated): ").strip()
        steps = input("Steps (semicolon separated): ").strip()
        ingredients = [x.strip() for x in ing.split(",") if x.strip()]
        step_list = [x.strip() for x in steps.split(";") if x.strip()]
        return add_recipe(name, ingredients, step_list)

    if cmd == "suggest":
        rest = " ".join(parts[2:]).strip()
        items = [x.strip() for x in rest.split(",") if x.strip()]
        return suggest_recipes(items)

    if cmd == "plan":
        start = parts[2] if len(parts) > 2 else None
        return plan_5_dinners(start_date=start)

    if cmd == "grocery":
        if len(parts) < 3:
            return "Usage: /cook grocery add <items...> | /cook grocery list | /cook grocery clear | /cook grocery addfromplan"
        sub = parts[2].lower()

        if sub == "add":
            rest = " ".join(parts[3:]).strip()
            items = [x.strip() for x in rest.split(",") if x.strip()]
            return grocery_add(items)

        if sub == "list":
            return show_grocery_list()

        if sub == "clear":
            return grocery_clear()

        if sub == "addfromplan":
            return grocery_add_from_plan()

        return "Unknown /cook grocery subcommand."

    if cmd == "costco":
        return costco_optimize()

    return "Unknown cook command. Type /cook for help."


# ---------------- Main ----------------


def main():
    memory = load_memory()
    memory.setdefault("settings", {}).setdefault("voice", False)

    context = ""
    if memory.get("facts"):
        context += "Known facts:\n- " + "\n- ".join(memory["facts"]) + "\n"

    print(f"Jarbis ({MODEL}) ready.")
    print("Commands: /remember <text> | /memory | /finance ... | /cook ... | /voice on|off | /exit\n")

    while True:
        user = input("You: ").strip()

        if user.lower() in ("/exit", "exit", "quit"):
            break

        if user.startswith("/voice"):
            if not is_macos():
                print("Jarbis: voice output currently supports macOS via 'say'.")
                continue
            parts = user.split()
            if len(parts) < 2:
                print(f"Jarbis: voice is {'ON' if memory['settings']['voice'] else 'OFF'}. Use /voice on or /voice off.")
                continue
            on = parts[1].lower() == "on"
            memory["settings"]["voice"] = on
            save_memory(memory)
            print(f"Jarbis: voice {'ON' if on else 'OFF'}.")
            continue

        if user.startswith("/remember "):
            fact = user.replace("/remember ", "", 1).strip()
            if fact:
                memory["facts"].append(fact)
                save_memory(memory)
                print("Jarbis: remembered.")
            else:
                print("Jarbis: usage: /remember <text>")
            continue

        if user == "/memory":
            print(json.dumps(memory, indent=2))
            continue

        if user.startswith("/finance"):
            try:
                reply = handle_finance_command(user)
            except Exception as e:
                reply = f"Finance error: {e}"
            print("Jarbis:", reply)
            if memory["settings"]["voice"]:
                speak(reply)
            continue

        if user.startswith("/cook"):
            try:
                reply = handle_cook_command(user)
            except Exception as e:
                reply = f"Cooking error: {e}"
            print("Jarbis:", reply)
            if memory["settings"]["voice"]:
                speak(reply)
            continue

        # Natural language finance routing
        try:
            nl = maybe_handle_finance_nl(user)
            if nl is not None:
                print("Jarbis:", nl)
                if memory["settings"]["voice"]:
                    speak(nl)
                continue
        except Exception as e:
            print("Jarbis: finance routing error:", e)

        # Default: send to Ollama
        try:
            reply = chat_ollama(user, context=context)
        except Exception as e:
            reply = f"Ollama error: {e}"

        memory["notes"].append({"ts": datetime.now().isoformat(), "user": user, "jarbis": reply})
        save_memory(memory)
        print("Jarbis:", reply)
        if memory["settings"]["voice"]:
            speak(reply)


if __name__ == "__main__":
    main()
