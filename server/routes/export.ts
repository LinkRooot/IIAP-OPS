import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  EMPLOYEE_FIELD_DEFINITIONS,
  formatDateDDMMYYYY,
} from '../../src/types/personnel.ts';
import { decryptSensitiveEmployeeRecord, getAppSettings, getDb } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

export const exportRouter = Router();
exportRouter.use(requireAuth);

export type ExportScope =
  | 'employees'
  | 'dashboard_summary'
  | 'newly_joined'
  | 'posted_in'
  | 'posted_out_orders'
  | 'posted_out_history'
  | 'posting_summary';

interface ExportColumn {
  key: string;
  label: string;
  isDate?: boolean;
  align?: 'left' | 'right' | 'center';
}

function nowFormattedDDMMYYYYHHMM(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

function resolveReportData(body: Record<string, any>): {
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: Record<string, string>[];
} {
  const db = getDb();
  const settings = getAppSettings();
  const scope: ExportScope = body.scope || 'employees';
  const filters = body.filters || {};
  const includeSerial = body.includeSerial !== false;
  const selectedFields: string[] = Array.isArray(body.selectedFields) ? body.selectedFields : [];
  const selectedIds: number[] = Array.isArray(body.selectedIds) ? body.selectedIds.map(Number) : [];

  const fieldMap = new Map(EMPLOYEE_FIELD_DEFINITIONS.map((f) => [f.key as string, f]));

  const buildEmployeeColumns = (): ExportColumn[] => {
    const keys =
      selectedFields.length > 0
        ? selectedFields.filter((k) => fieldMap.has(k))
        : EMPLOYEE_FIELD_DEFINITIONS.filter((f) => f.defaultExport).map((f) => f.key);
    return keys.map((k) => {
      const def = fieldMap.get(k)!;
      return { key: def.key, label: def.shortLabel || def.label, isDate: def.isDate, align: 'left' };
    });
  };

  let title = `${settings.station_name} — Personnel Report`;
  let subtitle = 'Official Station Record';
  let columns: ExportColumn[] = [];
  let rawRows: Record<string, any>[] = [];

  if (scope === 'dashboard_summary') {
    title = `${settings.station_name} — Present / Held on Ground Strength Summary`;
    const where: string[] = [];
    const params: any[] = [];
    if (filters.section_company) {
      where.push('e.section_company = ?');
      params.push(filters.section_company);
    }
    if (filters.rank) {
      where.push('e.rank = ?');
      params.push(filters.rank);
    }
    if (filters.present_only) {
      where.push("e.present_status = 'Present'");
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const matrix = db
      .prepare(
        `SELECT e.section_company, e.rank, COUNT(*) as present_strength
         FROM employees e
         LEFT JOIN ranks r ON LOWER(r.name) = LOWER(e.rank)
         ${whereSql}
         GROUP BY e.section_company, e.rank
         ORDER BY e.section_company ASC, COALESCE(r.sort_order, 999) ASC, e.rank ASC`
      )
      .all(...params) as { section_company: string; rank: string; present_strength: number }[];

    const grandTotal = matrix.reduce((s, r) => s + r.present_strength, 0);
    columns = [
      { key: 'section_company', label: 'Section / Company', align: 'left' },
      { key: 'rank', label: 'Rank', align: 'left' },
      { key: 'present_strength', label: 'Present Strength', align: 'right' },
    ];
    rawRows = [
      ...matrix.map((m) => ({
        section_company: m.section_company,
        rank: m.rank,
        present_strength: String(m.present_strength).padStart(2, '0'),
      })),
      {
        section_company: 'GRAND TOTAL',
        rank: '',
        present_strength: String(grandTotal).padStart(2, '0'),
      },
    ];
    subtitle = filters.section_company
      ? `Filtered Section: ${filters.section_company}`
      : 'All Active Sections & Ranks';
  } else if (scope === 'posted_in') {
    title = `${settings.station_name} — New Posting List (Posted In)`;
    subtitle = 'Incoming Staff Posting Status';
    columns = [
      { key: 'force_no', label: 'Force No.' },
      { key: 'rank', label: 'Rank' },
      { key: 'name', label: 'Name' },
      { key: 'posted_from', label: 'Posted From' },
      { key: 'posting_order_date', label: 'Order Date', isDate: true },
      { key: 'joining_status', label: 'Joining Status' },
      { key: 'joining_date', label: 'Joining Date', isDate: true },
      { key: 'delay_reason', label: 'Delay Reason' },
      { key: 'remarks', label: 'Remarks' },
    ];
    rawRows = db.prepare('SELECT * FROM posted_in ORDER BY id DESC').all() as Record<string, any>[];
  } else if (scope === 'posted_out_orders') {
    title = `${settings.station_name} — New Posting List (Posted Out Orders)`;
    subtitle = 'Outgoing Staff Orders & Relief Status';
    columns = [
      { key: 'force_no', label: 'Force No.' },
      { key: 'rank', label: 'Rank' },
      { key: 'name', label: 'Name' },
      { key: 'section_company', label: 'Section' },
      { key: 'posted_to', label: 'Posted To' },
      { key: 'posting_order_date', label: 'Order Date', isDate: true },
      { key: 'relieving_date', label: 'Relieving Date', isDate: true },
      { key: 'relieved_status', label: 'Status' },
      { key: 'reason_remarks', label: 'Reason / Remarks' },
    ];
    rawRows = db.prepare('SELECT * FROM posted_out_orders ORDER BY id DESC').all() as Record<string, any>[];
  } else if (scope === 'posting_summary') {
    title = `${settings.station_name} — Posting Summary Report`;
    subtitle = 'Consolidated Posted-In & Posted-Out Overview';
    const totalIn = (db.prepare('SELECT COUNT(*) as c FROM posted_in').get() as { c: number }).c;
    const joined = (db.prepare("SELECT COUNT(*) as c FROM posted_in WHERE joining_status = 'Joined'").get() as { c: number }).c;
    const delayed = (db.prepare("SELECT COUNT(*) as c FROM posted_in WHERE joining_status = 'Delayed'").get() as { c: number }).c;
    const totalOut = (db.prepare('SELECT COUNT(*) as c FROM posted_out_orders').get() as { c: number }).c;
    const relieved = (db.prepare("SELECT COUNT(*) as c FROM posted_out_orders WHERE relieved_status = 'Relieved'").get() as { c: number }).c;

    columns = [
      { key: 'metric', label: 'Posting Category / Metric' },
      { key: 'count', label: 'Staff Count', align: 'right' },
    ];
    rawRows = [
      { metric: 'Total Staff Posted In', count: String(totalIn) },
      { metric: 'Total Staff Joined', count: String(joined) },
      { metric: 'Remaining Staff to Join', count: String(totalIn - joined) },
      { metric: 'Delayed in Joining', count: String(delayed) },
      { metric: 'Total Staff Posted Out (Orders)', count: String(totalOut) },
      { metric: 'Staff Relieved for Other Stations', count: String(relieved) },
      { metric: 'Remaining Staff Awaiting Relief', count: String(totalOut - relieved) },
    ];
  } else if (scope === 'posted_out_history') {
    title = `${settings.station_name} — Posted Out Historical Archive`;
    subtitle = 'Transferred & Relieved Personnel';
    columns = [
      ...buildEmployeeColumns(),
      { key: 'destination_station', label: 'Destination Station' },
      { key: 'posting_order_date', label: 'Order Date', isDate: true },
      { key: 'relieving_date', label: 'Relieving Date', isDate: true },
      { key: 'posting_remarks', label: 'Transfer Remarks' },
    ];
    let rows = db.prepare('SELECT * FROM posted_out_history ORDER BY id DESC').all() as Record<string, any>[];
    rows = rows.map((r) => decryptSensitiveEmployeeRecord(r));
    if (filters.search) {
      const q = String(filters.search).toLowerCase();
      rows = rows.filter(
        (r) =>
          String(r.force_no).toLowerCase().includes(q) ||
          String(r.name).toLowerCase().includes(q) ||
          String(r.destination_station).toLowerCase().includes(q)
      );
    }
    rawRows = rows;
  } else if (scope === 'newly_joined') {
    title = `${settings.station_name} — Newly Joined Staff Roster`;
    subtitle = 'Pending Transfer & Draft Personnel';
    columns = buildEmployeeColumns();
    const rows = db
      .prepare('SELECT * FROM newly_joined_staff WHERE transferred_to_main = 0 ORDER BY id DESC')
      .all() as Record<string, any>[];
    rawRows = rows.map((r) => decryptSensitiveEmployeeRecord(r));
  } else {
    // 'employees'
    title = `${settings.station_name} — Active Employee Roster`;
    columns = buildEmployeeColumns();
    let rows = db
      .prepare(
        `SELECT e.* FROM employees e
         LEFT JOIN ranks r ON LOWER(r.name) = LOWER(e.rank)
         ORDER BY COALESCE(r.sort_order, 999) ASC, e.force_no ASC`
      )
      .all() as Record<string, any>[];
    rows = rows.map((r) => decryptSensitiveEmployeeRecord(r));

    const filterLabels: string[] = [];
    if (selectedIds.length > 0) {
      const idSet = new Set(selectedIds);
      rows = rows.filter((r) => idSet.has(Number(r.id)));
      filterLabels.push(`${rows.length} Selected Personnel`);
    } else {
      if (filters.present_only) {
        rows = rows.filter((r) => r.present_status === 'Present');
        filterLabels.push('Present Staff Only');
      }
      if (filters.section_company) {
        rows = rows.filter((r) => r.section_company === filters.section_company);
        filterLabels.push(`Section: ${filters.section_company}`);
      }
      if (filters.rank) {
        rows = rows.filter((r) => r.rank === filters.rank);
        filterLabels.push(`Rank: ${filters.rank}`);
      }
      if (filters.province) {
        rows = rows.filter((r) => r.province === filters.province);
        filterLabels.push(`Province: ${filters.province}`);
      }
      if (filters.search) {
        const q = String(filters.search).toLowerCase();
        rows = rows.filter(
          (r) => String(r.force_no).toLowerCase().includes(q) || String(r.name).toLowerCase().includes(q)
        );
        filterLabels.push(`Search: "${filters.search}"`);
      }
    }
    subtitle = filterLabels.length ? filterLabels.join(' · ') : `All Active Held Strength (${rows.length} Personnel)`;
    rawRows = rows;
  }

  const finalColumns: ExportColumn[] = includeSerial
    ? [{ key: '__serial__', label: 'S.No.', align: 'center' }, ...columns]
    : columns;

  const formattedRows: Record<string, string>[] = rawRows.map((row, idx) => {
    const out: Record<string, string> = {};
    for (const col of finalColumns) {
      if (col.key === '__serial__') {
        out[col.key] = row.section_company === 'GRAND TOTAL' ? '' : String(idx + 1);
      } else if (col.isDate) {
        const v = row[col.key];
        out[col.key] = v ? formatDateDDMMYYYY(String(v)) : '';
      } else {
        out[col.key] = row[col.key] !== null && row[col.key] !== undefined ? String(row[col.key]) : '';
      }
    }
    return out;
  });

  return { title, subtitle, columns: finalColumns, rows: formattedRows };
}

exportRouter.post('/preview-data', (req: AuthenticatedRequest, res: Response) => {
  const report = resolveReportData(req.body || {});
  res.json({
    ...report,
    generatedAt: nowFormattedDDMMYYYYHHMM(),
  });
});

exportRouter.post('/generate', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const format: 'xlsx' | 'pdf' | 'docx' = body.format || 'pdf';
    const orientation: 'portrait' | 'landscape' = body.orientation === 'landscape' ? 'landscape' : 'portrait';
    const report = resolveReportData(body);
    const generatedAt = nowFormattedDDMMYYYYHHMM();
    const safeFilename = (body.filename || report.title)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);

    if (format === 'xlsx') {
      const aoa: any[][] = [
        [report.title],
        [`${report.subtitle} | Generated: ${generatedAt} | Paper: A4 (${orientation.toUpperCase()})`],
        [],
        report.columns.map((c) => c.label),
        ...report.rows.map((r) => report.columns.map((c) => r[c.key] || '')),
      ];
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = report.columns.map((c, idx) => {
        const maxData = report.rows.reduce((m, r) => Math.max(m, (r[c.key] || '').length), c.label.length);
        return { wch: idx === 0 && c.key === '__serial__' ? 7 : Math.min(Math.max(maxData + 3, 12), 40) };
      });
      ws['!pageSetup'] = {
        paperSize: 9, // A4
        orientation,
        fitToWidth: 1,
        fitToHeight: 0,
      };
      XLSX.utils.book_append_sheet(wb, ws, 'Report');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.xlsx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(buf);
      return;
    }

    if (format === 'docx') {
      const isLandscape = orientation === 'landscape';
      const borderStyle = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
      const cellBorders = { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle };

      const headerRow = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: report.columns.map(
          (col) =>
            new TableCell({
              borders: cellBorders,
              shading: { fill: '1E3A8A' },
              margins: { top: 80, bottom: 80, left: 90, right: 90 },
              children: [
                new Paragraph({
                  alignment: col.align === 'right' ? AlignmentType.RIGHT : col.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
                  children: [
                    new TextRun({
                      text: col.label,
                      bold: true,
                      size: 18,
                      color: 'FFFFFF',
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            })
        ),
      });

      const dataRows = report.rows.map(
        (row, rIdx) =>
          new TableRow({
            cantSplit: true,
            children: report.columns.map(
              (col) =>
                new TableCell({
                  borders: cellBorders,
                  shading: {
                    fill:
                      row.section_company === 'GRAND TOTAL'
                        ? 'E2E8F0'
                        : rIdx % 2 === 1
                        ? 'F8FAFC'
                        : 'FFFFFF',
                  },
                  margins: { top: 70, bottom: 70, left: 90, right: 90 },
                  children: [
                    new Paragraph({
                      alignment:
                        col.align === 'right'
                          ? AlignmentType.RIGHT
                          : col.align === 'center'
                          ? AlignmentType.CENTER
                          : AlignmentType.LEFT,
                      children: [
                        new TextRun({
                          text: row[col.key] || '',
                          bold: row.section_company === 'GRAND TOTAL',
                          size: 17,
                          color: '0F172A',
                          font: 'Calibri',
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
      );

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: {
                  width: 11906, // A4 width in twips
                  height: 16838, // A4 height in twips
                  orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
                },
                margin: { top: 720, right: 720, bottom: 720, left: 720 },
              },
            },
            headers: {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: `${report.title}  |  Generated: ${generatedAt}`,
                        size: 16,
                        color: '64748B',
                      }),
                    ],
                  }),
                ],
              }),
            },
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({ text: 'A4 Official Record  ·  Page ', size: 16, color: '64748B' }),
                      new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                      new TextRun({ text: ' of ', size: 16, color: '64748B' }),
                      new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B' }),
                    ],
                  }),
                ],
              }),
            },
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: report.title,
                    bold: true,
                    size: 28,
                    color: '0F172A',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 200 },
                children: [
                  new TextRun({
                    text: `${report.subtitle}  ·  Generated: ${generatedAt}  ·  Total Rows: ${report.rows.length}`,
                    size: 18,
                    color: '475569',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: [headerRow, ...dataRows],
              }),
            ],
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.docx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.send(buffer);
      return;
    }

    // PDF export via PDFKit (A4, repeating headers, auto row height, page numbers)
    const doc = new PDFDocument({
      size: 'A4',
      layout: orientation,
      margin: 34,
      bufferPages: true,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => {
      const pdfBuf = Buffer.concat(chunks);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);
      res.setHeader('Content-Type', 'application/pdf');
      res.send(pdfBuf);
    });

    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const leftM = 34;
    const rightM = 34;
    const usableW = pageW - leftM - rightM;
    const bottomLimit = pageH - 46;

    // Proportional column widths
    const weights = report.columns.map((c) => {
      if (c.key === '__serial__') return 0.55;
      if (c.key === 'force_no' || c.key === 'present_strength' || c.key === 'count') return 1.0;
      if (c.key === 'address' || c.key === 'remarks' || c.key === 'posting_remarks' || c.key === 'reason_remarks')
        return 2.0;
      if (c.key === 'name' || c.key === 'cnic' || c.key === 'section_company') return 1.45;
      return 1.15;
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    const colWidths = weights.map((w) => (w / totalWeight) * usableW);

    const fontSize = report.columns.length > 9 ? 7.2 : report.columns.length > 6 ? 8 : 8.5;

    const drawDocumentHeader = () => {
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13).text(report.title, leftM, 30, { width: usableW });
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`${report.subtitle}  |  Generated: ${generatedAt}  |  Total Records: ${report.rows.length}`, leftM, 48, {
          width: usableW,
        });
      return 68;
    };

    const drawTableHeader = (yPos: number) => {
      const headerH = 22;
      let x = leftM;
      doc.save();
      doc.rect(leftM, yPos, usableW, headerH).fill('#1E3A8A');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(fontSize);
      report.columns.forEach((col, i) => {
        const w = colWidths[i];
        doc.text(col.label, x + 4, yPos + 6, {
          width: w - 8,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
        x += w;
      });
      doc.restore();
      return yPos + headerH;
    };

    let y = drawDocumentHeader();
    y = drawTableHeader(y);

    report.rows.forEach((row, rIdx) => {
      const isGrandTotal = row.section_company === 'GRAND TOTAL';
      doc.font(isGrandTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize);

      let maxCellH = 18;
      report.columns.forEach((col, i) => {
        const text = row[col.key] || '';
        const h = doc.heightOfString(text, { width: Math.max(colWidths[i] - 8, 12) });
        if (h + 8 > maxCellH) maxCellH = h + 8;
      });

      if (y + maxCellH > bottomLimit) {
        doc.addPage();
        y = 34;
        y = drawTableHeader(y);
      }

      const bgColor = isGrandTotal ? '#E2E8F0' : rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      doc.rect(leftM, y, usableW, maxCellH).fill(bgColor);

      let x = leftM;
      report.columns.forEach((col, i) => {
        const w = colWidths[i];
        doc.rect(x, y, w, maxCellH).strokeColor('#CBD5E1').lineWidth(0.5).stroke();
        doc
          .fillColor('#0F172A')
          .font(isGrandTotal ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(fontSize)
          .text(row[col.key] || '', x + 4, y + 4, {
            width: Math.max(w - 8, 10),
            align: col.align || 'left',
          });
        x += w;
      });

      y += maxCellH;
    });

    // Stamp page numbers on every page
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8)
        .text(
          `${report.title}  ·  A4 ${orientation.toUpperCase()}  ·  Page ${i + 1} of ${range.count}`,
          leftM,
          doc.page.height - 28,
          { width: usableW, align: 'right' }
        );
    }

    doc.end();
  } catch (err) {
    console.error('Export generation error:', err);
    res.status(500).json({ error: 'Failed to generate export document.' });
  }
});
