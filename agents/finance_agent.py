from tools.plaid_tool import test_connection


def handle_finance(user_input: str):
    text = user_input.lower()

    if any(word in text for word in ["plaid", "connected", "connection", "setup"]):
        ok = test_connection()
        if ok:
            return (
                "Plaid is connected successfully. "
                "The finance tools are wired in, but account linking and transaction analysis are still the next build step."
            )
        return "Plaid is not connecting correctly right now."

    if any(word in text for word in ["budget", "spending", "money", "finance", "mortgage", "net worth"]):
        return (
            "The finance agent is online. "
            "Right now Plaid connectivity is set up, and the next step is adding linked accounts, balances, and transaction analysis."
        )

    return "Finance agent is connected, but detailed transaction and net worth features still need to be built."
