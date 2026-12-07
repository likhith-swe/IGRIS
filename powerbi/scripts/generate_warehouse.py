#!/usr/bin/env python3
"""
IGRIS Power BI Star-Schema Data Warehouse Generator
Generates deterministic, realistic institutional trading data matching IGRIS's Prisma schema
and 10 seeded strategies for Power BI Semantic Model ingestion.
"""

import csv
import math
import os
import random
from datetime import datetime, timedelta

random.seed(42)

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
os.makedirs(OUT_DIR, exist_ok=True)

STRATEGIES = [
    ("STR-01", "IGRIS", "OPTIONS", "BANKNIFTY", "30m", "BOTH", 50.0, 100.0, 1.5, 0.64, 1.35),
    ("STR-02", "Momentum Catcher", "MOMENTUM", "NIFTY", "5m", "BOTH", 40.0, 40.0, 1.0, 0.58, 1.25),
    ("STR-03", "Opening Range Breakout", "MOMENTUM", "NIFTY", "30m", "BOTH", 80.0, 40.0, 1.0, 0.52, 1.65),
    ("STR-04", "Opening Range Fade", "MEAN_REVERSION", "BANKNIFTY", "15m", "BOTH", 60.0, 30.0, 1.0, 0.55, 1.50),
    ("STR-05", "VWAP Reversal", "MEAN_REVERSION", "STOCKS", "5m", "BOTH", 20.0, 10.0, 0.5, 0.61, 1.30),
    ("STR-06", "EMA Pullback", "MOMENTUM", "NIFTY", "15m", "BOTH", 50.0, 25.0, 1.0, 0.57, 1.40),
    ("STR-07", "2 Candle Breakout", "MOMENTUM", "BANKNIFTY", "15m", "BOTH", 100.0, 50.0, 1.0, 0.49, 1.75),
    ("STR-08", "Supertrend Trend Following", "MOMENTUM", "NIFTY", "15m", "BOTH", 150.0, 50.0, 2.0, 0.46, 2.10),
    ("STR-09", "Expiry 0DTE", "OPTIONS", "NIFTY", "5m", "BOTH", 20.0, 15.0, 1.5, 0.68, 1.20),
    ("STR-10", "Theta Decay STBT", "OPTIONS", "BANKNIFTY", "30m", "BOTH", 30.0, 20.0, 2.0, 0.66, 1.25),
]

BROKERS = [
    ("BRK-01", "ZERODHA", "Kite Connect", "CONNECTED", 28, 20.0),
    ("BRK-02", "DHAN", "DhanHQ v2", "CONNECTED", 19, 20.0),
    ("BRK-03", "OPENALGO", "OpenAlgo Bridge", "CONNECTED", 24, 15.0),
    ("BRK-04", "ANGELONE", "SmartAPI", "CONNECTED", 35, 20.0),
]

EMOTIONS = [
    ("DISCIPLINED", 0.42, 1.18),
    ("PATIENT", 0.24, 1.12),
    ("CONFIDENT", 0.16, 1.05),
    ("FEAR", 0.10, 0.72),
    ("GREED", 0.08, 0.65),
]

REGIMES = ["TRENDING_BULL", "TRENDING_BEAR", "RANGE_BOUND", "HIGH_VOL"]

# 1. Dim_Strategy.csv
with open(os.path.join(OUT_DIR, "Dim_Strategy.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow([
        "StrategyID", "StrategyName", "Category", "Instrument", "Timeframe",
        "Direction", "TargetPts", "StopLossPts", "RiskPercent", "Status"
    ])
    for s in STRATEGIES:
        w.writerow([s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], "ACTIVE"])

# 2. Dim_Broker.csv
with open(os.path.join(OUT_DIR, "Dim_Broker.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["BrokerID", "BrokerName", "Adapter", "Status", "AvgLatencyMs", "FlatFeeINR"])
    for b in BROKERS:
        w.writerow(b)

# 3. Dim_Date.csv (Trading days Jan 1, 2026 - Dec 4, 2026)
trading_days = []
cur = datetime(2026, 1, 1)
end = datetime(2026, 12, 4)
with open(os.path.join(OUT_DIR, "Dim_Date.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow([
        "DateKey", "Date", "Year", "Quarter", "MonthNum", "MonthName",
        "MonthYear", "WeekOfYear", "DayOfWeekNum", "DayName", "IsExpiryDay"
    ])
    while cur <= end:
        if cur.weekday() < 5:  # Mon-Fri
            dk = int(cur.strftime("%Y%m%d"))
            is_expiry = "Yes" if cur.weekday() == 3 else "No"  # Thursday expiry
            w.writerow([
                dk,
                cur.strftime("%Y-%m-%d"),
                cur.year,
                f"Q{(cur.month - 1) // 3 + 1}",
                cur.month,
                cur.strftime("%b"),
                cur.strftime("%b %Y"),
                int(cur.strftime("%W")),
                cur.weekday() + 1,
                cur.strftime("%A"),
                is_expiry,
            ])
            trading_days.append(cur)
        cur += timedelta(days=1)

# 4. Fact_Trades.csv
trades_pnl = []
trade_rows = []
trade_idx = 1

for day in trading_days:
    # 1 to 3 trades per trading day
    n_trades = random.choices([1, 2, 3], weights=[0.35, 0.45, 0.20])[0]
    regime = random.choices(REGIMES, weights=[0.35, 0.20, 0.30, 0.15])[0]

    for _ in range(n_trades):
        strat = random.choice(STRATEGIES)
        sid, sname, cat, instr, tf, _, target_pts, sl_pts, risk_pct, base_wr, rr_mult = strat
        brk = random.choices(BROKERS, weights=[0.38, 0.32, 0.18, 0.12])[0]
        bid, bname, _, _, _, flat_fee = brk

        # Emotion draw
        emo_roll = random.random()
        cum = 0.0
        emotion = "DISCIPLINED"
        emo_mult = 1.0
        for e_name, e_w, e_m in EMOTIONS:
            cum += e_w
            if emo_roll <= cum:
                emotion = e_name
                emo_mult = e_m
                break

        confidence = "HIGH" if emotion in ("DISCIPLINED", "PATIENT") else ("LOW" if emotion in ("FEAR", "GREED") else "MEDIUM")

        # Entry time between 09:15 and 14:45
        entry_min_offset = random.randint(0, 330)
        entry_dt = day.replace(hour=9, minute=15) + timedelta(minutes=entry_min_offset)
        hold_mins = random.randint(8, 95)
        exit_dt = min(entry_dt + timedelta(minutes=hold_mins), day.replace(hour=15, minute=25))
        hold_mins = max(5, int((exit_dt - entry_dt).total_seconds() // 60))

        # Win/Loss probability adjusted by emotion
        win_prob = min(0.82, max(0.30, base_wr * (1.03 if emo_mult > 1.0 else 0.78)))
        is_win = random.random() < win_prob

        direction = random.choice(["BUY", "SELL"])
        qty = 75 if instr == "NIFTY" else (30 if instr == "BANKNIFTY" else 100)
        entry_price = round(random.uniform(140.0, 420.0), 2) if instr != "STOCKS" else round(random.uniform(900.0, 3100.0), 2)

        if is_win:
            pts = round(target_pts * random.uniform(0.65, 1.25) * rr_mult * 0.75, 2)
            exit_reason = random.choices(["TARGET", "TIME_EXIT"], weights=[0.78, 0.22])[0]
        else:
            pts = -round(sl_pts * random.uniform(0.45, 1.05), 2)
            exit_reason = random.choices(["STOP_LOSS", "TIME_EXIT", "FADE"], weights=[0.72, 0.18, 0.10])[0]

        exit_price = round(max(5.0, entry_price + (pts if direction == "BUY" else -pts)), 2)
        gross_pnl = round(pts * qty, 2)
        brokerage = round(flat_fee * 2 + abs(gross_pnl) * 0.0008, 2)
        slippage = round(random.uniform(18.0, 85.0), 2)
        net_pnl = round(gross_pnl - brokerage - slippage, 2)

        strike = random.choice(["24300CE", "24400PE", "24500CE"]) if instr == "NIFTY" else (
            random.choice(["52400CE", "52500PE", "52600CE"]) if instr == "BANKNIFTY" else random.choice(["RELIANCE", "TCS", "HDFCBANK", "INFY"])
        )
        symbol = f"{instr}_{strike}" if instr != "STOCKS" else strike

        trades_pnl.append(net_pnl)
        trade_rows.append([
            f"TRD-{trade_idx:04d}",
            sid,
            bid,
            int(day.strftime("%Y%m%d")),
            entry_dt.strftime("%Y-%m-%d %H:%M:%S"),
            exit_dt.strftime("%Y-%m-%d %H:%M:%S"),
            f"{entry_dt.hour:02d}:00",
            instr,
            symbol,
            direction,
            qty,
            entry_price,
            exit_price,
            gross_pnl,
            brokerage,
            slippage,
            net_pnl,
            exit_reason,
            hold_mins,
            emotion,
            confidence,
            regime,
        ])
        trade_idx += 1

with open(os.path.join(OUT_DIR, "Fact_Trades.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow([
        "TradeID", "StrategyID", "BrokerID", "DateKey", "EntryTime", "ExitTime",
        "HourBucket", "Instrument", "Symbol", "Direction", "Quantity",
        "EntryPrice", "ExitPrice", "GrossPnL", "Brokerage", "Slippage",
        "NetPnL", "ExitReason", "HoldingMinutes", "Emotion", "Confidence", "MarketRegime"
    ])
    w.writerows(trade_rows)

# 5. Fact_MonteCarlo.csv (1000 bootstrap simulations over 30 trading days)
n_sims = 1000
n_days = 30
sim_paths = []
for _ in range(n_sims):
    cum_val = 0.0
    path = []
    for _d in range(n_days):
        # Average ~2 trades per day
        day_pnl = sum(random.choice(trades_pnl) for _ in range(2))
        cum_val += day_pnl
        path.append(cum_val)
    sim_paths.append(path)

with open(os.path.join(OUT_DIR, "Fact_MonteCarlo.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["DayStep", "P10_Conservative", "P50_Median", "P90_Optimistic"])
    for d in range(n_days):
        col = sorted(p[d] for p in sim_paths)
        p10 = round(col[int(0.10 * n_sims)], 2)
        p50 = round(col[int(0.50 * n_sims)], 2)
        p90 = round(col[int(0.90 * n_sims)], 2)
        w.writerow([d + 1, p10, p50, p90])

total_net = round(sum(trades_pnl), 2)
wins = sum(1 for x in trades_pnl if x > 0)
print(f"Generated {len(trade_rows)} trades | WinRate={wins/len(trades_pnl)*100:.1f}% | TotalNetPnL=₹{total_net:,.2f}")
print(f"Files written to: {OUT_DIR}")
