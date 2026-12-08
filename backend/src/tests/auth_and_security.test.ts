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
  } finally {
    await close();
  }
});
