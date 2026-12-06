import express from 'express';
import { runMigrations } from './db/migrations.ts';
import { seedDatabase } from './db/seed.ts';
import { adminRouter } from './routes/adminRoutes.ts';
import { authRouter } from './routes/authRoutes.ts';
import { playerRouter } from './routes/playerRoutes.ts';
import { publicRouter } from './routes/publicRoutes.ts';

export function createApiApp() {
  runMigrations();
  seedDatabase();

  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'nextgen-esports' });
  });

  app.use('/api', authRouter);
  app.use('/api', publicRouter);
  app.use('/api/player', playerRouter);
  app.use('/api/admin', adminRouter);

  // Explicit 404 for unknown API routes so HTML fallback never masks missing endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
