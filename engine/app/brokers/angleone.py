import logging
import uuid
from typing import Any, Dict, List, Optional
from app.core.config import settings
from .base import BaseBrokerAdapter

logger = logging.getLogger(__name__)


class AngelOneAdapter(BaseBrokerAdapter):
    """Broker adapter for AngelOne SmartAPI supporting honest PAPER simulation."""

    def __init__(self):
        self.api_key = ""
        self.client_code = ""
        self.connected = False

    def connect(self, credentials: Dict[str, Any]) -> bool:
        self.api_key = str(credentials.get("api_key", "")).strip()
        self.client_code = str(credentials.get("client_code", "") or credentials.get("access_token", "")).strip()
        if not self.api_key or not self.client_code:
            return False
        if settings.EXECUTION_MODE.upper() == "LIVE":
            raise NotImplementedError("AngelOne LIVE HTTP order execution requires SmartAPI session token integration.")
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
            raise RuntimeError("AngelOne adapter is not connected.")
        if settings.EXECUTION_MODE.upper() == "LIVE":
            raise NotImplementedError("AngelOne LIVE order placement is not enabled.")

        order_id = f"SIM_AO_{uuid.uuid4().hex[:10].upper()}"
        logger.info(f"Simulated AngelOne order: {direction} {qty} {symbol} ({order_type})")
        return {
            "broker_order_id": order_id,
            "order_id": order_id,
            "status": "SIMULATED",
            "is_simulated": True,
            "execution_mode": "PAPER",
            "symbol": symbol,
            "direction": direction,
            "qty": qty,
            "price": price or 150.0,
            "message": "Simulated paper fill (EXECUTION_MODE=PAPER; no live AngelOne order sent).",
        }

    def cancel_order(self, order_id: str) -> bool:
        return self.connected and bool(order_id)

    def get_positions(self) -> List[Dict[str, Any]]:
        return []

    def get_margins(self) -> Dict[str, Any]:
        return {"available": 100000.0, "utilized": 0.0, "total": 100000.0}

    def get_order_status(self, order_id: str) -> str:
        return "SIMULATED" if order_id.startswith("SIM_") else "UNKNOWN"
