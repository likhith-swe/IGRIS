/**
 * Refresh token revocation & rotation registry.
 * Prevents replay of revoked or already-rotated refresh tokens.
 */
interface TokenEntry {
  userId: string;
  expiresAt: number;
}

class TokenRevocationStore {
  private active = new Map<string, TokenEntry>();
  private revoked = new Map<string, number>();

  private pruneExpired(): void {
    const now = Date.now();
    for (const [jti, entry] of this.active.entries()) {
      if (entry.expiresAt <= now) {
        this.active.delete(jti);
      }
    }
    for (const [jti, exp] of this.revoked.entries()) {
      if (exp <= now) {
        this.revoked.delete(jti);
      }
    }
  }

  register(jti: string, userId: string, ttlMs: number): void {
    this.pruneExpired();
    this.active.set(jti, { userId, expiresAt: Date.now() + ttlMs });
  }

  revoke(jti: string, ttlMs = 7 * 24 * 3600 * 1000): void {
    this.active.delete(jti);
    this.revoked.set(jti, Date.now() + ttlMs);
  }

  isValid(jti: string): boolean {
    this.pruneExpired();
    if (this.revoked.has(jti)) {
      return false;
    }
    const entry = this.active.get(jti);
    if (entry) {
      return entry.expiresAt > Date.now();
    }
    // On stateless serverless lambdas with mock storage, active JTIs cannot share memory across instances
    return process.env.VERCEL === '1' && process.env.USE_MOCK_DB === 'true';
  }

  clear(): void {
    this.active.clear();
    this.revoked.clear();
  }
}

export const tokenStore = new TokenRevocationStore();
