"""Casino Slot API Integration — Python 3.11+ reference client.

Seamless wallet: launch URL builder + webhook signature verification.
Base URL and secret key come from environment variables (placeholders).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
from typing import Any, Callable
from urllib.parse import urlencode


class SlotApiClient:
    def __init__(self, base_url: str, secret_key: str, timeout: int = 10) -> None:
        if not base_url or not secret_key:
            raise ValueError("base_url and secret_key are required")
        self._base_url = base_url.rstrip("/")
        self._secret_key = secret_key.encode()
        self._timeout = timeout

    def create_launch_url(self, payload: dict[str, Any]) -> str:
        required = ("player_id", "game_id", "currency", "locale")
        for field in required:
            if not payload.get(field):
                raise ValueError(f"missing field: {field}")

        payload = {**payload, "timestamp": int(time.time())}
        payload["signature"] = self._sign(payload)
        return f"{self._base_url}/launch?{urlencode(payload)}"

    def verify_webhook(self, raw_body: bytes, signature_header: str) -> bool:
        computed = hmac.new(self._secret_key, raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(computed, signature_header)

    def handle_transaction(
        self,
        tx: dict[str, Any],
        wallet_handler: Callable[[dict[str, Any]], float],
    ) -> dict[str, Any]:
        required = (
            "transaction_id",
            "round_id",
            "player_id",
            "action",
            "bet_amount",
            "win_amount",
            "currency",
        )
        missing = [f for f in required if f not in tx]
        if missing:
            raise ValueError(f"missing transaction fields: {missing}")

        balance = wallet_handler(tx)
        return {
            "status": "OK",
            "transaction_id": tx["transaction_id"],
            "balance": balance,
            "currency": tx["currency"],
        }

    def _sign(self, payload: dict[str, Any]) -> str:
        canonical = json.dumps(payload, separators=(",", ":"), sort_keys=True)
        return hmac.new(self._secret_key, canonical.encode(), hashlib.sha256).hexdigest()


if __name__ == "__main__":
    client = SlotApiClient(
        base_url=os.getenv("SLOT_API_BASE_URL", "YOUR_API_BASE_URL"),
        secret_key=os.getenv("SLOT_API_SECRET", "YOUR_SECRET_KEY"),
    )

    print(client.create_launch_url({
        "player_id": "usr_104928",
        "game_id": "wanted_dead_or_a_wild",
        "currency": "USDT",
        "locale": "en",
    }))