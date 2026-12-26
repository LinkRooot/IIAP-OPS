import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_PROVINCES,
  DEFAULT_RANKS,
  DEFAULT_SECTIONS,
  EmployeeBase,
  AppSettings,
} from '../src/types/personnel.ts';
import { decryptField, encryptField, hashPassword } from './crypto.ts';

export const DATA_DIR = process.env.APP_DATA_DIR
  ? path.resolve(process.env.APP_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'iiap_personnel.db');
export const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
export const DEFAULT_BACKUP_DIR = process.env.APP_BACKUP_DIR
  ? path.resolve(process.env.APP_BACKUP_DIR)
  : path.resolve(process.cwd(), 'backups');

let dbInstance: Database.Database | null = null;

export function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  if (!fs.existsSync(DEFAULT_BACKUP_DIR)) fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });
}

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  ensureDirectories();
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  dbInstance = db;
  initSchema(db);
  return db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT 'Station Administrator',
      role TEXT NOT NULL DEFAULT 'Administrator',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ranks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      sort_order INTEGER NOT NULL DEFAULT 100,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE
    );

    CREATE TABLE IF NOT EXISTS provinces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      force_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
      rank TEXT NOT NULL,
      name TEXT NOT NULL,
      section_company TEXT NOT NULL,
      domicile TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      religion TEXT NOT NULL DEFAULT '',
      sect TEXT NOT NULL DEFAULT '',
      education TEXT NOT NULL DEFAULT '',
      present_status TEXT NOT NULL DEFAULT 'Present',
      address TEXT NOT NULL DEFAULT '',
      in_out_living TEXT NOT NULL DEFAULT 'In Living',
      dob TEXT NOT NULL DEFAULT '',
      current_age TEXT NOT NULL DEFAULT '',
      doj_asf TEXT NOT NULL DEFAULT '',
      doj_iiap TEXT NOT NULL DEFAULT '',
      total_service TEXT NOT NULL DEFAULT '',
      mobile_number TEXT NOT NULL DEFAULT '',
      emergency_number TEXT NOT NULL DEFAULT '',
      cnic TEXT NOT NULL DEFAULT '',
      marital_status TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      photo_filename TEXT NOT NULL DEFAULT '',
      under_posting_out INTEGER NOT NULL DEFAULT 0,
      source_type TEXT NOT NULL DEFAULT 'direct',
      transfer_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newly_joined_staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      force_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
      rank TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      section_company TEXT NOT NULL DEFAULT '',
      domicile TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      religion TEXT NOT NULL DEFAULT '',
      sect TEXT NOT NULL DEFAULT '',
      education TEXT NOT NULL DEFAULT '',
      present_status TEXT NOT NULL DEFAULT 'Present',
      address TEXT NOT NULL DEFAULT '',
      in_out_living TEXT NOT NULL DEFAULT 'In Living',
      dob TEXT NOT NULL DEFAULT '',
      current_age TEXT NOT NULL DEFAULT '',
      doj_asf TEXT NOT NULL DEFAULT '',
      doj_iiap TEXT NOT NULL DEFAULT '',
      total_service TEXT NOT NULL DEFAULT '',
      mobile_number TEXT NOT NULL DEFAULT '',
      emergency_number TEXT NOT NULL DEFAULT '',
      cnic TEXT NOT NULL DEFAULT '',
      marital_status TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      photo_filename TEXT NOT NULL DEFAULT '',
      is_draft INTEGER NOT NULL DEFAULT 1,
      transferred_to_main INTEGER NOT NULL DEFAULT 0,
      transfer_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posted_in (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      force_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
      rank TEXT NOT NULL,
      name TEXT NOT NULL,
      posted_from TEXT NOT NULL DEFAULT '',
      posting_order_date TEXT NOT NULL DEFAULT '',
      joining_status TEXT NOT NULL DEFAULT 'Not Joined',
      joining_date TEXT NOT NULL DEFAULT '',
      delay_reason TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      linked_employee_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posted_out_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL UNIQUE,
      force_no TEXT NOT NULL COLLATE NOCASE,
      rank TEXT NOT NULL,
      name TEXT NOT NULL,
      section_company TEXT NOT NULL DEFAULT '',
      posted_to TEXT NOT NULL,
      posting_order_date TEXT NOT NULL DEFAULT '',
      relieving_date TEXT NOT NULL DEFAULT '',
      relieved_status TEXT NOT NULL DEFAULT 'Not Relieved',
      reason_remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posted_out_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_employee_id INTEGER,
      force_no TEXT NOT NULL COLLATE NOCASE,
      rank TEXT NOT NULL,
      name TEXT NOT NULL,
      section_company TEXT NOT NULL DEFAULT '',
      domicile TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      religion TEXT NOT NULL DEFAULT '',
      sect TEXT NOT NULL DEFAULT '',
      education TEXT NOT NULL DEFAULT '',
      present_status TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      in_out_living TEXT NOT NULL DEFAULT '',
      dob TEXT NOT NULL DEFAULT '',
      current_age TEXT NOT NULL DEFAULT '',
      doj_asf TEXT NOT NULL DEFAULT '',
      doj_iiap TEXT NOT NULL DEFAULT '',
      total_service TEXT NOT NULL DEFAULT '',
      mobile_number TEXT NOT NULL DEFAULT '',
      emergency_number TEXT NOT NULL DEFAULT '',
      cnic TEXT NOT NULL DEFAULT '',
      marital_status TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      photo_filename TEXT NOT NULL DEFAULT '',
      destination_station TEXT NOT NULL,
      posting_order_date TEXT NOT NULL DEFAULT '',
      relieving_date TEXT NOT NULL DEFAULT '',
      posting_remarks TEXT NOT NULL DEFAULT '',
      archived_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parade_states (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      state_date TEXT NOT NULL UNIQUE,
      authorized_json TEXT NOT NULL,
      rows_json TEXT NOT NULL,
      left_signatory TEXT NOT NULL DEFAULT 'Deputy Director (OPS)',
      right_signatory TEXT NOT NULL DEFAULT 'Additional Director (OPS)',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS backup_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      file_path TEXT NOT NULL,
      backup_type TEXT NOT NULL DEFAULT 'manual',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureColumn(db, 'employees', 'photo_filename', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'newly_joined_staff', 'photo_filename', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'posted_out_history', 'photo_filename', "TEXT NOT NULL DEFAULT ''");

  seedReferenceData(db);
}

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedReferenceData(db: Database.Database) {
  const rankCount = (db.prepare('SELECT COUNT(*) as c FROM ranks').get() as { c: number }).c;
  if (rankCount === 0) {
    const insertRank = db.prepare('INSERT INTO ranks (name, sort_order, is_default) VALUES (?, ?, 1)');
    DEFAULT_RANKS.forEach((rank, idx) => insertRank.run(rank, (idx + 1) * 10));
  }

  const sectionCount = (db.prepare('SELECT COUNT(*) as c FROM sections').get() as { c: number }).c;
  if (sectionCount === 0) {
    const insertSection = db.prepare('INSERT INTO sections (name) VALUES (?)');
    DEFAULT_SECTIONS.forEach((sec) => insertSection.run(sec));
  }

  const provinceCount = (db.prepare('SELECT COUNT(*) as c FROM provinces').get() as { c: number }).c;
  if (provinceCount === 0) {
    const insertProv = db.prepare('INSERT INTO provinces (name) VALUES (?)');
    DEFAULT_PROVINCES.forEach((prov) => insertProv.run(prov));
  }

  const defaultSettings: Record<string, string> = {
    station_name: 'IIAP Station',
    inactivity_lock_minutes: '15',
    default_paper_size: 'A4',
    default_orientation: 'portrait',
    date_format: 'DD-MM-YYYY',
    theme: 'light',
    auto_backup_enabled: 'true',
    auto_backup_interval_hours: '24',
    backup_directory: DEFAULT_BACKUP_DIR,
    last_auto_backup_at: '',
    employee_categories: JSON.stringify(['Uniformed Staff', 'Ministerial / Civil', 'Drivers / Technical']),
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }
}

export async function ensureDefaultAdminUser() {
  const db = getDb();
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const passwordHash = await hashPassword('ops123');
    db.prepare(
      'INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)'
    ).run('operation', passwordHash, 'Operations Administrator', 'Administrator');
  }
}

export function encryptSensitiveEmployeeFields<T extends Partial<EmployeeBase>>(emp: T): T {
  return {
    ...emp,
    address: emp.address !== undefined ? encryptField(emp.address) : emp.address,
    mobile_number: emp.mobile_number !== undefined ? encryptField(emp.mobile_number) : emp.mobile_number,
    emergency_number: emp.emergency_number !== undefined ? encryptField(emp.emergency_number) : emp.emergency_number,
    cnic: emp.cnic !== undefined ? encryptField(emp.cnic) : emp.cnic,
  };
}

export function decryptSensitiveEmployeeRecord<T extends Record<string, any>>(row: T): T {
  if (!row) return row;
  return {
    ...row,
    address: decryptField(row.address),
    mobile_number: decryptField(row.mobile_number),
    emergency_number: decryptField(row.emergency_number),
    cnic: decryptField(row.cnic),
  };
}

/**
 * Checks whether a Force Number already exists in active main DB, pending newly joined staff,
 * or pending posted-in records. Excludes an optional specific table+id during edit/transfer.
 */
export function findForceNumberConflict(
  forceNo: string,
  exclude?: { table: 'employees' | 'newly_joined_staff' | 'posted_in'; id: number }
): { table: string; name: string } | null {
  const clean = forceNo.trim();
  if (!clean) return null;
  const db = getDb();

  const emp = db
    .prepare('SELECT id, name FROM employees WHERE force_no = ? COLLATE NOCASE')
    .get(clean) as { id: number; name: string } | undefined;
  if (emp && !(exclude?.table === 'employees' && exclude.id === emp.id)) {
    return { table: 'Main Employee Database', name: emp.name };
  }

  const nj = db
    .prepare('SELECT id, name FROM newly_joined_staff WHERE transferred_to_main = 0 AND force_no = ? COLLATE NOCASE')
    .get(clean) as { id: number; name: string } | undefined;
  if (nj && !(exclude?.table === 'newly_joined_staff' && exclude.id === nj.id)) {
    return { table: 'Newly Joined Staff', name: nj.name };
  }

  const pi = db
    .prepare("SELECT id, name FROM posted_in WHERE linked_employee_id IS NULL AND force_no = ? COLLATE NOCASE")
    .get(clean) as { id: number; name: string } | undefined;
  if (pi && !(exclude?.table === 'posted_in' && exclude.id === pi.id)) {
    return { table: 'New Posting List (Posted In)', name: pi.name };
  }

  return null;
}

export function getAppSettings(): AppSettings {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;

  let categories = ['Uniformed Staff', 'Ministerial / Civil', 'Drivers / Technical'];
  try {
    if (map.employee_categories) {
      categories = JSON.parse(map.employee_categories);
    }
  } catch {
    // keep default
  }

  return {
    station_name: map.station_name || 'IIAP Station',
    inactivity_lock_minutes: Number(map.inactivity_lock_minutes ?? 15),
    default_paper_size: 'A4',
    default_orientation: map.default_orientation === 'landscape' ? 'landscape' : 'portrait',
    date_format: 'DD-MM-YYYY',
    theme: map.theme === 'dark' ? 'dark' : 'light',
    auto_backup_enabled: map.auto_backup_enabled !== 'false',
    auto_backup_interval_hours: Number(map.auto_backup_interval_hours ?? 24),
    backup_directory: map.backup_directory || DEFAULT_BACKUP_DIR,
    last_auto_backup_at: map.last_auto_backup_at || null,
    employee_categories: categories,
  };
}
