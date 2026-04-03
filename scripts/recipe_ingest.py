import argparse
import json
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import pytesseract
from PIL import Image
from recipe_scrapers import scrape_me
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer

RECIPES_PATH = os.getenv("JARBIS_RECIPES", "data/recipes.json")
STOP_SECTION_HEADERS = {
    "shortcut",
    "shortcuts",
    "swap",
    "swaps",
    "tip",
    "tips",
    "make it cheesy",
    "creamy shrimp skillet",
    "pesto shrimp skillet",
}
UNIT_WORDS = (
    "teaspoon", "teaspoons", "tsp", "tablespoon", "tablespoons", "tbsp",
    "cup", "cups", "ounce", "ounces", "oz", "pound", "pounds", "lb", "lbs",
    "clove", "cloves", "can", "cans", "package", "packages", "bag", "bags",
    "bunch", "bunches", "head", "heads", "sprig", "sprigs", "ear", "ears",
    "slice", "slices", "pinch",
)
INGREDIENT_HINTS = (
    "salt", "pepper", "oil", "onion", "garlic", "cilantro", "basil", "lime",
    "lemon", "cheese", "stock", "broth", "butter", "milk", "cream", "beans",
    "corn", "cabbage", "turkey", "chicken", "shrimp", "tofu", "ramen",
)
TITLE_BLACKLIST = {
    "ingredients",
    "instructions",
    "directions",
    "for the turkey",
    "for the salad",
}


def _load_recipes() -> list[dict[str, Any]]:
    os.makedirs(os.path.dirname(RECIPES_PATH), exist_ok=True)
    if os.path.exists(RECIPES_PATH):
        with open(RECIPES_PATH, "r") as f:
            return json.load(f)
    return []


def _save_recipes(recipes: list[dict[str, Any]]) -> None:
    with open(RECIPES_PATH, "w") as f:
        json.dump(recipes, f, indent=2)


def _clean_lines(text: str) -> list[str]:
    lines = []
    for ln in text.splitlines():
        ln = ln.strip()
        if not ln:
            continue
        ln = ln.strip("•*- \t")
        if ln:
            lines.append(ln)
    return lines


def _normalize_ocr_text(text: str) -> str:
    replacements = {
        "\u2019": "'",
        "\u2018": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u00bd": "1/2",
        "\u00bc": "1/4",
        "\u00be": "3/4",
        "\u2153": "1/3",
        "\u2154": "2/3",
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)

    text = re.sub(r"\r\n?", "\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text


def _normalize_line(line: str) -> str:
    line = line.strip()
    if not line:
        return ""

    line = line.replace("|", "1")
    line = re.sub(r"(?<=\d)%", "/2", line)
    line = re.sub(r"(?<!\d)%", "1/2", line)
    line = re.sub(r"^\]+", "", line)
    line = re.sub(r"^[•*_\-]+\s*", "", line)
    line = re.sub(r"\s+", " ", line)
    line = re.sub(r"\s+([,.;:])", r"\1", line)
    return line.strip(" -\t")


def _is_all_caps_title(line: str) -> bool:
    letters = re.sub(r"[^A-Za-z]", "", line)
    if len(letters) < 8:
        return False
    if line.lower() in TITLE_BLACKLIST:
        return False
    return letters.upper() == letters


def _looks_like_step_start(line: str) -> bool:
    return bool(re.match(r"^\s*(\d+[\).\s]|step\s+\d+[:.]?)", line, re.I))


def _is_instruction_line(line: str) -> bool:
    lowered = line.lower()
    if _looks_like_step_start(line):
        return True
    return any(
        word in lowered
        for word in (
            "preheat", "cook", "stir", "bake", "roast", "simmer", "combine",
            "add ", "add the", "reduce the heat", "serve", "divide", "meanwhile",
            "toss", "warm ", "place ", "bring to", "juice the", "slice the",
        )
    )


def _looks_like_ingredient(line: str) -> bool:
    lowered = line.lower()
    if not lowered or lowered in TITLE_BLACKLIST:
        return False
    if lowered.startswith("for the "):
        return True
    if re.match(r"^\d", lowered):
        return True
    if re.match(r"^(a|an)\s+", lowered):
        return True
    if any(f" {unit}" in f" {lowered} " for unit in UNIT_WORDS):
        return True
    return any(hint in lowered for hint in INGREDIENT_HINTS)


def _is_noise_line(line: str) -> bool:
    lowered = line.lower().strip(" :.-")
    if not lowered:
        return True
    if lowered in STOP_SECTION_HEADERS:
        return True
    if lowered.startswith("serves"):
        return True
    if lowered.startswith("page "):
        return True
    if re.fullmatch(r"\d+\s+minutes?\s+\d+", lowered):
        return True
    if re.fullmatch(r"\d+", lowered):
        return True
    return False


def _merge_broken_lines(lines: list[str]) -> list[str]:
    merged: list[str] = []
    for raw_line in lines:
        line = _normalize_line(raw_line)
        if not line or _is_noise_line(line):
            continue

        if merged:
            prev = merged[-1]
            if _looks_like_step_start(line) and not _looks_like_step_start(prev):
                merged.append(line)
                continue

            prev_is_step = _is_instruction_line(prev)
            line_is_step = _is_instruction_line(line)
            prev_is_ing = _looks_like_ingredient(prev)
            line_is_ing = _looks_like_ingredient(line)
            continuation = not _looks_like_step_start(line) and (
                prev.endswith((",", "-", "/", "("))
                or prev.endswith(("olive", "freshly", "ground", "extra-virgin", "low-sodium"))
                or len(line.split()) <= 3
                or (prev_is_ing and line_is_ing and not re.match(r"^(for the|[A-Za-z][A-Za-z ]+:)$", line, re.I))
                or (prev_is_step and line_is_step and not re.match(r"^\d", line))
            )

            if continuation:
                glue = "" if prev.endswith(("-", "/")) else " "
                merged[-1] = f"{prev}{glue}{line}".strip()
                continue

        merged.append(line)

    return merged


def _extract_ingredients_from_lines(lines: list[str]) -> list[str]:
    ingredients: list[str] = []
    for line in lines:
        lowered = line.lower().strip(" :.-")
        if lowered in STOP_SECTION_HEADERS:
            break
        if _is_noise_line(line):
            continue
        if _looks_like_step_start(line):
            break
        if _looks_like_ingredient(line):
            ingredients.append(line)
    return ingredients


def _extract_title(lines: list[str], fallback_name: str | None) -> str:
    for idx, line in enumerate(lines[:20]):
        lowered = line.lower()
        if lowered.startswith("serves") and idx > 0:
            candidate = lines[idx - 1]
            if _is_all_caps_title(candidate):
                return candidate.title()
        if _is_all_caps_title(line):
            return line.title()

    if fallback_name and not re.match(r"^(img|recipe)_?\d*", fallback_name, re.I):
        return fallback_name
    return fallback_name or "Untitled Recipe"


def _split_sections_from_lines(lines: list[str]) -> tuple[list[str], list[str]]:
    ingredients: list[str] = []
    steps: list[str] = []
    in_steps = False

    for line in lines:
        lowered = line.lower().strip(" :.-")
        if lowered in STOP_SECTION_HEADERS:
            break
        if lowered in {"ingredients", "instructions", "directions"}:
            in_steps = lowered != "ingredients"
            continue
        if _looks_like_step_start(line):
            in_steps = True

        if in_steps:
            steps.append(line)
            continue

        if _looks_like_ingredient(line):
            ingredients.append(line)

    if not steps:
        instruction_start = next((idx for idx, line in enumerate(lines) if _is_instruction_line(line)), None)
        if instruction_start is not None:
            candidate_ingredients = [line for line in lines[:instruction_start] if _looks_like_ingredient(line)]
            candidate_steps = [line for line in lines[instruction_start:] if not _is_noise_line(line)]
            if len(candidate_steps) >= 2:
                ingredients = candidate_ingredients
                steps = candidate_steps

    return ingredients, _collapse_steps(steps)


def _collapse_steps(lines: list[str]) -> list[str]:
    collapsed: list[str] = []
    current = ""

    for line in lines:
        if _is_noise_line(line):
            continue
        if line.lower().strip(" :.-") in STOP_SECTION_HEADERS:
            break
        if _looks_like_step_start(line):
            if current:
                collapsed.append(current.strip())
            current = re.sub(r"^\s*\d+[\).]?\s*", "", line).strip()
            continue

        if not current:
            current = line.strip()
        else:
            current = f"{current} {line.strip()}".strip()

    if current:
        collapsed.append(current.strip())

    return [step for step in collapsed if len(step) > 10]


def _score_parse(ingredients: list[str], steps: list[str]) -> int:
    score = 0
    score += len(ingredients) * 3
    score += len(steps) * 5
    score += sum(1 for item in ingredients if len(item) > 8)
    score += sum(2 for step in steps if 25 <= len(step) <= 280)
    score -= sum(4 for step in steps if len(step) > 450)
    return score


def _ocr_lines(img: Image.Image, config: str) -> list[str]:
    text = pytesseract.image_to_string(img, config=config)
    return _merge_broken_lines(_normalize_ocr_text(text).splitlines())


def _recipe_warnings(name: str, ingredients: list[str], steps: list[str]) -> list[str]:
    warnings = []
    if not ingredients:
        warnings.append("No ingredients were confidently extracted.")
    if not steps:
        warnings.append("No instructions were confidently extracted.")
    if len(name.split()) <= 1 and re.match(r"^(img|recipe)_?\d*", name, re.I):
        warnings.append("Using filename as recipe title.")
    if ingredients and len(ingredients) < 4:
        warnings.append("Ingredient list looks sparse; review recommended.")
    if steps and any(len(step) > 450 for step in steps):
        warnings.append("Some steps are unusually long; OCR may have merged lines.")
    return warnings


def ingest_url(url: str) -> dict[str, Any]:
    scraper = scrape_me(url)
    name = scraper.title() or "Untitled Recipe"
    ingredients = scraper.ingredients() or []
    instructions = scraper.instructions() or ""

    steps = _clean_lines(instructions)
    # Some sites return one blob with sentences; keep as one step if needed
    if len(steps) <= 1 and instructions.strip():
        steps = [instructions.strip()]

    return {
        "name": name,
        "ingredients": [i.strip() for i in ingredients if i.strip()],
        "steps": steps,
        "source": "url",
        "source_url": url,
        "added_at": datetime.now().isoformat(timespec="seconds"),
    }


def ingest_image(path: str, name: str | None = None) -> dict[str, Any]:
    print(f"DEBUG: Opening image {path}", file=sys.stderr)
    img = Image.open(path)
    print(f"DEBUG: Image size {img.size}, mode {img.mode}", file=sys.stderr)
    img = img.convert("L")

    from PIL import ImageEnhance, ImageFilter, ImageOps
    img = ImageOps.exif_transpose(img)
    img = ImageOps.autocontrast(img)
    img = img.filter(ImageFilter.MedianFilter(size=3))
    img = ImageEnhance.Contrast(img).enhance(2.2)
    img = ImageEnhance.Sharpness(img).enhance(2.0)

    # Upscaling helps Tesseract with phone photos and cookbook screenshots.
    width, height = img.size
    if max(width, height) < 2200:
        scale = max(2, int(2200 / max(width, height)))
        img = img.resize((width * scale, height * scale))

    print(f"DEBUG: After preprocessing, size {img.size}, mode {img.mode}", file=sys.stderr)
    width, height = img.size
    left_crop = img.crop((0, 0, int(width * 0.42), height))
    right_crop = img.crop((int(width * 0.34), 0, width, height))
    title_crop = img.crop((int(width * 0.28), 0, width, int(height * 0.28)))

    full_text = pytesseract.image_to_string(img, config="--oem 3 --psm 4")
    print(f"DEBUG: OCR text length {len(full_text)}", file=sys.stderr)
    print(f"DEBUG: First 200 chars: {full_text[:200]}", file=sys.stderr)

    cleaned_lines = _merge_broken_lines(_normalize_ocr_text(full_text).splitlines())
    left_lines = _ocr_lines(left_crop, "--oem 3 --psm 4")
    right_lines = _ocr_lines(right_crop, "--oem 3 --psm 4")
    title_lines = _ocr_lines(title_crop, "--oem 3 --psm 6")

    full_ingredients, full_steps = _split_sections_from_lines(cleaned_lines)
    split_ingredients = _extract_ingredients_from_lines(left_lines)
    split_steps = _collapse_steps(right_lines)

    if _score_parse(split_ingredients, split_steps) >= _score_parse(full_ingredients, full_steps):
        ingredients, steps = split_ingredients, split_steps
    else:
        ingredients, steps = full_ingredients, full_steps

    title = _extract_title(title_lines + right_lines + cleaned_lines, name or Path(path).stem)
    warnings = _recipe_warnings(title, ingredients, steps)

    return {
        "name": title,
        "ingredients": ingredients,
        "steps": steps,
        "source": "image",
        "source_file": os.path.abspath(path),
        "added_at": datetime.now().isoformat(timespec="seconds"),
        "raw_text_preview": "\n".join((title_lines + left_lines + right_lines)[:20]),
        "ocr_metadata": {
            "submitted_name": name or Path(path).stem,
            "line_count": len(cleaned_lines),
            "full_parse_score": _score_parse(full_ingredients, full_steps),
            "split_parse_score": _score_parse(split_ingredients, split_steps),
            "warnings": warnings,
        },
    }


def add_recipe(recipe: dict[str, Any]) -> None:
    recipes = _load_recipes()
    recipes.append(recipe)
    _save_recipes(recipes)


def print_summary(recipe: dict[str, Any]) -> None:
    print(f"Saved ✅ {recipe.get('name')}")
    print(f"- Ingredients: {len(recipe.get('ingredients', []))}")
    print(f"- Steps: {len(recipe.get('steps', []))}")
    if recipe.get("source_url"):
        print(f"- URL: {recipe['source_url']}")
    if recipe.get("source_file"):
        print(f"- File: {recipe['source_file']}")
    print(f"- JSON: {RECIPES_PATH}")


class InboxHandler(FileSystemEventHandler):
    def __init__(self, inbox_dir: str):
        self.inbox_dir = inbox_dir

    def on_created(self, event):
        if event.is_directory:
            return
        p = event.src_path
        ext = Path(p).suffix.lower()
        if ext not in [".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".heic"]:
            return

        # Wait briefly for file to finish writing (AirDrop / copy)
        time.sleep(1.0)

        # Auto-convert HEIC -> JPG (common from iPhone AirDrop)
        if ext == ".heic":
            try:
                import subprocess
                jpg_path = str(Path(p).with_suffix(".jpg"))
                subprocess.run(["magick", p, jpg_path], check=True)
                p = jpg_path
            except Exception as e:
                print(f"HEIC convert failed for {p}: {e}")
                return

        try:
            r = ingest_image(p)
            add_recipe(r)
            print_summary(r)
        except Exception as e:
            print(f"Error ingesting {p}: {e}")


def watch_inbox(inbox_dir: str) -> None:
    os.makedirs(inbox_dir, exist_ok=True)
    print(f"Watching inbox: {inbox_dir}")
    print("Drop recipe screenshots/photos here to auto-ingest.\n(CTRL+C to stop)\n")

    event_handler = InboxHandler(inbox_dir)
    observer = Observer()
    observer.schedule(event_handler, inbox_dir, recursive=False)
    observer.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
    observer.join()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", help="Recipe URL to ingest")
    ap.add_argument("--image", help="Path to recipe image/screenshot to ingest")
    ap.add_argument("--name", help="Optional recipe name (mostly for image ingestion)")
    ap.add_argument("--watch", action="store_true", help="Watch ~/jarbis/inbox for new images and ingest automatically")
    ap.add_argument("--inbox", default="inbox", help="Inbox folder to watch (default: inbox)")
    ap.add_argument("--no-save", action="store_true", help="Process but don't save to recipes.json (for API review)")
    args = ap.parse_args()

    if args.watch:
        watch_inbox(args.inbox)
        return

    if args.url:
        r = ingest_url(args.url)
        if not args.no_save:
            add_recipe(r)
            print_summary(r)
        if args.no_save:
            print(json.dumps(r, indent=2))
        return

    if args.image:
        r = ingest_image(args.image, name=args.name)
        if not args.no_save:
            add_recipe(r)
            print_summary(r)
        if args.no_save:
            print(json.dumps(r, indent=2))
        return

    ap.print_help()


if __name__ == "__main__":
    main()
