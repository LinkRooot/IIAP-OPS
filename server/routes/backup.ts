import { Router, Response } from 'express';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { closeDb, DB_PATH, DEFAULT_BACKUP_DIR, getAppSettings, getDb } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

export const backupRouter = Router();
backupRouter.use(requireAuth);

export async function createLocalBackup(type: 'manual' | 'auto'): Promise<{
  id: number;
  filename: string;
  file_path: string;
  size_bytes: number;
}> {
  const settings = getAppSettings();
  const dir = path.resolve(settings.backup_directory || DEFAULT_BACKUP_DIR);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  const filename = `iiap_backup_${type}_${stamp}.db`;
  const destPath = path.join(dir, filename);

  const db = getDb();
  await db.backup(destPath);

  const stats = fs.statSync(destPath);
  const result = db
    .prepare(
      'INSERT INTO backup_logs (filename, file_path, backup_type, size_bytes) VALUES (?, ?, ?, ?)'
    )
    .run(filename, destPath, type, stats.size);

  if (type === 'auto') {
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('last_auto_backup_at', ?)").run(
      now.toISOString()
    );
  }

  return {
    id: Number(result.lastInsertRowid),
    filename,
    file_path: destPath,
    size_bytes: stats.size,
  };
}

backupRouter.get('/logs', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const logs = db.prepare('SELECT * FROM backup_logs ORDER BY id DESC LIMIT 50').all() as {
    id: number;
    filename: string;
    file_path: string;
    backup_type: 'manual' | 'auto';
    size_bytes: number;
    created_at: string;
  }[];

  const enriched = logs.map((l) => ({
    ...l,
    exists_on_disk: fs.existsSync(l.file_path),
  }));

  res.json({
    backup_directory: getAppSettings().backup_directory,
    logs: enriched,
  });
});

backupRouter.post('/create', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const created = await createLocalBackup('manual');
    res.status(201).json(created);
  } catch (err) {
    console.error('Backup error:', err);
    res.status(500).json({ error: 'Failed to create SQLite database backup.' });
  }
});

backupRouter.get('/download-live', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const tempFile = path.join(DEFAULT_BACKUP_DIR, `tmp_live_export_${Date.now()}.db`);
    if (!fs.existsSync(DEFAULT_BACKUP_DIR)) fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });
    const db = getDb();
    await db.backup(tempFile);
    const now = new Date();
    const dlName = `IIAP_Database_Backup_${String(now.getDate()).padStart(2, '0')}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${now.getFullYear()}.db`;

    res.download(tempFile, dlName, () => {
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      } catch {
        // ignore cleanup
      }
    });
  } catch (err) {
    console.error('Download live backup error:', err);
    res.status(500).json({ error: 'Failed to stream database backup.' });
  }
});

backupRouter.get('/download/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const log = db.prepare('SELECT * FROM backup_logs WHERE id = ?').get(Number(req.params.id)) as
    | { filename: string; file_path: string }
    | undefined;
  if (!log || !fs.existsSync(log.file_path)) {
    res.status(404).json({ error: 'Backup file not found on disk.' });
    return;
  }
  res.download(log.file_path, log.filename);
});

function validateSqliteBufferOrFile(filePath: string): boolean {
  let testDb: Database.Database | null = null;
  try {
    testDb = new Database(filePath, { readonly: true });
    const check = testDb.pragma('integrity_check') as { integrity_check: string }[];
    const hasEmployees = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='employees'")
      .get();
    return Boolean(hasEmployees) && check.some((c) => c.integrity_check === 'ok');
  } catch {
    return false;
  } finally {
    if (testDb) testDb.close();
  }
}

backupRouter.post('/restore/:id', async (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const log = db.prepare('SELECT * FROM backup_logs WHERE id = ?').get(Number(req.params.id)) as
    | { filename: string; file_path: string }
    | undefined;
  if (!log || !fs.existsSync(log.file_path)) {
    res.status(404).json({ error: 'Selected backup file no longer exists on disk.' });
    return;
  }

  if (!validateSqliteBufferOrFile(log.file_path)) {
    res.status(400).json({ error: 'Backup file failed SQLite integrity verification.' });
    return;
  }

  try {
    await createLocalBackup('auto');
    closeDb();
    fs.copyFileSync(log.file_path, DB_PATH);
    // Remove WAL/SHM remnants so restored DB opens cleanly
    if (fs.existsSync(`${DB_PATH}-wal`)) fs.unlinkSync(`${DB_PATH}-wal`);
    if (fs.existsSync(`${DB_PATH}-shm`)) fs.unlinkSync(`${DB_PATH}-shm`);
    getDb();
    res.json({ success: true, restored_from: log.filename });
  } catch (err) {
    console.error('Restore error:', err);
    getDb();
    res.status(500).json({ error: 'Failed to restore database from backup.' });
  }
});

backupRouter.post('/restore-upload', upload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a valid .db backup file.' });
    return;
  }

  const tempPath = path.join(DEFAULT_BACKUP_DIR, `tmp_restore_${Date.now()}.db`);
  if (!fs.existsSync(DEFAULT_BACKUP_DIR)) fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });

  try {
    fs.writeFileSync(tempPath, req.file.buffer);
    if (!validateSqliteBufferOrFile(tempPath)) {
      fs.unlinkSync(tempPath);
      res.status(400).json({ error: 'Uploaded file is not a valid IIAP SQLite backup database.' });
      return;
    }

    await createLocalBackup('auto');
    closeDb();
    fs.copyFileSync(tempPath, DB_PATH);
    if (fs.existsSync(`${DB_PATH}-wal`)) fs.unlinkSync(`${DB_PATH}-wal`);
    if (fs.existsSync(`${DB_PATH}-shm`)) fs.unlinkSync(`${DB_PATH}-shm`);
    fs.unlinkSync(tempPath);
    getDb();
    res.json({ success: true, restored_from: req.file.originalname });
  } catch (err) {
    console.error('Restore upload error:', err);
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    getDb();
    res.status(500).json({ error: 'Failed to restore uploaded database.' });
  }
});
