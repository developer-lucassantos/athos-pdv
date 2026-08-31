import fs from 'fs';
import path from 'path';
import initSqlJs from 'sql.js';

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizePhone(value) {
  const digits = normalizeDigits(value);

  if (digits.startsWith('55') && digits.length > 11) {
    return digits.slice(-11);
  }

  return digits;
}

function sanitizeName(value, phoneDigits) {
  const name = String(value || '').trim();

  if (!name) {
    return '';
  }

  const normalizedNameDigits = normalizeDigits(name);
  if (normalizedNameDigits && normalizedNameDigits === phoneDigits) {
    return '';
  }

  return name;
}

function parseCsvLine(line) {
  const cells = [];
  let current = '';
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        current += '"';
        index += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
      continue;
    }

    if (char === ',' && !insideQuotes) {
      cells.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function parseCsv(content) {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return [];
  }

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const record = {};

    headers.forEach((header, index) => {
      record[header] = cells[index] || '';
    });

    return record;
  });
}

const projectRoot = path.resolve(process.cwd());
const csvFilePath = process.argv[2];
const dbPath = path.join(projectRoot, 'pizzaria.db');

if (!csvFilePath) {
  throw new Error('Informe o caminho do CSV como primeiro argumento.');
}

if (!fs.existsSync(csvFilePath)) {
  throw new Error(`Arquivo CSV não encontrado: ${csvFilePath}`);
}

if (!fs.existsSync(dbPath)) {
  throw new Error(`Banco não encontrado: ${dbPath}`);
}

const SQL = await initSqlJs();
const fileBuffer = fs.readFileSync(dbPath);
const db = new SQL.Database(fileBuffer);

db.run(`
  CREATE TABLE IF NOT EXISTS customer_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT,
    phone TEXT NOT NULL,
    phone_digits TEXT NOT NULL UNIQUE,
    cep TEXT,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

const csvContent = fs.readFileSync(csvFilePath, 'utf8');
const records = parseCsv(csvContent);

const selectStmt = db.prepare(`
  SELECT id, customer_name, phone, cep, address
  FROM customer_profiles
  WHERE phone_digits = ?
  LIMIT 1
`);

const insertStmt = db.prepare(`
  INSERT INTO customer_profiles (customer_name, phone, phone_digits, cep, address)
  VALUES (?, ?, ?, ?, ?)
`);

const updateStmt = db.prepare(`
  UPDATE customer_profiles
  SET customer_name = ?,
      phone = ?,
      cep = ?,
      address = ?,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = ?
`);

let importedCount = 0;
let updatedCount = 0;
let skippedCount = 0;

db.run('BEGIN TRANSACTION');

for (const record of records) {
  const primaryPhone = normalizePhone(record['Número Telefone']);
  const whatsappPhone = normalizePhone(record['Número Whatsapp']);
  const phoneDigits = primaryPhone || whatsappPhone;

  if (phoneDigits.length < 10) {
    skippedCount += 1;
    continue;
  }

  const customerName = sanitizeName(record['Nome do Cliente'], phoneDigits);
  const displayPhone = primaryPhone || whatsappPhone;

  selectStmt.reset();
  selectStmt.bind([phoneDigits]);

  if (selectStmt.step()) {
    const existing = selectStmt.getAsObject();
    updateStmt.run([
      customerName || existing.customer_name || '',
      displayPhone || existing.phone || phoneDigits,
      existing.cep || null,
      existing.address || null,
      existing.id,
    ]);
    updatedCount += 1;
    continue;
  }

  insertStmt.run([
    customerName,
    displayPhone || phoneDigits,
    phoneDigits,
    null,
    null,
  ]);
  importedCount += 1;
}

db.run('COMMIT');

selectStmt.free();
insertStmt.free();
updateStmt.free();

const outputBuffer = Buffer.from(db.export());
fs.writeFileSync(dbPath, outputBuffer);
db.close();

console.log(
  JSON.stringify(
    {
      imported: importedCount,
      updated: updatedCount,
      skipped: skippedCount,
      totalRows: records.length,
      dbPath,
      csvFilePath,
    },
    null,
    2
  )
);
