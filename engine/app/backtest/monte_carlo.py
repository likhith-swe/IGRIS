import random
from typing import Any, Dict, List, Optional
import numpy as np


class MonteCarloSimulator:
    """
    Monte Carlo Simulation Engine for Backtest Robustness Testing.
    Simulates latency spikes, skipped entries, and slippage variations.
    """

    @staticmethod
    def run_simulations(
        trades_pnl: List[float],
        initial_capital: float = 100000.0,
        n_simulations: int = 1000,
        skip_probability: float = 0.05,
        slip_deviation: float = 0.1,
        seed: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Shuffles trades, applies slippage variance, and computes percentile distribution bands.
        """
        if not trades_pnl:
            return {"error": "NO_TRADES_PROVIDED"}
        if n_simulations < 1 or n_simulations > 50000:
            raise ValueError("n_simulations must be between 1 and 50000.")

        rng = random.Random(seed)
        max_drawdowns = []
        final_returns = []

        for _ in range(n_simulations):
            capital = initial_capital
            peak = initial_capital
            max_dd = 0.0

            shuffled = list(trades_pnl)
            rng.shuffle(shuffled)

            for pnl in shuffled:
                if rng.random() < skip_probability:
                    continue

                slippage_drift = rng.gauss(0.0, slip_deviation) * abs(pnl)
                adjusted_pnl = pnl - slippage_drift
                capital += adjusted_pnl

                if capital > peak:
                    peak = capital
                dd = (peak - capital) / peak * 100 if peak > 0 else 0.0
                if dd > max_dd:
                    max_dd = dd

            final_returns.append(round(((capital - initial_capital) / initial_capital) * 100, 2))
            max_drawdowns.append(round(max_dd, 2))

        final_returns_arr = np.array(final_returns)
        max_drawdowns_arr = np.array(max_drawdowns)

        return {
            "simulations_run": n_simulations,
            "confidence_intervals": {
                "p95": float(np.percentile(final_returns_arr, 95)),
                "p50": float(np.percentile(final_returns_arr, 50)),
                "p5": float(np.percentile(final_returns_arr, 5)),
            },
            "drawdown_distribution": {
                "p95_worst": float(np.percentile(max_drawdowns_arr, 95)),
                "p50_median": float(np.percentile(max_drawdowns_arr, 50)),
                "p5_best": float(np.percentile(max_drawdowns_arr, 5)),
            },
            "expected_return_pct": float(np.mean(final_returns_arr)),
            "worst_case_drawdown_pct": float(np.max(max_drawdowns_arr)),
        }
