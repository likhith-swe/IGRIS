import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import prisma from '../config/db';

const ALLOWED_EMOTIONS = ['DISCIPLINED', 'PATIENT', 'CONFIDENT', 'FEAR', 'GREED'] as const;
const ALLOWED_CONFIDENCE = ['HIGH', 'MEDIUM', 'LOW'] as const;

interface StoredJournalMeta {
  strategy?: string;
  side?: 'BUY' | 'SELL';
  entryPrice?: number;
  exitPrice?: number;
  pnl?: number;
  delta?: number;
  theta?: number;
  gamma?: number;
  reason?: string;
  text?: string;
}

function parseMeta(raw: string | null): StoredJournalMeta {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && 'strategy' in parsed) {
      return parsed as StoredJournalMeta;
    }
  } catch {
    // Legacy plain-text note
  }
  return { text: raw };
}

function toFiniteNumber(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export const getJournalEntries = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const rows = await prisma.journalEntry.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      include: { tags: true },
      take: 200,
    });

    const entries = rows.map((r) => {
      const meta = parseMeta(r.notes);
      return {
        id: r.id,
        strategy: meta.strategy || 'General Trade',
        side: meta.side === 'SELL' ? 'SELL' : 'BUY',
        entryPrice: meta.entryPrice ?? 0,
        exitPrice: meta.exitPrice ?? 0,
        pnl: meta.pnl ?? 0,
        delta: meta.delta ?? 0,
        theta: meta.theta ?? 0,
        gamma: meta.gamma ?? 0,
        emotion: r.emotion || 'DISCIPLINED',
        confidence: r.confidence || 'MEDIUM',
        reason: meta.reason || '',
        notes: meta.text || '',
        tags: r.tags.map((t) => t.name),
        createdAt: r.date.toISOString(),
      };
    });

    return res.json({ entries });
  } catch (error: unknown) {
    console.error('Get Journal Entries Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const createJournalEntry = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const strategy = String(body.strategy ?? '').trim();
  const emotion = String(body.emotion ?? 'DISCIPLINED');
  const confidence = String(body.confidence ?? 'MEDIUM');
  const side: 'BUY' | 'SELL' = body.side === 'SELL' ? 'SELL' : 'BUY';

  const fields: Record<string, string> = {};
  if (!strategy) fields.strategy = 'Pick or name a strategy.';
  if (!(ALLOWED_EMOTIONS as readonly string[]).includes(emotion)) fields.emotion = 'Unknown emotion.';
  if (!(ALLOWED_CONFIDENCE as readonly string[]).includes(confidence)) fields.confidence = 'Unknown confidence.';

  if (Object.keys(fields).length > 0) {
    return res.status(400).json({ error: 'Please fix the highlighted fields.', fields });
  }

  const rawTags = Array.isArray(body.tags) ? body.tags : String(body.tags ?? '').split(',');
  const tags = rawTags
    .map((t) => String(t).trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12);
  const uniqueTags = Array.from(new Set(tags));

  const payload: StoredJournalMeta = {
    strategy: strategy.slice(0, 120),
    side,
    entryPrice: toFiniteNumber(body.entryPrice),
    exitPrice: toFiniteNumber(body.exitPrice),
    pnl: toFiniteNumber(body.pnl),
    delta: toFiniteNumber(body.delta),
    theta: toFiniteNumber(body.theta),
    gamma: toFiniteNumber(body.gamma),
    reason: String(body.reason ?? '').slice(0, 1000),
    text: String(body.notes ?? '').slice(0, 4000),
  };

  try {
    const created = await prisma.journalEntry.create({
      data: {
        userId,
        emotion,
        confidence,
        notes: JSON.stringify(payload),
        tags: uniqueTags.length
          ? {
              connectOrCreate: uniqueTags.map((name) => ({
                where: { name },
                create: { name },
              })),
            }
          : undefined,
      },
      include: { tags: true },
    });

    return res.status(201).json({
      entry: {
        id: created.id,
        ...payload,
        text: undefined,
        notes: payload.text || '',
        emotion: created.emotion || emotion,
        confidence: created.confidence || confidence,
        tags: created.tags.map((t) => t.name),
        createdAt: created.date.toISOString(),
      },
    });
  } catch (error: unknown) {
    console.error('Create Journal Entry Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const deleteJournalEntry = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  const { id } = req.params;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const existing = await prisma.journalEntry.findFirst({ where: { id, userId } });
    if (!existing) {
      return res.status(404).json({ error: 'Journal entry not found.' });
    }
    await prisma.journalEntry.delete({ where: { id } });
    return res.json({ ok: true });
  } catch (error: unknown) {
    console.error('Delete Journal Entry Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};
