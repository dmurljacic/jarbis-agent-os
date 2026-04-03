def handle_home(user_input: str):
    text = user_input.lower()

    if any(word in text for word in ["yard", "lawn", "mow", "grass", "mulch"]):
        return (
            "I can help with yard planning, but the weather-based yard tools are not connected yet. "
            "The next step is wiring in weather data for mowing and seasonal recommendations."
        )

    if any(word in text for word in ["plumber", "electrician", "hvac", "contractor", "repair", "project", "paint"]):
        return (
            "I can help with home projects and service-provider lookup, but the local search and project-cost tools still need to be added."
        )

    return "Home agent is connected, but weather, contractor search, and project-cost tools still need to be added."
