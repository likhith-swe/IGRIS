import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';

export type TradingMode = 'DEMO' | 'FRESH0';

export interface WorkspaceState {
  capital: number;
  mode: TradingMode;
  killSwitch: boolean;
  modules: string[];
}

const DEFAULT_MODULES = ['igris-double-candle', 'momentum-catcher', 'kelly-sizer', 'zerodha'];

const userStateStore = new Map<string, WorkspaceState>();

function getOrCreateState(userId: string): WorkspaceState {
  const existing = userStateStore.get(userId);
  if (existing) {
    return existing;
  }
  const initial: WorkspaceState = {
    capital: 1000000,
    mode: 'DEMO',
    killSwitch: false,
    modules: [...DEFAULT_MODULES],
  };
  userStateStore.set(userId, initial);
  return initial;
}

export const getState = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return res.json(getOrCreateState(userId));
};

export const updateState = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const current = getOrCreateState(userId);
  const body = (req.body ?? {}) as {
    capital?: unknown;
    mode?: unknown;
    modules?: unknown;
  };

  if (body.capital !== undefined) {
    const c = Number(body.capital);
    if (!Number.isFinite(c) || c < 0 || c > 1e12) {
      return res.status(400).json({ error: 'Capital must be a number between ₹0 and ₹1,00,000 Cr.' });
    }
    current.capital = c;
  }

  if (body.mode !== undefined) {
    if (body.mode !== 'DEMO' && body.mode !== 'FRESH0') {
      return res.status(400).json({ error: 'Invalid mode. Expected DEMO or FRESH0.' });
    }
    current.mode = body.mode;
  }

  if (body.modules !== undefined) {
    if (!Array.isArray(body.modules)) {
      return res.status(400).json({ error: 'modules must be a string array.' });
    }
    current.modules = body.modules.filter((m): m is string => typeof m === 'string').slice(0, 100);
  }

  userStateStore.set(userId, current);
  return res.json(current);
};
