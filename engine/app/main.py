import logging
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.ai.copilot import AICopilot
from app.analytics.portfolio_optimizer import PortfolioOptimizer
from app.backtest.engine import BacktestEngine
from app.backtest.monte_carlo import MonteCarloSimulator
from app.brokers import get_broker_adapter
from app.core.config import settings
from app.core.event_bus import event_bus
from app.core.notifications import NotificationEngine
from app.core.plugin_manager import plugin_manager
from app.core.security import require_auth
from app.core.warehouse import data_warehouse
from app.market_data.service import market_data_service
from app.risk.engine import risk_engine

logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="IGRIS Algorithmic Execution and Quant Engine.",
    version="1.1.0",
)


class ConnectRequest(BaseModel):
    broker: str
    credentials: Dict[str, Any]


class OrderRequest(BaseModel):
    broker: str
    credentials: Dict[str, Any]
    symbol: str
    direction: str = Field(..., pattern="^(BUY|SELL)$")
    qty: int = Field(..., gt=0, le=10000)
    order_type: str = Field(..., pattern="^(MARKET|LIMIT|SL-M|SL-L)$")
    price: Optional[float] = Field(default=None, gt=0)
    trigger_price: Optional[float] = Field(default=None, gt=0)
    max_daily_loss: float = Field(default=5000.0, gt=0)
    max_portfolio_heat: float = Field(default=70.0, gt=0, le=100)
    max_position_qty: int = Field(default=1000, gt=0)


class BacktestRequest(BaseModel):
    strategy_name: str
    params: Dict[str, Any] = Field(default_factory=dict)
    start_date: str
    end_date: str
    initial_capital: float = Field(default=100000.0, gt=0)
    slippage: float = Field(default=0.5, ge=0)
    brokerage: float = Field(default=20.0, ge=0)
    symbol: str = "NIFTY"
    timeframe: str = "15m"
    seed: Optional[int] = None


class MonteCarloRequest(BaseModel):
    trades_pnl: List[float]
    simulations: int = Field(default=1000, ge=1, le=50000)
    capital: float = Field(default=100000.0, gt=0)
    seed: Optional[int] = None


class OptimizeRequest(BaseModel):
    returns: Dict[str, List[float]]
    capital: float = Field(default=100000.0, gt=0)


class CopilotRequest(BaseModel):
    query: str


class InstallPluginRequest(BaseModel):
    category: str
    name: str
    files: Dict[str, str]
    metadata: Dict[str, Any]


def _publish_safe(event_type: str, payload: Dict[str, Any]) -> None:
    try:
        event_bus.publish(event_type, payload)
    except Exception as exc:
        logger.warning(f"EventBus offline for {event_type}: {exc}")


@app.get("/health")
def health_check():
    return {
        "status": "online",
        "engine": settings.PROJECT_NAME,
        "version": "1.1.0",
        "execution_mode": settings.EXECUTION_MODE,
    }


@app.post("/broker/connect")
def connect_broker(req: ConnectRequest, _user: Dict[str, Any] = Depends(require_auth)):
    try:
        adapter = get_broker_adapter(req.broker)
        success = adapter.connect(req.credentials)
        if not success:
            raise HTTPException(status_code=400, detail=f"Failed to authenticate with {req.broker}.")
        _publish_safe("BrokerReconnected", {"broker": req.broker, "execution_mode": settings.EXECUTION_MODE})
        market_data_service.connect_broker_feed(req.broker, req.credentials, ["NIFTY26JUL24300CE"])
        return {"status": "CONNECTED", "broker": req.broker, "execution_mode": settings.EXECUTION_MODE}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Unhandled error in /broker/connect")
        raise HTTPException(status_code=500, detail="Internal engine error while connecting broker.")


@app.post("/broker/order")
def place_broker_order(req: OrderRequest, user: Dict[str, Any] = Depends(require_auth)):
    try:
        adapter = get_broker_adapter(req.broker)
        if not adapter.connect(req.credentials):
            raise HTTPException(status_code=401, detail="Broker connection failed during order execution.")

        margins = adapter.get_margins()
        available_capital = float(margins.get("available", 0.0))
        used_margin = float(margins.get("utilized", 0.0))
        estimated_price = req.price or 150.0
        estimated_margin = estimated_price * req.qty

        stats = risk_engine.get_daily_stats(available_capital=available_capital, used_margin=used_margin)
        risk_res = risk_engine.validate_order(
            order={"qty": req.qty, "margin_required": estimated_margin},
            risk_profile={
                "max_daily_loss": req.max_daily_loss,
                "max_portfolio_heat": req.max_portfolio_heat,
                "max_position_qty": req.max_position_qty,
            },
            stats=stats,
        )
        if not risk_res["approved"]:
            _publish_safe("OrderRejected", {"symbol": req.symbol, "reason": risk_res["reason"]})
            return {"status": "REJECTED_BY_RISK", "reason": risk_res["reason"], "risk_stats": stats}

        _publish_safe("OrderPlaced", {"symbol": req.symbol, "direction": req.direction, "qty": req.qty, "user_id": user.get("id")})

        res = adapter.place_order(
            symbol=req.symbol,
            direction=req.direction,
            qty=req.qty,
            order_type=req.order_type,
            price=req.price,
            trigger_price=req.trigger_price,
        )

        event_name = "OrderSimulated" if res.get("is_simulated") else "OrderFilled"
        _publish_safe(event_name, {"symbol": req.symbol, "order_id": res.get("broker_order_id")})
        data_warehouse.log_record("OrderExecution", res)
        return res
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc))
    except Exception:
        logger.exception("Unhandled error in /broker/order")
        raise HTTPException(status_code=500, detail="Internal engine error during order placement.")


@app.post("/engine/backtest")
def run_backtest(req: BacktestRequest, _user: Dict[str, Any] = Depends(require_auth)):
    try:
        engine = BacktestEngine(
            strategy_name=req.strategy_name,
            params=req.params,
            start_date=req.start_date,
            end_date=req.end_date,
            initial_capital=req.initial_capital,
            slippage=req.slippage,
            brokerage=req.brokerage,
            seed=req.seed,
        )
        return engine.run(symbol=req.symbol, timeframe=req.timeframe)
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Unhandled error in /engine/backtest")
        raise HTTPException(status_code=500, detail="Internal engine error running backtest.")


@app.post("/engine/analytics/monte-carlo")
def run_monte_carlo_analysis(req: MonteCarloRequest, _user: Dict[str, Any] = Depends(require_auth)):
    try:
        return MonteCarloSimulator.run_simulations(
            trades_pnl=req.trades_pnl,
            initial_capital=req.capital,
            n_simulations=req.simulations,
            seed=req.seed,
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Unhandled error in /engine/analytics/monte-carlo")
        raise HTTPException(status_code=500, detail="Internal engine error running Monte Carlo simulation.")


@app.post("/engine/analytics/portfolio-optimize")
def run_portfolio_optimization(req: OptimizeRequest, _user: Dict[str, Any] = Depends(require_auth)):
    try:
        return PortfolioOptimizer.optimize(req.returns, req.capital)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unhandled error in /engine/analytics/portfolio-optimize")
        raise HTTPException(status_code=500, detail="Internal engine error optimizing portfolio.")


@app.post("/engine/ai/copilot")
def query_ai_copilot(req: CopilotRequest, _user: Dict[str, Any] = Depends(require_auth)):
    try:
        return AICopilot.query(req.query)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unhandled error in /engine/ai/copilot")
        raise HTTPException(status_code=500, detail="Internal engine error querying AI copilot.")


@app.get("/engine/plugins")
def list_plugins(category: Optional[str] = None, _user: Dict[str, Any] = Depends(require_auth)):
    return {"plugins": plugin_manager.list_plugins(category)}


@app.post("/engine/plugins/install")
def install_plugin(req: InstallPluginRequest, _user: Dict[str, Any] = Depends(require_auth)):
    if not settings.ENABLE_PLUGIN_INSTALL:
        raise HTTPException(
            status_code=403,
            detail="Dynamic plugin installation is disabled on this server (set ENABLE_PLUGIN_INSTALL=true to enable).",
        )
    try:
        success = plugin_manager.install_plugin(req.category, req.name, req.files, req.metadata)
        return {"success": success}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Unhandled error in /engine/plugins/install")
        raise HTTPException(status_code=500, detail="Internal engine error installing plugin.")


@app.post("/engine/risk/kill-switch")
def toggle_kill_switch(_user: Dict[str, Any] = Depends(require_auth)):
    new_state = not risk_engine.kill_switch_active
    risk_engine.kill_switch_active = new_state
    NotificationEngine.broadcast_alert("KILL_SWITCH_TOGGLED", {"active": new_state})
    return {"kill_switch_active": new_state}
