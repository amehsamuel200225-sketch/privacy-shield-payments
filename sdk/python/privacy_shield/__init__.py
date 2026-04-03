"""
Privacy-Shield Payments — Python SDK
Phase 5: Enterprise API client

Install: pip install privacy-shield-sdk
(Published to PyPI in Phase 5 mainnet launch)

Usage:
    from privacy_shield import PrivacyShieldClient

    client = PrivacyShieldClient(api_key="ps_live_...")
    payment = client.payments.send(
        from_address="G...",
        to_address="G...",
        amount="100.00",
    )
    confirmed = client.payments.wait_for_confirmation(payment["paymentId"])
"""

from __future__ import annotations

import time
import hashlib
import secrets
from dataclasses import dataclass, field
from typing import Any, Optional
try:
    import urllib.request as urllib_request
    import urllib.error as urllib_error
    import json as _json
except ImportError:
    pass


DEFAULT_BASE_URL = "https://api.privacy-shield.xyz"


# ── Exceptions ────────────────────────────────────────────────────────────────

class PrivacyShieldError(Exception):
    def __init__(self, message: str, status_code: int = 0, data: Any = None):
        super().__init__(message)
        self.status_code = status_code
        self.data = data


# ── Client ────────────────────────────────────────────────────────────────────

class PrivacyShieldClient:
    """
    Synchronous client for the Privacy-Shield Payments API.

    For async usage, use PrivacyShieldAsyncClient (requires httpx).
    """

    def __init__(
        self,
        api_key: str,
        base_url: str = DEFAULT_BASE_URL,
        timeout: int = 30,
    ):
        self.api_key  = api_key
        self.base_url = base_url.rstrip("/")
        self.timeout  = timeout
        self.payments = PaymentsAPI(self)
        self.keys     = KeysAPI(self)

    def health_check(self) -> dict:
        return self._request("GET", "/api/health")

    def _request(
        self,
        method: str,
        path: str,
        body: Optional[dict] = None,
    ) -> dict:
        url  = self.base_url + path
        data = _json.dumps(body).encode() if body else None

        req = urllib_request.Request(
            url,
            data=data,
            method=method,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
                "User-Agent": "privacy-shield-python-sdk/0.1.0",
            },
        )

        try:
            with urllib_request.urlopen(req, timeout=self.timeout) as resp:
                return _json.loads(resp.read().decode())
        except urllib_error.HTTPError as e:
            error_body = {}
            try:
                error_body = _json.loads(e.read().decode())
            except Exception:
                pass
            raise PrivacyShieldError(
                error_body.get("error", str(e)),
                status_code=e.code,
                data=error_body,
            )


# ── Payments API ──────────────────────────────────────────────────────────────

class PaymentsAPI:
    def __init__(self, client: PrivacyShieldClient):
        self._client = client

    def send(
        self,
        from_address: str,
        to_address: str,
        amount: str,
        idempotency_key: Optional[str] = None,
        webhook_url: Optional[str] = None,
        memo: Optional[str] = None,
    ) -> dict:
        """Send a single private USDC payment."""
        payload: dict = {"from": from_address, "to": to_address, "amount": amount}
        if idempotency_key: payload["idempotencyKey"] = idempotency_key
        if webhook_url:     payload["webhookUrl"]     = webhook_url
        if memo:            payload["memo"]           = memo
        return self._client._request("POST", "/v1/payments", payload)

    def batch(
        self,
        payments: list[dict],
        webhook_url: Optional[str] = None,
    ) -> dict:
        """Send up to 50 payments in a single request."""
        payload: dict = {"payments": payments}
        if webhook_url: payload["webhookUrl"] = webhook_url
        return self._client._request("POST", "/v1/payments/batch", payload)

    def get(self, payment_id: str) -> dict:
        """Get payment status by ID."""
        return self._client._request("GET", f"/v1/payments/{payment_id}")

    def wait_for_confirmation(
        self,
        payment_id: str,
        timeout_seconds: int = 60,
        poll_interval: float = 2.0,
    ) -> dict:
        """Poll until payment is confirmed or failed (raises on timeout)."""
        deadline = time.time() + timeout_seconds
        while time.time() < deadline:
            payment = self.get(payment_id)
            if payment["status"] in ("confirmed", "failed"):
                return payment
            time.sleep(poll_interval)
        raise PrivacyShieldError(
            f"Payment {payment_id} not confirmed within {timeout_seconds}s",
            status_code=408,
        )


# ── Keys API ──────────────────────────────────────────────────────────────────

class KeysAPI:
    def __init__(self, client: PrivacyShieldClient):
        self._client = client

    def list(self) -> list[dict]:
        return self._client._request("GET", "/v1/keys").get("keys", [])

    def create(self, name: str, expires_in_days: Optional[int] = None) -> dict:
        payload: dict = {"name": name}
        if expires_in_days: payload["expiresInDays"] = expires_in_days
        return self._client._request("POST", "/v1/keys", payload)

    def revoke(self, key_id: int) -> None:
        self._client._request("DELETE", f"/v1/keys/{key_id}")
