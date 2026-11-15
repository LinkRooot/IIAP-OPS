import { Router, Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import {
  calculateDurationFromISO,
  EMPLOYEE_FIELD_DEFINITIONS,
  EmployeeBase,
  EmployeeFieldKey,
  formatCNIC,
  formatMobileNumber,
  isValidCNIC,
  isValidPhone,
  normalizeDateToISO,
} from '../../src/types/personnel.ts';
import { encryptSensitiveEmployeeFields, findForceNumberConflict, getDb } from '../db.ts';
import { AuthenticatedRequest, requireAuth } from './auth.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

export const importRouter = Router();
importRouter.use(requireAuth);

const FIELD_ALIASES: Record<EmployeeFieldKey, string[]> = {
  force_no: ['force no', 'force no.', 'force number', 'forceno', 'f/no', 'fno', 'service no', 'badge no'],
  rank: ['rank', 'designation', 'grade'],
  name: ['name', 'full name', 'employee name', 'staff name'],
  section_company: ['section / company', 'section/company', 'section', 'company', 'coy', 'unit', 'wing'],
  domicile: ['domicile', 'district'],
  province: ['province', 'state', 'region'],
  religion: ['religion'],
  sect: ['sect'],
  education: ['education', 'qualification', 'degree'],
  present_status: ['present', 'present status', 'status', 'attendance'],
  address: ['address', 'home address', 'permanent address', 'residential address'],
  in_out_living: ['in / out living', 'in/out living', 'living', 'accommodation', 'living status'],
  dob: ['date of birth (d.o.b.)', 'date of birth', 'd.o.b.', 'dob', 'birth date'],
  current_age: ['current age', 'age'],
  doj_asf: ['date of joining asf (d.o.j. asf)', 'date of joining asf', 'd.o.j. asf', 'doj asf', 'asf joining date'],
  doj_iiap: ['current date of joining iiap', 'date of joining iiap', 'd.o.j. iiap', 'doj iiap', 'iiap joining date', 'joining date'],
  total_service: ['total service', 'service', 'length of service'],
  mobile_number: ['mobile number', 'mobile', 'phone', 'contact', 'cell', 'cell no'],
  emergency_number: ['emergency number', 'emergency contact', 'emergency phone', 'next of kin phone'],
  cnic: ['cnic', 'nic', 'national id', 'id card'],
  marital_status: ['marital / m.o. status', 'marital status', 'm.o. status', 'marital', 'mo status'],
  remarks: ['remarks', 'notes', 'comments'],
  photo_filename: ['photo', 'photo filename', 'picture'],
};

function autoDetectMapping(headers: string[]): Record<string, EmployeeFieldKey | ''> {
  const mapping: Record<string, EmployeeFieldKey | ''> = {};
  const usedFields = new Set<EmployeeFieldKey>();

  for (const header of headers) {
    const normalized = header.toLowerCase().replace(/[_-]+/g, ' ').trim();
    let matched: EmployeeFieldKey | '' = '';

    for (const def of EMPLOYEE_FIELD_DEFINITIONS) {
      if (usedFields.has(def.key)) continue;
      const aliases = FIELD_ALIASES[def.key] || [];
      if (
        normalized === def.key.toLowerCase() ||
        normalized === def.label.toLowerCase() ||
        normalized === def.shortLabel.toLowerCase() ||
        aliases.includes(normalized)
      ) {
        matched = def.key;
        break;
      }
    }

    if (!matched) {
      for (const def of EMPLOYEE_FIELD_DEFINITIONS) {
        if (usedFields.has(def.key)) continue;
        const aliases = FIELD_ALIASES[def.key] || [];
        if (aliases.some((a) => normalized.includes(a) || a.includes(normalized))) {
          matched = def.key;
          break;
        }
      }
    }

    if (matched) usedFields.add(matched);
    mapping[header] = matched;
  }

  return mapping;
}

importRouter.get('/template', (_req: AuthenticatedRequest, res: Response) => {
  const headers = EMPLOYEE_FIELD_DEFINITIONS.map((d) => d.label);
  const sampleRow = [
    'ASF-1001',
    'Inspector',
    'Muhammad Tariq',
    'Operation',
    'Rawalpindi',
    'Punjab',
    'Islam',
    'Sunni',
    'B.A.',
    'Present',
    'House 14, Street 3, Chaklala, Rawalpindi',
    'Out Living',
    '15-05-1988',
    '',
    '10-03-2012',
    '01-08-2024',
    '',
    '0300-1234567',
    '0321-7654321',
    '37405-1234567-1',
    'Married',
    'Sample template row — replace or remove before importing',
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 18) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Employees Template');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="IIAP_Employee_Import_Template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

importRouter.post('/preview', upload.single('file'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a .xlsx, .xls, or .csv file.' });
      return;
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      res.status(400).json({ error: 'Uploaded workbook contains no worksheets.' });
      return;
    }

    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });

    // Find first non-empty row as header
    let headerIdx = matrix.findIndex((row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== ''));
    if (headerIdx === -1) {
      res.status(400).json({ error: 'No column headings or data rows found in the spreadsheet.' });
      return;
    }

    const rawHeaders = matrix[headerIdx].map((h, i) => String(h ?? '').trim() || `Column_${i + 1}`);
    const dataRows: Record<string, any>[] = [];

    for (let i = headerIdx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;
      const obj: Record<string, any> = {};
      rawHeaders.forEach((h, idx) => {
        obj[h] = row[idx] !== undefined ? row[idx] : '';
      });
      dataRows.push(obj);
    }

    if (dataRows.length === 0) {
      res.status(400).json({ error: 'No employee data rows found below the header row.' });
      return;
    }

    const suggestedMapping = autoDetectMapping(rawHeaders);

    res.json({
      filename: req.file.originalname,
      sheetName: firstSheetName,
      headers: rawHeaders,
      suggestedMapping,
      rows: dataRows,
      totalRows: dataRows.length,
    });
  } catch (err) {
    console.error('Excel preview error:', err);
    res.status(400).json({ error: 'Could not read spreadsheet. Ensure it is a valid .xlsx, .xls, or .csv file.' });
  }
});

interface ValidatedImportRow {
  rowIndex: number;
  data: EmployeeBase;
  errors: string[];
  warnings: string[];
  duplicateInDb: { table: string; name: string } | null;
  duplicateInFile: boolean;
}

function validateAndMapRows(
  rows: Record<string, any>[],
  mapping: Record<string, EmployeeFieldKey | ''>
): ValidatedImportRow[] {
  const seenForceNos = new Set<string>();

  return rows.map((rawRow, idx) => {
    const mapped: Record<string, any> = {};
    for (const [excelCol, appField] of Object.entries(mapping)) {
      if (!appField) continue;
      mapped[appField] = rawRow[excelCol];
    }

    const dob = normalizeDateToISO(mapped.dob);
    const dojAsf = normalizeDateToISO(mapped.doj_asf);
    const dojIiap = normalizeDateToISO(mapped.doj_iiap);

    const rawCnic = String(mapped.cnic ?? '').trim();
    const formattedCnic = rawCnic ? formatCNIC(rawCnic) : '';
    const rawMobile = String(mapped.mobile_number ?? '').trim();
    const formattedMobile = rawMobile ? formatMobileNumber(rawMobile) : '';
    const rawEmerg = String(mapped.emergency_number ?? '').trim();
    const formattedEmerg = rawEmerg ? formatMobileNumber(rawEmerg) : '';

    const data: EmployeeBase = {
      force_no: String(mapped.force_no ?? '').trim(),
      rank: String(mapped.rank ?? '').trim(),
      name: String(mapped.name ?? '').trim(),
      section_company: String(mapped.section_company ?? '').trim() || 'Operation',
      domicile: String(mapped.domicile ?? '').trim(),
      province: String(mapped.province ?? '').trim(),
      religion: String(mapped.religion ?? '').trim(),
      sect: String(mapped.sect ?? '').trim(),
      education: String(mapped.education ?? '').trim(),
      present_status: String(mapped.present_status ?? 'Present').trim() || 'Present',
      address: String(mapped.address ?? '').trim(),
      in_out_living: String(mapped.in_out_living ?? 'In Living').trim(),
      dob,
      current_age: String(mapped.current_age ?? '').trim() || (dob ? calculateDurationFromISO(dob) : ''),
      doj_asf: dojAsf,
      doj_iiap: dojIiap,
      total_service: String(mapped.total_service ?? '').trim() || (dojAsf ? calculateDurationFromISO(dojAsf) : ''),
      mobile_number: formattedMobile,
      emergency_number: formattedEmerg,
      cnic: formattedCnic,
      marital_status: String(mapped.marital_status ?? '').trim(),
      remarks: String(mapped.remarks ?? '').trim(),
    };

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!data.force_no) errors.push('Missing Force No.');
    if (!data.rank) errors.push('Missing Rank');
    if (!data.name) errors.push('Missing Name');
    if (!String(mapped.section_company ?? '').trim()) warnings.push('Section defaulted to Operation');
    if (data.cnic && !isValidCNIC(data.cnic)) errors.push('Invalid CNIC (expected 13 digits)');
    if (data.mobile_number && !isValidPhone(data.mobile_number)) errors.push('Invalid Mobile Number');
    if (data.emergency_number && !isValidPhone(data.emergency_number)) warnings.push('Check Emergency Number format');

    let duplicateInFile = false;
    if (data.force_no) {
      const lower = data.force_no.toLowerCase();
      if (seenForceNos.has(lower)) {
        duplicateInFile = true;
        errors.push(`Duplicate Force No. "${data.force_no}" inside uploaded file`);
      } else {
        seenForceNos.add(lower);
      }
    }

    const duplicateInDb = data.force_no ? findForceNumberConflict(data.force_no) : null;

    return {
      rowIndex: idx + 1,
      data,
      errors,
      warnings,
      duplicateInDb,
      duplicateInFile,
    };
  });
}

importRouter.post('/validate', (req: AuthenticatedRequest, res: Response) => {
  const { rows, mapping } = req.body || {};
  if (!Array.isArray(rows) || !mapping) {
    res.status(400).json({ error: 'Rows and column mapping are required.' });
    return;
  }
  const validated = validateAndMapRows(rows, mapping);
  res.json({
    validated,
    summary: {
      total: validated.length,
      validNew: validated.filter((r) => r.errors.length === 0 && !r.duplicateInDb).length,
      duplicatesInDb: validated.filter((r) => r.errors.length === 0 && Boolean(r.duplicateInDb)).length,
      invalid: validated.filter((r) => r.errors.length > 0).length,
    },
  });
});

importRouter.post('/commit', (req: AuthenticatedRequest, res: Response) => {
  const { rows, mapping, duplicateResolutions, defaultAction } = req.body || {};
  if (!Array.isArray(rows) || !mapping) {
    res.status(400).json({ error: 'Rows and mapping are required.' });
    return;
  }

  const validated = validateAndMapRows(rows, mapping);
  const resolutions: Record<number, 'skip' | 'update'> = duplicateResolutions || {};
  const fallbackAction: 'skip' | 'update' = defaultAction === 'update' ? 'update' : 'skip';

  const db = getDb();
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const failures: { rowIndex: number; force_no: string; reason: string }[] = [];

  const insertStmt = db.prepare(
    `INSERT INTO employees (
      force_no, rank, name, section_company, domicile, province, religion, sect,
      education, present_status, address, in_out_living, dob, current_age,
      doj_asf, doj_iiap, total_service, mobile_number, emergency_number,
      cnic, marital_status, remarks, source_type
    ) VALUES (
      @force_no, @rank, @name, @section_company, @domicile, @province, @religion, @sect,
      @education, @present_status, @address, @in_out_living, @dob, @current_age,
      @doj_asf, @doj_iiap, @total_service, @mobile_number, @emergency_number,
      @cnic, @marital_status, @remarks, 'import'
    )`
  );

  const updateStmt = db.prepare(
    `UPDATE employees SET
      rank = @rank, name = @name, section_company = @section_company, domicile = @domicile,
      province = @province, religion = @religion, sect = @sect, education = @education,
      present_status = @present_status, address = @address, in_out_living = @in_out_living,
      dob = @dob, current_age = @current_age, doj_asf = @doj_asf, doj_iiap = @doj_iiap,
      total_service = @total_service, mobile_number = @mobile_number, emergency_number = @emergency_number,
      cnic = @cnic, marital_status = @marital_status, remarks = @remarks,
      updated_at = datetime('now')
     WHERE force_no = @force_no COLLATE NOCASE`
  );

  const tx = db.transaction(() => {
    for (const item of validated) {
      if (item.errors.length > 0) {
        failed++;
        failures.push({
          rowIndex: item.rowIndex,
          force_no: item.data.force_no || '(blank)',
          reason: item.errors.join('; '),
        });
        continue;
      }

      if (item.duplicateInDb) {
        const action = resolutions[item.rowIndex] || fallbackAction;
        if (action === 'update' && item.duplicateInDb.table === 'Main Employee Database') {
          const enc = encryptSensitiveEmployeeFields(item.data);
          updateStmt.run(enc);
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      const enc = encryptSensitiveEmployeeFields(item.data);
      insertStmt.run(enc);
      inserted++;
    }
  });

  tx();

  res.json({
    inserted,
    updated,
    skipped,
    failed,
    failures,
  });
});
