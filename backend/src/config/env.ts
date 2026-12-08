import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: false });

function requireSecret(name: string, minLength = 16): string {
  const val = process.env[name]?.trim() || '';
  if (!val || val.length < minLength) {
    throw new Error(`FATAL: ${name} environment variable must be set (minimum ${minLength} characters).`);
  }
  return val;
}

function parseAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (!raw) {
    return ['http://localhost:3000'];
  }
  const origins = raw.split(',').map((o) => o.trim()).filter(Boolean);
  if (origins.includes('*')) {
    throw new Error('FATAL: ALLOWED_ORIGINS cannot contain wildcard "*" when credentials: true is enabled.');
  }
  return origins;
}

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/igris_quant?schema=public',
  USE_MOCK_DB: process.env.USE_MOCK_DB === 'true',
  JWT_SECRET: requireSecret('JWT_SECRET'),
  JWT_REFRESH_SECRET: requireSecret('JWT_REFRESH_SECRET'),
  ALLOWED_ORIGINS: parseAllowedOrigins(),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  GITHUB_OAUTH_ENABLED: process.env.GITHUB_OAUTH_ENABLED === 'true',
};
