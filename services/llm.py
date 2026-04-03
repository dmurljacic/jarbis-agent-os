import os
from pathlib import Path

import requests


def _trim_trailing_slash(value: str) -> str:
    return value.rstrip("/")


def _normalize_ollama_base_url(value: str) -> str:
    trimmed = _trim_trailing_slash(value)
    if trimmed.endswith("/api/generate"):
        return trimmed[: -len("/api/generate")]
    if trimmed.endswith("/api/chat"):
        return trimmed[: -len("/api/chat")]
    return trimmed


OLLAMA_BASE_URL = _normalize_ollama_base_url(os.getenv("OLLAMA_URL", "http://127.0.0.1:11434"))
OLLAMA_GENERATE_URL = f"{OLLAMA_BASE_URL}/api/generate"
DEFAULT_MODEL = os.getenv("JARBIS_MODEL") or os.getenv("OLLAMA_MODEL", "llama3.2")

PROJECT_ROOT = Path("/Users/dmurljacic/jarbis")
MASTER_INSTRUCTIONS_PATH = PROJECT_ROOT / "docs" / "jarbis_master_instructions.md"


def load_master_instructions() -> str:
    if MASTER_INSTRUCTIONS_PATH.exists():
        return MASTER_INSTRUCTIONS_PATH.read_text(encoding="utf-8").strip()
    return ""


def build_system_prompt(system: str | None = None) -> str:
    master = load_master_instructions()

    parts = [
        "You are Jarbis, a highly capable personal assistant.",
        "Follow all project rules and task management rules exactly.",
    ]

    if master:
        parts.append("MASTER INSTRUCTIONS:")
        parts.append(master)

    if system:
        parts.append("ADDITIONAL SYSTEM INSTRUCTIONS:")
        parts.append(system)

    return "\n\n".join(parts).strip()


def safe_ask_llm(
    prompt: str,
    system: str | None = None,
    model: str = DEFAULT_MODEL,
    temperature: float | None = None,
    timeout: int = 120,
) -> str:
    full_system = build_system_prompt(system)
    full_prompt = f"{full_system}\n\nUSER REQUEST:\n{prompt}"

    payload: dict[str, object] = {
        "model": model,
        "prompt": full_prompt,
        "stream": False,
    }

    if temperature is not None:
        payload["options"] = {"temperature": temperature}

    try:
        response = requests.post(OLLAMA_GENERATE_URL, json=payload, timeout=timeout)
        response.raise_for_status()
        data = response.json()
        return data.get("response", "").strip() or "[LLM returned empty response]"
    except Exception as exc:
        return f"[LLM unavailable: {exc}]"
