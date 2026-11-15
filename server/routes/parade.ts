import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import {
  computeParadeAuthorizedUniformTotal,
  computeParadeRowTotals,
  DEFAULT_PARADE_AUTHORIZED,
  DEFAULT_PARADE_ROWS,
  DEFAULT_PARADE_STATE_DATE,
  PARADE_COLUMN_LABELS,
  PARADE_OUT_KEYS,
  PARADE_UNIFORM_KEYS,
  ParadeAuthorizedRow,
  ParadeStateRow,
  ParadeStateSheet,
} from '../../src/types/personnel.ts';
import { getDb } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

export const paradeRouter = Router();
paradeRouter.use(requireAuth);

function nonNegInt(val: unknown): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function sanitizeAuthorized(input: any): ParadeAuthorizedRow {
  return {
    director: nonNegInt(input?.director),
    addl_director: nonNegInt(input?.addl_director),
    deputy_director: nonNegInt(input?.deputy_director),
    assistant_director: nonNegInt(input?.assistant_director),
    inspector: nonNegInt(input?.inspector),
    sub_inspector: nonNegInt(input?.sub_inspector),
    assistant_sub_inspector: nonNegInt(input?.assistant_sub_inspector),
    sergeant: nonNegInt(input?.sergeant),
    corporal: nonNegInt(input?.corporal),
    asi_sgt_c_drv: nonNegInt(input?.asi_sgt_c_drv),
    total_civilian: nonNegInt(input?.total_civilian),
  };
}

function sanitizeRow(input: any, idx: number): ParadeStateRow {
  return {
    id: String(input?.id || `row-${idx + 1}`),
    director: nonNegInt(input?.director),
    addl_director: nonNegInt(input?.addl_director),
    deputy_director: nonNegInt(input?.deputy_director),
    assistant_director: nonNegInt(input?.assistant_director),
    inspector: nonNegInt(input?.inspector),
    sub_inspector: nonNegInt(input?.sub_inspector),
    assistant_sub_inspector: nonNegInt(input?.assistant_sub_inspector),
    sergeant: nonNegInt(input?.sergeant),
    corporal: nonNegInt(input?.corporal),
    asi_sgt_c_drv: nonNegInt(input?.asi_sgt_c_drv),
    total_civilian: nonNegInt(input?.total_civilian),
    el: nonNegInt(input?.el),
    cl: nonNegInt(input?.cl),
    course: nonNegInt(input?.course),
    emergency: nonNegInt(input?.emergency),
    absent: nonNegInt(input?.absent),
    m_leave: nonNegInt(input?.m_leave),
    deserter: nonNegInt(input?.deserter),
    ri_garrison_arrest: nonNegInt(input?.ri_garrison_arrest),
    attach_out: nonNegInt(input?.attach_out),
    total_out_civilian: nonNegInt(input?.total_out_civilian),
    attach_in: nonNegInt(input?.attach_in),
    officers_on_leave: String(input?.officers_on_leave ?? '').trim(),
  };
}

function ensureSampleSeeded() {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM parade_states').get() as { c: number }).c;
  if (count === 0) {
    db.prepare(
      `INSERT INTO parade_states (state_date, authorized_json, rows_json, left_signatory, right_signatory)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      DEFAULT_PARADE_STATE_DATE,
      JSON.stringify(DEFAULT_PARADE_AUTHORIZED),
      JSON.stringify(DEFAULT_PARADE_ROWS),
      'Deputy Director (OPS)',
      'Additional Director (OPS)'
    );
  }
}

function parseSheetRow(dbRow: any): ParadeStateSheet {
  return {
    id: dbRow.id,
    state_date: dbRow.state_date,
    authorized: sanitizeAuthorized(JSON.parse(dbRow.authorized_json)),
    rows: (JSON.parse(dbRow.rows_json) as any[]).map((r, i) => sanitizeRow(r, i)),
    left_signatory: dbRow.left_signatory || 'Deputy Director (OPS)',
    right_signatory: dbRow.right_signatory || 'Additional Director (OPS)',
    updated_at: dbRow.updated_at,
  };
}

paradeRouter.get('/dates', (_req: AuthenticatedRequest, res: Response) => {
  ensureSampleSeeded();
  const db = getDb();
  const dates = db
    .prepare('SELECT id, state_date, updated_at FROM parade_states ORDER BY id DESC')
    .all() as { id: number; state_date: string; updated_at: string }[];
  res.json(dates);
});

paradeRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  ensureSampleSeeded();
  const db = getDb();
  const requestedDate = String(req.query.date || '').trim();

  if (requestedDate) {
    const existing = db.prepare('SELECT * FROM parade_states WHERE state_date = ?').get(requestedDate);
    if (existing) {
      res.json({ sheet: parseSheetRow(existing), exists: true });
      return;
    }
    const latest = db.prepare('SELECT * FROM parade_states ORDER BY id DESC LIMIT 1').get();
    const base = latest ? parseSheetRow(latest) : null;
    res.json({
      sheet: {
        state_date: requestedDate,
        authorized: base ? base.authorized : DEFAULT_PARADE_AUTHORIZED,
        rows: base ? base.rows : DEFAULT_PARADE_ROWS,
        left_signatory: base ? base.left_signatory : 'Deputy Director (OPS)',
        right_signatory: base ? base.right_signatory : 'Additional Director (OPS)',
      },
      exists: false,
    });
    return;
  }

  const latest = db.prepare('SELECT * FROM parade_states ORDER BY id DESC LIMIT 1').get();
  if (latest) {
    res.json({ sheet: parseSheetRow(latest), exists: true });
    return;
  }

  res.json({
    sheet: {
      state_date: DEFAULT_PARADE_STATE_DATE,
      authorized: DEFAULT_PARADE_AUTHORIZED,
      rows: DEFAULT_PARADE_ROWS,
      left_signatory: 'Deputy Director (OPS)',
      right_signatory: 'Additional Director (OPS)',
    },
    exists: false,
  });
});

paradeRouter.put('/', (req: AuthenticatedRequest, res: Response) => {
  const b = req.body || {};
  const stateDate = String(b.state_date || '').trim();
  if (!stateDate) {
    res.status(400).json({ error: 'Parade State date is required.' });
    return;
  }
  if (!Array.isArray(b.rows)) {
    res.status(400).json({ error: 'Rows array is required.' });
    return;
  }

  const authorized = sanitizeAuthorized(b.authorized || DEFAULT_PARADE_AUTHORIZED);
  const rows = b.rows.map((r: any, idx: number) => sanitizeRow(r, idx));
  const leftSig = String(b.left_signatory ?? 'Deputy Director (OPS)').trim() || 'Deputy Director (OPS)';
  const rightSig = String(b.right_signatory ?? 'Additional Director (OPS)').trim() || 'Additional Director (OPS)';

  const db = getDb();
  db.prepare(
    `INSERT INTO parade_states (state_date, authorized_json, rows_json, left_signatory, right_signatory, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(state_date) DO UPDATE SET
       authorized_json = excluded.authorized_json,
       rows_json = excluded.rows_json,
       left_signatory = excluded.left_signatory,
       right_signatory = excluded.right_signatory,
       updated_at = datetime('now')`
  ).run(stateDate, JSON.stringify(authorized), JSON.stringify(rows), leftSig, rightSig);

  const saved = db.prepare('SELECT * FROM parade_states WHERE state_date = ?').get(stateDate);
  res.json({ sheet: parseSheetRow(saved), exists: true });
});

paradeRouter.post('/reset', (req: AuthenticatedRequest, res: Response) => {
  const stateDate = String(req.body?.state_date || DEFAULT_PARADE_STATE_DATE).trim() || DEFAULT_PARADE_STATE_DATE;
  const db = getDb();
  db.prepare(
    `INSERT INTO parade_states (state_date, authorized_json, rows_json, left_signatory, right_signatory, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(state_date) DO UPDATE SET
       authorized_json = excluded.authorized_json,
       rows_json = excluded.rows_json,
       left_signatory = excluded.left_signatory,
       right_signatory = excluded.right_signatory,
       updated_at = datetime('now')`
  ).run(
    stateDate,
    JSON.stringify(DEFAULT_PARADE_AUTHORIZED),
    JSON.stringify(DEFAULT_PARADE_ROWS),
    'Deputy Director (OPS)',
    'Additional Director (OPS)'
  );

  const saved = db.prepare('SELECT * FROM parade_states WHERE state_date = ?').get(stateDate);
  res.json({ sheet: parseSheetRow(saved), exists: true });
});

paradeRouter.delete('/', (req: AuthenticatedRequest, res: Response) => {
  const stateDate = String(req.query.date || '').trim();
  if (!stateDate) {
    res.status(400).json({ error: 'Date parameter is required.' });
    return;
  }
  const db = getDb();
  db.prepare('DELETE FROM parade_states WHERE state_date = ?').run(stateDate);
  res.json({ success: true });
});

function computeGrandTotals(rows: ParadeStateRow[]) {
  const totals: Record<string, number> = {
    director: 0,
    addl_director: 0,
    deputy_director: 0,
    assistant_director: 0,
    inspector: 0,
    sub_inspector: 0,
    assistant_sub_inspector: 0,
    sergeant: 0,
    corporal: 0,
    asi_sgt_c_drv: 0,
    total_uniform: 0,
    total_civilian: 0,
    el: 0,
    cl: 0,
    course: 0,
    emergency: 0,
    absent: 0,
    m_leave: 0,
    deserter: 0,
    ri_garrison_arrest: 0,
    attach_out: 0,
    total_out_uniform: 0,
    total_out_civilian: 0,
    attach_in: 0,
    total_present: 0,
  };

  for (const r of rows) {
    const computed = computeParadeRowTotals(r);
    for (const k of PARADE_UNIFORM_KEYS) totals[k] += Number(r[k]) || 0;
    totals.total_uniform += computed.totalUniform;
    totals.total_civilian += Number(r.total_civilian) || 0;
    for (const k of PARADE_OUT_KEYS) totals[k] += Number(r[k]) || 0;
    totals.total_out_uniform += computed.totalOutUniform;
    totals.total_out_civilian += Number(r.total_out_civilian) || 0;
    totals.attach_in += Number(r.attach_in) || 0;
    totals.total_present += computed.totalPresent;
  }

  return totals;
}

paradeRouter.post('/export', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const b = req.body || {};
    const format: 'xlsx' | 'pdf' = b.format === 'xlsx' ? 'xlsx' : 'pdf';
    const sheet: ParadeStateSheet = {
      state_date: String(b.state_date || DEFAULT_PARADE_STATE_DATE),
      authorized: sanitizeAuthorized(b.authorized || DEFAULT_PARADE_AUTHORIZED),
      rows: Array.isArray(b.rows) ? b.rows.map((r: any, i: number) => sanitizeRow(r, i)) : DEFAULT_PARADE_ROWS,
      left_signatory: String(b.left_signatory || 'Deputy Director (OPS)'),
      right_signatory: String(b.right_signatory || 'Additional Director (OPS)'),
    };

    const authUniTotal = computeParadeAuthorizedUniformTotal(sheet.authorized);
    const grand = computeGrandTotals(sheet.rows);
    const safeDate = sheet.state_date.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (format === 'xlsx') {
      const aoa: (string | number)[][] = [];
      // Title row
      const titleRow = new Array(26).fill('');
      titleRow[0] = 'Daily Parade State IIAP';
      titleRow[25] = sheet.state_date;
      aoa.push(titleRow);

      // Column headers
      aoa.push(PARADE_COLUMN_LABELS.map((c) => c.label));

      // Authorized & Detail of Uniform Staff row
      const authRow: (string | number)[] = [
        sheet.authorized.director,
        sheet.authorized.addl_director,
        sheet.authorized.deputy_director,
        sheet.authorized.assistant_director,
        sheet.authorized.inspector,
        sheet.authorized.sub_inspector,
        sheet.authorized.assistant_sub_inspector,
        sheet.authorized.sergeant,
        sheet.authorized.corporal,
        sheet.authorized.asi_sgt_c_drv,
        authUniTotal,
        sheet.authorized.total_civilian,
        'Detail of Uniform Staff',
        ...new Array(13).fill(''),
      ];
      aoa.push(authRow);

      // Body rows
      for (const r of sheet.rows) {
        const comp = computeParadeRowTotals(r);
        aoa.push([
          r.director || '',
          r.addl_director || '',
          r.deputy_director || '',
          r.assistant_director || '',
          r.inspector || '',
          r.sub_inspector || '',
          r.assistant_sub_inspector || '',
          r.sergeant || '',
          r.corporal || '',
          r.asi_sgt_c_drv || '',
          comp.totalUniform,
          r.total_civilian || '',
          r.el || '',
          r.cl || '',
          r.course || '',
          r.emergency || '',
          r.absent || '',
          r.m_leave || '',
          r.deserter || '',
          r.ri_garrison_arrest || '',
          r.attach_out || '',
          comp.totalOutUniform,
          r.total_out_civilian || '',
          r.attach_in || '',
          comp.totalPresent,
          r.officers_on_leave || '',
        ]);
      }

      // Grand Total row
      aoa.push([
        grand.director,
        grand.addl_director,
        grand.deputy_director,
        grand.assistant_director,
        grand.inspector,
        grand.sub_inspector,
        grand.assistant_sub_inspector,
        grand.sergeant,
        grand.corporal,
        grand.asi_sgt_c_drv,
        grand.total_uniform,
        grand.total_civilian,
        grand.el,
        grand.cl,
        grand.course,
        grand.emergency,
        grand.absent,
        grand.m_leave,
        grand.deserter,
        grand.ri_garrison_arrest,
        grand.attach_out,
        grand.total_out_uniform,
        grand.total_out_civilian,
        grand.attach_in,
        grand.total_present,
        '',
      ]);

      // Signatory spacer + row
      aoa.push([]);
      aoa.push([]);
      const sigRow = new Array(26).fill('');
      sigRow[1] = sheet.left_signatory;
      sigRow[21] = sheet.right_signatory;
      aoa.push(sigRow);

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 24 } },
        { s: { r: 2, c: 12 }, e: { r: 2, c: 25 } },
      ];
      ws['!cols'] = PARADE_COLUMN_LABELS.map((c) => ({
        wch: c.key === 'officers_on_leave' ? 24 : c.key === 'corporal' || c.key === 'total_uniform' ? 8 : 6,
      }));
      ws['!pageSetup'] = { paperSize: 9, orientation: 'landscape' };

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Daily Parade State');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Daily_Parade_State_IIAP_${safeDate}.xlsx"`);
      res.send(buf);
      return;
    }

    // PDF (A4 Landscape)
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 20,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    const finished = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    const pageW = doc.page.width - 40;
    const startX = 20;
    const leaveColW = 104;
    const numColW = (pageW - leaveColW) / 25;
    const colWidths = [...new Array(25).fill(numColW), leaveColW];

    let y = 20;

    // Title Row
    const titleH = 20;
    doc.rect(startX, y, pageW - leaveColW, titleH).fillAndStroke('#e2e8f0', '#475569');
    doc.rect(startX + pageW - leaveColW, y, leaveColW, titleH).fillAndStroke('#e2e8f0', '#475569');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
    doc.text('Daily Parade State IIAP', startX, y + 5, { width: pageW - leaveColW, align: 'center' });
    doc.text(sheet.state_date, startX + pageW - leaveColW, y + 5, { width: leaveColW, align: 'center' });
    y += titleH;

    // Vertical Column Headers
    const headerH = 88;
    let cx = startX;
    for (let i = 0; i < PARADE_COLUMN_LABELS.length; i++) {
      const w = colWidths[i];
      doc.rect(cx, y, w, headerH).fillAndStroke('#f1f5f9', '#475569');
      const label = PARADE_COLUMN_LABELS[i].label;
      if (i === 25) {
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5);
        doc.text(label, cx + 4, y + headerH / 2 - 5, { width: w - 8, align: 'center' });
      } else {
        doc.save();
        doc.translate(cx + w / 2 + 3, y + headerH - 4);
        doc.rotate(-90);
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.5);
        doc.text(label, 0, -4, { width: headerH - 8, align: 'left', lineBreak: false });
        doc.restore();
      }
      cx += w;
    }
    y += headerH;

    // Authorized Row + Detail of Uniform Staff banner
    const authH = 16;
    const authValues: (string | number)[] = [
      sheet.authorized.director,
      sheet.authorized.addl_director,
      sheet.authorized.deputy_director,
      sheet.authorized.assistant_director,
      sheet.authorized.inspector,
      sheet.authorized.sub_inspector,
      sheet.authorized.assistant_sub_inspector,
      sheet.authorized.sergeant,
      sheet.authorized.corporal,
      sheet.authorized.asi_sgt_c_drv,
      authUniTotal,
      sheet.authorized.total_civilian,
    ];
    cx = startX;
    for (let i = 0; i < 12; i++) {
      const w = colWidths[i];
      doc.rect(cx, y, w, authH).fillAndStroke('#e2e8f0', '#475569');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.5);
      doc.text(String(authValues[i]), cx + 1, y + 4.5, { width: w - 2, align: 'center' });
      cx += w;
    }
    const spanW = pageW - 12 * numColW;
    doc.rect(cx, y, spanW, authH).fillAndStroke('#e2e8f0', '#475569');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5);
    doc.text('Detail of Uniform Staff', cx, y + 4.5, { width: spanW, align: 'center' });
    y += authH;

    // Helper to draw a data row
    const drawRow = (vals: string[], isTotal = false, rowIndex = 0) => {
      const hasMultiLineLeave = vals[25].includes('\n');
      const rowH = isTotal ? 15 : hasMultiLineLeave ? 18 : 11.5;

      if (y + rowH > doc.page.height - 50) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 20 });
        y = 20;
      }

      let rx = startX;
      for (let i = 0; i < 26; i++) {
        const w = colWidths[i];
        const fill = isTotal ? '#e2e8f0' : rowIndex % 2 === 1 ? '#f8fafc' : '#ffffff';
        doc.rect(rx, y, w, rowH).fillAndStroke(fill, '#64748b');
        const txt = vals[i];
        if (txt) {
          const isBold = isTotal || i === 10 || i === 21 || i === 24;
          doc.fillColor('#0f172a').font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(i === 25 ? 5.5 : 6.2);
          doc.text(txt, rx + (i === 25 ? 2 : 0.5), y + (i === 25 ? 2 : isTotal ? 4 : 2.8), {
            width: w - (i === 25 ? 4 : 1),
            align: i === 25 ? 'left' : 'center',
            height: rowH - 2,
          });
        }
        rx += w;
      }
      y += rowH;
    };

    sheet.rows.forEach((r, idx) => {
      const comp = computeParadeRowTotals(r);
      const rowVals = [
        r.director ? String(r.director) : '',
        r.addl_director ? String(r.addl_director) : '',
        r.deputy_director ? String(r.deputy_director) : '',
        r.assistant_director ? String(r.assistant_director) : '',
        r.inspector ? String(r.inspector) : '',
        r.sub_inspector ? String(r.sub_inspector) : '',
        r.assistant_sub_inspector ? String(r.assistant_sub_inspector) : '',
        r.sergeant ? String(r.sergeant) : '',
        r.corporal ? String(r.corporal) : '',
        r.asi_sgt_c_drv ? String(r.asi_sgt_c_drv) : '',
        String(comp.totalUniform),
        r.total_civilian ? String(r.total_civilian) : '',
        r.el ? String(r.el) : '',
        r.cl ? String(r.cl) : '',
        r.course ? String(r.course) : '',
        r.emergency ? String(r.emergency) : '',
        r.absent ? String(r.absent) : '',
        r.m_leave ? String(r.m_leave) : '',
        r.deserter ? String(r.deserter) : '',
        r.ri_garrison_arrest ? String(r.ri_garrison_arrest) : '',
        r.attach_out ? String(r.attach_out) : '',
        String(comp.totalOutUniform),
        r.total_out_civilian || r.total_out_civilian === 0 ? (r.total_out_civilian ? String(r.total_out_civilian) : '') : '',
        r.attach_in ? String(r.attach_in) : '',
        String(comp.totalPresent),
        r.officers_on_leave || '',
      ];
      drawRow(rowVals, false, idx);
    });

    // Grand Total Row
    drawRow(
      [
        String(grand.director),
        String(grand.addl_director),
        String(grand.deputy_director),
        String(grand.assistant_director),
        String(grand.inspector),
        String(grand.sub_inspector),
        String(grand.assistant_sub_inspector),
        String(grand.sergeant),
        String(grand.corporal),
        String(grand.asi_sgt_c_drv),
        String(grand.total_uniform),
        String(grand.total_civilian),
        String(grand.el),
        String(grand.cl),
        String(grand.course),
        String(grand.emergency),
        String(grand.absent),
        String(grand.m_leave),
        String(grand.deserter),
        String(grand.ri_garrison_arrest),
        String(grand.attach_out),
        String(grand.total_out_uniform),
        String(grand.total_out_civilian),
        String(grand.attach_in),
        String(grand.total_present),
        '',
      ],
      true
    );

    // Signatories at bottom
    if (y + 38 > doc.page.height - 20) {
      doc.addPage({ size: 'A4', layout: 'landscape', margin: 20 });
      y = 40;
    } else {
      y += 28;
    }
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
    doc.text(sheet.left_signatory, startX + 20, y, { width: 220, align: 'left' });
    doc.text(sheet.right_signatory, startX + pageW - 240, y, { width: 220, align: 'right' });

    doc.end();
    const pdfBuf = await finished;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Daily_Parade_State_IIAP_${safeDate}.pdf"`);
    res.send(pdfBuf);
  } catch (err: any) {
    console.error('Parade state export error:', err);
    res.status(500).json({ error: err?.message || 'Failed to export Parade State sheet.' });
  }
});
