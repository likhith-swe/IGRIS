import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import prisma from '../config/db';

export const getDashboardMetrics = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const closedTradesCount = await prisma.liveTrade.count({
      where: { userId, status: 'CLOSED' },
    });

    const openTradesCount = await prisma.liveTrade.count({
      where: { userId, status: 'OPEN' },
    });

    const strategiesCount = await prisma.strategy.count({
      where: { userId },
    });

    const defaultMetrics = {
      capital: 100000.0,
      todayPnL: 0.0,
      weeklyPnL: 0.0,
      monthlyPnL: 0.0,
      netProfit: 0.0,
      openTrades: openTradesCount,
      closedTrades: closedTradesCount,
      winRate: 0.0,
      lossRate: 0.0,
      profitFactor: 0.0,
      expectancy: 0.0,
      sharpeRatio: 0.0,
      sortinoRatio: 0.0,
      calmarRatio: 0.0,
      maxDrawdown: 0.0,
      largestWin: 0.0,
      largestLoss: 0.0,
      avgWin: 0.0,
      avgLoss: 0.0,
      avgHoldingTime: '0 mins',
      dailyReturn: 0.0,
      monthlyReturn: 0.0,
      strategiesActiveCount: strategiesCount,
      dataMode: closedTradesCount === 0 ? 'BASELINE_ZERO' : 'DATABASE',
      allocation: [
        { name: 'Nifty Options (Straddles)', alloc: '45%', amount: '₹45,000.00', color: 'bg-brand' },
        { name: 'BankNifty Momentum Buying', alloc: '30%', amount: '₹30,000.00', color: 'bg-indigo-500' },
        { name: 'Liquid Funds / Collateral', alloc: '15%', amount: '₹15,000.00', color: 'bg-emerald-500' },
        { name: 'Midcap Directional Selling', alloc: '10%', amount: '₹10,000.00', color: 'bg-amber-500' },
      ],
    };

    return res.json(defaultMetrics);
  } catch (error: unknown) {
    console.error('Error fetching dashboard metrics:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getLiveMarketFeed = async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const feed = {
    marketStatus: 'SIMULATED_DEMO',
    indices: [
      { name: 'NIFTY 50', price: 24302.5, change: 112.4, pct: 0.46 },
      { name: 'BANKNIFTY', price: 52410.8, change: -185.3, pct: -0.35 },
      { name: 'SENSEX', price: 79900.2, change: 395.1, pct: 0.5 },
      { name: 'INDIA VIX', price: 13.42, change: -0.58, pct: -4.14 },
    ],
    advanceDecline: {
      advances: 34,
      declines: 16,
      breadth: 'Bullish',
      ratio: 2.12,
    },
    gainers: [
      { symbol: 'RELIANCE', price: 3120.4, change: 1.85 },
      { symbol: 'TCS', price: 3950.15, change: 2.1 },
      { symbol: 'HDFCBANK', price: 1654.8, change: 1.42 },
    ],
    losers: [
      { symbol: 'INFY', price: 1545.3, change: -2.3 },
      { symbol: 'ICICIBANK', price: 1122.5, change: -1.15 },
      { symbol: 'LT', price: 3512.0, change: -0.95 },
    ],
    pcr: 1.14,
    niftyATM_OI: {
      ce: '1.2M',
      pe: '1.4M',
    },
    sectors: [
      { name: 'IT', change: 1.45, tone: 'bullish' },
      { name: 'BANK', change: 0.82, tone: 'bullish' },
      { name: 'PHARMA', change: -0.65, tone: 'bearish' },
      { name: 'METAL', change: 0.22, tone: 'bullish' },
      { name: 'AUTO', change: -1.2, tone: 'bearish' },
      { name: 'FIN', change: 0.0, tone: 'neutral' },
    ],
  };

  return res.json(feed);
};
