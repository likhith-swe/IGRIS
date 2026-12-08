import uuid
import requests
from typing import Any, Dict, List, Optional
from app.core.config import settings
from .base import BaseBrokerAdapter


class ZerodhaKiteAdapter(BaseBrokerAdapter):
    """Zerodha Kite Connect broker adapter supporting explicit PAPER simulation and LIVE HTTP mode."""

    def __init__(self):
        self.api_key = ""
        self.access_token = ""
        self.headers: Dict[str, str] = {}
        self.connected = False

    def connect(self, credentials: Dict[str, Any]) -> bool:
        self.api_key = str(credentials.get("api_key", "")).strip()
        self.access_token = str(credentials.get("access_token", "")).strip()
        if not self.api_key or not self.access_token:
            return False

        self.headers = {
            "X-Kite-Version": "3",
            "Authorization": f"token {self.api_key}:{self.access_token}",
            "Content-Type": "application/x-www-form-urlencoded",
        }
        if settings.EXECUTION_MODE.upper() == "LIVE":
            res = requests.get("https://api.kite.trade/user/profile", headers=self.headers, timeout=5)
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
            raise RuntimeError("Zerodha adapter is not connected.")

        if settings.EXECUTION_MODE.upper() == "LIVE":
            payload = {
                "tradingsymbol": symbol,
                "exchange": "NFO",
                "transaction_type": direction,
                "order_type": order_type,
                "quantity": qty,
                "product": "MIS",
                "variety": "regular",
            }
            if price is not None:
                payload["price"] = price
            if trigger_price is not None:
                payload["trigger_price"] = trigger_price
            res = requests.post("https://api.kite.trade/orders/regular", data=payload, headers=self.headers, timeout=5)
            res.raise_for_status()
            data = res.json().get("data", {})
            return {
                "broker_order_id": data.get("order_id"),
                "status": "SUBMITTED",
                "is_simulated": False,
                "execution_mode": "LIVE",
                "message": "Order submitted to Zerodha Kite Connect.",
                "price": price,
            }

        order_id = f"SIM_KITE_{uuid.uuid4().hex[:10].upper()}"
        return {
            "broker_order_id": order_id,
            "status": "SIMULATED",
            "is_simulated": True,
            "execution_mode": "PAPER",
            "message": "Simulated paper fill (EXECUTION_MODE=PAPER; no live Zerodha order sent).",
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
