import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDefaultCatalogProducts } from './catalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function ensureTables(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      size TEXT,
      price REAL NOT NULL,
      stock_quantity REAL DEFAULT 0,
      description TEXT,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    db.run(`ALTER TABLE products ADD COLUMN description TEXT`);
  } catch (error) {
    // A coluna ja existe.
  }

  try {
    db.run(`ALTER TABLE products ADD COLUMN code TEXT`);
  } catch (error) {
    // A coluna ja existe.
  }

  try {
    db.run(`ALTER TABLE products ADD COLUMN stock_quantity REAL DEFAULT 0`);
  } catch (error) {
    // A coluna ja existe.
  }
}

function upsertProduct(db, product) {
  const existing = db.exec(
    `
      SELECT id
      FROM products
      WHERE name = ?
        AND type = ?
        AND COALESCE(size, '') = COALESCE(?, '')
      LIMIT 1
    `,
    [product.name, product.type, product.size ?? null]
  );

  const existingId = existing[0]?.values?.[0]?.[0];

  if (existingId) {
    // Mantem customizações feitas manualmente no app.
    return 'skipped';
  }

  db.run(
    `
      INSERT INTO products (name, type, size, price, description, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `,
    [product.name, product.type, product.size ?? null, product.price, product.description ?? null]
  );
  return 'inserted';
}

async function seedDatabase() {
  const dbPath = path.join(__dirname, '../../pizzaria.db');
  const SQL = await initSqlJs();

  let db;

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  ensureTables(db);

  let inserted = 0;
  let skipped = 0;
  const allProducts = getDefaultCatalogProducts();

  for (const product of allProducts) {
    const result = upsertProduct(db, product);
    if (result === 'inserted') {
      inserted += 1;
    } else {
      skipped += 1;
    }
  }

  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
  db.close();

  console.log('Banco de dados sincronizado com sucesso.');
  console.log(`Inseridos: ${inserted}`);
  console.log(`Mantidos sem alteração: ${skipped}`);
  console.log(`Total de itens do catalogo: ${allProducts.length}`);
}

seedDatabase().catch(console.error);
