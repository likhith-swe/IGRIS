import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Explicit test env configuration before importing app
process.env.USE_MOCK_DB = 'true';
process.env.JWT_SECRET = 'test-backend-jwt-secret-32-chars-minimum';
process.env.JWT_REFRESH_SECRET = 'test-backend-refresh-secret-32-chars-min';
process.env.ALLOWED_ORIGINS = 'http://localhost:3000';

import app from '../app';
import { tokenStore } from '../config/tokenStore';

function startTestServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

test('Auth security: register validation, login, refresh rotation & revocation, OAuth rejection', async () => {
  tokenStore.clear();
  const { baseUrl, close } = await startTestServer();

  try {
    // 1. Helmet headers present & CORS rejects disallowed origin
    const health = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(health.status, 403);

    const okHealth = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:3000' },
    });
    assert.equal(okHealth.status, 200);
    assert.ok(okHealth.headers.get('x-content-type-options'));

    // 2. Reject short password on register
    const badReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'new@igris.test', password: '123' }),
    });
    assert.equal(badReg.status, 400);

    // 3. Register valid user
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'trader@igris.test', password: 'StrongPassword123', name: 'Trader' }),
    });
    assert.equal(reg.status, 201);
    const regData = (await reg.json()) as { accessToken: string; refreshToken: string };
    assert.ok(regData.accessToken);
    assert.ok(regData.refreshToken);

    // 4. Refresh token rotation invalidates old token
    const ref1 = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(ref1.status, 200);
    const ref1Data = (await ref1.json()) as { accessToken: string; refreshToken: string };

    // Replaying old refresh token must fail (403)
    const replay = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(replay.status, 403);

    // 5. Logout revokes active refresh token
    const out = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: ref1Data.refreshToken }),
    });
    assert.equal(out.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: ref1Data.refreshToken }),
    });
    assert.equal(afterLogout.status, 403);

    // 6. OAuth endpoint must never allow unverified email-only login
    const oauthSpoof = await fetch(`${baseUrl}/api/auth/oauth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', email: 'victim@igrisquant.com' }),
    });
    assert.ok(oauthSpoof.status === 501 || oauthSpoof.status === 400 || oauthSpoof.status === 401);

    // 7. Protected strategy endpoints reject unauthenticated requests
    const unauthStrat = await fetch(`${baseUrl}/api/strategies`);
    assert.equal(unauthStrat.status, 401);

    // 8. Authenticated workspace state, strategy CRUD/compare, and journal flow
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'trader@igris.test', password: 'StrongPassword123' }),
    });
    assert.equal(login.status, 200);
    const { accessToken } = (await login.json()) as { accessToken: string };
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    };

    const stRes = await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ capital: 750000, mode: 'FRESH0' }),
    });
    assert.equal(stRes.status, 200);
    const stJson = (await stRes.json()) as { capital: number; mode: string };
    assert.equal(stJson.capital, 750000);
    assert.equal(stJson.mode, 'FRESH0');

    const createStrat = await fetch(`${baseUrl}/api/strategies`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Test IGRIS', category: 'OPTIONS', instrument: 'NIFTY', timeframe: '5m', target: 50, stopLoss: 25 }),
    });
    assert.equal(createStrat.status, 201);
    const created = (await createStrat.json()) as { id: string };

    const cmpRes = await fetch(`${baseUrl}/api/strategies/compare`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ strategyIds: [created.id, 'tpl-momentum-catcher'] }),
    });
    assert.equal(cmpRes.status, 200);
    const cmp = (await cmpRes.json()) as Array<{ rank: number }>;
    assert.equal(cmp.length, 2);
    assert.equal(cmp[0].rank, 1);

    const delStrat = await fetch(`${baseUrl}/api/strategies/${created.id}`, { method: 'DELETE', headers: authHeaders });
    assert.equal(delStrat.status, 200);

    const jCreate = await fetch(`${baseUrl}/api/journal`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ strategy: 'IGRIS Double-Candle', side: 'BUY', pnl: 1500, emotion: 'DISCIPLINED', confidence: 'HIGH', tags: 'expiry,clean' }),
    });
    assert.equal(jCreate.status, 201);
    const jCreated = (await jCreate.json()) as { entry: { id: string } };
    const jList = await fetch(`${baseUrl}/api/journal`, { headers: authHeaders });
    assert.equal(jList.status, 200);
    const jDel = await fetch(`${baseUrl}/api/journal/${jCreated.entry.id}`, { method: 'DELETE', headers: authHeaders });
    assert.equal(jDel.status, 200);
  } finally {
    await close();
  }
});
