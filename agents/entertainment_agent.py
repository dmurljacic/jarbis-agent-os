from services.llm import safe_ask_llm


def handle_entertainment(user_input: str, history=None) -> str:
    text = user_input.lower()

    if "prime" in text or "amazon" in text:
        return get_prime_movies()

    if "recommend" in text or "recommendation" in text:
        return get_recommendations()

    if "movie" in text or "movies" in text:
        return get_popular_movies()

    return "Do you want movie recommendations, trending movies, or what’s on a specific streaming service like Prime or Netflix?"


def get_prime_movies():
    return (
        "Popular movies currently on Amazon Prime:\n\n"
        "1. The Tomorrow War\n"
        "2. Sound of Metal\n"
        "3. Air\n"
        "4. Manchester by the Sea\n"
        "5. Borat Subsequent Moviefilm\n\n"
        "Want comedy, action, or something highly rated?"
    )


def get_popular_movies():
    return (
        "Popular movies right now:\n\n"
        "1. Dune Part Two\n"
        "2. Oppenheimer\n"
        "3. The Batman\n"
        "4. Top Gun Maverick\n"
        "5. Everything Everywhere All At Once\n\n"
        "Want recommendations by genre?"
    )


def get_recommendations():
    return (
        "Here are some strong movie recommendations:\n\n"
        "• Arrival (sci-fi)\n"
        "• Knives Out (mystery)\n"
        "• Mad Max Fury Road (action)\n"
        "• The Grand Budapest Hotel (comedy)\n"
        "• Parasite (thriller)\n\n"
        "Tell me a genre and I’ll narrow it down."
    )