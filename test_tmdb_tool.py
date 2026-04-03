from tools.tmdb_tool import get_popular_movies

movies = get_popular_movies()

for m in movies:
    print(m["title"], "-", m["rating"])
