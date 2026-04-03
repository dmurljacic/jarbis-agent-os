import json
import os
import random
import re
from collections import Counter, defaultdict
from datetime import date, timedelta

RECIPES_PATH = os.getenv("JARBIS_RECIPES", "data/recipes.json")
PLAN_PATH = os.getenv("JARBIS_MEALPLAN", "data/meal_plan.json")
GROCERY_PATH = os.getenv("JARBIS_GROCERY", "data/grocery_list.json")


STOPWORDS = {
    "and","or","to","taste","optional","for","the","a","an","of","with","plus",
    "fresh","chopped","minced","sliced","diced","ground","crushed","large","small",
    "medium","cup","cups","tbsp","tablespoon","tablespoons","tsp","teaspoon","teaspoons",
    "oz","ounce","ounces","lb","pound","pounds","g","kg","ml","l"
}

# “Base” items we like to reuse week-long
BULK_FRIENDLY = {
    "onion","garlic","bell pepper","scallion","ginger",
    "rice","quinoa","pasta","tortilla",
    "chicken","ground turkey","turkey","ground beef","beef","pork",
    "beans","black beans","chickpeas","lentils",
    "tomato","tomatoes","tomato paste","canned tomatoes",
    "broccoli","spinach","carrot","carrots",
    "cheddar","parmesan","mozzarella",
    "yogurt","sour cream",
    "lemon","lime",
}

PROTEIN_HINTS = ["chicken","turkey","beef","pork","shrimp","salmon","tuna","tofu","lentil","chickpea","bean","eggs"]


def _load_json(path: str, default):
    if os.path.exists(path):
        with open(path, "r") as f:
            return json.load(f)
    return default

def _save_json(path: str, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)

def _load_recipes():
    return _load_json(RECIPES_PATH, [])

def _normalize_ing(ing: str) -> str:
    s = ing.lower().strip()
    s = re.sub(r"\([^)]*\)", "", s)          # remove parentheses
    s = re.sub(r"[^a-z0-9\s\-]", " ", s)     # remove punctuation
    s = re.sub(r"\s+", " ", s).strip()
    # remove leading quantities like "2", "1/2"
    s = re.sub(r"^\d+(\.\d+)?\s+", "", s)
    s = re.sub(r"^\d+\/\d+\s+", "", s)
    return s

def _key_terms(ingredients: list[str]) -> set[str]:
    """
    Extract a small set of “signature” tokens from ingredients for overlap scoring.
    """
    terms = set()
    for ing in ingredients:
        s = _normalize_ing(ing)
        # keep 1-3 token phrases for things like "ground turkey", "bell pepper"
        toks = [t for t in s.split() if t and t not in STOPWORDS]
        if not toks:
            continue
        # build bigrams
        for i in range(len(toks)):
            terms.add(toks[i])
            if i + 1 < len(toks):
                terms.add(toks[i] + " " + toks[i+1])
    return terms

def _bulk_score(terms: set[str]) -> int:
    score = 0
    for b in BULK_FRIENDLY:
        if b in terms:
            score += 2
    # give points if it has a clear protein
    if any(p in terms for p in PROTEIN_HINTS):
        score += 3
    return score

def _plan_score(recipe_terms: list[set[str]]) -> int:
    """
    Higher is better: maximize overlap + bulk-friendly ingredients.
    """
    overlap = 0
    for i in range(len(recipe_terms)):
        for j in range(i + 1, len(recipe_terms)):
            overlap += len(recipe_terms[i].intersection(recipe_terms[j]))
    bulk = sum(_bulk_score(t) for t in recipe_terms)
    return overlap * 5 + bulk

def _pick_best_plan(recipes: list[dict], n: int = 5, tries: int = 600) -> list[dict]:
    if len(recipes) <= n:
        return recipes

    # precompute terms
    enriched = []
    for r in recipes:
        terms = _key_terms(r.get("ingredients", []))
        enriched.append((r, terms, _bulk_score(terms)))

    # bias towards bulk-friendly recipes
    enriched.sort(key=lambda x: x[2], reverse=True)
    top_pool = [x[0] for x in enriched[: max(20, n * 5)]]
    top_terms = {id(x[0]): x[1] for x in enriched[: max(20, n * 5)]}

    best = None
    best_score = -1

    for _ in range(tries):
        sample = random.sample(top_pool, n)
        terms_list = [top_terms[id(r)] for r in sample]
        s = _plan_score(terms_list)
        if s > best_score:
            best_score = s
            best = sample

    return best or random.sample(recipes, n)

def _grocery_from_plan(plan_recipes: list[dict]) -> Counter:
    c = Counter()
    for r in plan_recipes:
        for ing in r.get("ingredients", []):
            # for grocery list, keep the original line (more useful than tokenized)
            item = ing.strip()
            if item:
                c[item] += 1
    return c

def _prep_pack(plan_recipes: list[dict]) -> dict:
    """
    Suggest Sunday prep items based on overlaps of common tokens.
    """
    # token overlap for “prep suggestions”
    token_counts = Counter()
    for r in plan_recipes:
        for t in _key_terms(r.get("ingredients", [])):
            # ignore very short tokens
            if len(t) < 3:
                continue
            token_counts[t] += 1

    common = [t for t, n in token_counts.items() if n >= 2]

    # map some common tokens to prep suggestions
    suggestions = []
    def add_if(token, text):
        if token in common:
            suggestions.append(text)

    add_if("onion", "Chop onions (store in airtight container).")
    add_if("garlic", "Mince garlic (or prep garlic paste).")
    add_if("bell pepper", "Slice/chop bell peppers.")
    add_if("ginger", "Peel + grate ginger; freeze extra in a bag.")
    add_if("rice", "Cook a big batch of rice (or portion + refrigerate).")
    add_if("quinoa", "Cook quinoa base.")
    add_if("chicken", "Cook/roast shredded chicken or marinate raw chicken for 2 meals.")
    add_if("ground turkey", "Brown ground turkey; portion for quick weeknight meals.")
    add_if("beans", "Cook beans/lentils or rinse canned beans and portion.")
    add_if("tomato", "Make a quick tomato base (onion/garlic/tomato paste) for 1–2 meals.")

    # always useful generic prep
    suggestions.extend([
        "Wash + prep greens/veg (spinach/broccoli/etc.) for grab-and-cook.",
        "Make 1 versatile sauce: salsa verde / tahini / peanut sauce / yogurt-lime.",
    ])

    # de-dupe while preserving order
    seen = set()
    suggestions = [s for s in suggestions if not (s in seen or seen.add(s))]

    return {"sunday_prep": suggestions}

def plan_5_dinners(start_date: str | None = None) -> str:
    recipes = _load_recipes()
    if len(recipes) < 5:
        return f"Need at least 5 recipes in {RECIPES_PATH}. You currently have {len(recipes)}."

    start = date.fromisoformat(start_date) if start_date else date.today()
    # default dinners Mon–Fri
    dinner_dates = [start + timedelta(days=i) for i in range(1, 6)]

    chosen = _pick_best_plan(recipes, n=5)
    plan = []
    for d, r in zip(dinner_dates, chosen):
        plan.append({
            "date": d.isoformat(),
            "title": f"Dinner: {r.get('name','Untitled')}",
            "recipe_name": r.get("name","Untitled"),
        })

    prep = _prep_pack(chosen)
    grocery = _grocery_from_plan(chosen)

    out = {
        "created_at": date.today().isoformat(),
        "start_date": start.isoformat(),
        "dinners": plan,
        "recipes": chosen,
        "prep": prep,
        "grocery_counts": grocery,
    }
    # Counter not JSON-serializable → convert to dict
    out["grocery_counts"] = dict(grocery)

    _save_json(PLAN_PATH, out)

    lines = [f"Saved meal plan → {PLAN_PATH}", ""]
    lines.append("5 dinners (Mon–Fri):")
    for p in plan:
        lines.append(f"- {p['date']}: {p['recipe_name']}")

    lines.append("")
    lines.append("Sunday bulk-prep suggestions:")
    for s in prep["sunday_prep"][:12]:
        lines.append(f"- {s}")

    lines.append("")
    lines.append("Grocery list (deduped, count = how many recipes mention it):")
    for item, n in sorted(grocery.items(), key=lambda x: (-x[1], x[0].lower()))[:30]:
        lines.append(f"- {item}" + (f"  (x{n})" if n > 1 else ""))

    lines.append("\nTip: run /cook grocery addfromplan to push this list into your grocery list file.")
    return "\n".join(lines)

def grocery_add_from_plan() -> str:
    plan = _load_json(PLAN_PATH, None)
    if not plan:
        return f"No plan found at {PLAN_PATH}. Run /cook plan first."

    items = []
    for item, n in plan.get("grocery_counts", {}).items():
        # add the line once; your grocery_list displays xN by counting duplicates,
        # so we append N times for the xN behavior you already have.
        for _ in range(int(n)):
            items.append(item)

    data = _load_json(GROCERY_PATH, {"items": []})
    data["items"].extend(items)
    _save_json(GROCERY_PATH, data)
    return f"Added {len(items)} grocery entries from plan into {GROCERY_PATH}."
