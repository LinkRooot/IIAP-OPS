import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import {
  calculateDurationFromISO,
  EmployeeBase,
  isValidCNIC,
  isValidPhone,
  normalizeDateToISO,
} from '../../src/types/personnel.ts';
import {
  decryptSensitiveEmployeeRecord,
  encryptSensitiveEmployeeFields,
  ensureDirectories,
  findForceNumberConflict,
  getDb,
  PHOTOS_DIR,
} from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

export const personnelRouter = Router();
personnelRouter.use(requireAuth);

const ALLOWED_PHOTO_EXTENSIONS = new Set(['.png', '.jpeg', '.jpg', '.gif', '.avif', '.webp']);
const ALLOWED_PHOTO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/avif',
  'image/webp',
]);

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function sanitizePhotoFilename(val: unknown): string {
  const str = String(val ?? '').trim();
  if (!str) return '';
  const base = path.basename(str);
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_PHOTO_EXTENSIONS.has(ext)) return '';
  if (!/^[a-zA-Z0-9._-]+$/.test(base)) return '';
  return base;
}

personnelRouter.post('/photos', (req: AuthenticatedRequest, res: Response) => {
  photoUpload.single('file')(req as any, res as any, (uploadErr: any) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Photo size must be 5 MB or less.' });
        return;
      }
      res.status(400).json({ error: uploadErr.message || 'Photo upload failed.' });
      return;
    }

    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_PHOTO_EXTENSIONS.has(ext) || (mime && !ALLOWED_PHOTO_MIMES.has(mime))) {
      res.status(400).json({
        error: 'Unsupported image format. Allowed formats: .png, .jpeg, .jpg, .gif, .avif, .webp.',
      });
      return;
    }

    ensureDirectories();
    const filename = `emp_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    const targetPath = path.join(PHOTOS_DIR, filename);
    fs.writeFileSync(targetPath, file.buffer);
    res.status(201).json({ filename });
  });
});

personnelRouter.get('/photos/:filename', (req: AuthenticatedRequest, res: Response) => {
  const safeName = sanitizePhotoFilename(req.params.filename);
  if (!safeName) {
    res.status(400).json({ error: 'Invalid photo filename.' });
    return;
  }
  const fullPath = path.join(PHOTOS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Photo not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(fullPath);
});

function sanitizeEmployeePayload(body: Record<string, any>): EmployeeBase {
  const dob = normalizeDateToISO(body.dob);
  const dojAsf = normalizeDateToISO(body.doj_asf);
  const dojIiap = normalizeDateToISO(body.doj_iiap);

  const autoAge = dob ? calculateDurationFromISO(dob) : '';
  const autoService = dojAsf ? calculateDurationFromISO(dojAsf) : '';

  return {
    force_no: String(body.force_no ?? '').trim(),
    rank: String(body.rank ?? '').trim(),
    name: String(body.name ?? '').trim(),
    section_company: String(body.section_company ?? '').trim(),
    domicile: String(body.domicile ?? '').trim(),
    province: String(body.province ?? '').trim(),
    religion: String(body.religion ?? '').trim(),
    sect: String(body.sect ?? '').trim(),
    education: String(body.education ?? '').trim(),
    present_status: String(body.present_status ?? 'Present').trim() || 'Present',
    address: String(body.address ?? '').trim(),
    in_out_living: String(body.in_out_living ?? 'In Living').trim(),
    dob,
    current_age: String(body.current_age ?? '').trim() || autoAge,
    doj_asf: dojAsf,
    doj_iiap: dojIiap,
    total_service: String(body.total_service ?? '').trim() || autoService,
    mobile_number: String(body.mobile_number ?? '').trim(),
    emergency_number: String(body.emergency_number ?? '').trim(),
    cnic: String(body.cnic ?? '').trim(),
    marital_status: String(body.marital_status ?? '').trim(),
    remarks: String(body.remarks ?? '').trim(),
    photo_filename: sanitizePhotoFilename(body.photo_filename),
  };
}

function validateEmployeePayload(data: EmployeeBase, requireCore = true): string | null {
  if (!data.force_no) return 'Force No. is required.';
  if (requireCore) {
    if (!data.rank) return 'Rank is required.';
    if (!data.name) return 'Name is required.';
    if (!data.section_company) return 'Section / Company is required.';
  }
  if (data.cnic && !isValidCNIC(data.cnic)) {
    return 'CNIC format must be XXXXX-XXXXXXX-X (13 digits).';
  }
  if (data.mobile_number && !isValidPhone(data.mobile_number)) {
    return 'Mobile number must contain 10 to 15 digits.';
  }
  if (data.emergency_number && !isValidPhone(data.emergency_number)) {
    return 'Emergency number must contain 10 to 15 digits.';
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. DASHBOARD SUMMARY
// ---------------------------------------------------------------------------
personnelRouter.get('/dashboard', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const filterSection = String(req.query.section_company || '').trim();
  const filterRank = String(req.query.rank || '').trim();
  const physicallyPresentOnly = req.query.present_only === 'true';

  const whereParts: string[] = [];
  const params: any[] = [];

  if (filterSection) {
    whereParts.push('e.section_company = ?');
    params.push(filterSection);
  }
  if (filterRank) {
    whereParts.push('e.rank = ?');
    params.push(filterRank);
  }
  if (physicallyPresentOnly) {
    whereParts.push("e.present_status = 'Present'");
  }

  const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

  const matrixRows = db
    .prepare(
      `SELECT
         e.section_company,
         e.rank,
         COALESCE(r.sort_order, 999) as rank_order,
         COUNT(*) as present_strength
       FROM employees e
       LEFT JOIN ranks r ON LOWER(r.name) = LOWER(e.rank)
       ${whereSql}
       GROUP BY e.section_company, e.rank
       ORDER BY e.section_company ASC, rank_order ASC, e.rank ASC`
    )
    .all(...params) as {
    section_company: string;
    rank: string;
    rank_order: number;
    present_strength: number;
  }[];

  const sectionSubtotals = db
    .prepare(
      `SELECT e.section_company, COUNT(*) as total
       FROM employees e
       ${whereSql}
       GROUP BY e.section_company
       ORDER BY e.section_company ASC`
    )
    .all(...params) as { section_company: string; total: number }[];

  const rankSubtotals = db
    .prepare(
      `SELECT e.rank, COALESCE(r.sort_order, 999) as rank_order, COUNT(*) as total
       FROM employees e
       LEFT JOIN ranks r ON LOWER(r.name) = LOWER(e.rank)
       ${whereSql}
       GROUP BY e.rank
       ORDER BY rank_order ASC, e.rank ASC`
    )
    .all(...params) as { rank: string; rank_order: number; total: number }[];

  const totalHeld = matrixRows.reduce((acc, row) => acc + row.present_strength, 0);
  const physicallyPresentCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM employees e ${
          whereParts.length
            ? `WHERE ${whereParts.join(' AND ')} AND e.present_status = 'Present'`
            : "WHERE e.present_status = 'Present'"
        }`
      )
      .get(...params) as { c: number }
  ).c;

  const underPostingOutCount = (
    db.prepare('SELECT COUNT(*) as c FROM employees WHERE under_posting_out = 1').get() as { c: number }
  ).c;

  const pendingPostedInCount = (
    db.prepare("SELECT COUNT(*) as c FROM posted_in WHERE joining_status != 'Joined'").get() as { c: number }
  ).c;

  const pendingNewlyJoinedCount = (
    db.prepare('SELECT COUNT(*) as c FROM newly_joined_staff WHERE transferred_to_main = 0').get() as { c: number }
  ).c;

  res.json({
    total_held_strength: totalHeld,
    physically_present_count: physicallyPresentCount,
    under_posting_out_count: underPostingOutCount,
    pending_posted_in_count: pendingPostedInCount,
    pending_newly_joined_count: pendingNewlyJoinedCount,
    matrix_rows: matrixRows,
    section_subtotals: sectionSubtotals,
    rank_subtotals: rankSubtotals,
  });
});

// ---------------------------------------------------------------------------
// 2. MAIN EMPLOYEE DATABASE
// ---------------------------------------------------------------------------
personnelRouter.get('/employees', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*
       FROM employees e
       LEFT JOIN ranks r ON LOWER(r.name) = LOWER(e.rank)
       ORDER BY COALESCE(r.sort_order, 999) ASC, e.force_no ASC`
    )
    .all() as Record<string, any>[];

  res.json(rows.map((r) => decryptSensitiveEmployeeRecord(r)));
});

personnelRouter.post('/employees', (req: AuthenticatedRequest, res: Response) => {
  const clean = sanitizeEmployeePayload(req.body || {});
  const err = validateEmployeePayload(clean, true);
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const conflict = findForceNumberConflict(clean.force_no);
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${clean.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const enc = encryptSensitiveEmployeeFields(clean);
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO employees (
        force_no, rank, name, section_company, domicile, province, religion, sect,
        education, present_status, address, in_out_living, dob, current_age,
        doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
        cnic, marital_status, remarks, photo_filename, source_type
      ) VALUES (
        @force_no, @rank, @name, @section_company, @domicile, @province, @religion, @sect,
        @education, @present_status, @address, @in_out_living, @dob, @current_age,
        @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
        @cnic, @marital_status, @remarks, @photo_filename, 'direct'
      )`
    )
    .run(enc);

  const created = db.prepare('SELECT * FROM employees WHERE id = ?').get(result.lastInsertRowid) as Record<string, any>;
  res.status(201).json(decryptSensitiveEmployeeRecord(created));
});

personnelRouter.put('/employees/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Employee record not found.' });
    return;
  }

  const clean = sanitizeEmployeePayload(req.body || {});
  const err = validateEmployeePayload(clean, true);
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const conflict = findForceNumberConflict(clean.force_no, { table: 'employees', id });
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${clean.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const enc = encryptSensitiveEmployeeFields(clean);
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE employees SET
        force_no = @force_no, rank = @rank, name = @name, section_company = @section_company,
        domicile = @domicile, province = @province, religion = @religion, sect = @sect,
        education = @education, present_status = @present_status, address = @address,
        in_out_living = @in_out_living, dob = @dob, current_age = @current_age,
        doj_asf = @doj_asf, doj_iiap = @doj_iiap, total_service = @total_service,
        mobile_number = @mobile_number, emergency_number = @emergency_number,
        cnic = @cnic, marital_status = @marital_status, remarks = @remarks,
        photo_filename = @photo_filename,
        updated_at = datetime('now')
       WHERE id = @id`
    ).run({ ...enc, id });

    db.prepare(
      `UPDATE posted_out_orders
       SET force_no = ?, rank = ?, name = ?, section_company = ?, updated_at = datetime('now')
       WHERE employee_id = ? AND relieved_status = 'Not Relieved'`
    ).run(clean.force_no, clean.rank, clean.name, clean.section_company, id);
  });
  tx();

  const updated = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, any>;
  res.json(decryptSensitiveEmployeeRecord(updated));
});

personnelRouter.delete('/employees/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM posted_out_orders WHERE employee_id = ? AND relieved_status = 'Not Relieved'").run(id);
    db.prepare('DELETE FROM employees WHERE id = ?').run(id);
  });
  tx();
  res.json({ success: true });
});

// Direct Posted Out from Posted Out Management (Section 6)
personnelRouter.post('/employees/:id/post-out', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { destination_station, posting_order_date, relieving_date, posting_remarks } = req.body || {};

  if (!destination_station || !String(destination_station).trim()) {
    res.status(400).json({ error: 'Destination station is required.' });
    return;
  }

  const db = getDb();
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found in active main database.' });
    return;
  }

  const orderDate = normalizeDateToISO(posting_order_date) || new Date().toISOString().slice(0, 10);
  const relDate = normalizeDateToISO(relieving_date) || new Date().toISOString().slice(0, 10);
  const dest = String(destination_station).trim();
  const rem = String(posting_remarks ?? '').trim();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO posted_out_history (
        original_employee_id, force_no, rank, name, section_company, domicile, province,
        religion, sect, education, present_status, address, in_out_living, dob,
        current_age, doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
        cnic, marital_status, remarks, photo_filename, destination_station, posting_order_date,
        relieving_date, posting_remarks
      ) VALUES (
        @id, @force_no, @rank, @name, @section_company, @domicile, @province,
        @religion, @sect, @education, @present_status, @address, @in_out_living, @dob,
        @current_age, @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
        @cnic, @marital_status, @remarks, @photo_filename, @destination_station, @posting_order_date,
        @relieving_date, @posting_remarks
      )`
    ).run({
      ...emp,
      photo_filename: emp.photo_filename || '',
      destination_station: dest,
      posting_order_date: orderDate,
      relieving_date: relDate,
      posting_remarks: rem,
    });

    // Mark any existing order as Relieved or remove active order
    db.prepare(
      `UPDATE posted_out_orders
       SET relieved_status = 'Relieved', relieving_date = ?, posted_to = ?, updated_at = datetime('now')
       WHERE employee_id = ?`
    ).run(relDate, dest, id);

    db.prepare('DELETE FROM employees WHERE id = ?').run(id);
  });
  tx();

  res.json({ success: true });
});

// ---------------------------------------------------------------------------
// 3. NEWLY JOINED STAFF
// ---------------------------------------------------------------------------
personnelRouter.get('/newly-joined', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const includeTransferred = req.query.include_transferred === 'true';
  const rows = db
    .prepare(
      includeTransferred
        ? 'SELECT * FROM newly_joined_staff ORDER BY transferred_to_main ASC, id DESC'
        : 'SELECT * FROM newly_joined_staff WHERE transferred_to_main = 0 ORDER BY id DESC'
    )
    .all() as Record<string, any>[];
  res.json(rows.map((r) => decryptSensitiveEmployeeRecord(r)));
});

personnelRouter.post('/newly-joined', (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const isDraft = body.is_draft !== undefined ? Boolean(body.is_draft) : true;
  const clean = sanitizeEmployeePayload(body);

  // Drafts only strictly require Force No. (and optionally Name) so incomplete records can be saved
  const err = validateEmployeePayload(clean, !isDraft);
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const conflict = findForceNumberConflict(clean.force_no);
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${clean.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const enc = encryptSensitiveEmployeeFields(clean);
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO newly_joined_staff (
        force_no, rank, name, section_company, domicile, province, religion, sect,
        education, present_status, address, in_out_living, dob, current_age,
        doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
        cnic, marital_status, remarks, photo_filename, is_draft
      ) VALUES (
        @force_no, @rank, @name, @section_company, @domicile, @province, @religion, @sect,
        @education, @present_status, @address, @in_out_living, @dob, @current_age,
        @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
        @cnic, @marital_status, @remarks, @photo_filename, @is_draft
      )`
    )
    .run({ ...enc, is_draft: isDraft ? 1 : 0 });

  const created = db
    .prepare('SELECT * FROM newly_joined_staff WHERE id = ?')
    .get(result.lastInsertRowid) as Record<string, any>;
  res.status(201).json(decryptSensitiveEmployeeRecord(created));
});

personnelRouter.put('/newly-joined/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM newly_joined_staff WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Record not found.' });
    return;
  }
  if (existing.transferred_to_main) {
    res.status(400).json({ error: 'Transferred records cannot be modified here.' });
    return;
  }

  const body = req.body || {};
  const isDraft = body.is_draft !== undefined ? Boolean(body.is_draft) : Boolean(existing.is_draft);
  const clean = sanitizeEmployeePayload(body);
  const err = validateEmployeePayload(clean, !isDraft);
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const conflict = findForceNumberConflict(clean.force_no, { table: 'newly_joined_staff', id });
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${clean.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const enc = encryptSensitiveEmployeeFields(clean);
  db.prepare(
    `UPDATE newly_joined_staff SET
      force_no = @force_no, rank = @rank, name = @name, section_company = @section_company,
      domicile = @domicile, province = @province, religion = @religion, sect = @sect,
      education = @education, present_status = @present_status, address = @address,
      in_out_living = @in_out_living, dob = @dob, current_age = @current_age,
      doj_asf = @doj_asf, doj_iiap = @doj_iiap, total_service = @total_service,
      mobile_number = @mobile_number, emergency_number = @emergency_number,
      cnic = @cnic, marital_status = @marital_status, remarks = @remarks,
      photo_filename = @photo_filename,
      is_draft = @is_draft, updated_at = datetime('now')
     WHERE id = @id`
  ).run({ ...enc, is_draft: isDraft ? 1 : 0, id });

  const updated = db.prepare('SELECT * FROM newly_joined_staff WHERE id = ?').get(id) as Record<string, any>;
  res.json(decryptSensitiveEmployeeRecord(updated));
});

personnelRouter.delete('/newly-joined/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM newly_joined_staff WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

personnelRouter.post('/newly-joined/:id/transfer', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const row = db.prepare('SELECT * FROM newly_joined_staff WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Newly joined staff record not found.' });
    return;
  }
  if (row.transferred_to_main) {
    res.status(400).json({ error: 'This employee has already been transferred to the Main Database.' });
    return;
  }

  const decrypted = decryptSensitiveEmployeeRecord(row);
  const validationError = validateEmployeePayload(decrypted as EmployeeBase, true);
  if (validationError) {
    res.status(400).json({
      error: `Cannot transfer incomplete draft: ${validationError} Please edit and complete required fields first.`,
    });
    return;
  }

  const conflict = findForceNumberConflict(row.force_no, { table: 'newly_joined_staff', id });
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${row.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const transferDate = new Date().toISOString().slice(0, 10);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO employees (
        force_no, rank, name, section_company, domicile, province, religion, sect,
        education, present_status, address, in_out_living, dob, current_age,
        doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
        cnic, marital_status, remarks, photo_filename, source_type, transfer_date
      ) VALUES (
        @force_no, @rank, @name, @section_company, @domicile, @province, @religion, @sect,
        @education, @present_status, @address, @in_out_living, @dob, @current_age,
        @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
        @cnic, @marital_status, @remarks, @photo_filename, 'newly_joined', @transfer_date
      )`
    ).run({ ...row, photo_filename: row.photo_filename || '', transfer_date: transferDate });

    db.prepare(
      "UPDATE newly_joined_staff SET is_draft = 0, transferred_to_main = 1, transfer_date = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(transferDate, id);
  });
  tx();

  res.json({ success: true, transfer_date: transferDate });
});

// ---------------------------------------------------------------------------
// 4. NEW POSTING LIST (POSTED IN / POSTED OUT / SUMMARY)
// ---------------------------------------------------------------------------
personnelRouter.get('/postings/summary', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const totalPostedIn = (db.prepare('SELECT COUNT(*) as c FROM posted_in').get() as { c: number }).c;
  const totalJoined = (
    db.prepare("SELECT COUNT(*) as c FROM posted_in WHERE joining_status = 'Joined'").get() as { c: number }
  ).c;
  const delayedToJoin = (
    db.prepare("SELECT COUNT(*) as c FROM posted_in WHERE joining_status = 'Delayed'").get() as { c: number }
  ).c;
  const remainingToJoin = totalPostedIn - totalJoined;

  const totalPostedOutOrders = (db.prepare('SELECT COUNT(*) as c FROM posted_out_orders').get() as { c: number }).c;
  const totalRelieved = (
    db.prepare("SELECT COUNT(*) as c FROM posted_out_orders WHERE relieved_status = 'Relieved'").get() as { c: number }
  ).c;
  const awaitingRelief = totalPostedOutOrders - totalRelieved;

  res.json({
    total_posted_in: totalPostedIn,
    total_joined: totalJoined,
    remaining_to_join: remainingToJoin,
    delayed_to_join: delayedToJoin,
    total_posted_out_orders: totalPostedOutOrders,
    total_relieved: totalRelieved,
    awaiting_relief: awaitingRelief,
  });
});

// Posted In (7A)
personnelRouter.get('/postings/in', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json(db.prepare('SELECT * FROM posted_in ORDER BY id DESC').all());
});

personnelRouter.post('/postings/in', (req: AuthenticatedRequest, res: Response) => {
  const b = req.body || {};
  const forceNo = String(b.force_no ?? '').trim();
  const rank = String(b.rank ?? '').trim();
  const name = String(b.name ?? '').trim();

  if (!forceNo || !rank || !name) {
    res.status(400).json({ error: 'Force Number, Rank, and Name are required.' });
    return;
  }

  const conflict = findForceNumberConflict(forceNo);
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${forceNo}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const joiningStatus = ['Joined', 'Not Joined', 'Delayed'].includes(b.joining_status)
    ? b.joining_status
    : 'Not Joined';

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO posted_in (
        force_no, rank, name, posted_from, posting_order_date,
        joining_status, joining_date, delay_reason, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      forceNo,
      rank,
      name,
      String(b.posted_from ?? '').trim(),
      normalizeDateToISO(b.posting_order_date),
      joiningStatus,
      normalizeDateToISO(b.joining_date),
      String(b.delay_reason ?? '').trim(),
      String(b.remarks ?? '').trim()
    );

  res.status(201).json(db.prepare('SELECT * FROM posted_in WHERE id = ?').get(result.lastInsertRowid));
});

personnelRouter.put('/postings/in/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM posted_in WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Posted-In record not found.' });
    return;
  }

  const b = req.body || {};
  const forceNo = String(b.force_no ?? existing.force_no).trim();
  const rank = String(b.rank ?? existing.rank).trim();
  const name = String(b.name ?? existing.name).trim();

  if (!forceNo || !rank || !name) {
    res.status(400).json({ error: 'Force Number, Rank, and Name are required.' });
    return;
  }

  const conflict = findForceNumberConflict(forceNo, { table: 'posted_in', id });
  if (conflict && !existing.linked_employee_id) {
    res.status(409).json({
      error: `Duplicate Force No. "${forceNo}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const joiningStatus = existing.linked_employee_id
    ? 'Joined'
    : ['Joined', 'Not Joined', 'Delayed'].includes(b.joining_status)
    ? b.joining_status
    : existing.joining_status;

  db.prepare(
    `UPDATE posted_in SET
      force_no = ?, rank = ?, name = ?, posted_from = ?, posting_order_date = ?,
      joining_status = ?, joining_date = ?, delay_reason = ?, remarks = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    forceNo,
    rank,
    name,
    String(b.posted_from ?? existing.posted_from).trim(),
    normalizeDateToISO(b.posting_order_date ?? existing.posting_order_date),
    joiningStatus,
    normalizeDateToISO(b.joining_date ?? existing.joining_date),
    String(b.delay_reason ?? existing.delay_reason).trim(),
    String(b.remarks ?? existing.remarks).trim(),
    id
  );

  res.json(db.prepare('SELECT * FROM posted_in WHERE id = ?').get(id));
});

personnelRouter.delete('/postings/in/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM posted_in WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

personnelRouter.post('/postings/in/:id/mark-joined', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const posting = db.prepare('SELECT * FROM posted_in WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!posting) {
    res.status(404).json({ error: 'Posted-In entry not found.' });
    return;
  }
  if (posting.linked_employee_id || posting.joining_status === 'Joined') {
    res.status(400).json({ error: 'This employee has already been marked as Joined and added to the Main Database.' });
    return;
  }

  const clean = sanitizeEmployeePayload(req.body || {});
  const validationError = validateEmployeePayload(clean, true);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const conflict = findForceNumberConflict(clean.force_no, { table: 'posted_in', id });
  if (conflict) {
    res.status(409).json({
      error: `Duplicate Force No. "${clean.force_no}" already exists in ${conflict.table} (${conflict.name}).`,
    });
    return;
  }

  const joiningDate =
    normalizeDateToISO(req.body?.joining_date) ||
    clean.doj_iiap ||
    new Date().toISOString().slice(0, 10);

  if (!clean.doj_iiap) clean.doj_iiap = joiningDate;

  const enc = encryptSensitiveEmployeeFields(clean);

  const tx = db.transaction(() => {
    const empRes = db
      .prepare(
        `INSERT INTO employees (
          force_no, rank, name, section_company, domicile, province, religion, sect,
          education, present_status, address, in_out_living, dob, current_age,
          doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
          cnic, marital_status, remarks, photo_filename, source_type, transfer_date
        ) VALUES (
          @force_no, @rank, @name, @section_company, @domicile, @province, @religion, @sect,
          @education, @present_status, @address, @in_out_living, @dob, @current_age,
          @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
          @cnic, @marital_status, @remarks, @photo_filename, 'posted_in', @joining_date
        )`
      )
      .run({ ...enc, joining_date: joiningDate });

    db.prepare(
      `UPDATE posted_in
       SET force_no = ?, rank = ?, name = ?, joining_status = 'Joined',
           joining_date = ?, linked_employee_id = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(clean.force_no, clean.rank, clean.name, joiningDate, empRes.lastInsertRowid, id);
  });
  tx();

  res.json({ success: true, joining_date: joiningDate });
});

// Posted Out Orders (7B)
personnelRouter.get('/postings/out', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json(db.prepare('SELECT * FROM posted_out_orders ORDER BY id DESC').all());
});

personnelRouter.post('/postings/out', (req: AuthenticatedRequest, res: Response) => {
  const { employee_id, posted_to, posting_order_date, reason_remarks } = req.body || {};
  const empId = Number(employee_id);
  if (!empId || !posted_to || !String(posted_to).trim()) {
    res.status(400).json({ error: 'Employee selection and destination station (Posted To) are required.' });
    return;
  }

  const db = getDb();
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(empId) as Record<string, any> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Selected employee not found in Main Database.' });
    return;
  }

  const existingOrder = db
    .prepare("SELECT id FROM posted_out_orders WHERE employee_id = ? AND relieved_status = 'Not Relieved'")
    .get(empId);
  if (existingOrder) {
    res.status(409).json({ error: 'This employee already has an active Posted-Out order awaiting relief.' });
    return;
  }

  const tx = db.transaction(() => {
    const orderRes = db
      .prepare(
        `INSERT INTO posted_out_orders (
          employee_id, force_no, rank, name, section_company,
          posted_to, posting_order_date, relieved_status, reason_remarks
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Not Relieved', ?)`
      )
      .run(
        empId,
        emp.force_no,
        emp.rank,
        emp.name,
        emp.section_company,
        String(posted_to).trim(),
        normalizeDateToISO(posting_order_date) || new Date().toISOString().slice(0, 10),
        String(reason_remarks ?? '').trim()
      );

    db.prepare("UPDATE employees SET under_posting_out = 1, updated_at = datetime('now') WHERE id = ?").run(empId);
    return orderRes.lastInsertRowid;
  });

  const newId = tx();
  res.status(201).json(db.prepare('SELECT * FROM posted_out_orders WHERE id = ?').get(newId));
});

personnelRouter.put('/postings/out/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM posted_out_orders WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Posting-out order not found.' });
    return;
  }

  const { posted_to, posting_order_date, relieving_date, reason_remarks } = req.body || {};
  db.prepare(
    `UPDATE posted_out_orders SET
      posted_to = ?, posting_order_date = ?, relieving_date = ?, reason_remarks = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(posted_to ?? existing.posted_to).trim(),
    normalizeDateToISO(posting_order_date ?? existing.posting_order_date),
    normalizeDateToISO(relieving_date ?? existing.relieving_date),
    String(reason_remarks ?? existing.reason_remarks).trim(),
    id
  );

  res.json(db.prepare('SELECT * FROM posted_out_orders WHERE id = ?').get(id));
});

personnelRouter.delete('/postings/out/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM posted_out_orders WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const tx = db.transaction(() => {
    if (existing.relieved_status === 'Not Relieved') {
      db.prepare("UPDATE employees SET under_posting_out = 0, updated_at = datetime('now') WHERE id = ?").run(
        existing.employee_id
      );
    }
    db.prepare('DELETE FROM posted_out_orders WHERE id = ?').run(id);
  });
  tx();
  res.json({ success: true });
});

personnelRouter.post('/postings/out/:id/relieve', (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const db = getDb();
  const order = db.prepare('SELECT * FROM posted_out_orders WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!order) {
    res.status(404).json({ error: 'Posting-out order not found.' });
    return;
  }
  if (order.relieved_status === 'Relieved') {
    res.status(400).json({ error: 'Employee has already been relieved.' });
    return;
  }

  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(order.employee_id) as Record<string, any> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee no longer exists in active Main Database.' });
    return;
  }

  const relievingDate =
    normalizeDateToISO(req.body?.relieving_date) ||
    order.relieving_date ||
    new Date().toISOString().slice(0, 10);
  const remarks = String(req.body?.reason_remarks ?? order.reason_remarks ?? '').trim();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO posted_out_history (
        original_employee_id, force_no, rank, name, section_company, domicile, province,
        religion, sect, education, present_status, address, in_out_living, dob,
        current_age, doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
        cnic, marital_status, remarks, photo_filename, destination_station, posting_order_date,
        relieving_date, posting_remarks
      ) VALUES (
        @id, @force_no, @rank, @name, @section_company, @domicile, @province,
        @religion, @sect, @education, @present_status, @address, @in_out_living, @dob,
        @current_age, @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
        @cnic, @marital_status, @remarks, @photo_filename, @destination_station, @posting_order_date,
        @relieving_date, @posting_remarks
      )`
    ).run({
      ...emp,
      photo_filename: emp.photo_filename || '',
      destination_station: order.posted_to,
      posting_order_date: order.posting_order_date,
      relieving_date: relievingDate,
      posting_remarks: remarks,
    });

    db.prepare(
      "UPDATE posted_out_orders SET relieved_status = 'Relieved', relieving_date = ?, reason_remarks = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(relievingDate, remarks, id);

    db.prepare('DELETE FROM employees WHERE id = ?').run(order.employee_id);
  });
  tx();

  res.json({ success: true, relieving_date: relievingDate });
});

// ---------------------------------------------------------------------------
// 5. POSTED OUT HISTORY
// ---------------------------------------------------------------------------
personnelRouter.get('/posted-out-history', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM posted_out_history ORDER BY id DESC').all() as Record<string, any>[];
  res.json(rows.map((r) => decryptSensitiveEmployeeRecord(r)));
});
