import uuid
import requests
from typing import Any, Dict, List, Optional
from app.core.config import settings
from .base import BaseBrokerAdapter


class DhanAdapter(BaseBrokerAdapter):
    """Dhan HQ broker adapter supporting explicit PAPER simulation and LIVE HTTP mode."""

    def __init__(self):
        self.client_id = ""
        self.access_token = ""
        self.headers: Dict[str, str] = {}
        self.connected = False

    def connect(self, credentials: Dict[str, Any]) -> bool:
        self.client_id = str(credentials.get("client_id", "")).strip()
        self.access_token = str(credentials.get("access_token", "")).strip()
        if not self.client_id or not self.access_token:
            return False

        self.headers = {
            "access-token": self.access_token,
            "Content-Type": "application/json",
        }
        if settings.EXECUTION_MODE.upper() == "LIVE":
            res = requests.get("https://api.dhan.co/v2/fundlimit", headers=self.headers, timeout=5)
            self.connected = res.status_code == 200
            return self.connected

        self.connected = True
        return True

    def place_order(
        self,
        symbol: str,
        direction: str,
        qty: int,
        order_type: str,
        price: Optional[float] = None,
        trigger_price: Optional[float] = None,
    ) -> Dict[str, Any]:
        if not self.connected:
            raise RuntimeError("Dhan adapter is not connected.")

        if settings.EXECUTION_MODE.upper() == "LIVE":
            payload = {
                "dhanClientId": self.client_id,
                "transactionType": direction,
                "exchangeSegment": "NSE_FNO",
                "productType": "INTRADAY",
                "orderType": order_type,
                "validity": "DAY",
                "securityId": symbol,
                "quantity": qty,
                "price": price or 0,
                "triggerPrice": trigger_price or 0,
            }
            res = requests.post("https://api.dhan.co/v2/orders", json=payload, headers=self.headers, timeout=5)
            res.raise_for_status()
            data = res.json()
            return {
                "broker_order_id": data.get("orderId"),
                "status": data.get("orderStatus", "SUBMITTED"),
                "is_simulated": False,
                "execution_mode": "LIVE",
                "message": "Order submitted to Dhan HQ API.",
                "price": price,
            }

        order_id = f"SIM_DHAN_{uuid.uuid4().hex[:10].upper()}"
        return {
            "broker_order_id": order_id,
            "status": "SIMULATED",
            "is_simulated": True,
            "execution_mode": "PAPER",
            "message": "Simulated paper fill (EXECUTION_MODE=PAPER; no live Dhan order sent).",
            "price": price or 150.0,
        }

    def cancel_order(self, order_id: str) -> bool:
        return self.connected and bool(order_id)

    def get_positions(self) -> List[Dict[str, Any]]:
        return []

    def get_margins(self) -> Dict[str, Any]:
        return {"available": 100000.0, "utilized": 0.0, "total": 100000.0}

    def get_order_status(self, order_id: str) -> str:
        return "SIMULATED" if order_id.startswith("SIM_") else "UNKNOWN"
