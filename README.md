# IGRIS - Algorithmic Trading Research & Simulation Workspace

A multi-service quantitative research, deterministic backtesting, simulated execution, and Power BI analytics workspace built with Next.js 15, Express, FastAPI, PostgreSQL/Prisma, and Redis.

---

## 1. System Architecture

```mermaid
graph TD
    UI[Next.js 15 Web Console] -->|HTTP/Cookie+JWT| API[Express Gateway Node :5000]
    API -->|Prisma SQL| DB[PostgreSQL Database :5432]
    API -.->|Optional Auth / Health| QE[FastAPI Quant Engine :8000]
    QE -->|Streams & Kill Switch| RD[Redis :6379]
    QE -->|PAPER / LIVE Adapters| BR[Dhan / Zerodha / OpenAlgo / AngelOne]
    PBI[Power BI PBIP + Star-Schema CSVs] -->|4-Page Studio| RPT[IGRIS_Quant_Analytics.pbip]
```

> **Note on Execution & Data Modes:**
> - **Execution Mode**: Defaults to `EXECUTION_MODE=PAPER`, where broker adapters (`Dhan`, `Zerodha`, `OpenAlgo`, `AngelOne`) validate non-empty credentials and return `SIMULATED` paper fills without transmitting real orders. Live order HTTP calls run only when `EXECUTION_MODE=LIVE` and valid broker credentials are supplied (AngelOne SmartAPI live HTTP routing is not yet implemented and returns HTTP `501`).
> - **Backtesting**: `BacktestEngine` runs on reproducible seeded synthetic GBM candles (`data_source: "SYNTHETIC_GBM"`) when historical tick storage is not connected.
> - **Power BI Analytics**: Includes both a `.pbip` Semantic Model (`powerbi/`) and an interactive browser preview with `10` built-in strategy templates plus `2` Quantman strategies (`Nifty Momentum Strategy`, `Trend Buying (Chanakyastra)`) scraped into `powerbi/data/`.

---

## 2. Directory Layout

```
igris/
├── backend/            # Express API gateway (JWT + httpOnly cookie auth, Prisma CRUD, Helmet, rate-limit)
├── database/           # Canonical Prisma ORM schema (database/prisma/schema.prisma)
├── engine/             # FastAPI execution & quant engine, deterministic backtester, Redis risk state, tests
│   └── strategies/     # Canonical strategy definitions (IGRIS, Momentum Catcher)
├── frontend/           # Next.js 15 Tailwind desktop terminal & strategy workspace
├── powerbi/            # Power BI Project (.pbip), TMDL Semantic Model, DAX measures & CSV warehouse
├── plugins/            # Validated plugin registry directory
└── .planning/          # Get Shit Done (GSD) phased roadmap, state & verification tracking
```

---

## 3. Core Capabilities

- **Authenticated Quant Engine**: FastAPI endpoints (`/broker/*`, `/engine/*`) require HS256 Bearer JWT authentication (`JWT_SECRET` enforced fail-fast at startup), and Nginx blocks public `/engine/` access (`403`).
- **Gated Plugin Registry**: `/engine/plugins/install` is disabled by default (`ENABLE_PLUGIN_INSTALL=false`) and enforces category allowlists, regex names, path-traversal checks, and Python AST validation (not an OS-level VM sandbox).
- **Persistent Risk Engine**: Kill switch state and daily realized loss tracking persist in Redis (`igris:risk:kill_switch`) with an atomic local-file fallback, plus Kelly Criterion and ATR sizing calculators.
- **Broker Adapters**: Explicit `PAPER` simulation vs `LIVE` adapters for **Zerodha Kite**, **Dhan HQ**, **OpenAlgo**, and **AngelOne SmartAPI** (4 adapters).
- **Backtesting & Monte Carlo**: Seeded deterministic GBM backtesting (`BacktestEngine`) and configurable `n_simulations` Monte Carlo bootstrapper (`MonteCarloSimulator`).
- **Power BI Analytics (`powerbi/`)**: Star-schema `.pbip` model (`Fact_Trades`, `Fact_MonteCarlo`, `Dim_Strategy`, `Dim_Broker`, `Dim_Date`), 20+ DAX measures, `From Today` session filtering, and 4-page interactive preview.

---

## 4. Quick Start Guide

### Environment Setup
Copy `.env.example` to `.env` (and configure `backend/.env` and `engine/.env`) with strong `JWT_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, and `POSTGRES_PASSWORD` values. Services fail fast at startup if required secrets are missing.

### Docker Compose
```bash
docker compose up --build
```

### Local Development
1. **Prisma DB Sync**:
   ```bash
   cd backend
   npm install
   npx prisma db push --schema=../database/prisma/schema.prisma
   ```
2. **Boot API Gateway (port 5000)**:
   ```bash
   cd backend && npm run dev
   ```
3. **Boot Quant Engine (port 8000)**:
   ```bash
   cd engine && .venv/bin/python -m uvicorn app.main:app --port 8000 --reload
   ```
4. **Boot Web Terminal (port 3000)**:
   ```bash
   cd frontend && npm install && npm run dev
   ```

---

## 5. License & Contributions
Distributed under the MIT License. See [LICENSE](LICENSE) and [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.
