# IGRIS — Complete Functional Specification & Prompt for From-Scratch UI Redesign

> **Purpose:** Copy-paste the prompt in Section 1 into any UI builder / design tool / AI to design the entire **IGRIS** UI and **Power BI Quant Analytics** interface from scratch. This file intentionally contains **zero UI components, zero CSS/Tailwind, and zero styling prescriptions** so your redesign has complete visual freedom while preserving 100% of the domain logic, strategies, Power BI model, and backend contracts.

---

## 1. Ready-to-Paste Prompt (Complete Strategies, Screens & Power BI)

```text
Design a brand-new, complete web application UI from scratch for **IGRIS** — an algorithmic trading research, deterministic backtesting, paper simulation, and Power BI Quant Analytics workspace for Indian index options (NIFTY, BANKNIFTY, SENSEX) and equities in INR (₹).

STRICT CONSTRAINTS:
- Invent a completely fresh visual language, layout hierarchy, navigation system, typography, and color palette. Do NOT reuse any old layout or UI code.
- Do NOT write any backend/mock data fabrication that hides simulation state: every page or widget using simulated ticks or synthetic candles MUST display a clear "SIMULATED DEMO" or "SEEDED SYNTHETIC GBM" indicator.
- All currency values use INR (₹) with Indian comma formatting (en-IN).
- Auth uses httpOnly cookies (`credentials: 'include'`) + short-lived in-memory accessToken (never store tokens in localStorage).

======================================================================
PART A: ALL 14 STRATEGIES & QUANT RULES IN IGRIS
======================================================================

1. **IGRIS (Core Institutional Hybrid Fade)** — `OPTIONS` | `BANKNIFTY` | `30m` | `BOTH`
   - Entry Logic: Wait first two 30m candles (`09:15`, `09:45`). If `C1_GREEN & C2_GREEN` -> store `C1_LOW`, buy ATM Put (`PE`) when spot revisits `<= C1_LOW` (`10:15–14:45`). If `C1_RED & C2_RED` -> store `C1_HIGH`, buy ATM Call (`CE`) when spot revisits `>= C1_HIGH` (`10:15–14:45`). Divergent colors (`G+R`, `R+G`) -> invalid day, no trade.
   - Exit Logic: `TARGET_50` pts | `STOP_100` pts | `TIME_1515` EOD square-off.
   - Risk: `1.5%` risk, `1` lot, `1` max trade/day, daily loss limit `₹5,000`, window `09:15-15:15`.

2. **Momentum Catcher** — `MOMENTUM` | `NIFTY` | `5m` | `BOTH`
   - Entry Logic: `BREAK_OUT_OPEN_RANGE_HIGH -> BUY_CE | BREAK_OUT_OPEN_RANGE_LOW -> BUY_PE`.
   - Exit Logic: `TARGET_40` pts | `STOP_40` pts | `TIME_1200`. Max `2` trades/day, window `09:15-12:00`.

3. **Opening Range Breakout (ORB)** — `MOMENTUM` | `NIFTY` | `30m` | `BOTH`
   - Entry Logic: `CROSS_UP(CLOSE, ORB_HIGH) -> BUY_CE | CROSS_DOWN(CLOSE, ORB_LOW) -> BUY_PE`.
   - Exit Logic: `TARGET_80` pts | `STOP_40` pts | Trailing SL `15` pts. Max `2` trades/day, window `09:45-15:00`.

4. **Opening Range Fade** — `MEAN_REVERSION` | `BANKNIFTY` | `15m` | `BOTH`
   - Entry Logic: `CROSS_UP(HIGH, ORB_HIGH) & CLOSE < ORB_HIGH -> SELL_CE | CROSS_DOWN(LOW, ORB_LOW) & CLOSE > ORB_LOW -> BUY_PE`.
   - Exit Logic: `TARGET_60` pts | `STOP_30` pts. Max `2` trades/day, window `09:30-14:30`.

5. **VWAP Reversal** — `MEAN_REVERSION` | `STOCKS` | `5m` | `BOTH`
   - Entry Logic: `CROSS_UP(LOW, VWAP_LOWER_BAND) -> BUY | CROSS_DOWN(HIGH, VWAP_UPPER_BAND) -> SELL`.
   - Exit Logic: `TARGET_20` pts | `STOP_10` pts | Trailing SL `5` pts. Risk `0.5%`, max `4` trades/day, window `09:15-15:15`.

6. **EMA Pullback** — `MOMENTUM` | `NIFTY` | `15m` | `BOTH`
   - Entry Logic: `TREND_UP & TOUCH(LOW, EMA_20) -> BUY | TREND_DOWN & TOUCH(HIGH, EMA_20) -> SELL`.
   - Exit Logic: `TARGET_50` pts | `STOP_25` pts | Trailing SL `10` pts. Max `3` trades/day, window `09:30-15:00`.

7. **2 Candle Breakout** — `MOMENTUM` | `BANKNIFTY` | `15m` | `BOTH`
   - Entry Logic: `CROSS_UP(CLOSE, TWO_CANDLE_HIGH) -> BUY | CROSS_DOWN(CLOSE, TWO_CANDLE_LOW) -> SELL`.
   - Exit Logic: `TARGET_100` pts | `STOP_50` pts | Trailing SL `20` pts. Max `2` trades/day, window `09:45-15:00`.

8. **Supertrend Trend Following** — `MOMENTUM` | `NIFTY` | `15m` | `BOTH`
   - Entry Logic: `SUPERTREND_BUY -> BUY | SUPERTREND_SELL -> SELL` using Supertrend `(7, 3)`.
   - Exit Logic: `SUPERTREND_REVERSE | TARGET_150 | STOP_50` | Trailing SL `30` pts. Risk `2.0%`, max `2` trades/day, window `09:15-15:15`.

9. **Expiry 0DTE** — `OPTIONS` | `NIFTY` | `5m` | `BOTH`
   - Entry Logic: `EXPIRY_DAY & SELL_OTM_CE & SELL_OTM_PE (DELTA 0.15)` intraday iron condor decay.
   - Exit Logic: `THETA_DECAY_80_PCT | STOP_SL_30_PCT_PREMIUM`. Target `20` pts, SL `15` pts, risk `1.5%`, max `1` trade/day, window `09:20-15:10`.

10. **Theta Decay STBT** — `OPTIONS` | `BANKNIFTY` | `30m` | `BOTH`
    - Entry Logic: `TIME_1515 & SELL_ATM_CE & SELL_ATM_PE (STRADDLE)`.
    - Exit Logic: `TIME_0920_NEXT_DAY | STOP_20_PCT_COMBINED_PREMIUM`. Target `30` pts, SL `20` pts, risk `2.0%`, max `1` trade/day, window `15:15-15:30`.

11. **Nifty Momentum Strategy (Quantman #1260 — Live Scraped)** — `MOMENTUM` | `NIFTY` | `5m` | `LONG`
    - Deployment: AliceBlue Quantman Auto Trading (`3x` lot multiplier, `₹30,000` 1X / `₹90,000` deployed margin, `682` deployed users).
    - Entry Logic: `MOMENTUM_SURGE & ACTIVE_SESSION(09:20-14:15) -> BUY_CE` (primarily Call Options).
    - Exit Logic: `TRAILING_SL | TIME_1525`. Target `45` pts, SL `30` pts, Trailing SL `15` pts, risk `1.5%`, max `2` trades/day.
    - Scraped Track Record: `30` live trades (`21 Sep 2026 – 03 Dec 2026`), Cumulative Net PnL `-₹288`.

12. **Trend Buying (Chanakyastra) (Quantman #1202 — Live Scraped)** — `OPTIONS` | `NIFTY` | `15m` | `BOTH`
    - Deployment: AliceBlue Quantman Auto Trading (`3x` lot multiplier, `₹1,00,000` 1X / `₹3,00,000` deployed margin, `1,093` deployed users).
    - Entry Logic: `MULTI_TREND_UP & PREMIUM_MATCH -> BUY_CE | MULTI_TREND_DOWN & PREMIUM_MATCH -> BUY_PE` (single-leg premium-based strike selection, MIS intraday).
    - Exit Logic: `TRAILING_SL | FIXED_DAY_SL | TIME_1525`. Target `65` pts, SL `45` pts, Trailing SL `20` pts, risk `2.0%`, max `3` trades/day, window `09:45-15:25`.
    - Scraped Track Record: `74` live trades (`04 Aug 2026 – 07 Dec 2026`), Cumulative Net PnL `+₹43,355` (includes `07 Dec 2026` session `-₹26,892.45` across `NIFTY08DEC2625900PE` qty `390` and `NIFTY08DEC2625650CE` qty `195`).

13. **Nifty 1m High-Frequency Scalper (DMA + Delta Hedge)** — `SCALPING` | `NIFTY 50` | `1m` | `BOTH`
    - Rules: Naked Scalp vs OTM Wing Delta-Hedged mode (`ATM CE/PE ₹115` + `OTM Hedge ₹12.50` yielding `₹125/qty` SPAN margin credit). Lot selector `1, 2, 3, 4, 5, 8, 10, 20` lots (`65` Nifty qty/lot). Target `+₹1,500/lot` (`+6` pts), SL `-₹750/lot` (`-3` pts), Instant Flatten All control, Order Flow Calls vs Puts delta ratio.

14. **Nifty Martingale AI (25 Technical Indicators)** — `OPTIONS` | `NIFTY 50` | `15m` | `BOTH`
    - Rules: Minimum `₹5,00,000` base capital. `09:15–09:30` calibration -> `09:30` Consensus Trigger #1 (`>= 20/25` / `80%` threshold) -> `09:30–15:15` x2 Martingale scaling -> `15:15` square-off.
    - Martingale Progression (`65` qty/lot): Step 1 (`1` Lot / `65` qty, TP `+₹4,000`, SL `-₹8,000`) -> Step 2 (`2` Lots / `130` qty, TP `+₹8,000`, SL `-₹16,000`) -> Step 3 (`4` Lots / `260` qty, TP `+₹16,000`, SL `-₹32,000`) -> Step 4 Max (`8` Lots / `520` qty, TP `+₹32,000`, SL `-₹64,000`). Winning trade resets to Step 1.
    - 2.5-Yr Backtest Reference: Net PnL `₹6,07,574`, Annualized `₹2,43,030`, Avg Monthly `₹20,252` (`27/30` months positive), Max DD `-₹30,166`, Avg Recovery `4 days` (max `22 days`), Daily Win Rate `68%`, Profit Factor `1.76`.
    - All 25 Technical Indicators (with category, timeframe, weight, signal):
      1. Supertrend (7, 3) [TREND, 15m, w5]
      2. EMA 9 / 21 Crossover [TREND, 15m, w5]
      3. RSI (14) Momentum [MOMENTUM, 15m, w4]
      4. MACD (12, 26, 9) [MOMENTUM, 15m, w4]
      5. ADX (14) Trend Strength [TREND, 15m, w4]
      6. VWAP Position [VOLUME, Intraday, w5]
      7. Bollinger Bands (20, 2) [VOLATILITY, 15m, w4]
      8. ATR (14) Volatility [VOLATILITY, 15m, w3]
      9. Ichimoku Cloud (Kumo) [TREND, 15m, w4]
      10. Stochastic Oscillator [MOMENTUM, 15m, w3]
      11. Donchian Channel (20) [TREND, 15m, w4]
      12. Parabolic SAR [TREND, 15m, w3]
      13. Keltner Channel [VOLATILITY, 15m, w4]
      14. Central Pivot Range (CPR) [PATTERN, Daily, w5]
      15. Previous Day High (PDH) [PATTERN, Daily, w5]
      16. Money Flow Index (MFI) [VOLUME, 15m, w3]
      17. Williams %R [MOMENTUM, 15m, w3]
      18. Volume Profile (POC) [VOLUME, Intraday, w4]
      19. Hull Moving Average (9) [TREND, 15m, w4]
      20. MTF Supertrend (5m+15m) [TREND, Multi, w5]
      21. Commodity Channel (CCI) [MOMENTUM, 15m, w3]
      22. TTM Squeeze [VOLATILITY, 15m, w4]
      23. Elder Ray Index [MOMENTUM, 15m, w3]
      24. Rate of Change (ROC 12) [MOMENTUM, 15m, w3]
      25. Fibonacci 61.8% Golden [PATTERN, Intraday, w4]

======================================================================
PART B: POWER BI QUANT ANALYTICS SUITE (IGRIS_Quant_Analytics.pbip)
======================================================================

Design the complete interactive **Power BI Studio** (`/dashboard/powerbi` and standalone `powerbi/preview/index.html`) supporting the full Star-Schema Semantic Model:

1. **Star-Schema Tables & Columns**:
   - `Fact_Trades` (537 rows: 433 baseline + 104 scraped Quantman live trades):
     `TradeID`, `StrategyID`, `BrokerID`, `DateKey`, `EntryTime`, `ExitTime`, `HourBucket` (`09:00`–`15:00`), `Instrument` (`NIFTY`, `BANKNIFTY`, `STOCKS`), `Symbol`, `Direction` (`BUY`/`SELL`), `Quantity`, `EntryPrice`, `ExitPrice`, `GrossPnL`, `Brokerage`, `Slippage`, `NetPnL`, `ExitReason` (`TARGET`, `STOP_LOSS`, `TIME_EXIT`, `FADE`), `HoldingMinutes`, `Emotion` (`DISCIPLINED`, `PATIENT`, `CONFIDENT`, `FEAR`, `GREED`), `Confidence` (`HIGH`, `MEDIUM`, `LOW`), `MarketRegime` (`TRENDING_BULL`, `TRENDING_BEAR`, `RANGE_BOUND`, `HIGH_VOL`).
   - `Dim_Strategy` (12 strategies `STR-01`..`STR-12`): `StrategyID`, `StrategyName`, `Category`, `Instrument`, `Timeframe`, `Direction`, `TargetPts`, `StopLossPts`, `RiskPercent`, `Status`.
   - `Dim_Broker` (5 brokers `BRK-01`..`BRK-05`): `BrokerID`, `BrokerName` (`ZERODHA`, `DHAN`, `OPENALGO`, `ANGELONE`, `ALICEBLUE`), `Adapter`, `Status`, `AvgLatencyMs`, `FlatFeeINR`.
   - `Dim_Date` (2026 trading calendar): `DateKey`, `Date`, `Year`, `Quarter`, `MonthNum`, `MonthName`, `MonthYear`, `WeekOfYear`, `DayOfWeekNum`, `DayName`, `IsExpiryDay` (`Yes`/`No` for Thursday expiry).
   - `Fact_MonteCarlo` (30 steps from 1,000 bootstrap paths): `DayStep` (1..30), `P10_Conservative`, `P50_Median`, `P90_Optimistic`.
   - Relationships (`Many : 1`, single-direction filter): `Fact_Trades[StrategyID] -> Dim_Strategy[StrategyID]`, `Fact_Trades[BrokerID] -> Dim_Broker[BrokerID]`, `Fact_Trades[DateKey] -> Dim_Date[DateKey]`.

2. **Enterprise DAX Measures (`_Measures` table) + Formula Bar Inspector**:
   - `Initial Capital` = `₹10,00,000`
   - `Total Net PnL` = `SUM(Fact_Trades[NetPnL])`
   - `Total Gross PnL` = `SUM(Fact_Trades[GrossPnL])`
   - `Current Equity` = `[Initial Capital] + [Total Net PnL]`
   - `ROI %` = `DIVIDE([Total Net PnL], [Initial Capital], 0)`
   - `Total Trades` = `COUNTROWS(Fact_Trades)`
   - `Winning Trades` / `Losing Trades`
   - `Win Rate %` / `Loss Rate %`
   - `Gross Profit` / `Gross Loss`
   - `Profit Factor` = `DIVIDE([Gross Profit], [Gross Loss], 0)`
   - `Expectancy per Trade` = `DIVIDE([Total Net PnL], [Total Trades], 0)`
   - `Avg Win` / `Avg Loss` / `Avg Holding Mins`
   - `Execution Cost Drag` = `SUM(Fact_Trades[Brokerage]) + SUM(Fact_Trades[Slippage])`
   - `Running Equity Curve` / `Peak Equity` / `Drawdown INR` / `Drawdown %` / `Max Drawdown %`
   - `Sharpe Ratio (Ann.)` = `DIVIDE(AVERAGEX(DailyReturns, [@DailyRet]) * SQRT(252), STDEVX.P(DailyReturns, [@DailyRet]), 0)`
   - `Disciplined Alpha %` = `DIVIDE(CALCULATE([Total Net PnL], Fact_Trades[Emotion] IN {"DISCIPLINED", "PATIENT"}), [Total Net PnL], 0)`
   - `From Today Net PnL` = `CALCULATE([Total Net PnL], Dim_Date[Date] >= DATE(2026, 12, 7))`

3. **Power BI Report Controls, 8 Slicers & 4 Report Pages**:
   - **Global Controls**: `From Today (Dec 7+)` quick-toggle, collapsible DAX Formula Bar (`fx` + measure selector), `Reset Slicers`, active Cross-Filter chip, filtered row counter (`X / 537 Trades`).
   - **8 Slicers**:
     1. `Session Window` (`Full 2026 History (537)` | `From Today >= 2026-12-07` | `Quantman Live Only (104)`)
     2. `Dim_Strategy[StrategyName]` (All 12)
     3. `Fact_Trades[Instrument]` (`NIFTY`, `BANKNIFTY`, `STOCKS`)
     4. `Dim_Broker[BrokerName]` (`ZERODHA`, `DHAN`, `OPENALGO`, `ANGELONE`, `ALICEBLUE`)
     5. `Fact_Trades[MarketRegime]`
     6. `Dim_Date[Quarter]` (`Q1`–`Q4`)
     7. `Dim_Date[IsExpiryDay]` (`Yes`/`No`)
     8. `Fact_Trades[Emotion]`
   - **Page 1 — Executive Quant Overview**:
     - 6 KPI Cards (`Current Equity` + ROI%, `Total Net PnL` + trade count, `Win Rate %` + Expectancy, `Profit Factor` + Avg Hold mins, `Sharpe Ratio (Ann.)`, `Max Drawdown %`) — clicking any KPI updates the DAX formula bar.
     - `Running Equity Curve (₹)` area/line chart.
     - `Net PnL by Strategy` click-to-cross-filter horizontal bar chart (all 12 strategies).
     - `Monthly Net PnL (2026)` column chart (`Jan`–`Dec`).
     - `Net PnL by Instrument` share breakdown (`NIFTY`, `BANKNIFTY`, `STOCKS`).
   - **Page 2 — Strategy & Alpha Attribution**:
     - `Strategy Attribution Matrix` table (click any row to cross-filter): Strategy, Category, Instrument, TF, Trades, Win Rate %, Profit Factor, Expectancy, Cost Drag, Net PnL.
     - `Exit Reason Distribution` (`TARGET`, `STOP_LOSS`, `TIME_EXIT`, `FADE`).
     - `Net PnL by Market Regime` (`TRENDING_BULL`, `TRENDING_BEAR`, `RANGE_BOUND`, `HIGH_VOL`).
   - **Page 3 — Risk, Drawdown & Monte Carlo**:
     - `Underwater Drawdown % Curve`.
     - `30-Day Monte Carlo Projection (1,000 Paths)` (`P90`, `P50`, `P10`).
     - `Intraday Hourly PnL Heatmap (IST)` (`09:00`–`15:00`).
     - `Day-of-Week PnL` (`Monday`–`Friday`, marking Thursday Expiry).
   - **Page 4 — Execution & Trade Journal**:
     - `Broker Execution & Cost Drag` table (Broker, Trades, Win Rate, Cost Drag, Net PnL).
     - `Behavioral Alpha by Journal Emotion` (`DISCIPLINED`, `PATIENT`, `CONFIDENT`, `FEAR`, `GREED`) + `Disciplined Alpha %`.
     - `Executed Trade Ledger` (latest 50 filtered trades: `TradeID`, `Date`, `Strategy`, `Symbol`, `Dir`, `Qty`, `Entry`, `Exit`, `Exit Reason`, `Emotion`, `Net PnL`).

======================================================================
PART C: ALL 23 APPLICATION ROUTES & SCREEN CONTENTS
======================================================================

1. `/` — Entry gate: checks session via `hydrateAuth()` -> routes to `/dashboard` or `/auth/login`.
2. `/auth/login` — Email & Password sign-in (`POST /api/auth/login`), validation errors, link to `/auth/register`.
3. `/auth/register` — Full Name, Email, Password (`>= 8` chars) sign-up (`POST /api/auth/register`), validation errors, link to `/auth/login`.
4. `/dashboard` — Main Overview:
   - Controls: `Fresh 0 Mode` vs `Simulated Demo Mode` toggle, `Capital Edit` modal trigger, `Last Sync` timestamp, `SIMULATED DEMO FEED` live-ticking indices (`NIFTY 50`, `BANKNIFTY`, `SENSEX`, `INDIA VIX`).
   - Stats: Current Capital (`₹`), Today's PnL, Weekly PnL, Max Drawdown %, Win Rate %, Profit Factor, Sharpe Ratio, Open/Closed Trades.
   - Portfolio Allocation breakdown (`Nifty Options Straddles 45%`, `BankNifty Momentum Buying 30%`, `Liquid Funds / Collateral 15%`, `Midcap Directional Selling 10%`), Top Gainers/Losers (`RELIANCE`, `TCS`, `HDFCBANK` vs `INFY`, `ICICIBANK`, `LT`), Sector Heatmap (`IT`, `BANK`, `PHARMA`, `METAL`, `AUTO`, `FIN`).
5. `/dashboard/mission-control` — Pipeline & Fleet Control:
   - Interactive 5-stage execution pipeline (`01 Market Tick Feed`, `02 25-Indicator AI Engine`, `03 Martingale Lot Scaler`, `04 Risk Oversight Gate`, `05 FIX Broker Routing`) with latency (`3ms`, `2ms`, `1ms`, `1ms`, `8ms`) & status details.
   - Fleet table (`Nifty Martingale AI`, `BankNifty Momentum Catcher`, etc.): Status (`RUNNING`/`PAUSED`/`SUSPENDED`), Position, Allocation %, Today/Overall Return, Drawdown, Exposure, Risk, Latency, Broker, Connection, Health, AI Score.
6. `/dashboard/portfolio` — Active Portfolio Terminal:
   - `Fresh 0 Baseline` vs `Demo Mode` toggle, Net Portfolio Value, Today Return (₹ & %), 3% VaR, Capital edit trigger.
   - Expandable strategy rows with `LIVE`/`PAUSED` toggle, Lots, Open Positions, Risk Score (`1-10`), Health (`1-100`), AI Score (`1-100`), Strategy Notes, and AI Analysis.
7. `/dashboard/portfolio/optimizer` — Portfolio Allocation Optimizer:
   - Model switcher (`Max Sharpe Ratio` vs `Minimum Variance`), Strategy Weights (`Weight %`, `Capital Allocated ₹`, `Sharpe`, `Volatility`, `Risk Contribution %`), Strategy Correlation Matrix, Capital customizer.
8. `/dashboard/strategies` — Strategies Directory & Comparison:
   - Strategy catalog (`GET /api/strategies` + defaults), multi-select up to 5 strategies -> `Compare` (`POST /api/strategies/compare`) returning ranked table (`Rank`, `Score`, `Win Rate`, `Net Profit`, `Drawdown`, `Profit Factor`, `Sharpe`, `Sortino`, `Calmar`, `Expectancy`, `Avg RR`, `Trade Count`, `Streaks`).
9. `/dashboard/strategies/builder` — Strategy Builder (`POST /api/strategies`):
   - Fields: `name`, `description`, `category`, `instrument`, `timeframe`, `direction`, `entryLogic`, `exitLogic`, `target`, `stopLoss`, `trailingStop`, `riskPercent`, `positionSize`, `tradingWindow`, `maxTradesPerDay`, `notes`.
10. `/dashboard/strategies/[id]` — Strategy Workspace & Option Lab (`SIMULATED WORKSPACE`):
    - Setup Rules (Bearish G+G -> PE, Bullish R+R -> CE, Invalid Divergence), Candle Replay Scenario switcher (`Bearish PUT`, `Bullish CALL`, `Invalid Setup`, `No Revisit`), Seeded Synthetic 10-Day Backtest Lab (Index, Capital, Lots, IV%, Target, SL, Slippage, Brokerage -> Equity Curve, Event Logs, Trade Ledger), Black-Scholes Pricer (`Spot`, `Strike`, `CE/PE`, `IV%`, `DTE`, `Rate%` -> Premium, Delta, Gamma, Theta, Vega), Platform Diagnostics (`/health` checks) + Authenticated cURL snippet.
11. `/dashboard/strategies/nifty-scalper` — High-Frequency Nifty Scalper (`SIMULATED DEMO CONSOLE`).
12. `/dashboard/strategies/nifty-martingale` — Nifty Martingale AI (25 Indicators, 6 tabs: Live Session, 2.5-Yr Report, 25 Indicator Signals, x2 Martingale Matrix, Drawdown Recovery, Monthly Heatmap).
13. `/dashboard/backtesting` — Historical Backtest Runner (`POST /engine/backtest`):
    - Inputs: Strategy, Instrument, Timeframe, Start Date, End Date, Initial Capital, Slippage, Brokerage.
    - Outputs: `seed` & `data_source: SYNTHETIC_GBM`, KPI metrics, Equity Curve, Trade Ledger.
14. `/dashboard/backtesting/validation` — Backtest Validation Lab:
    - Monte Carlo (`POST /engine/analytics/monte-carlo` with `simulations` input -> P95/P50/P5 return & drawdown) + Walk-Forward Efficiency (`inSample`, `outSample`, `efficiency %`, `ROBUST` status).
15. `/dashboard/paper-trading` — Paper Trading Replay (`SIMULATED DEMO REPLAY`):
    - Play/Pause, Speed (`1x`, `2x`, `5x`, `10x`), Candle counter, Spot price, Order Ticket (`symbol`, `BUY`/`SELL`, `qty`, `MARKET`/`LIMIT`, `limitPrice`), Positions table (with Close action), Order History, Floating PnL.
16. `/dashboard/market` — Live Market Option Chain (`SIMULATED DEMO FEED`):
    - NIFTY 50 Spot, PCR, Expiry, Option Chain table (`Call OI`, `Call Vol`, `Call IV`, `Call LTP`, `Call Delta` | `Strike` | `Put Delta`, `Put LTP`, `Put IV`, `Put Vol`, `Put OI`).
17. `/dashboard/risk` — System Risk Control:
    - Master Kill Switch (`POST /engine/risk/kill-switch` with confirmation + active emergency banner), Intraday Loss Limit gauge, Max Drawdown gauge, 95% VaR, Margin & Position exposure limits.
18. `/dashboard/observability` — System Observability (`SIMULATED DEMO TELEMETRY`):
    - CPU %, Memory %, Redis Queue Backlog, DB Pool count, WebSocket Latency profiler (ms), System Log Console.
19. `/dashboard/analytics` — Portfolio Analytics:
    - Expectancy Ratio, Monte Carlo Max Risk, Walk-Forward Score, Rolling 30D Sharpe, Monthly Return Heatmap (Jan–Dec + YTD), Daily Performance breakdown, 30-Day Monte Carlo percentile steps (`Day 5..30`: `P10`, `P50`, `P90`).
20. `/dashboard/journal` — Trade Journal:
    - Add Entry form (`strategyName`, `direction`, `entryPrice`, `exitPrice`, `pnl`, `greeks: { delta, theta, gamma }`, `emotion`, `confidence`, `reason`, `notes`, `tags`), Entries feed.
21. `/dashboard/ai-assistant` — AI Quant Assistant (`POST /engine/ai/copilot`):
    - Prompt templates (VWAP strategy, Market Regime, Kelly sizing), Chat feed with text + Python DSL code snippets.
22. `/dashboard/marketplace` — Plugin & Adapter Registry (`GET /engine/plugins`):
    - Search + Category filter (`ALL`, `STRATEGY`, `INDICATOR`, `RISK`, `BROKER`), Cards for strategies, 25 indicators (`Supertrend 3x`, `VWAP Bands`, `CPR`, `RSI/MACD`), risk models (`x2 Martingale`, `Kelly Criterion`), and broker adapters (`Zerodha`, `Dhan`, `OpenAlgo`, `AngelOne`).
23. `/dashboard/powerbi` — Power BI Quant Analytics Studio (full 4-page Power BI specification in Part B above).
```

---

## 2. Backend & Engine Endpoint Contracts (For Wiring Back the New UI)

### Express Gateway (`NEXT_PUBLIC_API_URL`, default `http://localhost:5000`)
- `GET /health` -> `{ status, dbMode, timestamp }`
- `POST /api/auth/register` -> `{ name, email, password }` (sets `httpOnly` cookies + `{ user, accessToken }`)
- `POST /api/auth/login` -> `{ email, password }` (sets `httpOnly` cookies + `{ user, accessToken }`)
- `POST /api/auth/refresh` -> `{}` with `credentials: 'include'` (rotates refresh cookie + `{ accessToken }`)
- `POST /api/auth/logout` -> revokes refresh token & clears cookies
- `POST /api/auth/oauth` -> `{ provider: 'google' | 'github', idToken | accessToken }` (`501` if unconfigured)
- `GET /api/dashboard/metrics` (Auth) -> `{ capital, todayPnL, weeklyPnL, monthlyPnL, netProfit, openTrades, closedTrades, winRate, lossRate, profitFactor, expectancy, sharpeRatio, sortinoRatio, calmarRatio, maxDrawdown, dataMode, allocation }`
- `GET /api/dashboard/market-feed` (Auth) -> `{ marketStatus: 'SIMULATED_DEMO', indices, advanceDecline, gainers, losers, pcr, niftyATM_OI, sectors }`
- `GET /api/strategies` (Auth) -> `Strategy[]`
- `POST /api/strategies` (Auth) -> creates strategy
- `GET /api/strategies/:id` (Auth) -> single strategy
- `PUT /api/strategies/:id` (Auth) -> updates whitelisted mutable strategy fields
- `POST /api/strategies/compare` (Auth) -> `{ strategyIds: string[] }` -> ranked `ComparisonResult[]`

### FastAPI Quant Engine (`NEXT_PUBLIC_ENGINE_URL`, default `http://localhost:8000`)
All routes below except `/health` require `Authorization: Bearer <accessToken>`:
- `GET /health` -> `{ status, engine, version, execution_mode }`
- `POST /broker/connect` -> `{ broker, credentials }`
- `POST /broker/order` -> `{ broker, credentials, symbol, direction, qty, order_type, price?, trigger_price?, max_daily_loss?, max_portfolio_heat?, max_position_qty? }` -> returns `SIMULATED` in `PAPER` mode
- `POST /engine/backtest` -> `{ strategy_name, params, start_date, end_date, initial_capital, slippage, brokerage, symbol, timeframe, seed? }` -> `{ strategy, data_source: 'SYNTHETIC_GBM', seed, metrics, trades, equity_curve }`
- `POST /engine/analytics/monte-carlo` -> `{ trades_pnl, simulations, capital, seed? }` -> `{ simulations_run, confidence_intervals: { p95, p50, p5 }, drawdown_distribution, expected_return_pct, worst_case_drawdown_pct }`
- `POST /engine/analytics/portfolio-optimize` -> `{ returns, capital }` -> Efficient Frontier weights & correlation matrix
- `POST /engine/ai/copilot` -> `{ query }`
- `GET /engine/plugins` -> `{ plugins }`
- `POST /engine/plugins/install` -> `{ category, name, files, metadata }` (`403` unless `ENABLE_PLUGIN_INSTALL=true`)
- `POST /engine/risk/kill-switch` -> `{ kill_switch_active }` (persisted in Redis + atomic file fallback)

### Database Schema (`database/prisma/schema.prisma`)
- `User`, `BrokerConnection`, `Strategy`, `StrategyVersion`, `BacktestRun`, `BacktestTrade`, `LiveOrder`, `LiveTrade`, `JournalEntry`, `JournalTag`.
