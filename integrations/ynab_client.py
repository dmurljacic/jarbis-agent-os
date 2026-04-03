import os
import requests


def ynab_amount_to_dollars(amount_milliunits: int | float) -> float:
    return amount_milliunits / 1000.0


def dollars_to_milliunits(amount_dollars: float) -> int:
    return int(round(amount_dollars * 1000))


class YNABClient:
    def dollars_to_milliunits(self, amount_dollars: float) -> int:
        return int(round(amount_dollars * 1000))

    def __init__(self, *, api_key: str, budget_id: str):
        self.api_key = api_key
        self.budget_id = budget_id

        if not self.api_key:
            raise ValueError("Missing YNAB_API_KEY")
        if not self.budget_id:
            raise ValueError("Missing YNAB_BUDGET_ID")

        self.base_url = "https://api.ynab.com/v1"
        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    @classmethod
    def from_env(cls):
        api_key = os.getenv("YNAB_API_KEY")
        budget_id = os.getenv("YNAB_BUDGET_ID")
        print("YNAB CLIENT SEES KEY:", bool(os.getenv("YNAB_API_KEY")))
        print("YNAB CLIENT SEES BUDGET:", bool(os.getenv("YNAB_BUDGET_ID")))
        if not api_key:
            raise ValueError("Missing YNAB_API_KEY")
        if not budget_id:
            raise ValueError("Missing YNAB_BUDGET_ID")
        return cls(api_key=api_key, budget_id=budget_id)

    def _require_budget_id(self, budget_id: str | None = None) -> str:
        budget_id = budget_id or self.budget_id
        return budget_id

    def list_budgets(self):
        url = f"{self.base_url}/budgets"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def get_budget_summary(self, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def get_categories(self, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/categories"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def get_accounts(self, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/accounts"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def list_payees(self, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/payees"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def get_transactions(
        self,
        budget_id: str | None = None,
        since_date: str | None = None,
        account_id: str | None = None,
    ):
        budget_id = self._require_budget_id(budget_id)

        if account_id:
            url = f"{self.base_url}/budgets/{budget_id}/accounts/{account_id}/transactions"
        else:
            url = f"{self.base_url}/budgets/{budget_id}/transactions"

        params = {}
        if since_date:
            params["since_date"] = since_date

        response = requests.get(
            url,
            headers=self.headers,
            params=params,
            timeout=20,
        )
        response.raise_for_status()
        return response.json()

    def get_scheduled_transactions(self, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/scheduled_transactions"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def get_month(self, month: str, budget_id: str | None = None):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/months/{month}"
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return response.json()

    def create_transaction(
        self,
        transaction: dict,
        budget_id: str | None = None,
    ):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/transactions"
        payload = {"transaction": transaction}
        response = requests.post(
            url,
            headers=self.headers,
            json=payload,
            timeout=20,
        )
        response.raise_for_status()
        return response.json()

    def create_scheduled_transaction(
        self,
        scheduled_transaction: dict,
        budget_id: str | None = None,
    ):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/scheduled_transactions"
        payload = {"scheduled_transaction": scheduled_transaction}
        response = requests.post(
            url,
            headers=self.headers,
            json=payload,
            timeout=20,
        )
        if not response.ok:
            print("YNAB SCHEDULED STATUS:", response.status_code)
            print("YNAB SCHEDULED BODY:", response.text)
        response.raise_for_status()
        return response.json()

    def update_scheduled_transaction(
        self,
        scheduled_transaction_id: str,
        scheduled_transaction: dict,
        budget_id: str | None = None,
    ):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/scheduled_transactions/{scheduled_transaction_id}"
        payload = {"scheduled_transaction": scheduled_transaction}
        response = requests.put(
            url,
            headers=self.headers,
            json=payload,
            timeout=20,
        )
        response.raise_for_status()
        return response.json()

    def delete_scheduled_transaction(
        self,
        scheduled_transaction_id: str,
        budget_id: str | None = None,
    ):
        budget_id = self._require_budget_id(budget_id)
        url = f"{self.base_url}/budgets/{budget_id}/scheduled_transactions/{scheduled_transaction_id}"
        response = requests.delete(
            url,
            headers=self.headers,
            timeout=20,
        )
        response.raise_for_status()
        if response.content:
            return response.json()
        return {"data": {"scheduled_transaction_id": scheduled_transaction_id}}


if __name__ == "__main__":
    client = YNABClient.from_env()

    print("Testing list_budgets()...")
    budgets = client.list_budgets()
    for budget in budgets.get("data", {}).get("budgets", []):
        print("-", budget.get("name"), "|", budget.get("id"))

    if client.budget_id:
        print("\nTesting get_budget_summary()...")
        summary = client.get_budget_summary()
        budget_data = summary.get("data", {}).get("budget", {})
        print("Budget:", budget_data.get("name"))
        print("Currency:", budget_data.get("currency_format", {}).get("iso_code"))

        print("\nTesting get_accounts()...")
        accounts = client.get_accounts()
        for acct in accounts.get("data", {}).get("accounts", [])[:10]:
            balance = ynab_amount_to_dollars(acct.get("balance", 0))
            print("-", acct.get("name"), "|", acct.get("type"), "|", balance)

        print("\nTesting get_categories()...")
        categories = client.get_categories()
        groups = categories.get("data", {}).get("category_groups", [])
        for group in groups[:5]:
            print(f"\n{group.get('name')}:")
            for category in group.get("categories", [])[:5]:
                print("-", category.get("name"))

        print("\nTesting get_scheduled_transactions()...")
        scheduled = client.get_scheduled_transactions()
        for txn in scheduled.get("data", {}).get("scheduled_transactions", [])[:10]:
            amt = ynab_amount_to_dollars(txn.get("amount", 0))
            print("-", txn.get("date_next"), "|", txn.get("payee_name"), "|", amt)
