from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agents.finance_agent import handle_finance
from agents.grocery_agent import handle_grocery
from agents.entertainment_agent import handle_entertainment
from agents.home_agent import handle_home
from services.llm import safe_ask_llm


ALLOWED_INTENTS = {"entertainment", "finance", "grocery", "home", "general"}


def _history_to_text(history: list | None) -> str:
    if not history:
        return ""

    parts = []
    for msg in history[-8:]:
        role = getattr(msg, "role", None)
        content = getattr(msg, "content", None)

        if role is None and isinstance(msg, dict):
            role = msg.get("role", "")
        if content is None and isinstance(msg, dict):
            content = msg.get("content", "")

        role = str(role or "").strip()
        content = str(content or "").strip()

        if content:
            parts.append(f"{role}: {content}")

    return "\n".join(parts)


def _fallback_intent(user_input: str) -> str:
    text = user_input.lower()

    if any(word in text for word in [
        "movie", "show", "tv", "stream", "streaming", "netflix", "hulu",
        "watch", "episode", "series", "film", "entertainment"
    ]):
        return "entertainment"

    if any(word in text for word in [
        "budget", "bank", "money", "finance", "mortgage", "investment",
        "retirement", "ynab", "plaid", "account", "savings", "debt"
    ]):
        return "finance"

    if any(word in text for word in [
        "grocery", "groceries", "recipe", "meal", "food",
        "shopping list", "costco", "cook", "cooking", "dinner"
    ]):
        return "grocery"

    if any(word in text for word in [
        "house", "yard", "project", "repair", "plumber", "hvac",
        "paint", "lawn", "home", "cleaning", "mulch", "mow"
    ]):
        return "home"

    return "general"


def _classify_intent(user_input: str, history: list | None = None) -> str:
    history_text = _history_to_text(history)

    prompt = f"""
Conversation history:
{history_text}

Latest user message:
{user_input}

Choose exactly one label for the latest user message:
entertainment
finance
grocery
home
general

Rules:
- Return only one word.
- Do not explain.
- Do not add punctuation.
""".strip()

    system = "You are an intent classifier. Return exactly one label."

    try:
        label = safe_ask_llm(prompt, system=system, temperature=0)
        label = str(label).strip().lower()
        label = label.splitlines()[0].strip()
        label = label.replace('"', "").replace("'", "").replace(".", "")

        if label in ALLOWED_INTENTS:
            return label
    except Exception:
        pass

    return _fallback_intent(user_input)


def _clean_response(text: str) -> str:
    if not text:
        return ""

    cleaned = str(text).strip()

    banned_starts = [
        "here's a rewritten version",
        "here is a rewritten version",
        "this rewritten content",
        "the rewritten response",
        "draft assistant content",
        "i'd be happy to help you plan meals for this week. to get started, i'll need",
    ]

    lower = cleaned.lower()
    for prefix in banned_starts:
        if lower.startswith(prefix):
            return ""

    banned_phrases = [
        "connect with our grocery agent",
        "access price information",
        "once i have that set up",
        "draft assistant content",
        "rewritten version of the assistant content",
    ]

    for phrase in banned_phrases:
        cleaned = cleaned.replace(phrase, "")

    return cleaned.strip()


def _handle_general(user_input: str, history: list | None = None) -> str:
    history_text = _history_to_text(history)

    prompt = f"""
Conversation history:
{history_text}

User message:
{user_input}

Reply as Jarbis.

Rules:
- Respond directly to the user.
- Be practical and concise.
- Do not mention agents, tools, drafts, rewrites, or setup.
- Do not say you need to connect anything.
- Do not describe what you are doing.
- If information is missing, ask at most one short follow-up question.
""".strip()

    system = "You are Jarbis, a local personal assistant. Reply directly, naturally, and practically."

    try:
        response = safe_ask_llm(prompt, system=system, temperature=0.2)
        cleaned = _clean_response(str(response))
        if cleaned:
            return cleaned
    except Exception:
        pass

    return "I can help with that. Tell me the main outcome you want."


def _call_agent(intent: str, user_input: str, history: list | None = None) -> str:
    try:
        if intent == "entertainment":
            try:
                return str(handle_entertainment(user_input, history))
            except TypeError:
                return str(handle_entertainment(user_input))

        if intent == "finance":
            try:
                return str(handle_finance(user_input, history))
            except TypeError:
                return str(handle_finance(user_input))

        if intent == "grocery":
            try:
                return str(handle_grocery(user_input, history))
            except TypeError:
                return str(handle_grocery(user_input))

        if intent == "home":
            try:
                return str(handle_home(user_input, history))
            except TypeError:
                return str(handle_home(user_input))
    except Exception as e:
        return f"I hit an error handling that request: {e}"

    return _handle_general(user_input, history)


def orchestrate(user_input: str, history: list | None = None) -> str:
    intent = _classify_intent(user_input, history)
    raw = _call_agent(intent, user_input, history)
    cleaned = _clean_response(raw)

    if cleaned:
        return cleaned

    return _handle_general(user_input, history)


def handle_message(user_input: str, history: list | None = None) -> str:
    return orchestrate(user_input, history)


if __name__ == "__main__":
    history = []
    print("Jarbis is ready. Type 'quit' to exit.\n")

    while True:
        user_input = input("You: ").strip()
        if user_input.lower() in {"quit", "exit"}:
            print("Jarbis: Talk soon.")
            break

        reply = orchestrate(user_input, history)
        print(f"Jarbis: {reply}\n")

        history.append({"role": "user", "content": user_input})
        history.append({"role": "assistant", "content": reply})