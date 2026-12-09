import asyncio
import json
import os
import tempfile
import unittest
from jose import jwt

# Ensure deterministic test secrets before importing engine app
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-minimum-32-characters-long")
os.environ.setdefault("ENCRYPTION_KEY", "test-encryption-key-32-chars-ok")
os.environ.setdefault("EXECUTION_MODE", "PAPER")
os.environ.setdefault("ENABLE_PLUGIN_INSTALL", "false")

from app.backtest.engine import BacktestEngine
from app.backtest.monte_carlo import MonteCarloSimulator
from app.brokers import get_broker_adapter
from app.core.config import Settings, settings
from app.core.plugin_manager import PluginManager
from app.main import app
from app.risk.engine import RiskEngine


async def _asgi_request(method: str, path: str, headers=None, body: dict = None):
    raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
    req_headers = [(b"content-type", b"application/json")]
    if headers:
        for k, v in headers.items():
            req_headers.append((k.lower().encode("utf-8"), v.encode("utf-8")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "path": path,
        "raw_path": path.encode("utf-8"),
        "query_string": b"",
        "headers": req_headers,
        "server": ("testserver", 80),
        "client": ("127.0.0.1", 12345),
        "scheme": "http",
    }
    sent = False
    status_code = 500
    resp_chunks = []

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": raw_body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
        elif message["type"] == "http.response.body":
            resp_chunks.append(message.get("body", b""))

    await app(scope, receive, send)
    payload = json.loads(b"".join(resp_chunks).decode("utf-8"))
    return status_code, payload


def _call(method: str, path: str, headers=None, body: dict = None):
    return asyncio.run(_asgi_request(method, path, headers, body))


class TestSecurityAndQuantFixes(unittest.TestCase):
    def _auth_header(self):
        token = jwt.encode({"id": "user-1", "email": "op@igrisquant.com"}, settings.JWT_SECRET, algorithm="HS256")
        return {"Authorization": f"Bearer {token}"}

    def test_fail_fast_missing_jwt_secret(self):
        with self.assertRaises(ValueError):
            Settings(JWT_SECRET="", ENCRYPTION_KEY="valid-key")

    def test_engine_routes_require_jwt_auth(self):
        for method, path, body in [
            ("POST", "/broker/order", {"broker": "ZERODHA", "credentials": {}, "symbol": "NIFTY", "direction": "BUY", "qty": 50, "order_type": "MARKET"}),
            ("POST", "/engine/risk/kill-switch", None),
            ("POST", "/engine/plugins/install", {"category": "strategies", "name": "x", "files": {}, "metadata": {}}),
            ("GET", "/engine/plugins", None),
        ]:
            code, _ = _call(method, path, body=body)
            self.assertEqual(code, 401, f"{method} {path} should require auth")

    def test_http_exception_not_swallowed_into_500(self):
        headers = self._auth_header()
        # Missing broker credentials should return 401/400, never 500
        code, payload = _call(
            "POST",
            "/broker/order",
            headers=headers,
            body={"broker": "ZERODHA", "credentials": {}, "symbol": "NIFTY", "direction": "BUY", "qty": 50, "order_type": "MARKET"},
        )
        self.assertEqual(code, 401)
        self.assertIn("detail", payload)

        # Unsupported broker returns 400, not 500
        code2, _ = _call(
            "POST",
            "/broker/connect",
            headers=headers,
            body={"broker": "UNKNOWN_BROKER", "credentials": {"api_key": "k"}},
        )
        self.assertEqual(code2, 400)

    def test_plugin_install_disabled_and_traversal_blocked(self):
        headers = self._auth_header()
        code, _ = _call(
            "POST",
            "/engine/plugins/install",
            headers=headers,
            body={"category": "strategies", "name": "evil", "files": {"a.py": "x = 1"}, "metadata": {}},
        )
        self.assertEqual(code, 403)

        with tempfile.TemporaryDirectory() as tmpdir:
            pm = PluginManager(plugins_dir=tmpdir)
            with self.assertRaises(ValueError):
                pm.install_plugin("strategies", "../escape", {"x.py": "a=1"}, {})
            with self.assertRaises(ValueError):
                pm.install_plugin("strategies", "bad_code", {"../pwn.py": "a=1"}, {})
            with self.assertRaises(ValueError):
                pm.install_plugin("strategies", "rce_attempt", {"strat.py": "import os\nos.system('id')"}, {})
            ok = pm.install_plugin("strategies", "clean_strat", {"strat.py": "def signal(x):\n    return x * 2\n"}, {"name": "clean_strat"})
            self.assertTrue(ok)

    def test_persistent_kill_switch_and_real_risk_stats(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = os.path.join(tmpdir, "risk.json")
            r1 = RiskEngine(state_file=state_path)
            self.assertFalse(r1.kill_switch_active)
            r1.kill_switch_active = True

            # New instance shares persisted kill switch state
            r2 = RiskEngine(state_file=state_path)
            self.assertTrue(r2.kill_switch_active)
            check = r2.validate_order({"qty": 10, "margin_required": 1000}, {"max_daily_loss": 5000}, {"available_capital": 100000, "daily_loss": 0, "portfolio_heat": 0})
            self.assertFalse(check["approved"])
            self.assertEqual(check["reason"], "MASTER_KILL_SWITCH_ACTIVE")

    def test_brokers_report_simulated_in_paper_mode(self):
        for name, creds in [
            ("ZERODHA", {"api_key": "k", "access_token": "t"}),
            ("DHAN", {"client_id": "c", "access_token": "t"}),
            ("OPENALGO", {"api_key": "k"}),
            ("ANGELONE", {"api_key": "k", "client_code": "c"}),
        ]:
            adapter = get_broker_adapter(name)
            self.assertFalse(adapter.connect({}))
            self.assertTrue(adapter.connect(creds))
            res = adapter.place_order("NIFTY", "BUY", 50, "MARKET", price=120.0)
            self.assertEqual(res["status"], "SIMULATED")
            self.assertTrue(res["is_simulated"])

    def test_monte_carlo_honors_simulations_and_percentiles(self):
        headers = self._auth_header()
        code, payload = _call(
            "POST",
            "/engine/analytics/monte-carlo",
            headers=headers,
            body={"trades_pnl": [100.0, -50.0, 200.0, -80.0], "simulations": 42, "capital": 100000.0, "seed": 7},
        )
        self.assertEqual(code, 200)
        self.assertEqual(payload["simulations_run"], 42)
        ci = payload["confidence_intervals"]
        self.assertLessEqual(ci["p5"], ci["p50"])
        self.assertLessEqual(ci["p50"], ci["p95"])

    def test_backtest_is_deterministic_with_seed(self):
        e1 = BacktestEngine("IGRIS", {}, "2026-07-01", "2026-07-10")
        e2 = BacktestEngine("IGRIS", {}, "2026-07-01", "2026-07-10")
        r1 = e1.run(symbol="NIFTY", timeframe="30m")
        r2 = e2.run(symbol="NIFTY", timeframe="30m")
        self.assertEqual(r1["data_source"], "SYNTHETIC_GBM")
        self.assertEqual(r1["seed"], r2["seed"])
        self.assertEqual(r1["metrics"], r2["metrics"])
        self.assertEqual(r1["trades"], r2["trades"])
        self.assertGreater(r1["bars"], 0)

    def test_kill_switch_get_post_and_walk_forward_endpoint(self):
        headers = self._auth_header()
        code, ks_off = _call(
            "POST",
            "/engine/risk/kill-switch",
            headers=headers,
            body={"active": False, "reason": "reset"},
        )
        self.assertEqual(code, 200)
        self.assertFalse(ks_off["active"])

        code_on, ks_on = _call(
            "POST",
            "/engine/risk/kill-switch",
            headers=headers,
            body={"active": True, "reason": "Manual test"},
        )
        self.assertEqual(code_on, 200)
        self.assertTrue(ks_on["active"])

        code_get, ks_state = _call("GET", "/engine/risk/kill-switch", headers=headers)
        self.assertEqual(code_get, 200)
        self.assertTrue(ks_state["active"])

        # Release before other tests
        _call("POST", "/engine/risk/kill-switch", headers=headers, body={"active": False})

        wf_code, wf_res = _call(
            "POST",
            "/engine/analytics/walk-forward",
            headers=headers,
            body={"strategy_name": "Momentum Catcher", "start_date": "2025-01-01", "end_date": "2025-06-30", "symbol": "NIFTY", "timeframe": "15m", "folds": 3},
        )
        self.assertEqual(wf_code, 200)
        self.assertEqual(len(wf_res["folds"]), 3)


if __name__ == "__main__":
    unittest.main()
