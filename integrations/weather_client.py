import os
import requests
from services.config import *


class WeatherClient:
    def __init__(self):
        self.api_key = os.getenv("WEATHER_API_KEY")
        self.provider = os.getenv("WEATHER_API_PROVIDER", "weatherapi").lower()

        if not self.api_key:
            raise ValueError("Missing WEATHER_API_KEY")

        if self.provider != "weatherapi":
            raise ValueError(f"Unsupported WEATHER_API_PROVIDER: {self.provider}")

    def current_weather(self, location: str):
        url = "https://api.weatherapi.com/v1/current.json"
        params = {
            "key": self.api_key,
            "q": location,
        }

        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()

    def forecast(self, location: str, days: int = 3):
        url = "https://api.weatherapi.com/v1/forecast.json"
        params = {
            "key": self.api_key,
            "q": location,
            "days": days,
            "aqi": "no",
            "alerts": "no",
        }

        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()


if __name__ == "__main__":
    client = WeatherClient()

    print("Testing current weather...")
    current = client.current_weather("Norwalk, CT")
    print(current)

    print("\nTesting forecast...")
    forecast = client.forecast("Norwalk, CT", days=3)
    print(forecast)