# Get Shit Done — IGRIS Security, Correctness & Hygiene Hardening

## What This Is
Hardening pass for **IGRIS** (`likhith-swe/IGRIS`), an algorithmic trading research and simulated/adapter execution workspace across Express (`backend/`), FastAPI (`engine/`), Next.js (`frontend/`), and Power BI (`powerbi/`). Executed using the **Get Shit Done (GSD)** phased planning and verification workflow.

## Core Value
Eliminate critical security vulnerabilities (unauthenticated engine routes, RCE plugin upload, OAuth email bypass, hardcoded secrets, silent mock DB fallback), replace deceptive stubs with honest/persistent implementations, deduplicate repository artifacts, and enforce automated CI verification.

## Requirements

### Active
- [ ] **Phase 1**: Engine JWT authentication, nginx `/engine/` lockdown, plugin upload RCE/traversal fix, and `HTTPException` preservation.
- [ ] **Phase 2**: Backend OAuth verification/lockdown, fail-fast secrets (no hardcoded fallbacks or compose secrets), helmet/CORS/rate-limit/validation, refresh-token revocation & cookie auth, and removal of silent DB mock fallback.
- [ ] **Phase 3**: Persistent Redis/file-backed Kill Switch, real risk stats lookup, honest broker simulation vs live mode, `MonteCarloRequest.simulations` & `p5` fix, and deterministic seeded backtest candles.
- [ ] **Phase 4**: Delete duplicate directories (`strategies/`, `convert-parameters-to-pine-script-unzipped/`, `backend/prisma/`) and dead `frontend/update.py`, unify naming to `igris_quant`, fix `start.sh` (`--accept-data-loss`), unify ports (`5000`) & frontend API URLs, clean root `package.json` husky script.
- [ ] **Phase 5**: Label `Math.random()` demo metrics honestly, split `strategies/[id]/page.tsx` into modular components, eliminate `any` types.
- [ ] **Phase 6**: Honest `README.md`, pinned Python dependencies, upgraded GitHub Actions CI (`v4`/`v5`, `npm ci`, Redis service, engine/backend/frontend tests).

### Out of Scope
- Live brokerage real-money order routing without user-supplied production broker credentials and explicit `execution_mode="LIVE"`.
