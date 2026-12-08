import uuid
import requests
from typing import Any, Dict, List, Optional
from app.core.config import settings
from .base import BaseBrokerAdapter


class OpenAlgoAdapter(BaseBrokerAdapter):
    """OpenAlgo API broker adapter supporting explicit PAPER simulation and LIVE HTTP mode."""

    def __init__(self):
        self.api_url = ""
        self.api_key = ""
        self.headers: Dict[str, str] = {}
        self.connected = False

    def connect(self, credentials: Dict[str, Any]) -> bool:
        self.api_url = str(credentials.get("api_url", "http://localhost:5000/api")).rstrip("/")
        self.api_key = str(credentials.get("api_key", "")).strip()
        if not self.api_key:
            return False

        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        if settings.EXECUTION_MODE.upper() == "LIVE":
            res = requests.get(f"{self.api_url}/health", headers=self.headers, timeout=5)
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
            raise RuntimeError("OpenAlgo adapter is not connected.")

        payload = {
            "symbol": symbol,
            "action": direction,
            "quantity": qty,
            "order_type": order_type,
            "price": price,
            "trigger_price": trigger_price,
        }
        if settings.EXECUTION_MODE.upper() == "LIVE":
            res = requests.post(f"{self.api_url}/orders", json=payload, headers=self.headers, timeout=5)
            res.raise_for_status()
            data = res.json()
            return {
                "broker_order_id": data.get("id"),
                "status": "SUBMITTED",
                "is_simulated": False,
                "execution_mode": "LIVE",
                "message": "Order submitted to OpenAlgo endpoint.",
                "price": price,
            }

        order_id = f"SIM_OA_{uuid.uuid4().hex[:10].upper()}"
        return {
            "broker_order_id": order_id,
            "status": "SIMULATED",
            "is_simulated": True,
            "execution_mode": "PAPER",
            "message": "Simulated paper fill (EXECUTION_MODE=PAPER; no live OpenAlgo order sent).",
            "price": price or 100.0,
        }

    def cancel_order(self, order_id: str) -> bool:
        return self.connected and bool(order_id)

    def get_positions(self) -> List[Dict[str, Any]]:
        return []

    def get_margins(self) -> Dict[str, Any]:
        return {"available": 100000.0, "utilized": 0.0, "total": 100000.0}

    def get_order_status(self, order_id: str) -> str:
        return "SIMULATED" if order_id.startswith("SIM_") else "UNKNOWN"
