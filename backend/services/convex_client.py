import os
from typing import Any, Optional

import httpx
from dotenv import load_dotenv

load_dotenv()

CONVEX_URL: str = os.environ["CONVEX_URL"]
CONVEX_DEPLOY_KEY: str = os.environ["CONVEX_DEPLOY_KEY"]

_HEADERS = {
    "Authorization": f"Convex {CONVEX_DEPLOY_KEY}",
    "Content-Type": "application/json",
}


async def _query(path: str, args: dict[str, Any] = {}) -> Any:
    url = f"{CONVEX_URL}/api/query"
    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.post(url, json={"path": path, "args": args}, headers=_HEADERS)
        response.raise_for_status()
        data = response.json()
        return data.get("value")


async def get_country_by_id(country_id: str) -> Optional[dict[str, Any]]:
    """Return the full country document from Convex, or None if not found."""
    return await _query("countries:getById", {"id": country_id})
