# IGRIS — Power BI Quant Analytics Suite (PBIP)

## 1. Star-Schema Architecture
```
        Dim_Strategy (1) ──────< (Many) Fact_Trades (Many) >────── (1) Dim_Broker
                                              │
                                           (Many)
                                              │
                                             (1)
                                          Dim_Date
```
- **Fact_Trades**: 433 executed trades across all 10 IGRIS strategies (`NIFTY`, `BANKNIFTY`, `STOCKS`) with `GrossPnL`, `Brokerage`, `Slippage`, `NetPnL`, `ExitReason`, `HoldingMinutes`, `Emotion`, `Confidence`, and `MarketRegime`.
- **Fact_MonteCarlo**: 1,000-path 30-day bootstrap simulation (`P10_Conservative`, `P50_Median`, `P90_Optimistic`).
- **Dim_Strategy**: All 10 seeded IGRIS strategies (`IGRIS`, `Momentum Catcher`, `Opening Range Breakout`, `Opening Range Fade`, `VWAP Reversal`, `EMA Pullback`, `2 Candle Breakout`, `Supertrend Trend Following`, `Expiry 0DTE`, `Theta Decay STBT`).
- **Dim_Broker**: `ZERODHA`, `DHAN`, `OPENALGO`, `ANGELONE` with adapter latency and fee structure.
- **Dim_Date**: 2026 Indian market trading calendar with Thursday Expiry flags (`IsExpiryDay`).

## 2. Opening in Power BI Desktop (Windows) / Power BI Service
1. Open `IGRIS_Quant_Analytics.pbip` in Power BI Desktop (Enable *Power BI Project (.pbip) save option* in Preview Features if prompted).
2. All Power Query (M) sources point to `data/*.csv` (or swap the `Source` step to PostgreSQL `Prisma` database in production).
3. All 20+ DAX measures live in `_Measures.tmdl` organized into display folders:
   - `01. Core KPIs`
   - `02. Trade Statistics`
   - `03. Risk & Alpha`
   - `04. Execution & Journal`
