import importlib.util
import json
import logging
import os
import re
from typing import Any, Dict, Type
from app.core.plugin_manager import validate_python_ast

logger = logging.getLogger(__name__)
STRATEGY_NAME_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


class DynamicStrategyLoader:
    """
    Dynamic strategy loader.
    Loads strategy modules from the canonical engine/strategies directory after
    path-confinement and static AST validation (not an OS-level VM sandbox).
    """
    def __init__(self, strategies_dir: str = "/app/strategies"):
        if not os.path.exists(strategies_dir):
            engine_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
            self.strategies_dir = os.path.join(engine_root, "strategies")
        else:
            self.strategies_dir = strategies_dir

    def list_strategies(self) -> list[Dict[str, Any]]:
        """Scans canonical strategies directory and reads metadata files."""
        results = []
        if not os.path.exists(self.strategies_dir):
            return results

        for item in os.listdir(self.strategies_dir):
            item_path = os.path.join(self.strategies_dir, item)
            if os.path.isdir(item_path):
                metadata_path = os.path.join(item_path, "metadata.json")
                if os.path.exists(metadata_path):
                    try:
                        with open(metadata_path, "r", encoding="utf-8") as f:
                            meta = json.load(f)
                        meta["path"] = item_path
                        results.append(meta)
                    except Exception as e:
                        logger.error(f"Error reading strategy metadata {item}: {e}")
        return results

    def load_strategy_class(self, name: str) -> Type[Any]:
        """
        Dynamically imports a validated strategy class from engine/strategies.
        """
        if not STRATEGY_NAME_RE.match(name):
            raise ValueError("Invalid strategy identifier.")

        root_real = os.path.realpath(self.strategies_dir)
        strat_path = os.path.realpath(os.path.join(root_real, name, "strategy.py"))
        if os.path.commonpath([root_real, strat_path]) != root_real or not os.path.exists(strat_path):
            fallback_path = os.path.realpath(os.path.join(root_real, f"{name.lower()}.py"))
            if os.path.commonpath([root_real, fallback_path]) != root_real or not os.path.exists(fallback_path):
                raise FileNotFoundError(f"Strategy file not found for: {name}")
            strat_path = fallback_path

        with open(strat_path, "r", encoding="utf-8") as f:
            validate_python_ast(f.read(), filename=strat_path)

        module_name = f"strategies.{name}"
        spec = importlib.util.spec_from_file_location(module_name, strat_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"Could not load spec for {name}")

        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)

        for attr in dir(module):
            cls = getattr(module, attr)
            if isinstance(cls, type) and cls.__name__ != "BaseStrategy" and "Strategy" in cls.__name__:
                return cls

        raise AttributeError(f"Could not find strategy class in module {name}")


# Backward-compatible export alias (avoid claiming VM sandbox isolation)
StrategySandboxLoader = DynamicStrategyLoader
