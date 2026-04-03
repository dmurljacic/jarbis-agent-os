import os
import requests
from dotenv import load_dotenv

load_dotenv()


class TMDBClient:
    def __init__(self):
        self.api_key = os.getenv("TMDB_API_KEY")
        if not self.api_key:
            raise ValueError("Missing TMDB_API_KEY")
        self.base_url = "https://api.themoviedb.org/3"

    def trending_movies(self, time_window: str = "week"):
        url = f"{self.base_url}/trending/movie/{time_window}"
        params = {"api_key": self.api_key}
        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()

    def trending_tv(self, time_window: str = "week"):
        url = f"{self.base_url}/trending/tv/{time_window}"
        params = {"api_key": self.api_key}
        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()

    def search_multi(self, query: str):
        url = f"{self.base_url}/search/multi"
        params = {
            "api_key": self.api_key,
            "query": query
        }
        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()


if __name__ == "__main__":
    client = TMDBClient()

    print("Testing trending movies...")
    movies = client.trending_movies()
    for item in movies.get("results", [])[:5]:
        print("-", item.get("title"), "|", item.get("release_date"))

    print("\nTesting trending TV...")
    tv = client.trending_tv()
    for item in tv.get("results", [])[:5]:
        print("-", item.get("name"), "|", item.get("first_air_date"))

    print("\nTesting multi search for 'Severance'...")
    results = client.search_multi("Severance")
    for item in results.get("results", [])[:5]:
        media_type = item.get("media_type")
        name = item.get("title") or item.get("name")
        date = item.get("release_date") or item.get("first_air_date")
        print("-", media_type, "|", name, "|", date)
