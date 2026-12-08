from .base import BaseBrokerAdapter
from .openalgo import OpenAlgoAdapter
from .zerodha import ZerodhaKiteAdapter
from .dhan import DhanAdapter
from .angleone import AngelOneAdapter


def get_broker_adapter(broker_name: str) -> BaseBrokerAdapter:
    name = broker_name.strip().upper()
    if name == "OPENALGO":
        return OpenAlgoAdapter()
    if name in ("ZERODHA", "KITE"):
        return ZerodhaKiteAdapter()
    if name == "DHAN":
        return DhanAdapter()
    if name == "ANGELONE":
        return AngelOneAdapter()
    raise ValueError(f"Unsupported broker adapter: '{broker_name}'. Supported: ZERODHA, DHAN, OPENALGO, ANGELONE.")
