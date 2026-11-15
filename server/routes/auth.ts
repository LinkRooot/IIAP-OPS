import { Router, Request, Response, NextFunction } from 'express';
import { getDb, getAppSettings } from '../db.ts';
import { generateSessionToken, hashPassword, verifyPassword } from '../crypto.ts';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    username: string;
    full_name: string;
    role: string;
  };
  sessionToken?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.iiap_session || req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.username, u.full_name, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as
    | {
        token: string;
        expires_at: string;
        id: number;
        username: string;
        full_name: string;
        role: string;
      }
    | undefined;

  if (!row || new Date(row.expires_at) < new Date()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }

  req.user = {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
  };
  req.sessionToken = row.token;
  next();
}

export const authRouter = Router();

authRouter.post('/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const db = getDb();
    const user = db
      .prepare('SELECT id, username, password_hash, full_name, role FROM users WHERE username = ? COLLATE NOCASE')
      .get(String(username).trim()) as
      | { id: number; username: string; password_hash: string; full_name: string; role: string }
      | undefined;

    if (!user) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const valid = await verifyPassword(user.password_hash, String(password));
    if (!valid) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
      token,
      user.id,
      expiresAt
    );

    res.cookie('iiap_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.json({
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
      settings: getAppSettings(),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Authentication failed.' });
  }
});

authRouter.post('/unlock', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      res.status(400).json({ error: 'Password is required to unlock.' });
      return;
    }
    const db = getDb();
    const user = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as { password_hash: string } | undefined;

    if (!user || !(await verifyPassword(user.password_hash, String(password)))) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }
    res.json({ unlocked: true });
  } catch (err) {
    console.error('Unlock error:', err);
    res.status(500).json({ error: 'Failed to verify password.' });
  }
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const token = req.cookies?.iiap_session;
  if (token) {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.clearCookie('iiap_session');
  res.json({ success: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    user: req.user,
    settings: getAppSettings(),
  });
});

authRouter.put('/credentials', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newUsername, newPassword, fullName } = req.body || {};
    if (!currentPassword) {
      res.status(400).json({ error: 'Current password is required to update credentials.' });
      return;
    }

    const db = getDb();
    const user = db
      .prepare('SELECT id, username, password_hash, full_name, role FROM users WHERE id = ?')
      .get(req.user!.id) as
      | { id: number; username: string; password_hash: string; full_name: string; role: string }
      | undefined;

    if (!user || !(await verifyPassword(user.password_hash, String(currentPassword)))) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const targetUsername = newUsername ? String(newUsername).trim() : user.username;
    if (!targetUsername || targetUsername.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }

    if (targetUsername.toLowerCase() !== user.username.toLowerCase()) {
      const existing = db
        .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?')
        .get(targetUsername, user.id);
      if (existing) {
        res.status(409).json({ error: 'Username already exists.' });
        return;
      }
    }

    let nextHash = user.password_hash;
    if (newPassword) {
      if (String(newPassword).length < 5) {
        res.status(400).json({ error: 'New password must be at least 5 characters.' });
        return;
      }
      nextHash = await hashPassword(String(newPassword));
    }

    const nextFullName = fullName ? String(fullName).trim() : user.full_name;

    db.prepare(
      "UPDATE users SET username = ?, password_hash = ?, full_name = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(targetUsername, nextHash, nextFullName, user.id);

    res.json({
      user: {
        id: user.id,
        username: targetUsername,
        full_name: nextFullName,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Update credentials error:', err);
    res.status(500).json({ error: 'Failed to update credentials.' });
  }
});

authRouter.get('/users', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const users = db
    .prepare('SELECT id, username, full_name, role, created_at, updated_at FROM users ORDER BY id ASC')
    .all();
  res.json(users);
});

authRouter.post('/users', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { username, password, full_name, role } = req.body || {};
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const cleanUsername = String(username).trim();
    if (cleanUsername.length < 3 || String(password).length < 5) {
      res.status(400).json({ error: 'Username (>=3 chars) and password (>=5 chars) required.' });
      return;
    }

    const db = getDb();
    const exists = db
      .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
      .get(cleanUsername);
    if (exists) {
      res.status(409).json({ error: 'Username already exists.' });
      return;
    }

    const hash = await hashPassword(String(password));
    const result = db
      .prepare('INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
      .run(cleanUsername, hash, String(full_name || cleanUsername).trim(), String(role || 'Operator'));

    const created = db
      .prepare('SELECT id, username, full_name, role, created_at, updated_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create local user account.' });
  }
});

authRouter.delete('/users/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'Cannot delete the currently logged-in account.' });
    return;
  }
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (count <= 1) {
    res.status(400).json({ error: 'At least one local administrator account must remain.' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  res.json({ success: true });
});
