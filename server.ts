import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.ts';
import { CONFIG } from './server/config.ts';
import { initWhatsappBotIfLinked } from './server/services/whatsappBotService.ts';
import { runDailyWhatsappGroupDigest } from './server/services/whatsappGroupService.ts';

async function startServer() {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(CONFIG.PORT, '0.0.0.0', () => {
    console.log(`NEXTGEN ESPORTS server listening on http://0.0.0.0:${CONFIG.PORT}`);
    void initWhatsappBotIfLinked();
    setTimeout(() => void runDailyWhatsappGroupDigest(), 15000);
    setInterval(() => void runDailyWhatsappGroupDigest(), 30 * 60 * 1000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
