import { Router, Response } from 'express';
import { getDb, getAppSettings } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json({
    settings: getAppSettings(),
    ranks: db.prepare('SELECT * FROM ranks ORDER BY sort_order ASC, id ASC').all(),
    sections: db.prepare('SELECT * FROM sections ORDER BY name ASC').all(),
    provinces: db.prepare('SELECT * FROM provinces ORDER BY name ASC').all(),
  });
});

settingsRouter.put('/', (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const db = getDb();
  const upsert = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');

  const tx = db.transaction(() => {
    if (body.station_name !== undefined) upsert.run('station_name', String(body.station_name).trim() || 'IIAP Station');
    if (body.inactivity_lock_minutes !== undefined)
      upsert.run('inactivity_lock_minutes', String(Math.max(0, Number(body.inactivity_lock_minutes) || 0)));
    if (body.default_orientation !== undefined)
      upsert.run('default_orientation', body.default_orientation === 'landscape' ? 'landscape' : 'portrait');
    if (body.theme !== undefined) upsert.run('theme', body.theme === 'dark' ? 'dark' : 'light');
    if (body.auto_backup_enabled !== undefined)
      upsert.run('auto_backup_enabled', body.auto_backup_enabled ? 'true' : 'false');
    if (body.auto_backup_interval_hours !== undefined)
      upsert.run('auto_backup_interval_hours', String(Math.max(1, Number(body.auto_backup_interval_hours) || 24)));
    if (body.backup_directory !== undefined && String(body.backup_directory).trim())
      upsert.run('backup_directory', String(body.backup_directory).trim());
    if (Array.isArray(body.employee_categories))
      upsert.run('employee_categories', JSON.stringify(body.employee_categories.map((c: unknown) => String(c).trim()).filter(Boolean)));
  });

  tx();
  res.json(getAppSettings());
});

// Ranks CRUD
settingsRouter.post('/ranks', (req: AuthenticatedRequest, res: Response) => {
  const { name, sort_order } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Rank name is required.' });
    return;
  }
  const db = getDb();
  const cleanName = String(name).trim();
  const exists = db.prepare('SELECT id FROM ranks WHERE name = ? COLLATE NOCASE').get(cleanName);
  if (exists) {
    res.status(409).json({ error: 'Rank already exists.' });
    return;
  }
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM ranks').get() as { m: number }).m;
  const order = sort_order !== undefined ? Number(sort_order) : maxOrder + 10;
  const result = db.prepare('INSERT INTO ranks (name, sort_order, is_default) VALUES (?, ?, 0)').run(cleanName, order);
  res.status(201).json(db.prepare('SELECT * FROM ranks WHERE id = ?').get(result.lastInsertRowid));
});

settingsRouter.put('/ranks/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name, sort_order } = req.body || {};
  const db = getDb();
  const existing = db.prepare('SELECT * FROM ranks WHERE id = ?').get(id) as { id: number; name: string; sort_order: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Rank not found.' });
    return;
  }
  const nextName = name ? String(name).trim() : existing.name;
  const nextOrder = sort_order !== undefined ? Number(sort_order) : existing.sort_order;

  const tx = db.transaction(() => {
    db.prepare('UPDATE ranks SET name = ?, sort_order = ? WHERE id = ?').run(nextName, nextOrder, id);
    if (nextName !== existing.name) {
      db.prepare('UPDATE employees SET rank = ? WHERE rank = ?').run(nextName, existing.name);
      db.prepare('UPDATE newly_joined_staff SET rank = ? WHERE rank = ?').run(nextName, existing.name);
      db.prepare('UPDATE posted_in SET rank = ? WHERE rank = ?').run(nextName, existing.name);
      db.prepare('UPDATE posted_out_orders SET rank = ? WHERE rank = ?').run(nextName, existing.name);
    }
  });
  tx();
  res.json(db.prepare('SELECT * FROM ranks WHERE id = ?').get(id));
});

settingsRouter.delete('/ranks/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM ranks WHERE id = ?').run(id);
  res.json({ success: true });
});

// Sections CRUD
settingsRouter.post('/sections', (req: AuthenticatedRequest, res: Response) => {
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Section / Company name is required.' });
    return;
  }
  const db = getDb();
  const cleanName = String(name).trim();
  const exists = db.prepare('SELECT id FROM sections WHERE name = ? COLLATE NOCASE').get(cleanName);
  if (exists) {
    res.status(409).json({ error: 'Section / Company already exists.' });
    return;
  }
  const result = db.prepare('INSERT INTO sections (name) VALUES (?)').run(cleanName);
  res.status(201).json(db.prepare('SELECT * FROM sections WHERE id = ?').get(result.lastInsertRowid));
});

settingsRouter.put('/sections/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Section name is required.' });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as { id: number; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Section not found.' });
    return;
  }
  const nextName = String(name).trim();
  const tx = db.transaction(() => {
    db.prepare('UPDATE sections SET name = ? WHERE id = ?').run(nextName, id);
    db.prepare('UPDATE employees SET section_company = ? WHERE section_company = ?').run(nextName, existing.name);
    db.prepare('UPDATE newly_joined_staff SET section_company = ? WHERE section_company = ?').run(nextName, existing.name);
    db.prepare('UPDATE posted_out_orders SET section_company = ? WHERE section_company = ?').run(nextName, existing.name);
  });
  tx();
  res.json(db.prepare('SELECT * FROM sections WHERE id = ?').get(id));
});

settingsRouter.delete('/sections/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM sections WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

// Provinces CRUD
settingsRouter.post('/provinces', (req: AuthenticatedRequest, res: Response) => {
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Province name is required.' });
    return;
  }
  const db = getDb();
  const cleanName = String(name).trim();
  const exists = db.prepare('SELECT id FROM provinces WHERE name = ? COLLATE NOCASE').get(cleanName);
  if (exists) {
    res.status(409).json({ error: 'Province already exists.' });
    return;
  }
  const result = db.prepare('INSERT INTO provinces (name) VALUES (?)').run(cleanName);
  res.status(201).json(db.prepare('SELECT * FROM provinces WHERE id = ?').get(result.lastInsertRowid));
});

settingsRouter.put('/provinces/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Province name is required.' });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM provinces WHERE id = ?').get(id) as { id: number; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Province not found.' });
    return;
  }
  const nextName = String(name).trim();
  db.prepare('UPDATE provinces SET name = ? WHERE id = ?').run(nextName, id);
  res.json(db.prepare('SELECT * FROM provinces WHERE id = ?').get(id));
});

settingsRouter.delete('/provinces/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM provinces WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});
