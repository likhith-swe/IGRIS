import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import authRoutes from './routes/auth';
import dashboardRoutes from './routes/dashboard';
import strategyRoutes from './routes/strategies';

const app = express();

app.use(helmet());
app.use(cookieParser());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not permitted by CORS policy.`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Health Check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    dbMode: env.USE_MOCK_DB ? 'mock' : 'postgresql',
    timestamp: new Date().toISOString(),
  });
});

// Route Mounts
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/strategies', strategyRoutes);

// 404 Handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Error Handler (catches CORS and JSON parse errors cleanly)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.message.includes('CORS policy')) {
    res.status(403).json({ error: err.message });
    return;
  }
  console.error('Unhandled backend error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

export default app;
export { app };
