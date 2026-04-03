import os
import requests
from dotenv import load_dotenv

load_dotenv()


class GooglePlacesClient:
    def __init__(self):
        self.api_key = os.getenv("GOOGLE_MAPS_API_KEY")
        if not self.api_key:
            raise ValueError("Missing GOOGLE_MAPS_API_KEY")
        self.base_url = "https://maps.googleapis.com/maps/api/place"

    def text_search(self, query: str):
        url = f"{self.base_url}/textsearch/json"
        params = {
            "query": query,
            "key": self.api_key,
        }
        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()

    def nearby_search(self, location: str, radius: int, keyword: str = None):
        url = f"{self.base_url}/nearbysearch/json"
        params = {
            "location": location,
            "radius": radius,
            "key": self.api_key,
        }
        if keyword:
            params["keyword"] = keyword

        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()


if __name__ == "__main__":
    client = GooglePlacesClient()

    print("Testing text search for plumbers in Norwalk, CT...")
    results = client.text_search("plumbers in Norwalk, CT")
    for place in results.get("results", [])[:5]:
        print("-", place.get("name"), "|", place.get("formatted_address"))

    print("\nTesting text search for grocery stores in Norwalk, CT...")
    results = client.text_search("grocery stores in Norwalk, CT")
    for place in results.get("results", [])[:5]:
        print("-", place.get("name"), "|", place.get("formatted_address"))
