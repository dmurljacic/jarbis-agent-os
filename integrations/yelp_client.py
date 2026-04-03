import os
import requests
from dotenv import load_dotenv

load_dotenv()


class YelpClient:
    def __init__(self):
        self.api_key = os.getenv("YELP_API_KEY")
        if not self.api_key:
            raise ValueError("Missing YELP_API_KEY")
        self.base_url = "https://api.yelp.com/v3"

    def search_businesses(self, term: str, location: str, limit: int = 5):
        url = f"{self.base_url}/businesses/search"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
        }
        params = {
            "term": term,
            "location": location,
            "limit": limit,
        }

        response = requests.get(url, headers=headers, params=params, timeout=20)
        response.raise_for_status()
        return response.json()

    def business_details(self, business_id: str):
        url = f"{self.base_url}/businesses/{business_id}"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
        }

        response = requests.get(url, headers=headers, timeout=20)
        response.raise_for_status()
        return response.json()


if __name__ == "__main__":
    client = YelpClient()

    print("Testing landscapers in Norwalk, CT...")
    data = client.search_businesses("landscapers", "Norwalk, CT", limit=5)
    for biz in data.get("businesses", []):
        name = biz.get("name")
        rating = biz.get("rating")
        address = " ".join(biz.get("location", {}).get("display_address", []))
        print("-", name, "|", rating, "|", address)

    print("\nTesting pizza in Norwalk, CT...")
    data = client.search_businesses("pizza", "Norwalk, CT", limit=5)
    for biz in data.get("businesses", []):
        name = biz.get("name")
        rating = biz.get("rating")
        address = " ".join(biz.get("location", {}).get("display_address", []))
        print("-", name, "|", rating, "|", address)
