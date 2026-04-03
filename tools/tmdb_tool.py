import os
import requests
from dotenv import load_dotenv
from tools.tool_registry import register_tool

load_dotenv()

TMDB_KEY = os.getenv("TMDB_API_KEY")


def get_popular_movies():

    if not TMDB_KEY:
        raise Exception("TMDB_API_KEY not found in .env")

    url = "https://api.themoviedb.org/3/movie/popular"

    params = {
        "api_key": TMDB_KEY
    }

    r = requests.get(url, params=params)

    data = r.json()

    if "results" not in data:
        print("TMDB ERROR RESPONSE:")
        print(data)
        raise Exception("TMDB API did not return results")

    movies = []

    for m in data["results"][:5]:
        movies.append({
            "title": m["title"],
            "rating": m["vote_average"],
            "release_date": m["release_date"]
        })

    return movies


register_tool("get_popular_movies", get_popular_movies)
