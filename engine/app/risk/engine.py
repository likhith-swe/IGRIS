import json
import logging
import os
import tempfile
from datetime import date, datetime, timezone
from typing import Any, Dict, Optional

import redis
from app.core.config import settings

logger = logging.getLogger(__name__)


class RiskEngine:
    """
    Persistent Risk Engine Service.
    Enforces trading limits, position sizing, circuit breakers, and a shared
    Redis-backed (with atomic local-file fallback) kill switch.
    """
    KILL_SWITCH_KEY = "igris:risk:kill_switch"
    DAILY_STATE_PREFIX = "igris:risk:daily:"

    def __init__(self, state_file: Optional[str] = None):
        if state_file:
            self._state_file = state_file
        else:
            self._state_file = os.path.join(tempfile.gettempdir(), "igris_risk_state.json")
        self._redis: Optional[redis.Redis] = None
        self.news_blackout_active = False

    def _get_redis(self) -> Optional[redis.Redis]:
        if self._redis is None:
            try:
                client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True, socket_connect_timeout=0.5)
                client.ping()
                self._redis = client
            except Exception:
                return None
        else:
            try:
                self._redis.ping()
            except Exception:
                self._redis = None
        return self._redis

    def _read_file_state(self) -> Dict[str, Any]:
        if not os.path.exists(self._state_file):
            return {"kill_switch_active": False, "daily": {}}
        try:
            with open(self._state_file, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {"kill_switch_active": False, "daily": {}}

    def _write_file_state(self, state: Dict[str, Any]) -> None:
        tmp_path = f"{self._state_file}.tmp"
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(state, f)
        os.replace(tmp_path, self._state_file)

    @property
    def kill_switch_active(self) -> bool:
        return bool(self.get_kill_switch_state().get("active", False))

    @kill_switch_active.setter
    def kill_switch_active(self, value: bool) -> None:
        self.set_kill_switch_state(bool(value), reason="Manual toggle" if value else None)

    def get_kill_switch_state(self) -> Dict[str, Any]:
        file_state = self._read_file_state()
        active = bool(file_state.get("kill_switch_active", False))
        reason = file_state.get("kill_reason")
        at = file_state.get("kill_at")

        r = self._get_redis()
        if r is not None:
            val = r.get(self.KILL_SWITCH_KEY)
            if val is not None:
                active = val == "1"
            meta_raw = r.get(f"{self.KILL_SWITCH_KEY}:meta")
            if meta_raw:
                try:
                    meta = json.loads(meta_raw)
                    reason = meta.get("reason")
                    at = meta.get("at")
                except Exception:
                    pass

        return {
            "active": active,
            "reason": reason if active else None,
            "at": at if active else None,
        }

    def set_kill_switch_state(self, active: bool, reason: Optional[str] = None) -> Dict[str, Any]:
        is_active = bool(active)
        ts = datetime.now(timezone.utc).isoformat() if is_active else None
        clean_reason = (reason or "Manual emergency stop")[:200] if is_active else None

        r = self._get_redis()
        if r is not None:
            r.set(self.KILL_SWITCH_KEY, "1" if is_active else "0")
            r.set(f"{self.KILL_SWITCH_KEY}:meta", json.dumps({"reason": clean_reason, "at": ts}))

        state = self._read_file_state()
        state["kill_switch_active"] = is_active
        state["kill_reason"] = clean_reason
        state["kill_at"] = ts
        self._write_file_state(state)
        return {"active": is_active, "reason": clean_reason, "at": ts}

    def get_daily_stats(self, available_capital: float = 100000.0, used_margin: float = 0.0) -> Dict[str, float]:
        today_key = date.today().isoformat()
        daily_loss = 0.0
        r = self._get_redis()
        if r is not None:
            raw = r.get(f"{self.DAILY_STATE_PREFIX}{today_key}")
            if raw:
                try:
                    parsed = json.loads(raw)
                    daily_loss = float(parsed.get("daily_loss", 0.0))
                except Exception:
                    pass
        else:
            state = self._read_file_state()
            day_data = state.get("daily", {}).get(today_key, {})
            daily_loss = float(day_data.get("daily_loss", 0.0))

        total_cap = max(available_capital + used_margin, 1.0)
        portfolio_heat = round((used_margin / total_cap) * 100.0, 2)
        return {
            "daily_loss": daily_loss,
            "portfolio_heat": portfolio_heat,
            "available_capital": available_capital,
        }

    def record_realized_pnl(self, pnl: float) -> float:
        """Tracks cumulative realized daily loss (positive number = loss magnitude)."""
        today_key = date.today().isoformat()
        stats = self.get_daily_stats()
        new_loss = max(0.0, stats["daily_loss"] - pnl) if pnl < 0 else max(0.0, stats["daily_loss"] - pnl)
        r = self._get_redis()
        if r is not None:
            r.setex(f"{self.DAILY_STATE_PREFIX}{today_key}", 86400 * 2, json.dumps({"daily_loss": new_loss}))
        state = self._read_file_state()
        state.setdefault("daily", {})[today_key] = {"daily_loss": new_loss}
        self._write_file_state(state)
        return new_loss

    def validate_order(self, order: Dict[str, Any], risk_profile: Dict[str, Any], stats: Dict[str, Any]) -> Dict[str, Any]:
        """Validates order parameters against risk rules before passing to execution router."""
        if self.kill_switch_active:
            return {"approved": False, "reason": "MASTER_KILL_SWITCH_ACTIVE"}

        if self.news_blackout_active:
            return {"approved": False, "reason": "NEWS_BLACKOUT_WINDOW"}

        current_loss = float(stats.get("daily_loss", 0.0))
        max_daily_loss = float(risk_profile.get("max_daily_loss", 5000.0))
        if current_loss >= max_daily_loss:
            return {"approved": False, "reason": "BREACH_DAILY_LOSS_LIMIT"}

        available_capital = float(stats.get("available_capital", 0.0))
        margin_required = float(order.get("margin_required", 0.0))
        if available_capital <= 0 or margin_required > available_capital:
            return {"approved": False, "reason": "INSUFFICIENT_AVAILABLE_CAPITAL"}

        current_heat = float(stats.get("portfolio_heat", 0.0))
        max_heat = float(risk_profile.get("max_portfolio_heat", 70.0))
        allocated_pct = (margin_required / available_capital) * 100.0
        if (current_heat + allocated_pct) > max_heat:
            return {"approved": False, "reason": "BREACH_MAX_PORTFOLIO_HEAT"}

        qty = int(order.get("qty", 0))
        max_qty = int(risk_profile.get("max_position_qty", 500))
        if qty <= 0 or qty > max_qty:
            return {"approved": False, "reason": "BREACH_MAX_POSITION_LIMIT"}

        return {"approved": True, "reason": "RISK_PARAMETERS_OK"}

    def calculate_kelly_size(self, win_rate: float, avg_win: float, avg_loss: float, capital: float) -> float:
        if avg_loss == 0:
            return 0.0
        r = avg_win / avg_loss
        p = win_rate
        q = 1.0 - p
        kelly_fraction = (p * r - q) / r if r > 0 else 0.0
        scaled_fraction = max(0.0, min(0.3, kelly_fraction * 0.5))
        return round(capital * scaled_fraction, 2)

    def calculate_atr_size(self, atr: float, multiplier: float, capital: float, risk_pct: float, point_value: float = 1.0) -> int:
        if atr <= 0 or multiplier <= 0 or point_value <= 0:
            return 1
        risk_amount = capital * (risk_pct / 100.0)
        stop_distance = atr * multiplier
        qty = int(risk_amount / (stop_distance * point_value))
        return max(1, qty)


risk_engine = RiskEngine()
