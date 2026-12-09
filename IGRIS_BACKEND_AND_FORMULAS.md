# IGRIS Quant Platform — Backend Contracts, Schemas, Strategies & Mathematical Formulas

> **Scope of this document:** Strictly backend services, database schemas, REST API connection contracts, algorithmic strategy definitions, broker adapters, quantitative mathematics, and the Power BI Star-Schema / DAX formulas. **Zero frontend specifications or UI design instructions are included.**

---

## 1. Service Topology, Ports & Environment Variables

| Service | Runtime | Default Base URL / Port | Purpose |
| :--- | :--- | :--- | :--- |
| **Express Gateway** | Node.js / TypeScript | `http://localhost:5000` (`PORT=5000`) | Auth (JWT + cookies + token rotation), PostgreSQL/Prisma CRUD, strategy comparison, dashboard metrics/feed |
| **FastAPI Quant Engine** | Python 3 / FastAPI | `http://localhost:8000` | Broker execution adapters, RiskEngine + Kill Switch, seeded backtester, Monte Carlo, portfolio optimizer, AI copilot, plugin registry |
| **PostgreSQL** | Postgres | `localhost:5432` (DB: `igris_quant`) | Relational persistence (`User`, `Strategy`, `BrokerConnection`, `BacktestRun`, `LiveOrder`, `LiveTrade`, `JournalEntry`) |
| **Redis** | Redis 7 | `redis://localhost:6379/0` | Event bus pub/sub (`OrderPlaced`, `OrderSimulated`, `OrderFilled`, `OrderRejected`, `BrokerReconnected`), shared kill-switch & daily loss state |
| **Nginx Reverse Proxy** | Nginx | `:80` | Routes `/api/` and `/api/auth/` (`5 req/m` auth rate limit, `10 req/s` API rate limit) to Express `:5000`; **blocks `/engine/` with `403`** externally |
| **Power BI Warehouse** | `.pbip` + CSV + TMDL | `powerbi/` | Star-schema CSV data warehouse (`537` trades, `12` strategies, `5` brokers) + DAX measures (`_Measures.tmdl`) |

### Startup & Connection Environment Variables
- **Express Backend (`backend/src/config/env.ts`)**:
  - `PORT` (default `5000`)
  - `DATABASE_URL` (PostgreSQL URI; app crashes if missing unless `USE_MOCK_DB=true` is explicitly set)
  - `JWT_SECRET` (**mandatory**, minimum `16` chars — fails fast on startup if missing/short)
  - `JWT_REFRESH_SECRET` (**mandatory**, minimum `16` chars — fails fast on startup if missing/short)
  - `ALLOWED_ORIGINS` (comma-separated CORS allowlist, default `http://localhost:3000`; wildcard `'*'` causes fatal startup error when `credentials: true` is enabled)
  - `GOOGLE_CLIENT_ID` (optional; `/api/auth/oauth` Google returns `501` if unset)
  - `GITHUB_OAUTH_ENABLED` (`true` to enable GitHub verification on `/api/auth/oauth`; otherwise `501`)
- **FastAPI Quant Engine (`engine/app/core/config.py`)**:
  - `DATABASE_URL`, `REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`
  - `JWT_SECRET` (**mandatory**, minimum `16` chars — **must match Express `JWT_SECRET`** so Bearer tokens issued by Express validate on FastAPI)
  - `JWT_ALGORITHM` (default `HS256`)
  - `ENCRYPTION_KEY` (**mandatory**, non-empty)
  - `EXECUTION_MODE` (`PAPER` default or `LIVE`)
  - `ENABLE_PLUGIN_INSTALL` (`false` default; `/engine/plugins/install` returns `403` unless `true`)

---

## 2. Authentication & Client Connection Contract

1. **Token Issuance & Transport (`backend/src/controllers/auth.ts`, `middleware/auth.ts`)**:
   - **Access Token**: HS256 JWT signed with `JWT_SECRET`, payload `{ id, email }`, TTL `1h`.
   - **Refresh Token**: HS256 JWT signed with `JWT_REFRESH_SECRET`, payload `{ id, email, jti }`, TTL `7d`, where `jti` is a `crypto.randomUUID()` registered in `tokenStore`.
   - **Cookies Set on `/register`, `/login`, `/refresh`, `/oauth`**:
     - `igris_access_token`: `httpOnly: true`, `sameSite: 'lax'`, `secure: NODE_ENV === 'production'`, `path: '/'`, `maxAge: 3600000`
     - `igris_refresh_token`: `httpOnly: true`, `sameSite: 'lax'`, `secure: NODE_ENV === 'production'`, `path: '/'`, `maxAge: 604800000`
   - **Client Connection Rules**:
     - Express `/api/dashboard/*` and `/api/strategies/*` accept **either** `Authorization: Bearer <accessToken>` header **or** `igris_access_token` cookie (`credentials: 'include'`).
     - FastAPI `/broker/*` and `/engine/*` (`require_auth` in `engine/app/core/security.py`) require **`Authorization: Bearer <accessToken>`** header (validated against shared `JWT_SECRET` with `HS256`; returns `401` if missing/invalid).
     - Refresh tokens rotate single-use: calling `POST /api/auth/refresh` revokes the old `jti` immediately and issues a new pair.
2. **Express Rate Limiting & Security**:
   - `helmet()`, JSON/urlencoded body limit `1mb`.
   - `express-rate-limit` on `/api/auth/*`: max `30` requests per `15` minutes per IP.

---

## 3. Express Gateway API Contracts (`http://localhost:5000`)

### 3.1 Health & Auth (`/health`, `/api/auth/*`)

- **`GET /health`** `[Public]`
  - **Response `200`**: `{ status: "ok", dbMode: "postgresql" | "mock", timestamp: string }`
- **`POST /api/auth/register`** `[Public]`
  - **Body**: `{ name?: string, email: string, password: string }` (`password.length >= 8`, valid email regex)
  - **Errors**: `400` validation error, `409` duplicate email
  - **Response `201`**: `{ user: { id, email, name }, accessToken, refreshToken }` + `Set-Cookie` headers
- **`POST /api/auth/login`** `[Public]`
  - **Body**: `{ email: string, password: string }` (`bcrypt` cost 12 verify)
  - **Errors**: `400` missing/invalid fields, `401` wrong credentials
  - **Response `200`**: `{ user: { id, email, name }, accessToken, refreshToken }` + `Set-Cookie` headers
- **`POST /api/auth/refresh`** `[Cookie / Body]`
  - **Input**: `req.body.refreshToken` or `igris_refresh_token` cookie
  - **Errors**: `400` missing token, `403` invalid/expired/revoked `jti`
  - **Response `200`**: `{ accessToken, refreshToken }` + rotated `Set-Cookie` headers
- **`POST /api/auth/logout`** `[Cookie / Body]`
  - **Input**: `req.body.refreshToken` or `igris_refresh_token` cookie (revokes `jti` if valid)
  - **Response `200`**: `{ ok: true }` (clears both auth cookies)
- **`POST /api/auth/oauth`** `[Public]`
  - **Body**: `{ provider: "google" | "github", idToken?: string, accessToken?: string }`
  - **Verification**: Google checks `https://oauth2.googleapis.com/tokeninfo` (`aud === GOOGLE_CLIENT_ID`, `email_verified === 'true'`); GitHub checks `https://api.github.com/user` & `/user/emails`. Returns `501` if provider env is not configured.
  - **Response `200`**: `{ user: { id, email, name }, accessToken, refreshToken }` + `Set-Cookie` headers

### 3.2 Dashboard Endpoints (`/api/dashboard/*`, `[Auth]`)

- **`GET /api/dashboard/metrics`** `[Auth: Bearer or Cookie]`
  - **Response `200`**:
    ```json
    {
      "capital": 100000.0,
      "todayPnL": 0.0,
      "weeklyPnL": 0.0,
      "monthlyPnL": 0.0,
      "netProfit": 0.0,
      "openTrades": 0,
      "closedTrades": 0,
      "winRate": 0.0,
      "lossRate": 0.0,
      "profitFactor": 0.0,
      "expectancy": 0.0,
      "sharpeRatio": 0.0,
      "sortinoRatio": 0.0,
      "calmarRatio": 0.0,
      "maxDrawdown": 0.0,
      "largestWin": 0.0,
      "largestLoss": 0.0,
      "avgWin": 0.0,
      "avgLoss": 0.0,
      "avgHoldingTime": "0 mins",
      "dailyReturn": 0.0,
      "monthlyReturn": 0.0,
      "strategiesActiveCount": 0,
      "dataMode": "BASELINE_ZERO | DATABASE",
      "allocation": [
        { "name": "Nifty Options (Straddles)", "alloc": "45%", "amount": "₹45,000.00", "color": "bg-brand" },
        { "name": "BankNifty Momentum Buying", "alloc": "30%", "amount": "₹30,000.00", "color": "bg-indigo-500" },
        { "name": "Liquid Funds / Collateral", "alloc": "15%", "amount": "₹15,000.00", "color": "bg-emerald-500" },
        { "name": "Midcap Directional Selling", "alloc": "10%", "amount": "₹10,000.00", "color": "bg-amber-500" }
      ]
    }
    ```
- **`GET /api/dashboard/market-feed`** `[Auth: Bearer or Cookie]`
  - **Response `200`**: `{ marketStatus: "SIMULATED_DEMO", indices: [...], advanceDecline: {...}, gainers: [...], losers: [...], pcr: 1.14, niftyATM_OI: { ce: "1.2M", pe: "1.4M" }, sectors: [...] }`

### 3.3 Strategy CRUD & Comparison (`/api/strategies/*`, `[Auth]`)

- **`GET /api/strategies`** `[Auth]` -> User-scoped `Strategy[]` ordered by `updatedAt DESC`.
- **`POST /api/strategies`** `[Auth]`
  - **Required Body**: `name`, `category`, `instrument`, `timeframe`
  - **Optional Body**: `description`, `direction` (default `BOTH`), `entryLogic`, `exitLogic`, `target` (default `0`), `stopLoss` (default `0`), `trailingStop`, `riskPercent` (default `1.0`), `positionSize` (default `1.0`), `tradingWindow` (default `09:15-15:30`), `maxTradesPerDay` (default `3`), `filters` (JSON), `riskRules` (JSON), `notes`
  - **Response `201`**: Created `Strategy` (`status: "DRAFT"`)
- **`GET /api/strategies/:id`** `[Auth]` -> User-scoped `Strategy` or `404`.
- **`PUT /api/strategies/:id`** `[Auth]` -> Updates only whitelisted mutable fields (`status` must be `'DRAFT' | 'ACTIVE' | 'ARCHIVED'`); rejects/ignores `id` or `userId` overwrite.
- **`POST /api/strategies/compare`** `[Auth]`
  - **Body**: `{ strategyIds: string[] }`
  - **Response `200`**: Ranked `ComparisonResult[]` (`id`, `name`, `category`, `winRate`, `netProfit`, `drawdown`, `profitFactor`, `sharpe`, `sortino`, `calmar`, `expectancy`, `avgRR`, `tradeCount`, `longestWinStreak`, `longestLossStreak`, `score`, `rank`), sorted by `score DESC`.

---

## 4. FastAPI Quant Engine API Contracts (`http://localhost:8000`)

All routes except `GET /health` require `Authorization: Bearer <accessToken>`.

- **`GET /health`** `[Public]`
  - **Response `200`**: `{ status: "online", engine: "IGRIS Engine", version: "1.1.0", execution_mode: "PAPER" | "LIVE" }`
- **`POST /broker/connect`** `[Bearer JWT]`
  - **Body**: `{ broker: "ZERODHA" | "KITE" | "DHAN" | "OPENALGO" | "ANGELONE", credentials: Record<string, any> }`
  - **Credential Keys Required**:
    - `ZERODHA` / `KITE`: `api_key`, `access_token`
    - `DHAN`: `client_id`, `access_token`
    - `OPENALGO`: `api_key`, optional `api_url` (default `http://localhost:5000/api`)
    - `ANGELONE`: `api_key`, `client_code` (or `access_token`)
  - **Response `200`**: `{ status: "CONNECTED", broker, execution_mode }` (or `400` on invalid creds / unsupported broker).
- **`POST /broker/order`** `[Bearer JWT]`
  - **Body**:
    - `broker: string`, `credentials: Record<string, any>`, `symbol: string`
    - `direction: "BUY" | "SELL"`, `qty: int (1..10000)`, `order_type: "MARKET" | "LIMIT" | "SL-M" | "SL-L"`
    - `price?: float (>0)`, `trigger_price?: float (>0)`
    - `max_daily_loss: float (default 5000.0)`, `max_portfolio_heat: float (default 70.0, <=100)`, `max_position_qty: int (default 1000)`
  - **Risk Reject `200`**: `{ status: "REJECTED_BY_RISK", reason, risk_stats }`
  - **Order Result `200`**:
    - `PAPER` mode: `{ broker_order_id: "SIM_...", status: "SIMULATED", is_simulated: true, execution_mode: "PAPER", price, message }`
    - `LIVE` mode: submits to broker REST endpoint (Zerodha/Dhan/OpenAlgo; AngelOne live raises `501`) and returns `{ broker_order_id, status: "SUBMITTED", is_simulated: false, execution_mode: "LIVE", price, message }`
- **`POST /engine/backtest`** `[Bearer JWT]`
  - **Body**: `{ strategy_name: string, params: Record<string, any>, start_date: "YYYY-MM-DD", end_date: "YYYY-MM-DD", initial_capital: float (100000), slippage: float (0.5), brokerage: float (20.0), symbol: string ("NIFTY"), timeframe: string ("15m"), seed?: int }`
  - **Response `200`**: `{ strategy, data_source: "SYNTHETIC_GBM", seed, metrics: {...}, trades: [...], equity_curve: [...] }`
- **`POST /engine/analytics/monte-carlo`** `[Bearer JWT]`
  - **Body**: `{ trades_pnl: float[], simulations: int (1..50000, default 1000), capital: float (default 100000.0), seed?: int }`
  - **Response `200`**: `{ simulations_run, confidence_intervals: { p95, p50, p5 }, drawdown_distribution: { p95_worst, p50_median, p5_best }, expected_return_pct, worst_case_drawdown_pct }`
- **`POST /engine/analytics/portfolio-optimize`** `[Bearer JWT]`
  - **Body**: `{ returns: Record<string, float[]>, capital: float (default 100000.0) }`
  - **Response `200`**: `{ correlation_matrix, diversification_score, max_sharpe_portfolio: { return, volatility, sharpe, weights, capital_allocation }, minimum_variance_portfolio: { return, volatility, weights, capital_allocation }, risk_contribution }` (or `{ error: "INSUFFICIENT_ASSETS", allocation }` if `< 2` strategies)
- **`POST /engine/ai/copilot`** `[Bearer JWT]`
  - **Body**: `{ query: string }` -> **Response `200`**: `{ response: string, action: string, parameters_suggested: Record<string, any> }`
- **`GET /engine/plugins`** `[Bearer JWT]` -> Optional query `?category=...` -> `{ plugins: PluginMetadata[] }`
- **`POST /engine/plugins/install`** `[Bearer JWT]`
  - **Gating**: Returns `403` unless `ENABLE_PLUGIN_INSTALL=true`. Enforces category allowlist (`strategies`, `indicators`, `risk`, `brokers`, `analytics`, `ai`), regex naming, `realpath` traversal guard, allowed extensions (`.py`, `.yaml`, `.yml`, `.json`, `.md`), and Python AST blocklist.
  - **Body**: `{ category, name, files: Record<string, string>, metadata: Record<string, any> }` -> `{ success: boolean }`
- **`POST /engine/risk/kill-switch`** `[Bearer JWT]`
  - Toggles `risk_engine.kill_switch_active` in Redis key `igris:risk:kill_switch` + atomic JSON fallback file, broadcasts `KILL_SWITCH_TOGGLED`, returns `{ kill_switch_active: boolean }`.

---

## 5. Canonical PostgreSQL / Prisma Schema (`database/prisma/schema.prisma`)

- `User(id UUID PK, email unique, password, name?, createdAt, updatedAt)`
- `BrokerConnection(id UUID PK, userId->User, broker, apiKey, apiSecret, accessToken?, active=true, status="DISCONNECTED", createdAt, updatedAt)`
- `Strategy(id UUID PK, userId->User, name, description?, category, instrument, timeframe, direction, entryLogic, exitLogic, target Float, stopLoss Float, trailingStop Float?, riskPercent=1.0, positionSize=1.0, tradingWindow, maxTradesPerDay=3, filters Json?, riskRules Json?, notes?, version=1, status="DRAFT", createdAt, updatedAt)`
- `StrategyVersion(id UUID PK, strategyId->Strategy, version Int, entryLogic, exitLogic, target Float, stopLoss Float, createdAt)`
- `BacktestRun(id UUID PK, userId->User, strategyId->Strategy, startDate, endDate, capital Float, slippage Float, brokerage Float, timeframe, metrics Json, status="PENDING", createdAt)`
- `BacktestTrade(id UUID PK, backtestId->BacktestRun, symbol, direction, entryTime, exitTime, entryPrice Float, exitPrice Float, quantity Int, pnl Float, exitReason, greeks Json?)`
- `LiveOrder(id UUID PK, strategyId?->Strategy, brokerId->BrokerConnection, brokerOrderId?, symbol, direction, orderType, quantity Int, price Float?, triggerPrice Float?, status="PENDING", createdAt, updatedAt)`
- `LiveTrade(id UUID PK, userId->User, strategyId?->Strategy, orderId, symbol, direction, entryTime, exitTime?, entryPrice Float, exitPrice Float?, quantity Int, pnl Float?, status="OPEN", createdAt, updatedAt)`
- `JournalEntry(id UUID PK, userId->User, tradeId? unique->LiveTrade, date, notes?, emotion?, confidence?, screenshot?, tags->JournalTag[])`
- `JournalTag(id UUID PK, name unique, entries->JournalEntry[])`

---

## 6. Mathematical & Quantitative Formulas (All Modules)

### 6.1 Deterministic Strategy Comparison Scoring (`backend/src/controllers/strategies.ts`)
For each strategy `s`:
- `RR = s.stopLoss > 0 ? s.target / s.stopLoss : 1.5`
- `winRate = 45 + min(25, 20 / max(RR, 0.5))`
- `profitFactor = max(1.1, RR * (winRate / (100 - winRate)))`
- `expectancy = (s.target * (winRate / 100)) - (s.stopLoss * (1 - winRate / 100))`
- `drawdown = max(2.0, s.riskPercent * 4.5)`
- `sharpe = profitFactor * 1.15`, `sortino = sharpe * 1.2`, `calmar = sharpe * 1.35`
- `tradeCount = s.maxTradesPerDay * 20`, `netProfit = expectancy * tradeCount`
- `score = (winRate * 0.2) + (sharpe * 20) + (profitFactor * 15) - (drawdown * 2)`

### 6.2 Backtest Synthetic GBM & Performance Metrics (`engine/app/backtest/engine.py`)
- **Deterministic Seed**: If `seed` is omitted, `SHA-256("{strategy_name}|{symbol}|{timeframe}|{start_date}|{end_date}")` first 8 bytes big-endian uint64.
- **Initial Spot**: `24000.0` (if `"NIFTY"` in symbol), `52000.0` (if `"BANK"` in symbol), else `1000.0`.
- **Intraday Session Bars**: Weekdays `09:15–15:30`; opening bar `09:15` applies `gap ~ N(0, 0.005)`, subsequent bars apply `pct_change ~ N(mu=0.0001, sigma=0.0015)`; `high = max(open, close) * (1 + |N(0.001, 0.0008)|)`, `low = min(open, close) * (1 - |N(0.001, 0.0008)|)`.
- **Fill & PnL per Trade**:
  - `actual_entry = entry_close + (slippage * mult)`, `actual_exit = exit_close - (slippage * mult)`, where `mult = +1` (`BUY`) or `-1` (`SELL`).
  - `qty = int(position_size * 50)`
  - `pnl = ((actual_exit - actual_entry) * qty * mult) - brokerage`
- **Aggregate Backtest Metrics**:
  - `win_rate = (win_count / n_trades) * 100`
  - `profit_factor = sum(wins) / (abs(sum(losses)) + 1e-9)`
  - `expectancy = (win_rate / 100 * avg_win) + ((1 - win_rate / 100) * avg_loss)`
  - `drawdowns[i] = ((peaks[i] - equity[i]) / (peaks[i] + 1e-9)) * 100`, `max_drawdown = max(drawdowns)`
  - `sharpe = (mean(returns) / (std(returns) + 1e-9)) * sqrt(252)`
  - `sortino = (mean(returns) / (std(returns[returns < 0]) + 1e-9)) * sqrt(252)`
  - `calmar = (mean(returns) * 252) / (max_drawdown / 100 + 1e-9)`

### 6.3 Risk Engine, Portfolio Heat & Position Sizing (`engine/app/risk/engine.py`)
- **Daily Loss Tracking**: Stored in Redis key `igris:risk:daily:{YYYY-MM-DD}` (`48h` TTL) + atomic JSON fallback.
- **Portfolio Heat**: `total_cap = max(available_capital + used_margin, 1.0)`, `portfolio_heat = (used_margin / total_cap) * 100`.
- **Order Validation Order-of-Checks**:
  1. `kill_switch_active == true` -> reject `MASTER_KILL_SWITCH_ACTIVE`
  2. `news_blackout_active == true` -> reject `NEWS_BLACKOUT_WINDOW`
  3. `daily_loss >= max_daily_loss` -> reject `BREACH_DAILY_LOSS_LIMIT`
  4. `available_capital <= 0` or `margin_required > available_capital` -> reject `INSUFFICIENT_AVAILABLE_CAPITAL`
  5. `current_heat + ((margin_required / available_capital) * 100) > max_portfolio_heat` -> reject `BREACH_MAX_PORTFOLIO_HEAT`
  6. `qty <= 0` or `qty > max_position_qty` -> reject `BREACH_MAX_POSITION_LIMIT`
- **Half-Kelly Criterion**:
  - Given win rate `p` (`0..1`), `q = 1 - p`, reward/risk ratio `r = avg_win / avg_loss`:
  - `kelly_fraction = (p * r - q) / r`
  - `scaled_fraction = clamp(kelly_fraction * 0.5, 0.0, 0.3)`
  - `kelly_capital = round(capital * scaled_fraction, 2)`
- **ATR Position Sizing**:
  - `risk_amount = capital * (risk_pct / 100)`
  - `stop_distance = atr * multiplier`
  - `qty = max(1, int(risk_amount / (stop_distance * point_value)))`

### 6.4 Monte Carlo, Walk-Forward, Portfolio Optimization & Regime Math
- **Monte Carlo Simulator (`engine/app/backtest/monte_carlo.py`)**:
  - Repeats `n_simulations` (`1..50000`), shuffling `trades_pnl`: skips each trade with probability `skip_probability = 0.05`; otherwise applies `adjusted_pnl = pnl - (N(0, slip_deviation=0.1) * abs(pnl))`.
  - Records `final_return_pct = ((capital - initial_capital) / initial_capital) * 100` and peak-to-trough `max_dd %`.
  - Outputs percentiles `(p95, p50, p5)` for returns and `(p95_worst, p50_median, p5_best)` for drawdowns.
- **Walk-Forward Efficiency (`engine/app/backtest/validation.py`)**:
  - Sliding `n_splits=3`, `train_ratio=0.7`, `step = int((1 - train_ratio) * N / n_splits)`.
  - `WFE (%) = (out_sample_profit / in_sample_profit) * 100` (`> 50–60%` indicates robustness).
- **Portfolio Optimizer (`engine/app/analytics/portfolio_optimizer.py`)**:
  - Annualized mean return: `mu_i = mean(r_i) * 252`; annualized vol: `sigma_i = std(r_i) * sqrt(252)`.
  - Random frontier search (`1,000` normalized weight vectors `w`):
    - `p_return = sum(mu * w)`
    - `p_vol_ann = sqrt(w^T * Cov * w) * sqrt(252)`
    - `p_sharpe = (p_return - 0.05) / p_vol_ann` (risk-free rate `r_f = 5%`)
  - Max-Sharpe risk contribution & diversification:
    - `portfolio_vol = sqrt(w^T * Cov * w)`
    - `marginal_risk = (Cov @ w) / portfolio_vol`
    - `risk_contribution_i = (w_i * marginal_risk_i) / portfolio_vol`
    - `diversification_score = sum(sigma * w) / portfolio_vol`
- **Market Regime Classification (`engine/app/ai/regime.py`)**:
  - Requires `>= 50` candles (`SMA_50`, `SMA_200` or `SMA_100`).
  - Trend: `BULLISH` if `close > SMA_50 > SMA_200`; `BEARISH` if `close < SMA_50 < SMA_200`; else `NEUTRAL`.
  - Annualized Vol: `vol = std(pct_change, 20) * sqrt(252) * 100` (`HIGH` if `> 22%`, `LOW` if `< 12%`, else `NORMAL`).
  - `vix_approximation = vol * 0.85`.

### 6.5 European Black-Scholes & Greeks (`blackScholes.ts`)
- Inputs: Spot `S`, Strike `K`, Time to expiry `T = max(DTE / 365, 1e-8)`, Implied Volatility `sigma = max(IV / 100, 1e-6)`, Risk-free rate `r`.
- `d1 = (ln(S / K) + (r + 0.5 * sigma^2) * T) / (sigma * sqrt(T))`
- `d2 = d1 - sigma * sqrt(T)`
- Option Price:
  - Call (`CE`): `S * N(d1) - K * exp(-r * T) * N(d2)`
  - Put (`PE`): `K * exp(-r * T) * N(-d2) - S * N(-d1)`
- Greeks:
  - `Delta`: `N(d1)` (`CE`) or `N(d1) - 1` (`PE`)
  - `Gamma`: `N'(d1) / (S * sigma * sqrt(T))`
  - `Theta` (per calendar day):
    - `CE`: `(-S * N'(d1) * sigma / (2 * sqrt(T)) - r * K * exp(-r * T) * N(d2)) / 365`
    - `PE`: `(-S * N'(d1) * sigma / (2 * sqrt(T)) + r * K * exp(-r * T) * N(-d2)) / 365`
  - `Vega` (per `1%` IV move): `(S * N'(d1) * sqrt(T)) / 100`
- Strike Rounding: `round(price / step) * step` (`step = 50` for NIFTY, `100` for BANKNIFTY).

### 6.6 Base Strategy Indicators & Martingale / Scalper Sizing Math
- **Base Strategy Indicators (`engine/strategies/base.py`)**:
  - `EMA`: spans `9, 20, 50, 200` (`ewm(..., adjust=False).mean()`)
  - `RSI_14`: `rs = rolling_mean(gain, 14) / (rolling_mean(loss, 14) + 1e-9)`, `RSI = 100 - 100 / (1 + rs)`
  - `MACD`: `EMA_12 - EMA_26`, signal `EMA_9(MACD)`
  - `Bollinger Bands (20, 2)`: `SMA_20 ± 2 * std_20`
  - `Intraday VWAP`: `cumsum(((H + L + C) / 3) * V) / (cumsum(V) + 1e-9)`
- **Nifty Martingale AI `x2` Lot Progression** (Base capital `>= ₹5,00,000`, NIFTY lot size `65`):
  - `lots = 2^(step - 1)` for `step in {1, 2, 3, 4}` -> `1, 2, 4, 8` lots (`65, 130, 260, 520` qty).
  - Step payouts: `TP = +₹4,000 * lots`, `SL = -₹8,000 * lots`.
  - State transition: Win -> reset `step = 1`; Loss -> `step = min(4, step + 1)`.
  - 2.5-Year Backtest Baseline: Net PnL `₹6,07,574`, Annualized `₹2,43,030`, Avg Monthly `₹20,252` (`27/30` months positive), MaxDD `-₹30,166`, Win Rate `68%`, Profit Factor `1.76`, Avg Recovery `4` days (max `22` days).
- **Nifty 1m Scalper Margin & Hedge Math** (NIFTY lot size `65`, `atmPremium = ₹115.00`, `otmHedgePremium = ₹12.50`, SPAN credit = `₹125/qty`):
  - `qty = lots * 65` (`lots in {1, 2, 3, 4, 5, 8, 10, 20}`)
  - `nakedOutflow = round(qty * 115.00)`, `hedgedOutflow = round(qty * (115.00 + 12.50))`, `spanMarginBenefit = round(qty * 125)`
  - Targets/Stops per lot: Naked (`TP +₹1,500`, `SL -₹750`, `+6/-3` pts baseline; simulated ticks `+6.5 / -3.5`), Hedged (`TP +₹1,200`, `SL -₹450`; simulated ticks `+5.2 / -2.2`).

---

## 7. Complete Strategy Catalog (1–14) & 25 Consensus Indicators

### 7.1 Twelve Seeded & Live-Scraped Strategies (`backend/src/seed.ts`)

| # | Name | Category | Instr | TF | Dir | Target / SL / TSL (pts) | Risk / MaxDay | Window | Exact Entry & Exit Logic |
| :-: | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| 1 | **IGRIS** | `OPTIONS` | `BANKNIFTY` | `30m` | `BOTH` | `50 / 100 / —` | `1.5% / 1` | `09:15-15:15` | `C1_GREEN & C2_GREEN -> STORE_LOW -> REVISIT_LOW -> BUY_PUT \| C1_RED & C2_RED -> STORE_HIGH -> REVISIT_HIGH -> BUY_CALL`; Exit: `TARGET_50 \| STOP_100 \| TIME_1515`; Daily loss cap `₹5,000` |
| 2 | **Momentum Catcher** | `MOMENTUM` | `NIFTY` | `5m` | `BOTH` | `40 / 40 / —` | `1.0% / 2` | `09:15-12:00` | `BREAK_OUT_OPEN_RANGE_HIGH -> BUY_CE \| BREAK_OUT_OPEN_RANGE_LOW -> BUY_PE`; Exit: `TARGET_40 \| STOP_40 \| TIME_1200` |
| 3 | **Opening Range Breakout** | `MOMENTUM` | `NIFTY` | `30m` | `BOTH` | `80 / 40 / 15` | `1.0% / 2` | `09:45-15:00` | `CROSS_UP(CLOSE, ORB_HIGH) -> BUY_CE \| CROSS_DOWN(CLOSE, ORB_LOW) -> BUY_PE`; Exit: `TARGET_80 \| STOP_40` |
| 4 | **Opening Range Fade** | `MEAN_REVERSION` | `BANKNIFTY` | `15m` | `BOTH` | `60 / 30 / —` | `1.0% / 2` | `09:30-14:30` | `CROSS_UP(HIGH, ORB_HIGH) & CLOSE < ORB_HIGH -> SELL_CE \| CROSS_DOWN(LOW, ORB_LOW) & CLOSE > ORB_LOW -> BUY_PE`; Exit: `TARGET_60 \| STOP_30` |
| 5 | **VWAP Reversal** | `MEAN_REVERSION` | `STOCKS` | `5m` | `BOTH` | `20 / 10 / 5` | `0.5% / 4` | `09:15-15:15` | `CROSS_UP(LOW, VWAP_LOWER_BAND) -> BUY \| CROSS_DOWN(HIGH, VWAP_UPPER_BAND) -> SELL`; Exit: `TARGET_20 \| STOP_10` |
| 6 | **EMA Pullback** | `MOMENTUM` | `NIFTY` | `15m` | `BOTH` | `50 / 25 / 10` | `1.0% / 3` | `09:30-15:00` | `TREND_UP & TOUCH(LOW, EMA_20) -> BUY \| TREND_DOWN & TOUCH(HIGH, EMA_20) -> SELL`; Exit: `TARGET_50 \| STOP_25` |
| 7 | **2 Candle Breakout** | `MOMENTUM` | `BANKNIFTY` | `15m` | `BOTH` | `100 / 50 / 20` | `1.0% / 2` | `09:45-15:00` | `CROSS_UP(CLOSE, TWO_CANDLE_HIGH) -> BUY \| CROSS_DOWN(CLOSE, TWO_CANDLE_LOW) -> SELL`; Exit: `TARGET_100 \| STOP_50` |
| 8 | **Supertrend Trend Following** | `MOMENTUM` | `NIFTY` | `15m` | `BOTH` | `150 / 50 / 30` | `2.0% / 2` | `09:15-15:15` | `SUPERTREND_BUY -> BUY \| SUPERTREND_SELL -> SELL` `(7,3)`; Exit: `SUPERTREND_REVERSE \| TARGET_150 \| STOP_50` |
| 9 | **Expiry 0DTE** | `OPTIONS` | `NIFTY` | `5m` | `BOTH` | `20 / 15 / —` | `1.5% / 1` | `09:20-15:10` | `EXPIRY_DAY & SELL_OTM_CE & SELL_OTM_PE (DELTA 0.15)`; Exit: `THETA_DECAY_80_PCT \| STOP_SL_30_PCT_PREMIUM` |
| 10 | **Theta Decay STBT** | `OPTIONS` | `BANKNIFTY` | `30m` | `BOTH` | `30 / 20 / —` | `2.0% / 1` | `15:15-15:30` | `TIME_1515 & SELL_ATM_CE & SELL_ATM_PE (STRADDLE)`; Exit: `TIME_0920_NEXT_DAY \| STOP_20_PCT_COMBINED_PREMIUM` |
| 11 | **Nifty Momentum Strategy** *(Quantman #1260, Run 12037013)* | `MOMENTUM` | `NIFTY` | `5m` | `LONG` | `45 / 30 / 15` | `1.5% / 2` | `09:20-14:15` | `MOMENTUM_SURGE & ACTIVE_SESSION(09:20-14:15) -> BUY_CE`; Exit: `TRAILING_SL \| TIME_1525`; Margin `₹30,000` (3x `₹90,000`); `30` live scraped trades (`-₹288`) |
| 12 | **Trend Buying (Chanakyastra)** *(Quantman #1202, Run 11937851)* | `OPTIONS` | `NIFTY` | `15m` | `BOTH` | `65 / 45 / 20` | `2.0% / 3` | `09:45-15:25` | `MULTI_TREND_UP & PREMIUM_MATCH -> BUY_CE \| MULTI_TREND_DOWN & PREMIUM_MATCH -> BUY_PE`; Exit: `TRAILING_SL \| FIXED_DAY_SL \| TIME_1525`; Margin `₹1,00,000` (3x `₹3,00,000`); `74` live scraped trades (`+₹43,355`) |

- **13. Nifty 1m High-Frequency Scalper**: `1m` NIFTY 50 option scalping with optional `+150/-150` OTM wing hedge and instant flatten.
- **14. Nifty Martingale AI**: `15m` NIFTY 50 (`>= ₹5L` capital), calibrated `09:15–09:30`, signal `#1` at `09:30` on `>= 20/25` (`80%`) indicator consensus, square-off `15:15`.

### 7.2 All 25 Technical Indicators (Weight-Based Consensus Engine)
1. Supertrend `(7, 3)` `[TREND, 15m, w5]` | 2. EMA `9/21` Crossover `[TREND, 15m, w5]` | 3. RSI `(14)` `[MOMENTUM, 15m, w4]` | 4. MACD `(12, 26, 9)` `[MOMENTUM, 15m, w4]` | 5. ADX `(14)` `[TREND, 15m, w4]` | 6. VWAP Position `[VOLUME, Intraday, w5]` | 7. Bollinger Bands `(20, 2)` `[VOLATILITY, 15m, w4]` | 8. ATR `(14)` `[VOLATILITY, 15m, w3]` | 9. Ichimoku Kumo `[TREND, 15m, w4]` | 10. Stochastic Oscillator `[MOMENTUM, 15m, w3]` | 11. Donchian Channel `(20)` `[TREND, 15m, w4]` | 12. Parabolic SAR `[TREND, 15m, w3]` | 13. Keltner Channel `[VOLATILITY, 15m, w4]` | 14. Central Pivot Range (CPR) `[PATTERN, Daily, w5]` | 15. Previous Day High (PDH) `[PATTERN, Daily, w5]` | 16. Money Flow Index (MFI) `[VOLUME, 15m, w3]` | 17. Williams `%R` `[MOMENTUM, 15m, w3]` | 18. Volume Profile POC `[VOLUME, Intraday, w4]` | 19. Hull Moving Average `(9)` `[TREND, 15m, w4]` | 20. MTF Supertrend `(5m+15m)` `[TREND, Multi, w5]` | 21. Commodity Channel Index (CCI) `[MOMENTUM, 15m, w3]` | 22. TTM Squeeze `[VOLATILITY, 15m, w4]` | 23. Elder Ray Index `[MOMENTUM, 15m, w3]` | 24. Rate of Change `(ROC 12)` `[MOMENTUM, 15m, w3]` | 25. Fibonacci `61.8%` Golden Retracement `[PATTERN, Intraday, w4]`.

---

## 8. Power BI Semantic Model, CSV Warehouse & Complete DAX Library (`powerbi/`)

### 8.1 Star Schema & Relationships (`relationships.tmdl` & `powerbi/data/*.csv`)
- **Relationships (`oneDirection` `Many -> One`)**:
  - `Fact_Trades.StrategyID -> Dim_Strategy.StrategyID`
  - `Fact_Trades.BrokerID -> Dim_Broker.BrokerID`
  - `Fact_Trades.DateKey -> Dim_Date.DateKey`
  - Standalone table: `Fact_MonteCarlo`
- **CSV Table Columns**:
  - `Fact_Trades.csv` (`537` rows = `433` seeded + `104` Quantman live): `TradeID, StrategyID, BrokerID, DateKey, EntryTime, ExitTime, HourBucket, Instrument, Symbol, Direction, Quantity, EntryPrice, ExitPrice, GrossPnL, Brokerage, Slippage, NetPnL, ExitReason, HoldingMinutes, Emotion, Confidence, MarketRegime`
  - `Dim_Strategy.csv` (`12` rows `STR-01..STR-12`): `StrategyID, StrategyName, Category, Instrument, Timeframe, Direction, TargetPts, StopLossPts, RiskPercent, Status`
  - `Dim_Broker.csv` (`5` rows `BRK-01..BRK-05`: `ZERODHA, DHAN, OPENALGO, ANGELONE, ALICEBLUE`): `BrokerID, BrokerName, Adapter, Status, AvgLatencyMs, FlatFeeINR`
  - `Dim_Date.csv`: `DateKey, Date, Year, Quarter, MonthNum, MonthName, MonthYear, WeekOfYear, DayOfWeekNum, DayName, IsExpiryDay`
  - `Fact_MonteCarlo.csv` (`30` steps from `1,000` bootstrap paths of `2` trades/day): `DayStep, P10_Conservative, P50_Median, P90_Optimistic`

### 8.2 All 26 DAX Measures (`_Measures.tmdl`)
```dax
Initial Capital       = 1000000
Total Net PnL         = SUM(Fact_Trades[NetPnL])
Total Gross PnL       = SUM(Fact_Trades[GrossPnL])
Current Equity        = [Initial Capital] + [Total Net PnL]
ROI %                 = DIVIDE([Total Net PnL], [Initial Capital], 0)
From Today Net PnL    = CALCULATE([Total Net PnL], Dim_Date[Date] >= DATE(2026, 12, 7))

Total Trades          = COUNTROWS(Fact_Trades)
Winning Trades        = CALCULATE(COUNTROWS(Fact_Trades), Fact_Trades[NetPnL] > 0)
Losing Trades         = CALCULATE(COUNTROWS(Fact_Trades), Fact_Trades[NetPnL] <= 0)
Win Rate %            = DIVIDE([Winning Trades], [Total Trades], 0)
Loss Rate %           = 1 - [Win Rate %]
Gross Profit          = CALCULATE(SUM(Fact_Trades[NetPnL]), Fact_Trades[NetPnL] > 0)
Gross Loss            = ABS(CALCULATE(SUM(Fact_Trades[NetPnL]), Fact_Trades[NetPnL] <= 0))
Profit Factor         = DIVIDE([Gross Profit], [Gross Loss], 0)
Expectancy per Trade  = DIVIDE([Total Net PnL], [Total Trades], 0)
Avg Win               = DIVIDE([Gross Profit], [Winning Trades], 0)
Avg Loss              = -DIVIDE([Gross Loss], [Losing Trades], 0)
Avg Holding Mins      = AVERAGE(Fact_Trades[HoldingMinutes])
Execution Cost Drag   = SUM(Fact_Trades[Brokerage]) + SUM(Fact_Trades[Slippage])

Running Equity Curve  = VAR CurrentDate = MAX(Dim_Date[Date]) RETURN [Initial Capital] + CALCULATE([Total Net PnL], FILTER(ALLSELECTED(Dim_Date[Date]), Dim_Date[Date] <= CurrentDate))
Peak Equity           = VAR CurrentDate = MAX(Dim_Date[Date]) RETURN MAXX(FILTER(ALLSELECTED(Dim_Date[Date]), Dim_Date[Date] <= CurrentDate), [Running Equity Curve])
Drawdown INR          = [Running Equity Curve] - [Peak Equity]
Drawdown %            = DIVIDE([Drawdown INR], [Peak Equity], 0)
Max Drawdown %        = MINX(ALLSELECTED(Dim_Date[Date]), [Drawdown %])
Sharpe Ratio (Ann.)   = VAR DailyReturns = ADDCOLUMNS(VALUES(Dim_Date[Date]), "@DailyRet", DIVIDE([Total Net PnL], [Initial Capital], 0)) VAR AvgRet = AVERAGEX(DailyReturns, [@DailyRet]) VAR StdRet = STDEVX.P(DailyReturns, [@DailyRet]) RETURN DIVIDE(AvgRet * SQRT(252), StdRet, 0)
Disciplined Alpha %   = VAR DiscPnL = CALCULATE([Total Net PnL], Fact_Trades[Emotion] IN {"DISCIPLINED", "PATIENT"}) RETURN DIVIDE(DiscPnL, [Total Net PnL], 0)
```
