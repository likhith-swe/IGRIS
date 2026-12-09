from .base import BaseStrategy
from .igris import IgrisStrategy
from .momentum_catcher import MomentumCatcherStrategy

def load_strategy(strategy_name: str, params: dict) -> BaseStrategy:
    name_clean = strategy_name.lower().replace(" ", "_").strip()
    if "igris" in name_clean:
        return IgrisStrategy(strategy_name, params)
    if "momentum" in name_clean:
        return MomentumCatcherStrategy(strategy_name, params)
    return BaseStrategy(strategy_name, params)
