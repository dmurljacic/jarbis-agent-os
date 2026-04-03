import json
import os
from collections import Counter

RECIPES_PATH = os.getenv("JARBIS_RECIPES", "data/recipes.json")
GROCERY_PATH = os.getenv("JARBIS_GROCERY", "data/grocery_list.json")


def _load_json(path: str, default):
    if os.path.exists(path):
        with open(path, "r") as f:
            return json.load(f)
    return default


def _save_json(path: str, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)


def list_recipes() -> str:
    recipes = _load_json(RECIPES_PATH, [])
    if not recipes:
        return "No recipes yet. Add one with /cook add."
    return "Recipes:\n" + "\n".join([f"- {r.get('name','(unnamed)')}" for r in recipes])


def add_recipe(name: str, ingredients: list[str], steps: list[str]) -> str:
    recipes = _load_json(RECIPES_PATH, [])
    recipes.append({"name": name, "ingredients": ingredients, "steps": steps})
    _save_json(RECIPES_PATH, recipes)
    return f"Added recipe: {name}"


def suggest(available: list[str], limit: int = 5) -> str:
    recipes = _load_json(RECIPES_PATH, [])
    if not recipes:
        return "No recipes yet."

    avail = set([a.strip().lower() for a in available if a.strip()])
    scored = []
    for r in recipes:
        ing = [i.strip().lower() for i in r.get("ingredients", [])]
        if not ing:
            continue
        hits = sum(1 for i in ing if i in avail)
        scored.append((hits / len(ing), r.get("name", "Unnamed"), r))

    scored.sort(reverse=True, key=lambda x: x[0])
    top = scored[:limit]

    lines = ["Recipe suggestions:"]
    for pct, name, r in top:
        lines.append(f"- {name} ({pct*100:.0f}% ingredient match)")
    return "\n".join(lines)


def grocery_add(items: list[str]) -> str:
    data = _load_json(GROCERY_PATH, {"items": []})
    data["items"].extend([i.strip() for i in items if i.strip()])
    _save_json(GROCERY_PATH, data)
    return "Added to grocery list."


def grocery_list() -> str:
    data = _load_json(GROCERY_PATH, {"items": []})
    items = [i for i in data.get("items", []) if i]
    if not items:
        return "Grocery list is empty."
    counts = Counter(items)
    lines = ["Grocery list:"]
    for item, n in counts.most_common():
        lines.append(f"- {item}" + (f" x{n}" if n > 1 else ""))
    return "\n".join(lines)


def grocery_clear() -> str:
    _save_json(GROCERY_PATH, {"items": []})
    return "Grocery list cleared."


def costco_optimize() -> str:
    """
    Placeholder “optimizer”:
    - groups grocery items into rough Costco-friendly buckets
    - (we can later connect to real price/unit data)
    """
    data = _load_json(GROCERY_PATH, {"items": []})
    items = [i.lower() for i in data.get("items", []) if i.strip()]
    if not items:
        return "Grocery list is empty."

    bulk = []
    regular = []
    for i in items:
        if any(k in i for k in ["toilet", "paper", "towel", "laundry", "detergent", "coffee", "rice", "pasta", "water", "soda", "diaper", "wipes", "chicken", "beef"]):
            bulk.append(i)
        else:
            regular.append(i)

    lines = ["Costco optimizer (basic):", ""]
    lines.append("Costco-friendly (bulk):")
    lines.extend([f"- {x}" for x in sorted(set(bulk))] or ["- (none)"])
    lines.append("")
    lines.append("Better elsewhere / regular grocery:")
    lines.extend([f"- {x}" for x in sorted(set(regular))] or ["- (none)"])
    return "\n".join(lines)
