import app from './app';
import { env } from './config/env';

const server = app.listen(env.PORT, () => {
  console.log(`======================================================`);
  console.log(`IGRIS - ORCHESTRATION BACKEND ACTIVE`);
  console.log(`Port: ${env.PORT}`);
  console.log(`Mode: ${env.NODE_ENV} | DB: ${env.USE_MOCK_DB ? 'MOCK' : 'POSTGRESQL'}`);
  console.log(`Timestamp: ${new Date().toISOString()}`);
  console.log(`======================================================`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received. Shutting down gracefully...');
  server.close(() => {
    console.log('Express HTTP server closed.');
    process.exit(0);
  });
});
