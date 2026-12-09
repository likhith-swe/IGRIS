import crypto from 'crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../config/db';
import { env } from '../config/env';
import { tokenStore } from '../config/tokenStore';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCESS_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface RefreshPayload {
  id: string;
  email: string;
  jti: string;
}

const generateAccessToken = (user: { id: string; email: string }): string => {
  return jwt.sign({ id: user.id, email: user.email }, env.JWT_SECRET, { expiresIn: '1h' });
};

const issueRefreshToken = (user: { id: string; email: string }): string => {
  const jti = crypto.randomUUID();
  tokenStore.register(jti, user.id, REFRESH_TTL_MS);
  return jwt.sign({ id: user.id, email: user.email, jti }, env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
};

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: (env.IS_PROD ? 'none' : 'lax') as 'none' | 'lax',
  secure: env.IS_PROD,
  path: '/',
});

const setAuthCookies = (res: Response, accessToken: string, refreshToken: string): void => {
  const opts = cookieOptions();
  res.cookie('igris_access_token', accessToken, { ...opts, maxAge: ACCESS_TTL_MS });
  res.cookie('igris_refresh_token', refreshToken, { ...opts, maxAge: REFRESH_TTL_MS });
};

export const register = async (req: Request, res: Response) => {
  const { email, password, name } = req.body as { email?: string; password?: string; name?: string };

  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(409).json({ error: 'User with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        password: hashedPassword,
        name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null,
      },
    });

    const accessToken = generateAccessToken(user);
    const refreshToken = issueRefreshToken(user);
    setAuthCookies(res, accessToken, refreshToken);

    return res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name },
      accessToken,
      refreshToken,
    });
  } catch (error: unknown) {
    console.error('Registration Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim()) || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Valid email and password are required.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = issueRefreshToken(user);
    setAuthCookies(res, accessToken, refreshToken);

    return res.json({
      user: { id: user.id, email: user.email, name: user.name },
      accessToken,
      refreshToken,
    });
  } catch (error: unknown) {
    console.error('Login Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const refresh = async (req: Request, res: Response) => {
  const cookieToken = (req.cookies as Record<string, string> | undefined)?.igris_refresh_token;
  const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
  const refreshToken = bodyToken || cookieToken;

  if (!refreshToken || typeof refreshToken !== 'string') {
    return res.status(400).json({ error: 'Refresh token is required.' });
  }

  try {
    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as RefreshPayload;
    if (!decoded?.id || !decoded?.email || !decoded?.jti || !tokenStore.isValid(decoded.jti)) {
      return res.status(403).json({ error: 'Refresh token is invalid or has been revoked.' });
    }

    // Rotate refresh token: revoke previous jti immediately
    tokenStore.revoke(decoded.jti, REFRESH_TTL_MS);

    const user = { id: decoded.id, email: decoded.email };
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = issueRefreshToken(user);
    setAuthCookies(res, newAccessToken, newRefreshToken);

    return res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch {
    return res.status(403).json({ error: 'Invalid or expired refresh token.' });
  }
};

export const logout = async (req: Request, res: Response) => {
  const cookieToken = (req.cookies as Record<string, string> | undefined)?.igris_refresh_token;
  const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
  const refreshToken = bodyToken || cookieToken;

  if (refreshToken && typeof refreshToken === 'string') {
    try {
      const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as RefreshPayload;
      if (decoded?.jti) {
        tokenStore.revoke(decoded.jti, REFRESH_TTL_MS);
      }
    } catch {
      // Token already invalid/expired; still clear cookies cleanly
    }
  }

  const opts = cookieOptions();
  res.clearCookie('igris_access_token', opts);
  res.clearCookie('igris_refresh_token', opts);
  return res.json({ ok: true });
};

/**
 * Verified OAuth Login:
 * Never trusts client-supplied email. Always verifies provider token server-side
 * against Google tokeninfo or GitHub user/emails APIs.
 */
export const oauthLogin = async (req: Request, res: Response) => {
  const { provider, idToken, accessToken: providerAccessToken } = req.body as {
    provider?: string;
    idToken?: string;
    accessToken?: string;
  };

  if (provider !== 'google' && provider !== 'github') {
    return res.status(400).json({ error: 'Supported OAuth providers are "google" and "github".' });
  }

  let verifiedEmail = '';
  let verifiedName: string | null = null;

  try {
    if (provider === 'google') {
      if (!env.GOOGLE_CLIENT_ID) {
        return res.status(501).json({ error: 'Google OAuth is not configured on this server.' });
      }
      if (!idToken || typeof idToken !== 'string') {
        return res.status(400).json({ error: 'Google idToken is required.' });
      }
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!verifyRes.ok) {
        return res.status(401).json({ error: 'Invalid Google ID token.' });
      }
      const claims = (await verifyRes.json()) as {
        aud?: string;
        email?: string;
        email_verified?: string;
        name?: string;
      };
      if (claims.aud !== env.GOOGLE_CLIENT_ID || claims.email_verified !== 'true' || !claims.email) {
        return res.status(401).json({ error: 'Google token failed audience or email verification.' });
      }
      verifiedEmail = claims.email.toLowerCase();
      verifiedName = claims.name || null;
    } else {
      if (!env.GITHUB_OAUTH_ENABLED) {
        return res.status(501).json({ error: 'GitHub OAuth is not configured on this server.' });
      }
      if (!providerAccessToken || typeof providerAccessToken !== 'string') {
        return res.status(400).json({ error: 'GitHub accessToken is required.' });
      }
      const ghHeaders = {
        Authorization: `Bearer ${providerAccessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'IGRIS-Backend',
      };
      const userRes = await fetch('https://api.github.com/user', { headers: ghHeaders });
      if (!userRes.ok) {
        return res.status(401).json({ error: 'Invalid GitHub access token.' });
      }
      const ghUser = (await userRes.json()) as { email?: string | null; name?: string | null };
      if (ghUser.email) {
        verifiedEmail = ghUser.email.toLowerCase();
      } else {
        const emailsRes = await fetch('https://api.github.com/user/emails', { headers: ghHeaders });
        if (emailsRes.ok) {
          const emails = (await emailsRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
          const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
          if (primary) verifiedEmail = primary.email.toLowerCase();
        }
      }
      if (!verifiedEmail) {
        return res.status(401).json({ error: 'No verified email found on GitHub account.' });
      }
      verifiedName = ghUser.name || null;
    }

    let user = await prisma.user.findUnique({ where: { email: verifiedEmail } });
    if (!user) {
      const randomSecret = crypto.randomBytes(32).toString('hex');
      const hashedPassword = await bcrypt.hash(randomSecret, 12);
      user = await prisma.user.create({
        data: {
          email: verifiedEmail,
          name: verifiedName || verifiedEmail.split('@')[0],
          password: hashedPassword,
        },
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = issueRefreshToken(user);
    setAuthCookies(res, accessToken, refreshToken);

    return res.json({
      user: { id: user.id, email: user.email, name: user.name },
      accessToken,
      refreshToken,
      provider,
    });
  } catch (error: unknown) {
    console.error('OAuth Verification Error:', error);
    return res.status(502).json({ error: 'Failed to verify OAuth token with provider.' });
  }
};
