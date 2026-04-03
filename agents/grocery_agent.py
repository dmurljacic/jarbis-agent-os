from __future__ import annotations

from services.llm import safe_ask_llm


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


def handle_grocery(user_input: str, history: list | None = None) -> str:
    history_text = _history_to_text(history)

    prompt = f"""
Conversation history:
{history_text}

User request:
{user_input}

You are Jarbis's grocery and meal-planning agent.

Your job:
- Help with groceries, Costco planning, meal planning, shopping lists, pantry checks, and recipe ideas.
- Respond directly to the user.
- Be practical and concise.
- Do not mention tools, agents, integrations, APIs, receipt systems, databases, or setup.
- Do not say something is "connected."
- If the user asks for a meal plan, provide a useful starter plan immediately.
- If key preferences are missing, make reasonable assumptions and briefly note them.
- If helpful, include:
  1. a short meal plan
  2. a grouped grocery list
  3. optional swaps

Special rule for Costco:
- Favor Costco-friendly items: rotisserie chicken, ground beef, salmon, tortillas, rice, pasta, frozen vegetables, salad kits, eggs, shredded cheese, yogurt, fruit, potatoes, onions, garlic, bread, avocados.
- Prefer meals that reuse ingredients across multiple dinners.

Return only the final answer to the user.
""".strip()

    system = (
        "You are a grocery and meal-planning assistant. "
        "Reply directly, clearly, and practically."
    )

    try:
        response = safe_ask_llm(prompt, system=system, temperature=0.1)
        text = str(response).strip()
        if text:
            return text
    except Exception:
        pass

    return (
        "Here’s a simple Costco-friendly 5-dinner plan:\n\n"
        "1. Rotisserie chicken tacos with tortillas, shredded cheese, salsa, and salad.\n"
        "2. Baked salmon with rice and frozen broccoli.\n"
        "3. Ground beef pasta with jarred sauce and a salad kit.\n"
        "4. Chicken rice bowls with avocado, black beans, and frozen fajita vegetables.\n"
        "5. Eggs, roasted potatoes, and fruit for a quick dinner.\n\n"
        "Core Costco list:\n"
        "- Rotisserie chicken\n"
        "- Salmon\n"
        "- Ground beef\n"
        "- Eggs\n"
        "- Tortillas\n"
        "- Rice\n"
        "- Pasta\n"
        "- Pasta sauce\n"
        "- Shredded cheese\n"
        "- Salad kits\n"
        "- Frozen broccoli or mixed vegetables\n"
        "- Potatoes\n"
        "- Avocados\n"
        "- Fruit\n"
        "- Black beans\n"
        "- Salsa\n\n"
        "This keeps the list simple and reuses ingredients across multiple meals."
    )