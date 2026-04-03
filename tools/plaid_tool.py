import os
import plaid
from dotenv import load_dotenv
from plaid.api import plaid_api
from plaid.configuration import Configuration
from plaid.api_client import ApiClient
from tools.tool_registry import register_tool

load_dotenv()

PLAID_CLIENT_ID = os.getenv("PLAID_CLIENT_ID")
PLAID_SECRET = os.getenv("PLAID_SECRET")
PLAID_ENV = os.getenv("PLAID_ENV", "sandbox").lower()


def _get_host():
    if PLAID_ENV == "production":
        return plaid.Environment.Production
    if PLAID_ENV == "development":
        return plaid.Environment.Development
    return plaid.Environment.Sandbox


def get_plaid_client():
    configuration = Configuration(
        host=_get_host(),
        api_key={
            "clientId": PLAID_CLIENT_ID,
            "secret": PLAID_SECRET,
        },
    )
    api_client = ApiClient(configuration)
    return plaid_api.PlaidApi(api_client)


def test_connection():
    client = get_plaid_client()
    return client is not None

register_tool("test_plaid_connection", test_connection)
