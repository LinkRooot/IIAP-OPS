import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { closeDb, ensureDefaultAdminUser, getAppSettings, getDb } from './server/db.ts';
import { getMasterKey } from './server/crypto.ts';
import { authRouter } from './server/routes/auth.ts';
import { settingsRouter } from './server/routes/settings.ts';
import { personnelRouter } from './server/routes/personnel.ts';
import { importRouter } from './server/routes/import.ts';
import { exportRouter } from './server/routes/export.ts';
import { backupRouter, createLocalBackup } from './server/routes/backup.ts';
import { paradeRouter } from './server/routes/parade.ts';

async function startServer() {
  // Initialize local SQLite database, master encryption key, and default admin account
  getMasterKey();
  getDb();
  await ensureDefaultAdminUser();

  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || '0.0.0.0';

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', mode: 'offline-local' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/import', importRouter);
  app.use('/api/export', exportRouter);
  app.use('/api/backup', backupRouter);
  app.use('/api/parade-state', paradeRouter);
  app.use('/api', personnelRouter);

  // Automatic scheduled local backup scheduler (runs offline in background)
  const backupTimer = setInterval(async () => {
    try {
      const settings = getAppSettings();
      if (!settings.auto_backup_enabled) return;
      const intervalMs = Math.max(1, settings.auto_backup_interval_hours) * 60 * 60 * 1000;
      const last = settings.last_auto_backup_at ? new Date(settings.last_auto_backup_at).getTime() : 0;
      if (!last || Date.now() - last >= intervalMs) {
        await createLocalBackup('auto');
      }
    } catch (err) {
      console.error('Scheduled auto-backup error:', err);
    }
  }, 15 * 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = process.env.STATIC_DIR
      ? path.resolve(process.env.STATIC_DIR)
      : path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`IIAP Personnel Management System listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    clearInterval(backupTimer);
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => {
      closeDb();
      process.exit(0);
    }, 3000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
