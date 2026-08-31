import initSqlJs from 'sql.js';
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCatalogPresetProducts } from './catalog.js';
import { DEFAULT_DELIVERY_CONFIG, normalizeDeliveryConfig } from './delivery-config.js';
import { log, logError } from './logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_LICENSE_CONFIG = {
  enabled: true,
  validationUrl: process.env.LICENSE_API_URL || 'https://athos-license-api.athos-pdv-api.workers.dev/license/check',
  productCode: 'athos-pdv',
  licenseKey: '',
  customerEmail: '',
  customerName: '',
  gracePeriodDays: 3,
  lastStatus: 'unconfigured',
  lastCheckedAt: null,
  expiresAt: null,
  blockedReason: '',
  updateTargetVersion: '',
  updateMinimumVersion: '',
  updateDownloadUrl: '',
  updateRequired: false,
  updateAvailable: false,
  updateNotes: '',
  appVersion: '',
};

export const DEFAULT_ADMIN_PANEL_CONFIG = {
  adminApiUrl: process.env.LICENSE_API_URL || 'https://athos-license-api.athos-pdv-api.workers.dev',
  adminToken: '',
  defaultProductCode: 'athos-pdv',
  autoRefreshMinutes: 5,
};

function isValidRemoteUrl(value) {
  try {
    const parsed = new URL(String(value || '').trim());
    const host = parsed.hostname.toLowerCase();
    return !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host);
  } catch {
    return false;
  }
}

function normalizeLicenseConfig(config) {
  let validationUrl = String(config?.validationUrl || DEFAULT_LICENSE_CONFIG.validationUrl).trim();
  
  if (validationUrl === 'https://athos-license-api.athos-pdv-api.workers.dev' || validationUrl === 'https://athos-license-api.athos-pdv-api.workers.dev/') {
    validationUrl = 'https://athos-license-api.athos-pdv-api.workers.dev/license/check';
  }

  const licenseKey = String(config?.licenseKey || '').trim();
  const productCode = String(config?.productCode || DEFAULT_LICENSE_CONFIG.productCode).trim().toLowerCase() || DEFAULT_LICENSE_CONFIG.productCode;
  const hasRequiredFields = Boolean(licenseKey && validationUrl && isValidRemoteUrl(validationUrl));
  const enabled = Boolean(config?.enabled) && hasRequiredFields;
  const customerEmail = String(config?.customerEmail || '').trim();
  const customerName = String(config?.customerName || '').trim();
  const gracePeriodDaysRaw = Number(config?.gracePeriodDays);
  const gracePeriodDays = Number.isFinite(gracePeriodDaysRaw) && gracePeriodDaysRaw >= 0
    ? Math.floor(gracePeriodDaysRaw)
    : DEFAULT_LICENSE_CONFIG.gracePeriodDays;
  const lastStatus = String(config?.lastStatus || DEFAULT_LICENSE_CONFIG.lastStatus).trim() || DEFAULT_LICENSE_CONFIG.lastStatus;
  const lastCheckedAt = config?.lastCheckedAt ? String(config.lastCheckedAt) : null;
  const expiresAt = config?.expiresAt ? String(config.expiresAt) : null;
  const blockedReason = String(config?.blockedReason || '').trim();
  const updateTargetVersion = String(config?.updateTargetVersion || '').trim();
  const updateMinimumVersion = String(config?.updateMinimumVersion || '').trim();
  const updateDownloadUrl = String(config?.updateDownloadUrl || '').trim();
  const updateRequired = Boolean(config?.updateRequired);
  const updateAvailable = Boolean(config?.updateAvailable);
  const updateNotes = String(config?.updateNotes || '').trim();
  const appVersion = String(config?.appVersion || '').trim();

  return {
    ...DEFAULT_LICENSE_CONFIG,
    ...config,
    enabled,
    validationUrl,
    licenseKey,
    productCode,
    customerEmail,
    customerName,
    gracePeriodDays,
    lastStatus,
    lastCheckedAt,
    expiresAt,
    blockedReason: hasRequiredFields ? blockedReason : 'Informe a chave de acesso e a URL de validação.',
    updateTargetVersion,
    updateMinimumVersion,
    updateDownloadUrl,
    updateRequired,
    updateAvailable,
    updateNotes,
    appVersion,
  };
}

function normalizeAdminPanelConfig(config) {
  const adminApiUrl = String(config?.adminApiUrl || DEFAULT_ADMIN_PANEL_CONFIG.adminApiUrl).trim().replace(/\/+$/, '');
  const adminToken = String(config?.adminToken || '').trim();
  const defaultProductCode = String(config?.defaultProductCode || DEFAULT_ADMIN_PANEL_CONFIG.defaultProductCode).trim() || DEFAULT_ADMIN_PANEL_CONFIG.defaultProductCode;
  const autoRefreshMinutesRaw = Number(config?.autoRefreshMinutes);
  const autoRefreshMinutes = Number.isFinite(autoRefreshMinutesRaw) && autoRefreshMinutesRaw > 0
    ? Math.floor(autoRefreshMinutesRaw)
    : DEFAULT_ADMIN_PANEL_CONFIG.autoRefreshMinutes;

  return {
    ...DEFAULT_ADMIN_PANEL_CONFIG,
    ...config,
    adminApiUrl,
    adminToken,
    defaultProductCode,
    autoRefreshMinutes,
  };
}

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeCep(value) {
  return String(value || '').replace(/\D/g, '');
}

const DEFAULT_REPORT_GOALS = {
  dailyTarget: 500,
  monthlyTarget: 15000,
};

function normalizeReportGoals(goals) {
  const dailyTarget = Number(goals?.dailyTarget);
  const monthlyTarget = Number(goals?.monthlyTarget);

  return {
    dailyTarget: Number.isFinite(dailyTarget) && dailyTarget > 0
      ? dailyTarget
      : DEFAULT_REPORT_GOALS.dailyTarget,
    monthlyTarget: Number.isFinite(monthlyTarget) && monthlyTarget > 0
      ? monthlyTarget
      : DEFAULT_REPORT_GOALS.monthlyTarget,
  };
}

const DEFAULT_PRODUCT_CATEGORIES = [
  { value: 'pizza', label: 'Pizza' },
  { value: 'lanche', label: 'Lanche / Hambúrguer' },
  { value: 'espetinho', label: 'Espetinho' },
  { value: 'porcao', label: 'Porção' },
  { value: 'feijoada', label: 'Feijoada' },
  { value: 'bebida', label: 'Bebida' },
  { value: 'adicional', label: 'Adicional / Borda' },
];

const PIZZA_PACKAGING_STOCK_ITEM = {
  code: 'ATHOS-EMBALAGEM-PIZZA',
  name: 'Embalagem para pizza',
  category: 'Embalagens',
  kind: 'insumo',
  unit: 'un',
  quantity: 0,
  min_quantity: 0,
  cost_per_unit: 0,
};

function normalizeCategoryKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function normalizeProductCategories(categories, fallbackToDefaults = true) {
  const map = new Map();
  const input = Array.isArray(categories)
    ? categories
    : (fallbackToDefaults ? DEFAULT_PRODUCT_CATEGORIES : []);

  for (const category of input) {
    const label = String(category?.label || '').trim();
    const value = normalizeCategoryKey(category?.value || label);
    if (!value || !label) {
      continue;
    }
    map.set(value, { value, label });
  }

  return Array.from(map.values());
}

const STOCK_UNITS = new Set(['un', 'kg', 'g', 'l', 'ml']);
const STOCK_ITEM_KINDS = new Set(['insumo', 'mercadoria']);

function normalizeStockUnit(value) {
  const unit = String(value || 'un').trim().toLowerCase();
  return STOCK_UNITS.has(unit) ? unit : 'un';
}

function normalizeStockKind(value) {
  const kind = String(value || 'insumo').trim().toLowerCase();
  return STOCK_ITEM_KINDS.has(kind) ? kind : 'insumo';
}

function normalizePositiveNumber(value, fallback = 0) {
  const normalized = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(normalized) && normalized >= 0 ? normalized : fallback;
}

function convertStockQuantity(quantity, fromUnit, toUnit) {
  const amount = Number(quantity || 0);
  const source = normalizeStockUnit(fromUnit);
  const target = normalizeStockUnit(toUnit);

  if (!Number.isFinite(amount) || amount === 0 || source === target) {
    return amount;
  }

  if (source === 'g' && target === 'kg') return amount / 1000;
  if (source === 'kg' && target === 'g') return amount * 1000;
  if (source === 'ml' && target === 'l') return amount / 1000;
  if (source === 'l' && target === 'ml') return amount * 1000;

  return amount;
}

function getLocalDateOnly(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysToDateString(dateString, days) {
  const [year, month, day] = String(dateString).split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return getLocalDateOnly(date);
}

function getMonthBounds(dateString) {
  const [year, month] = String(dateString).split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  return {
    start: getLocalDateOnly(firstDay),
    end: getLocalDateOnly(lastDay),
  };
}

function resolveSqlJsAsset(fileName) {
  const candidates = [
    app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked', 'build', fileName) : null,
    app.isPackaged ? path.join(process.resourcesPath, 'build', fileName) : null,
    path.join(__dirname, '../../build', fileName),
    path.join(__dirname, '../../node_modules/sql.js/dist', fileName),
    path.join(process.cwd(), 'node_modules/sql.js/dist', fileName),
  ].filter(Boolean);

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (found) {
    return found;
  }

  logError('[DB] Arquivo runtime do sql.js nao encontrado', new Error(candidates.join(' | ')));
  return candidates[0] || fileName;
}

class DB {
  constructor() {
    const basePath = app.isPackaged
      ? app.getPath('userData')
      : path.join(__dirname, '../../');

    this.dbPath = path.join(basePath, 'pizzaria.db');
    this.backupDir = path.join(basePath, 'backups');
    // Banco base embarcado no app. Usado somente em instaladores especiais
    // com forceSeedDbReplace, para não popular máquinas novas por acidente.
    this.seedDbPath = path.join(__dirname, 'pizzaria.db');
    this.db = null;
  }

  static async create() {
    const instance = new DB();
    await instance.init();
    return instance;
  }

  async init() {
    const SQL = await initSqlJs({
      locateFile: resolveSqlJsAsset,
    });
    const clientProfile = this.getClientProfileForCatalog();
    const forceSeedDbReplace = Boolean(clientProfile?.forceSeedDbReplace);
    const forceSeedMarker = path.join(
      path.dirname(this.dbPath),
      `.seed_db_applied_${String(clientProfile?.variantName || 'default').replace(/[^\w.-]/g, '_')}.flag`
    );

    if (
      app.isPackaged &&
      forceSeedDbReplace &&
      fs.existsSync(this.seedDbPath) &&
      !fs.existsSync(forceSeedMarker)
    ) {
      try {
        fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
        fs.copyFileSync(this.seedDbPath, this.dbPath);
        fs.writeFileSync(forceSeedMarker, new Date().toISOString(), 'utf8');
        log(`[DB] Seed forçado aplicado em ${this.dbPath}`);
      } catch (error) {
        logError('[DB] Falha ao aplicar seed forçado', error);
      }
    }

    // Carregar banco existente ou criar novo
    try {
      if (fs.existsSync(this.dbPath)) {
        const fileBuffer = fs.readFileSync(this.dbPath);
        this.db = new SQL.Database(fileBuffer);
      } else {
        this.db = new SQL.Database();
      }
    } catch (err) {
      this.db = new SQL.Database();
    }

    this.initializeTables();
    this.syncDefaultCatalog();
    this.ensureDefaultSettings();
    this.ensureDefaultStockItems();
    this.save();
  }

  initializeTables() {
    // Tabela de produtos
    this.db.run(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        size TEXT,
        price REAL NOT NULL,
        stock_quantity REAL DEFAULT 0,
        stock_unit TEXT DEFAULT 'un',
        min_stock REAL DEFAULT 0,
        cost_price REAL DEFAULT 0,
        stock_enabled INTEGER DEFAULT 0,
        description TEXT,
        active INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Adicionar coluna description se tabela já existir
    try {
      this.db.run(`ALTER TABLE products ADD COLUMN description TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN code TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN stock_quantity REAL DEFAULT 0`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN stock_unit TEXT DEFAULT 'un'`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN min_stock REAL DEFAULT 0`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN cost_price REAL DEFAULT 0`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE products ADD COLUMN stock_enabled INTEGER DEFAULT 0`);
    } catch (e) {
      // Coluna já existe
    }

    // Tabela de pedidos
    this.db.run(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT,
        customer_phone TEXT,
        customer_cep TEXT,
        order_type TEXT NOT NULL,
        status TEXT DEFAULT 'preparing',
        total REAL NOT NULL,
        delivery_fee REAL DEFAULT 0,
        delivery_distance_km REAL,
        payment_method TEXT,
        address TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Tabela de itens do pedido
    this.db.run(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        product_description TEXT,
        secondary_product_id INTEGER,
        secondary_product_name TEXT,
        border_name TEXT,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total REAL NOT NULL,
        observations TEXT,
        FOREIGN KEY (order_id) REFERENCES orders(id)
      )
    `);

    // Tabela de histórico de status do pedido
    this.db.run(`
      CREATE TABLE IF NOT EXISTS order_status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        status TEXT NOT NULL,
        changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders(id)
      )
    `);

    this.db.run(`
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

    this.db.run(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS motoboy_manual_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_date TEXT NOT NULL,
        kind TEXT NOT NULL,
        source TEXT,
        address TEXT,
        delivery_fee REAL DEFAULT 0,
        tip_amount REAL DEFAULT 0,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS stock_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT,
        name TEXT NOT NULL,
        category TEXT,
        kind TEXT DEFAULT 'insumo',
        unit TEXT DEFAULT 'un',
        quantity REAL DEFAULT 0,
        min_quantity REAL DEFAULT 0,
        cost_per_unit REAL DEFAULT 0,
        active INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS product_stock_recipes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        stock_item_id INTEGER NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT DEFAULT 'g',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id),
        FOREIGN KEY (stock_item_id) REFERENCES stock_items(id)
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS stock_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stock_item_id INTEGER,
        product_id INTEGER,
        order_id INTEGER,
        kind TEXT NOT NULL,
        quantity_delta REAL NOT NULL,
        unit TEXT DEFAULT 'un',
        cost_unit REAL DEFAULT 0,
        notes TEXT,
        reversed_at TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    try {
      this.db.run(`ALTER TABLE stock_movements ADD COLUMN reversed_at TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE order_items ADD COLUMN product_description TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE order_items ADD COLUMN border_name TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE order_items ADD COLUMN secondary_product_id INTEGER`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE order_items ADD COLUMN secondary_product_name TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE orders ADD COLUMN change_for REAL`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE orders ADD COLUMN customer_cep TEXT`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE orders ADD COLUMN delivery_fee REAL DEFAULT 0`);
    } catch (e) {
      // Coluna já existe
    }

    try {
      this.db.run(`ALTER TABLE orders ADD COLUMN delivery_distance_km REAL`);
    } catch (e) {
      // Coluna já existe
    }
  }

  syncDefaultCatalog() {
    const clientProfile = this.getClientProfileForCatalog();
    const catalogPreset = String(clientProfile.catalogPreset || 'default').trim().toLowerCase() || 'default';
    const forceCatalogReplace = Boolean(clientProfile.forceCatalogReplace);
    const shouldSeedCatalog = forceCatalogReplace || catalogPreset !== 'default' || Boolean(clientProfile.seedCatalogOnEmpty);
    const resetMarkerKey = `catalog_reset_applied:${catalogPreset}`;
    const resetAlreadyApplied = this.getSetting(resetMarkerKey);

    const hasAnyProductResult = this.db.exec(`
      SELECT COUNT(*) AS total
      FROM products
    `);
    const totalRegisteredProducts = Number(hasAnyProductResult?.[0]?.values?.[0]?.[0] || 0);

    if (forceCatalogReplace && !resetAlreadyApplied) {
      this.db.run(`UPDATE products SET active = 0`);
      this.setSetting(resetMarkerKey, {
        applied: true,
        preset: catalogPreset,
        appliedAt: new Date().toISOString(),
      });
    } else if (totalRegisteredProducts > 0 || !shouldSeedCatalog) {
      return;
    }

    const defaultProducts = getCatalogPresetProducts(catalogPreset);

    for (const product of defaultProducts) {
      const sizeValue = product.size ?? null;

      const existing = this.db.exec(
        `
          SELECT id
          FROM products
          WHERE name = ?
            AND type = ?
            AND COALESCE(size, '') = COALESCE(?, '')
            AND active = 1
          LIMIT 1
        `,
        [product.name, product.type, sizeValue]
      );

      const existingId = existing[0]?.values?.[0]?.[0];

      if (existingId) {
        // Preserva preço/descrição/estado configurados manualmente no painel de produtos.
        continue;
      }

      this.db.run(
        `
          INSERT INTO products (name, type, size, price, description, active)
          VALUES (?, ?, ?, ?, ?, 1)
        `,
        [product.name, product.type, sizeValue, product.price, product.description ?? null]
      );
    }
  }

  getClientProfileForCatalog() {
    const defaultProfile = {
      variantName: 'default',
      catalogPreset: 'default',
      forceCatalogReplace: false,
      forceSeedDbReplace: false,
      seedCatalogOnEmpty: false,
    };

    try {
      const profilePath = app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'build', 'client-profile.json')
        : path.join(__dirname, '../../build/client-profile.json');

      if (!fs.existsSync(profilePath)) {
        return defaultProfile;
      }

      const parsed = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
      return {
        ...defaultProfile,
        ...parsed,
        variantName: String(parsed?.variantName || defaultProfile.variantName),
        catalogPreset: String(parsed?.catalogPreset || defaultProfile.catalogPreset),
        forceCatalogReplace: Boolean(parsed?.forceCatalogReplace),
        forceSeedDbReplace: Boolean(parsed?.forceSeedDbReplace),
        seedCatalogOnEmpty: Boolean(parsed?.seedCatalogOnEmpty),
      };
    } catch {
      return defaultProfile;
    }
  }

  ensureDefaultSettings() {
    const defaults = [
      ['delivery_config', DEFAULT_DELIVERY_CONFIG],
      ['license_config', DEFAULT_LICENSE_CONFIG],
      ['admin_panel_config', DEFAULT_ADMIN_PANEL_CONFIG],
      ['product_categories', []],
    ];

    for (const [key, value] of defaults) {
      const stmt = this.db.prepare(`
        SELECT key
        FROM app_settings
        WHERE key = ?
        LIMIT 1
      `);
      stmt.bind([key]);

      const hasExisting = stmt.step();
      stmt.free();

      if (hasExisting) {
        continue;
      }

      this.setSetting(key, value);
    }
  }

  ensureDefaultStockItems() {
    const existingByCode = this.getStockItemByCode(PIZZA_PACKAGING_STOCK_ITEM.code);
    if (existingByCode?.id) {
      return existingByCode;
    }

    const existingStmt = this.db.prepare(`
      SELECT id
      FROM stock_items
      WHERE active = 1
        AND LOWER(TRIM(name)) IN (
          'embalagem para pizza',
          'embalagem pizza',
          'caixa para pizza',
          'caixa de pizza',
          'caixa pizza'
        )
      LIMIT 1
    `);
    const existingRow = existingStmt.step() ? existingStmt.getAsObject() : null;
    existingStmt.free();

    if (existingRow?.id) {
      this.db.run(
        `
          UPDATE stock_items
          SET code = ?, category = ?, kind = ?, unit = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [
          PIZZA_PACKAGING_STOCK_ITEM.code,
          PIZZA_PACKAGING_STOCK_ITEM.category,
          PIZZA_PACKAGING_STOCK_ITEM.kind,
          PIZZA_PACKAGING_STOCK_ITEM.unit,
          existingRow.id,
        ]
      );
      return this.getStockItemById(existingRow.id);
    }

    this.db.run(
      `
        INSERT INTO stock_items (code, name, category, kind, unit, quantity, min_quantity, cost_per_unit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        PIZZA_PACKAGING_STOCK_ITEM.code,
        PIZZA_PACKAGING_STOCK_ITEM.name,
        PIZZA_PACKAGING_STOCK_ITEM.category,
        PIZZA_PACKAGING_STOCK_ITEM.kind,
        PIZZA_PACKAGING_STOCK_ITEM.unit,
        PIZZA_PACKAGING_STOCK_ITEM.quantity,
        PIZZA_PACKAGING_STOCK_ITEM.min_quantity,
        PIZZA_PACKAGING_STOCK_ITEM.cost_per_unit,
      ]
    );

    return this.getStockItemByCode(PIZZA_PACKAGING_STOCK_ITEM.code);
  }

  save() {
    const data = this.db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(this.dbPath, buffer);
  }

  setSetting(key, value) {
    this.db.run(
      `
        INSERT OR REPLACE INTO app_settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
      `,
      [key, JSON.stringify(value)]
    );
  }

  getSetting(key) {
    const stmt = this.db.prepare(`
      SELECT value
      FROM app_settings
      WHERE key = ?
      LIMIT 1
    `);
    stmt.bind([key]);

    let parsedValue = null;

    if (stmt.step()) {
      const row = stmt.getAsObject();

      try {
        parsedValue = JSON.parse(row.value);
      } catch (error) {
        parsedValue = null;
      }
    }

    stmt.free();
    return parsedValue;
  }

  getDeliveryConfig() {
    try {
      return normalizeDeliveryConfig(this.getSetting('delivery_config'));
    } catch (error) {
      return normalizeDeliveryConfig(DEFAULT_DELIVERY_CONFIG);
    }
  }

  saveDeliveryConfig(config) {
    const normalizedConfig = normalizeDeliveryConfig(config);
    this.setSetting('delivery_config', normalizedConfig);
    this.save();
    return { success: true, config: normalizedConfig };
  }

  getLicenseConfig() {
    try {
      return normalizeLicenseConfig(this.getSetting('license_config'));
    } catch (error) {
      return normalizeLicenseConfig(DEFAULT_LICENSE_CONFIG);
    }
  }

  saveLicenseConfig(config) {
    const normalizedConfig = normalizeLicenseConfig(config);
    this.setSetting('license_config', normalizedConfig);
    this.save();
    return { success: true, config: normalizedConfig };
  }

  getAdminPanelConfig() {
    try {
      return normalizeAdminPanelConfig(this.getSetting('admin_panel_config'));
    } catch (error) {
      return normalizeAdminPanelConfig(DEFAULT_ADMIN_PANEL_CONFIG);
    }
  }

  saveAdminPanelConfig(config) {
    const normalizedConfig = normalizeAdminPanelConfig(config);
    this.setSetting('admin_panel_config', normalizedConfig);
    this.save();
    return { success: true, config: normalizedConfig };
  }

  getProductCategories() {
    const savedSetting = this.getSetting('product_categories');
    const saved = normalizeProductCategories(savedSetting, false);
    const productTypes = this.db.exec(`
      SELECT DISTINCT type
      FROM products
      WHERE active = 1
      ORDER BY type ASC
    `);

    const categories = normalizeProductCategories(saved, false);
    const known = new Set(categories.map((category) => category.value));
    const defaultCategoryLabels = new Map(DEFAULT_PRODUCT_CATEGORIES.map((category) => [category.value, category.label]));

    for (const row of productTypes?.[0]?.values || []) {
      const value = normalizeCategoryKey(row?.[0]);
      if (!value || known.has(value)) {
        continue;
      }
      categories.push({ value, label: defaultCategoryLabels.get(value) || String(row[0]) });
      known.add(value);
    }

    return categories;
  }

  saveProductCategory(category) {
    const label = String(category?.label || '').trim();
    const value = normalizeCategoryKey(category?.value || label);

    if (!label || !value) {
      return { success: false, error: 'Informe o nome da categoria.' };
    }

    const categories = this.getProductCategories();
    if (!categories.some((item) => item.value === value)) {
      categories.push({ value, label });
    }

    this.setSetting('product_categories', categories);
    this.save();
    return { success: true, category: { value, label }, categories };
  }

  deleteProductCategory(value) {
    const normalizedValue = normalizeCategoryKey(value);

    if (!normalizedValue) {
      return { success: false, error: 'Categoria inválida.' };
    }

    const productCountResult = this.db.exec(
      `
        SELECT COUNT(*) AS total
        FROM products
        WHERE active = 1
          AND type = ?
      `,
      [normalizedValue]
    );
    const productCount = Number(productCountResult?.[0]?.values?.[0]?.[0] || 0);

    if (productCount > 0) {
      this.db.run(
        `
          UPDATE products
          SET active = 0
          WHERE active = 1
            AND type = ?
        `,
        [normalizedValue]
      );
    }

    const categories = this
      .getProductCategories()
      .filter((category) => category.value !== normalizedValue);

    this.setSetting('product_categories', categories);
    this.save();
    return { success: true, categories };
  }

  // Produtos
  getAllProducts() {
    const stmt = this.db.prepare(`
      SELECT * FROM products
      WHERE active = 1
      ORDER BY
        CASE type
          WHEN 'pizza' THEN 1
          WHEN 'bebida' THEN 2
          WHEN 'adicional' THEN 3
          ELSE 4
        END,
        name ASC,
        CASE size
          WHEN 'tradicional' THEN 1
          WHEN 'broto' THEN 2
          ELSE 3
        END
    `);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  saveProduct(product) {
    const normalizedName = String(product?.name || '').trim();
    const normalizedCode = String(product?.code || '').trim().slice(0, 64) || null;
    const normalizedType = String(product?.type || '').trim();
    const normalizedSize = product?.size ?? null;
    const normalizedDescription = String(product?.description || '').trim() || null;
    const normalizedPrice = Number(product?.price || 0);
    const hasStockQuantity = product?.stock_quantity !== undefined && product?.stock_quantity !== null && product?.stock_quantity !== '';
    const normalizedStockQuantity = hasStockQuantity ? Number(product.stock_quantity) : null;
    const normalizedStockUnit = normalizeStockUnit(product?.stock_unit);
    const normalizedMinStock = normalizePositiveNumber(product?.min_stock, 0);
    const normalizedCostPrice = normalizePositiveNumber(product?.cost_price, 0);
    const normalizedStockEnabled = product?.stock_enabled ? 1 : 0;

    if (!normalizedName || !normalizedType || !Number.isFinite(normalizedPrice) || normalizedPrice < 0) {
      return { success: false, error: 'Dados inválidos para salvar produto.' };
    }

    if (hasStockQuantity && (!Number.isFinite(normalizedStockQuantity) || normalizedStockQuantity < 0)) {
      return { success: false, error: 'Quantidade inválida para salvar produto.' };
    }

    if (normalizedCode) {
      const duplicatedCodeStmt = this.db.prepare(`
        SELECT id, name
        FROM products
        WHERE active = 1
          AND LOWER(COALESCE(code, '')) = LOWER(?)
          AND (? IS NULL OR id <> ?)
        LIMIT 1
      `);
      duplicatedCodeStmt.bind([
        normalizedCode,
        product?.id ?? null,
        product?.id ?? null,
      ]);
      const duplicatedCode = duplicatedCodeStmt.step() ? duplicatedCodeStmt.getAsObject() : null;
      duplicatedCodeStmt.free();

      if (duplicatedCode?.id) {
        return {
          success: false,
          error: `O código ${normalizedCode} já está cadastrado em "${duplicatedCode.name}".`,
        };
      }
    }

    const duplicatedStmt = this.db.prepare(`
      SELECT id
      FROM products
      WHERE active = 1
        AND name = ?
        AND type = ?
        AND COALESCE(size, '') = COALESCE(?, '')
        AND (? IS NULL OR id <> ?)
      LIMIT 1
    `);
    duplicatedStmt.bind([
      normalizedName,
      normalizedType,
      normalizedSize,
      product?.id ?? null,
      product?.id ?? null,
    ]);
    const duplicated = duplicatedStmt.step() ? duplicatedStmt.getAsObject() : null;
    duplicatedStmt.free();

    if (duplicated?.id) {
      this.db.run(
        `
          UPDATE products
          SET code = ?, price = ?, stock_quantity = COALESCE(?, stock_quantity, 0), stock_unit = ?, min_stock = ?, cost_price = ?, stock_enabled = ?, description = ?, active = 1
          WHERE id = ?
        `,
        [
          normalizedCode,
          normalizedPrice,
          normalizedStockQuantity,
          normalizedStockUnit,
          normalizedMinStock,
          normalizedCostPrice,
          normalizedStockEnabled,
          normalizedDescription,
          duplicated.id,
        ]
      );
      this.save();
      return { success: true, mergedId: Number(duplicated.id) };
    }

    if (product.id) {
      this.db.run(`
        UPDATE products
        SET code = ?, name = ?, type = ?, size = ?, price = ?, stock_quantity = COALESCE(?, stock_quantity, 0), stock_unit = ?, min_stock = ?, cost_price = ?, stock_enabled = ?, description = ?
        WHERE id = ?
      `, [
        normalizedCode,
        normalizedName,
        normalizedType,
        normalizedSize,
        normalizedPrice,
        normalizedStockQuantity,
        normalizedStockUnit,
        normalizedMinStock,
        normalizedCostPrice,
        normalizedStockEnabled,
        normalizedDescription,
        product.id,
      ]);
    } else {
      this.db.run(`
        INSERT INTO products (code, name, type, size, price, stock_quantity, stock_unit, min_stock, cost_price, stock_enabled, description)
        VALUES (?, ?, ?, ?, ?, COALESCE(?, 0), ?, ?, ?, ?, ?)
      `, [
        normalizedCode,
        normalizedName,
        normalizedType,
        normalizedSize,
        normalizedPrice,
        normalizedStockQuantity,
        normalizedStockUnit,
        normalizedMinStock,
        normalizedCostPrice,
        normalizedStockEnabled,
        normalizedDescription,
      ]);
    }
    this.save();
    return { success: true };
  }

  getProductByCode(code) {
    const normalizedCode = String(code || '').trim();
    if (!normalizedCode) {
      return null;
    }

    const stmt = this.db.prepare(`
      SELECT *
      FROM products
      WHERE active = 1
        AND LOWER(COALESCE(code, '')) = LOWER(?)
      LIMIT 1
    `);
    stmt.bind([normalizedCode]);
    const product = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return product;
  }

  getProductById(productId) {
    const normalizedProductId = Number(productId || 0);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      return null;
    }

    const stmt = this.db.prepare(`
      SELECT *
      FROM products
      WHERE active = 1
        AND id = ?
      LIMIT 1
    `);
    stmt.bind([normalizedProductId]);
    const product = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return product;
  }

  addProductStock(productId, quantityDelta, notes = 'Entrada de estoque') {
    const product = this.getProductById(productId);
    const delta = Number(quantityDelta || 0);

    if (!product?.id) {
      return { success: false, error: 'Produto não encontrado para atualizar estoque.' };
    }

    if (!Number.isFinite(delta) || delta <= 0) {
      return { success: false, error: 'Quantidade inválida para entrada de estoque.' };
    }

    const currentQuantity = Number(product.stock_quantity || 0);
    const nextQuantity = currentQuantity + delta;
    const unit = normalizeStockUnit(product.stock_unit);
    const cost = Number(product.cost_price || 0);

    this.db.run(
      `
        UPDATE products
        SET stock_quantity = ?, stock_enabled = 1
        WHERE id = ?
      `,
      [nextQuantity, product.id]
    );
    this.db.run(
      `
        INSERT INTO stock_movements (product_id, kind, quantity_delta, unit, cost_unit, notes)
        VALUES (?, 'entry', ?, ?, ?, ?)
      `,
      [product.id, delta, unit, cost, notes]
    );
    this.save();

    return {
      success: true,
      product: {
        ...product,
        stock_quantity: nextQuantity,
        stock_enabled: 1,
      },
    };
  }

  getLowStockAlerts(limit = 20) {
    const productsStmt = this.db.prepare(`
      SELECT
        'product' as source,
        id,
        name,
        stock_unit as unit,
        stock_quantity as quantity,
        min_stock as min_quantity,
        cost_price as cost_per_unit
      FROM products
      WHERE active = 1
        AND stock_enabled = 1
        AND COALESCE(min_stock, 0) > 0
        AND COALESCE(stock_quantity, 0) <= COALESCE(min_stock, 0)
      ORDER BY stock_quantity ASC, name ASC
      LIMIT ?
    `);
    productsStmt.bind([limit]);
    const alerts = [];
    while (productsStmt.step()) {
      alerts.push(productsStmt.getAsObject());
    }
    productsStmt.free();

    const remaining = Math.max(0, Number(limit || 20) - alerts.length);
    if (remaining > 0) {
      const itemsStmt = this.db.prepare(`
        SELECT
          'stock_item' as source,
          id,
          name,
          unit,
          quantity,
          min_quantity,
          cost_per_unit
        FROM stock_items
        WHERE active = 1
          AND COALESCE(min_quantity, 0) > 0
          AND COALESCE(quantity, 0) <= COALESCE(min_quantity, 0)
        ORDER BY quantity ASC, name ASC
        LIMIT ?
      `);
      itemsStmt.bind([remaining]);
      while (itemsStmt.step()) {
        alerts.push(itemsStmt.getAsObject());
      }
      itemsStmt.free();
    }

    return alerts.map((item) => ({
      ...item,
      quantity: Number(item.quantity || 0),
      min_quantity: Number(item.min_quantity || 0),
      cost_per_unit: Number(item.cost_per_unit || 0),
    }));
  }

  getInventoryOverview() {
    const productsStmt = this.db.prepare(`
      SELECT
        id,
        code,
        name,
        type,
        stock_quantity,
        stock_unit,
        min_stock,
        cost_price,
        stock_enabled,
        price
      FROM products
      WHERE active = 1
      ORDER BY name ASC
    `);
    const products = [];
    while (productsStmt.step()) {
      const row = productsStmt.getAsObject();
      const quantity = Number(row.stock_quantity || 0);
      const cost = Number(row.cost_price || 0);
      products.push({
        ...row,
        stock_quantity: quantity,
        min_stock: Number(row.min_stock || 0),
        cost_price: cost,
        stock_enabled: Number(row.stock_enabled || 0) === 1,
        stock_value: quantity * cost,
      });
    }
    productsStmt.free();

    const itemsStmt = this.db.prepare(`
      SELECT
        id,
        code,
        name,
        category,
        kind,
        unit,
        quantity,
        min_quantity,
        cost_per_unit
      FROM stock_items
      WHERE active = 1
      ORDER BY kind ASC, name ASC
    `);
    const stockItems = [];
    while (itemsStmt.step()) {
      const row = itemsStmt.getAsObject();
      const quantity = Number(row.quantity || 0);
      const cost = Number(row.cost_per_unit || 0);
      stockItems.push({
        ...row,
        quantity,
        min_quantity: Number(row.min_quantity || 0),
        cost_per_unit: cost,
        stock_value: quantity * cost,
      });
    }
    itemsStmt.free();

    const productValue = products
      .filter((product) => product.stock_enabled)
      .reduce((sum, product) => sum + product.stock_value, 0);
    const itemsValue = stockItems.reduce((sum, item) => sum + item.stock_value, 0);

    return {
      products,
      stockItems,
      lowStock: this.getLowStockAlerts(30),
      totals: {
        stockValue: productValue + itemsValue,
        productValue,
        inputsValue: itemsValue,
        controlledProducts: products.filter((product) => product.stock_enabled).length,
        stockItems: stockItems.length,
      },
    };
  }

  saveStockItem(item) {
    const id = Number(item?.id || 0);
    const name = String(item?.name || '').trim();
    const code = String(item?.code || '').trim().slice(0, 64) || null;
    const category = String(item?.category || '').trim() || null;
    const kind = normalizeStockKind(item?.kind);
    const unit = normalizeStockUnit(item?.unit);
    const quantity = normalizePositiveNumber(item?.quantity, 0);
    const minQuantity = normalizePositiveNumber(item?.min_quantity, 0);
    const costPerUnit = normalizePositiveNumber(item?.cost_per_unit, 0);

    if (!name) {
      return { success: false, error: 'Informe o nome do item de estoque.' };
    }

    if (code) {
      const duplicatedStmt = this.db.prepare(`
        SELECT id, name
        FROM stock_items
        WHERE active = 1
          AND LOWER(COALESCE(code, '')) = LOWER(?)
          AND (? <= 0 OR id <> ?)
        LIMIT 1
      `);
      duplicatedStmt.bind([code, id, id]);
      const duplicated = duplicatedStmt.step() ? duplicatedStmt.getAsObject() : null;
      duplicatedStmt.free();

      if (duplicated?.id) {
        return {
          success: false,
          error: `O código ${code} já está cadastrado em "${duplicated.name}".`,
        };
      }
    }

    let savedId = id;

    if (id > 0) {
      this.db.run(
        `
          UPDATE stock_items
          SET code = ?, name = ?, category = ?, kind = ?, unit = ?, quantity = ?, min_quantity = ?, cost_per_unit = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [code, name, category, kind, unit, quantity, minQuantity, costPerUnit, id]
      );
    } else {
      this.db.run(
        `
          INSERT INTO stock_items (code, name, category, kind, unit, quantity, min_quantity, cost_per_unit)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [code, name, category, kind, unit, quantity, minQuantity, costPerUnit]
      );

      const idStmt = this.db.prepare('SELECT last_insert_rowid() AS id');
      savedId = idStmt.step() ? Number(idStmt.getAsObject().id || 0) : 0;
      idStmt.free();
    }

    this.save();
    return {
      success: true,
      id: savedId,
      item: this.getStockItemById(savedId),
    };
  }

  getStockItemByCode(code) {
    const normalizedCode = String(code || '').trim();
    if (!normalizedCode) {
      return null;
    }

    const stmt = this.db.prepare(`
      SELECT *
      FROM stock_items
      WHERE active = 1
        AND LOWER(COALESCE(code, '')) = LOWER(?)
      LIMIT 1
    `);
    stmt.bind([normalizedCode]);
    const item = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return item;
  }

  getStockItemById(id) {
    const normalizedId = Number(id || 0);
    if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
      return null;
    }

    const stmt = this.db.prepare(`
      SELECT *
      FROM stock_items
      WHERE active = 1
        AND id = ?
      LIMIT 1
    `);
    stmt.bind([normalizedId]);
    const item = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return item;
  }

  addStockItemQuantity(id, quantityDelta, notes = 'Entrada de estoque') {
    const item = this.getStockItemById(id);
    const delta = Number(quantityDelta || 0);

    if (!item?.id) {
      return { success: false, error: 'Item de estoque não encontrado.' };
    }

    if (!Number.isFinite(delta) || delta <= 0) {
      return { success: false, error: 'Quantidade inválida para entrada de estoque.' };
    }

    const unit = normalizeStockUnit(item.unit);
    const nextQuantity = Number(item.quantity || 0) + delta;

    this.db.run(
      `UPDATE stock_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextQuantity, item.id]
    );
    this.db.run(
      `
        INSERT INTO stock_movements (stock_item_id, kind, quantity_delta, unit, cost_unit, notes)
        VALUES (?, 'entry', ?, ?, ?, ?)
      `,
      [item.id, delta, unit, Number(item.cost_per_unit || 0), notes]
    );
    this.save();

    return {
      success: true,
      item: {
        ...item,
        quantity: nextQuantity,
      },
    };
  }

  deleteStockItem(id) {
    const normalizedId = Number(id || 0);
    if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
      return { success: false, error: 'Item de estoque inválido.' };
    }

    this.db.run(`UPDATE stock_items SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [normalizedId]);
    this.save();
    return { success: true };
  }

  getProductStockRecipe(productId) {
    const normalizedProductId = Number(productId || 0);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      return [];
    }

    const stmt = this.db.prepare(`
      SELECT
        r.id,
        r.product_id,
        r.stock_item_id,
        r.quantity,
        r.unit,
        s.name as stock_item_name,
        s.unit as stock_item_unit
      FROM product_stock_recipes r
      JOIN stock_items s ON s.id = r.stock_item_id
      WHERE r.product_id = ?
        AND s.active = 1
      ORDER BY s.name ASC
    `);
    stmt.bind([normalizedProductId]);
    const rows = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      rows.push({
        ...row,
        quantity: Number(row.quantity || 0),
      });
    }
    stmt.free();
    return rows;
  }

  saveProductStockRecipe(productId, recipeItems) {
    const normalizedProductId = Number(productId || 0);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0) {
      return { success: false, error: 'Produto inválido para ficha técnica.' };
    }

    const rows = Array.isArray(recipeItems) ? recipeItems : [];
    const normalizedRows = rows
      .map((item) => ({
        stock_item_id: Number(item?.stock_item_id || 0),
        quantity: Number(String(item?.quantity ?? '').replace(',', '.')),
        unit: normalizeStockUnit(item?.unit || 'g'),
      }))
      .filter((item) => item.stock_item_id > 0 && Number.isFinite(item.quantity) && item.quantity > 0);

    try {
      this.db.run('BEGIN TRANSACTION');
      this.db.run(`DELETE FROM product_stock_recipes WHERE product_id = ?`, [normalizedProductId]);

      const insert = this.db.prepare(`
        INSERT INTO product_stock_recipes (product_id, stock_item_id, quantity, unit)
        VALUES (?, ?, ?, ?)
      `);
      for (const row of normalizedRows) {
        insert.run([normalizedProductId, row.stock_item_id, row.quantity, row.unit]);
      }
      insert.free();
      this.db.run('COMMIT');
      this.save();
      return { success: true, recipe: this.getProductStockRecipe(normalizedProductId) };
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // Ignora rollback redundante.
      }
      return { success: false, error: error.message };
    }
  }

  applySellableProductStock(productId, quantityDelta, orderId, notes) {
    const normalizedProductId = Number(productId || 0);
    const delta = Number(quantityDelta || 0);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0 || !Number.isFinite(delta) || delta === 0) {
      return;
    }

    const productResult = this.db.exec(
      `
        SELECT id, stock_enabled, stock_unit, cost_price
        FROM products
        WHERE id = ?
          AND active = 1
        LIMIT 1
      `,
      [normalizedProductId]
    );
    const row = productResult?.[0]?.values?.[0];
    if (!row || Number(row[1] || 0) !== 1) {
      return;
    }

    const unit = normalizeStockUnit(row[2]);
    const cost = Number(row[3] || 0);
    this.db.run(
      `
        UPDATE products
        SET stock_quantity = COALESCE(stock_quantity, 0) + ?
        WHERE id = ?
      `,
      [delta, normalizedProductId]
    );
    this.db.run(
      `
        INSERT INTO stock_movements (product_id, order_id, kind, quantity_delta, unit, cost_unit, notes)
        VALUES (?, ?, 'sale', ?, ?, ?, ?)
      `,
      [normalizedProductId, orderId || null, delta, unit, cost, notes || null]
    );
  }

  applyRecipeStock(productId, quantityMultiplier, orderId, notes) {
    const normalizedProductId = Number(productId || 0);
    const multiplier = Number(quantityMultiplier || 0);
    if (!Number.isFinite(normalizedProductId) || normalizedProductId <= 0 || !Number.isFinite(multiplier) || multiplier === 0) {
      return;
    }

    const stmt = this.db.prepare(`
      SELECT
        r.stock_item_id,
        r.quantity,
        r.unit as recipe_unit,
        s.unit as stock_unit,
        s.cost_per_unit
      FROM product_stock_recipes r
      JOIN stock_items s ON s.id = r.stock_item_id
      WHERE r.product_id = ?
        AND s.active = 1
    `);
    stmt.bind([normalizedProductId]);

    while (stmt.step()) {
      const row = stmt.getAsObject();
      const stockUnit = normalizeStockUnit(row.stock_unit);
      const convertedQuantity = convertStockQuantity(Number(row.quantity || 0), row.recipe_unit, stockUnit);
      const delta = convertedQuantity * multiplier;
      this.db.run(
        `
          UPDATE stock_items
          SET quantity = COALESCE(quantity, 0) + ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [delta, row.stock_item_id]
      );
      this.db.run(
        `
          INSERT INTO stock_movements (stock_item_id, order_id, kind, quantity_delta, unit, cost_unit, notes)
          VALUES (?, ?, 'sale', ?, ?, ?, ?)
        `,
        [row.stock_item_id, orderId || null, delta, stockUnit, Number(row.cost_per_unit || 0), notes || null]
      );
    }
    stmt.free();
  }

  isPizzaProduct(productId) {
    const product = this.getProductById(productId);
    return String(product?.type || '').toLowerCase() === 'pizza';
  }

  applyPizzaPackagingStock(quantityDelta, orderId, notes) {
    const delta = Number(quantityDelta || 0);
    if (!Number.isFinite(delta) || delta === 0) {
      return;
    }

    const packagingItem = this.ensureDefaultStockItems();
    if (!packagingItem?.id) {
      return;
    }

    const unit = normalizeStockUnit(packagingItem.unit || 'un');
    const cost = Number(packagingItem.cost_per_unit || 0);
    this.db.run(
      `
        UPDATE stock_items
        SET quantity = COALESCE(quantity, 0) + ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `,
      [delta, packagingItem.id]
    );
    this.db.run(
      `
        INSERT INTO stock_movements (stock_item_id, order_id, kind, quantity_delta, unit, cost_unit, notes)
        VALUES (?, ?, 'sale', ?, ?, ?, ?)
      `,
      [
        packagingItem.id,
        orderId || null,
        delta,
        unit,
        cost,
        notes || 'Baixa automática de embalagem para pizza',
      ]
    );
  }

  applyStockForOrder(orderId, items, direction = -1) {
    const multiplierDirection = direction >= 0 ? 1 : -1;
    for (const item of items || []) {
      const quantity = Number(item?.quantity || 0);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        continue;
      }

      this.applySellableProductStock(
        item.product_id,
        multiplierDirection * quantity,
        orderId,
        item.product_name || null
      );

      const hasSecondFlavor = Boolean(item.secondary_product_id);
      const primaryFactor = multiplierDirection * quantity * (hasSecondFlavor ? 0.5 : 1);
      this.applyRecipeStock(item.product_id, primaryFactor, orderId, item.product_name || null);

      if (hasSecondFlavor) {
        this.applyRecipeStock(
          item.secondary_product_id,
          multiplierDirection * quantity * 0.5,
          orderId,
          item.secondary_product_name || item.product_name || null
        );
      }

      if (this.isPizzaProduct(item.product_id) || this.isPizzaProduct(item.secondary_product_id)) {
        this.applyPizzaPackagingStock(
          multiplierDirection * quantity,
          orderId,
          `Embalagem automática: ${item.product_name || 'Pizza'}`
        );
      }
    }
  }

  restoreStockForOrder(orderId) {
    const normalizedOrderId = Number(orderId || 0);
    if (!Number.isFinite(normalizedOrderId) || normalizedOrderId <= 0) {
      return;
    }

    const stmt = this.db.prepare(`
      SELECT id, stock_item_id, product_id, quantity_delta
      FROM stock_movements
      WHERE order_id = ?
        AND kind = 'sale'
        AND reversed_at IS NULL
    `);
    stmt.bind([normalizedOrderId]);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();

    for (const row of rows) {
      const reverseDelta = -Number(row.quantity_delta || 0);
      if (row.stock_item_id) {
        this.db.run(
          `UPDATE stock_items SET quantity = COALESCE(quantity, 0) + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [reverseDelta, row.stock_item_id]
        );
      }
      if (row.product_id) {
        this.db.run(
          `UPDATE products SET stock_quantity = COALESCE(stock_quantity, 0) + ? WHERE id = ?`,
          [reverseDelta, row.product_id]
        );
      }
      this.db.run(`UPDATE stock_movements SET reversed_at = CURRENT_TIMESTAMP WHERE id = ?`, [row.id]);
    }
  }

  performAutoBackup() {
    try {
      if (!fs.existsSync(this.dbPath)) return;
      if (!fs.existsSync(this.backupDir)) {
        fs.mkdirSync(this.backupDir, { recursive: true });
      }

      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const backupPath = path.join(this.backupDir, `pizzaria-backup-${dateStr}.db`);
      
      fs.copyFileSync(this.dbPath, backupPath);
      log(`Backup automático criado em: ${backupPath}`);

      // Manter apenas os últimos 7 backups
      const files = fs.readdirSync(this.backupDir)
        .filter(f => f.startsWith('pizzaria-backup-') && f.endsWith('.db'))
        .map(f => ({ name: f, path: path.join(this.backupDir, f), time: fs.statSync(path.join(this.backupDir, f)).mtime.getTime() }))
        .sort((a, b) => b.time - a.time);

      if (files.length > 7) {
        files.slice(7).forEach(f => {
          fs.unlinkSync(f.path);
          log(`Backup antigo removido: ${f.name}`);
        });
      }
    } catch (err) {
      logError('Falha no backup automático', err);
    }
  }

  deleteProduct(id) {
    this.db.run('UPDATE products SET active = 0 WHERE id = ?', [id]);
    this.save();
    return { success: true };
  }

  getOrderItemsMap(orderIds) {
    if (!orderIds.length) {
      return new Map();
    }

    const placeholders = orderIds.map(() => '?').join(', ');
    const stmt = this.db.prepare(`
      SELECT id, order_id, product_id, product_name, product_description, secondary_product_id, secondary_product_name, border_name, quantity, unit_price, total, observations
      FROM order_items
      WHERE order_id IN (${placeholders})
      ORDER BY id ASC
    `, orderIds);
    const itemsMap = new Map();

    while (stmt.step()) {
      const item = stmt.getAsObject();
      const orderItems = itemsMap.get(item.order_id) || [];
      orderItems.push(item);
      itemsMap.set(item.order_id, orderItems);
    }

    stmt.free();
    return itemsMap;
  }

  decorateOrdersWithItems(orders) {
    const itemsMap = this.getOrderItemsMap(orders.map((order) => order.id));

    return orders.map((order) => {
      const items = itemsMap.get(order.id) || [];
      const items_summary = items
        .map((item) => {
          const extras = [item.border_name, item.observations].filter(Boolean).join(' | ');
          return `${item.product_name}${extras ? ` - ${extras}` : ''} (x${item.quantity})`;
        })
        .join(', ');

      return {
        ...order,
        items,
        items_summary,
      };
    });
  }

  saveCustomerProfile(profile) {
    const phoneDigits = normalizePhone(profile?.customer_phone);

    if (!phoneDigits) {
      return;
    }

    const customerName = String(profile?.customer_name || '').trim();
    const cep = normalizeCep(profile?.customer_cep);
    const address = String(profile?.address || '').trim();
    const phone = String(profile?.customer_phone || '').trim();

    const existing = this.db.exec(
      `
        SELECT id
        FROM customer_profiles
        WHERE phone_digits = ?
        LIMIT 1
      `,
      [phoneDigits]
    );

    const existingId = existing[0]?.values?.[0]?.[0];

    if (existingId) {
      this.db.run(
        `
          UPDATE customer_profiles
          SET customer_name = ?,
              phone = ?,
              cep = ?,
              address = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [customerName, phone, cep || null, address || null, existingId]
      );
      return;
    }

    this.db.run(
      `
        INSERT INTO customer_profiles (customer_name, phone, phone_digits, cep, address)
        VALUES (?, ?, ?, ?, ?)
      `,
      [customerName, phone, phoneDigits, cep || null, address || null]
    );
  }

  searchCustomersByPhoneSuffix(query) {
    const digits = normalizePhone(query);

    if (digits.length < 4) {
      return [];
    }

    const stmt = this.db.prepare(`
      SELECT id, customer_name, phone, phone_digits, cep, address, updated_at
      FROM customer_profiles
      WHERE phone_digits LIKE ?
      ORDER BY updated_at DESC
      LIMIT 10
    `);
    stmt.bind([`%${digits}`]);

    const results = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }

    stmt.free();
    return results;
  }

  searchCustomersByName(query) {
    const normalizedQuery = String(query || '').trim();

    if (normalizedQuery.length < 2) {
      return [];
    }

    const stmt = this.db.prepare(`
      SELECT id, customer_name, phone, phone_digits, cep, address, updated_at
      FROM customer_profiles
      WHERE customer_name LIKE ?
      ORDER BY updated_at DESC
      LIMIT 10
    `);
    stmt.bind([`%${normalizedQuery}%`]);

    const results = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }

    stmt.free();
    return results;
  }

  // Pedidos
  getAllOrders() {
    const stmt = this.db.prepare(`
      SELECT o.*
      FROM orders o
      ORDER BY o.created_at DESC
    `);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return this.decorateOrdersWithItems(results);
  }

  saveOrder(order) {
    try {
      this.db.run('BEGIN TRANSACTION');

      this.db.run(`
        INSERT INTO orders (
          customer_name, customer_phone, customer_cep, order_type, status, total,
          delivery_fee, delivery_distance_km, payment_method, address, notes, change_for
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        order.customer_name,
        order.customer_phone,
        order.customer_cep,
        order.order_type,
        order.status || 'preparing',
        order.total,
        order.delivery_fee || 0,
        order.delivery_distance_km ?? null,
        order.payment_method,
        order.address,
        order.notes,
        order.change_for
      ]);

      const orderId = this.db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];

      const insertItem = this.db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, product_description, secondary_product_id, secondary_product_name, border_name, quantity, unit_price, total, observations
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of order.items) {
        insertItem.run([
          orderId,
          item.product_id,
          item.product_name,
          item.product_description,
          item.secondary_product_id ?? null,
          item.secondary_product_name ?? null,
          item.border_name,
          item.quantity,
          item.unit_price,
          item.total,
          item.observations
        ]);
      }
      insertItem.free();

      this.db.run(`
        INSERT INTO order_status_history (order_id, status) VALUES (?, ?)
      `, [orderId, order.status || 'preparing']);

      this.saveCustomerProfile(order);
      this.applyStockForOrder(orderId, order.items, -1);

      this.db.run('COMMIT');
      this.save();
      return { success: true, id: orderId, stockAlerts: this.getLowStockAlerts(8) };
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch (rollbackError) {
        // Ignora rollback redundante.
      }

      return { success: false, error: error.message };
    }
  }

  updateOrder(id, order) {
    try {
      this.db.run('BEGIN TRANSACTION');

      const exists = this.db.exec(
        `
          SELECT id, status
          FROM orders
          WHERE id = ?
          LIMIT 1
        `,
        [id]
      );

      const existingRow = exists[0]?.values?.[0];
      const existingId = existingRow?.[0];
      const existingStatus = existingRow?.[1];

      if (!existingId) {
        this.db.run('ROLLBACK');
        return { success: false, error: 'Pedido não encontrado.' };
      }

      if (existingStatus !== 'preparing') {
        this.db.run('ROLLBACK');
        return { success: false, error: 'Somente pedidos em preparo podem ser editados.' };
      }

      this.restoreStockForOrder(id);

      this.db.run(
        `
          UPDATE orders
          SET
            customer_name = ?,
            customer_phone = ?,
            customer_cep = ?,
            order_type = ?,
            total = ?,
            delivery_fee = ?,
            delivery_distance_km = ?,
            payment_method = ?,
            address = ?,
            notes = ?,
            change_for = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [
          order.customer_name,
          order.customer_phone,
          order.customer_cep,
          order.order_type,
          order.total,
          order.delivery_fee || 0,
          order.delivery_distance_km ?? null,
          order.payment_method,
          order.address,
          order.notes,
          order.change_for,
          id
        ]
      );

      this.db.run(`DELETE FROM order_items WHERE order_id = ?`, [id]);

      const insertItem = this.db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, product_description, secondary_product_id, secondary_product_name, border_name, quantity, unit_price, total, observations
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of order.items) {
        insertItem.run([
          id,
          item.product_id,
          item.product_name,
          item.product_description,
          item.secondary_product_id ?? null,
          item.secondary_product_name ?? null,
          item.border_name,
          item.quantity,
          item.unit_price,
          item.total,
          item.observations
        ]);
      }
      insertItem.free();

      this.saveCustomerProfile(order);
      this.applyStockForOrder(id, order.items, -1);

      this.db.run('COMMIT');
      this.save();
      return { success: true, stockAlerts: this.getLowStockAlerts(8) };
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch (rollbackError) {
        // Ignora rollback redundante.
      }

      return { success: false, error: error.message };
    }
  }

  updateOrderStatus(id, status) {
    const exists = this.db.exec(
      `
        SELECT id, status
        FROM orders
        WHERE id = ?
        LIMIT 1
      `,
      [id]
    );
    const existingRow = exists[0]?.values?.[0];
    const existingId = existingRow?.[0];
    const existingStatus = existingRow?.[1];
    if (!existingId) {
      return { success: false, error: 'Pedido não encontrado.' };
    }

    if (status === 'cancelled' && existingStatus !== 'cancelled') {
      this.restoreStockForOrder(id);
    }

    this.db.run(`
      UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [status, id]);

    this.db.run(`
      INSERT INTO order_status_history (order_id, status) VALUES (?, ?)
    `, [id, status]);

    this.save();
    return { success: true, stockAlerts: this.getLowStockAlerts(8) };
  }

  getOrdersByStatus(status) {
    const stmt = this.db.prepare(`
      SELECT o.*
      FROM orders o
      WHERE o.status = ?
      ORDER BY o.created_at DESC
    `);
    stmt.bind([status]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return this.decorateOrdersWithItems(results);
  }

  // Relatórios
  getSalesReport(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT
        DATE(o.created_at, 'localtime') as date,
        COUNT(*) as total_orders,
        SUM(o.total) as total_sales,
        o.order_type
      FROM orders o
      WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
        AND o.status != 'cancelled'
      GROUP BY DATE(o.created_at, 'localtime'), o.order_type
      ORDER BY date DESC
    `);
    stmt.bind([startDate, endDate]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  getItemsSold(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT
        item_name as product_name,
        SUM(item_quantity) as total_quantity,
        SUM(item_revenue) as total_revenue
      FROM (
        SELECT
          COALESCE(p.name, oi.product_name) as item_name,
          oi.quantity as item_quantity,
          CASE
            WHEN oi.secondary_product_name IS NOT NULL THEN oi.total / 2.0
            ELSE oi.total
          END as item_revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        LEFT JOIN products p ON p.id = oi.product_id
        WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
          AND o.status != 'cancelled'

        UNION ALL

        SELECT
          oi.secondary_product_name as item_name,
          oi.quantity as item_quantity,
          oi.total / 2.0 as item_revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
          AND o.status != 'cancelled'
          AND oi.secondary_product_name IS NOT NULL
      ) consolidated_items
      GROUP BY item_name
      ORDER BY total_quantity DESC
    `);
    stmt.bind([startDate, endDate, startDate, endDate]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  getAverageTicket(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT AVG(o.total) as average_ticket
      FROM orders o
      WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
        AND o.status != 'cancelled'
    `);
    stmt.bind([startDate, endDate]);
    let result = null;
    while (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
    return result;
  }

  getSalesSummaryRange(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(o.total), 0) as total_sales,
        COALESCE(AVG(o.total), 0) as average_ticket
      FROM orders o
      WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
        AND o.status != 'cancelled'
    `);
    stmt.bind([startDate, endDate]);
    let result = { total_orders: 0, total_sales: 0, average_ticket: 0 };
    while (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
    return result;
  }

  getPeriodComparisonReport(referenceDate) {
    const anchorDate = referenceDate || getLocalDateOnly(new Date());
    const currentMonth = getMonthBounds(anchorDate);
    const previousMonthEnd = addDaysToDateString(currentMonth.start, -1);
    const previousMonth = getMonthBounds(previousMonthEnd);

    const periods = [
      {
        key: 'today',
        label: 'Hoje vs ontem',
        currentStart: anchorDate,
        currentEnd: anchorDate,
        previousStart: addDaysToDateString(anchorDate, -1),
        previousEnd: addDaysToDateString(anchorDate, -1),
      },
      {
        key: 'yesterday',
        label: 'Ontem vs anteontem',
        currentStart: addDaysToDateString(anchorDate, -1),
        currentEnd: addDaysToDateString(anchorDate, -1),
        previousStart: addDaysToDateString(anchorDate, -2),
        previousEnd: addDaysToDateString(anchorDate, -2),
      },
      {
        key: 'last7Days',
        label: 'Últimos 7 dias',
        currentStart: addDaysToDateString(anchorDate, -6),
        currentEnd: anchorDate,
        previousStart: addDaysToDateString(anchorDate, -13),
        previousEnd: addDaysToDateString(anchorDate, -7),
      },
      {
        key: 'last30Days',
        label: 'Últimos 30 dias',
        currentStart: addDaysToDateString(anchorDate, -29),
        currentEnd: anchorDate,
        previousStart: addDaysToDateString(anchorDate, -59),
        previousEnd: addDaysToDateString(anchorDate, -30),
      },
      {
        key: 'month',
        label: 'Mês atual vs mês anterior',
        currentStart: currentMonth.start,
        currentEnd: currentMonth.end,
        previousStart: previousMonth.start,
        previousEnd: previousMonth.end,
      },
    ];

    return periods.map((period) => {
      const current = this.getSalesSummaryRange(period.currentStart, period.currentEnd);
      const previous = this.getSalesSummaryRange(period.previousStart, period.previousEnd);
      const currentSales = Number(current?.total_sales || 0);
      const previousSales = Number(previous?.total_sales || 0);
      const growthPercent = previousSales > 0
        ? ((currentSales - previousSales) / previousSales) * 100
        : (currentSales > 0 ? 100 : 0);

      return {
        ...period,
        current,
        previous,
        growthPercent,
      };
    });
  }

  getPeakHoursReport(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT
        CAST(strftime('%H', o.created_at, 'localtime') AS INTEGER) as hour,
        COUNT(*) as total_orders,
        COALESCE(SUM(o.total), 0) as total_sales
      FROM orders o
      WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
        AND o.status != 'cancelled'
      GROUP BY CAST(strftime('%H', o.created_at, 'localtime') AS INTEGER)
      ORDER BY hour ASC
    `);
    stmt.bind([startDate, endDate]);
    const byHour = new Map();
    while (stmt.step()) {
      const row = stmt.getAsObject();
      byHour.set(Number(row.hour), row);
    }
    stmt.free();

    return Array.from({ length: 24 }, (_, hour) => {
      const row = byHour.get(hour);
      return {
        hour,
        label: `${String(hour).padStart(2, '0')}h`,
        total_orders: Number(row?.total_orders || 0),
        total_sales: Number(row?.total_sales || 0),
      };
    });
  }

  getRecurringCustomersReport(startDate, endDate) {
    const stmt = this.db.prepare(`
      WITH filtered AS (
        SELECT
          CASE
            WHEN TRIM(COALESCE(customer_phone, '')) != '' THEN 'phone:' || TRIM(customer_phone)
            ELSE 'name:' || LOWER(TRIM(customer_name))
          END as customer_key,
          MAX(TRIM(COALESCE(customer_name, 'Cliente sem nome'))) as customer_name,
          MAX(TRIM(COALESCE(customer_phone, ''))) as customer_phone,
          COUNT(*) as total_orders_period,
          COALESCE(SUM(total), 0) as total_spent_period
        FROM orders
        WHERE DATE(created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
          AND status != 'cancelled'
          AND (
            TRIM(COALESCE(customer_name, '')) != ''
            OR TRIM(COALESCE(customer_phone, '')) != ''
          )
        GROUP BY customer_key
      ),
      history AS (
        SELECT
          CASE
            WHEN TRIM(COALESCE(customer_phone, '')) != '' THEN 'phone:' || TRIM(customer_phone)
            ELSE 'name:' || LOWER(TRIM(customer_name))
          END as customer_key,
          COUNT(*) as total_orders_all,
          COALESCE(SUM(total), 0) as total_spent_all,
          MAX(DATE(created_at, 'localtime')) as last_order_date
        FROM orders
        WHERE status != 'cancelled'
          AND (
            TRIM(COALESCE(customer_name, '')) != ''
            OR TRIM(COALESCE(customer_phone, '')) != ''
          )
        GROUP BY customer_key
      )
      SELECT
        filtered.customer_name,
        filtered.customer_phone,
        filtered.total_orders_period,
        filtered.total_spent_period,
        history.total_orders_all,
        history.total_spent_all,
        history.last_order_date
      FROM filtered
      JOIN history ON history.customer_key = filtered.customer_key
      ORDER BY filtered.total_orders_period DESC, filtered.total_spent_period DESC, filtered.customer_name ASC
      LIMIT 12
    `);
    stmt.bind([startDate, endDate]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  getTicketOverview(referenceDate) {
    const anchorDate = referenceDate || getLocalDateOnly(new Date());
    const currentMonth = getMonthBounds(anchorDate);
    return {
      today: this.getSalesSummaryRange(anchorDate, anchorDate),
      last7Days: this.getSalesSummaryRange(addDaysToDateString(anchorDate, -6), anchorDate),
      month: this.getSalesSummaryRange(currentMonth.start, currentMonth.end),
    };
  }

  getSalesGoalsProgress(referenceDate) {
    const anchorDate = referenceDate || getLocalDateOnly(new Date());
    const currentMonth = getMonthBounds(anchorDate);
    const goals = normalizeReportGoals(this.getSetting('report_goals') || {});
    const today = this.getSalesSummaryRange(anchorDate, anchorDate);
    const month = this.getSalesSummaryRange(currentMonth.start, currentMonth.end);

    return {
      goals,
      daily: {
        current: Number(today.total_sales || 0),
        target: Number(goals.dailyTarget || DEFAULT_REPORT_GOALS.dailyTarget),
      },
      monthly: {
        current: Number(month.total_sales || 0),
        target: Number(goals.monthlyTarget || DEFAULT_REPORT_GOALS.monthlyTarget),
      },
      referenceDate: anchorDate,
      monthStart: currentMonth.start,
      monthEnd: currentMonth.end,
    };
  }

  saveReportGoals(goals) {
    const normalized = normalizeReportGoals(goals);
    this.setSetting('report_goals', normalized);
    this.save();
    return { success: true, goals: normalized };
  }

  getPaymentMethodsReport(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT
        payment_method,
        COUNT(*) as total_orders,
        SUM(total) as total_sales
      FROM orders
      WHERE DATE(created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
        AND status != 'cancelled'
      GROUP BY payment_method
      ORDER BY total_sales DESC
    `);
    stmt.bind([startDate, endDate]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  getDeliveryReportByDay(startDate, endDate) {
    const stmt = this.db.prepare(`
      SELECT date, SUM(total_deliveries) as total_deliveries, SUM(total_delivery_fees) as total_delivery_fees
      FROM (
        SELECT
          DATE(o.created_at, 'localtime') as date,
          COUNT(*) as total_deliveries,
          COALESCE(SUM(o.delivery_fee), 0) as total_delivery_fees
        FROM orders o
        WHERE DATE(o.created_at, 'localtime') BETWEEN DATE(?) AND DATE(?)
          AND o.status != 'cancelled'
          AND o.order_type = 'delivery'
        GROUP BY DATE(o.created_at, 'localtime')

        UNION ALL

        SELECT
          entry_date as date,
          SUM(CASE WHEN kind = 'external_route' THEN 1 ELSE 0 END) as total_deliveries,
          COALESCE(SUM(delivery_fee + tip_amount), 0) as total_delivery_fees
        FROM motoboy_manual_entries
        WHERE DATE(entry_date) BETWEEN DATE(?) AND DATE(?)
        GROUP BY entry_date
      ) daily
      GROUP BY date
      ORDER BY date ASC
    `);
    stmt.bind([startDate, endDate, startDate, endDate]);
    const results = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  }

  getDeliveryDetailsByDay(date) {
    const orderStmt = this.db.prepare(`
      SELECT
        'order' as source_type,
        o.id as order_id,
        DATE(o.created_at, 'localtime') as entry_date,
        time(o.created_at, 'localtime') as entry_time,
        o.address as address,
        o.delivery_fee as delivery_fee,
        0 as tip_amount,
        o.customer_name as customer_name,
        '' as source,
        o.notes as notes
      FROM orders o
      WHERE DATE(o.created_at, 'localtime') = DATE(?)
        AND o.status != 'cancelled'
        AND o.order_type = 'delivery'
      ORDER BY o.created_at ASC
    `);
    orderStmt.bind([date]);
    const results = [];
    while (orderStmt.step()) {
      results.push(orderStmt.getAsObject());
    }
    orderStmt.free();

    const manualStmt = this.db.prepare(`
      SELECT
        kind as source_type,
        NULL as order_id,
        entry_date,
        time(created_at, 'localtime') as entry_time,
        address,
        delivery_fee,
        tip_amount,
        '' as customer_name,
        source,
        notes
      FROM motoboy_manual_entries
      WHERE DATE(entry_date) = DATE(?)
      ORDER BY created_at ASC
    `);
    manualStmt.bind([date]);
    while (manualStmt.step()) {
      results.push(manualStmt.getAsObject());
    }
    manualStmt.free();

    return results;
  }

  saveMotoboyManualEntry(entry) {
    const entryDate = String(entry?.entry_date || '').trim();
    const kind = String(entry?.kind || '').trim() === 'tip' ? 'tip' : 'external_route';
    const source = String(entry?.source || '').trim() || null;
    const address = String(entry?.address || '').trim() || null;
    const deliveryFee = Number(entry?.delivery_fee || 0);
    const tipAmount = Number(entry?.tip_amount || 0);
    const notes = String(entry?.notes || '').trim() || null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      return { success: false, error: 'Data inválida para o lançamento.' };
    }

    if (kind === 'external_route' && !address) {
      return { success: false, error: 'Informe o endereço da rota por fora.' };
    }

    if (!Number.isFinite(deliveryFee) || deliveryFee < 0 || !Number.isFinite(tipAmount) || tipAmount < 0) {
      return { success: false, error: 'Informe valores válidos para taxa e caixinha.' };
    }

    if (kind === 'tip' && tipAmount <= 0) {
      return { success: false, error: 'Informe o valor da caixinha.' };
    }

    this.db.run(
      `
        INSERT INTO motoboy_manual_entries (entry_date, kind, source, address, delivery_fee, tip_amount, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [entryDate, kind, source, address, deliveryFee, tipAmount, notes]
    );
    this.save();
    return { success: true };
  }

  resetOrdersData() {
    try {
      this.db.run('BEGIN TRANSACTION');
      this.db.run('DELETE FROM order_status_history');
      this.db.run('DELETE FROM order_items');
      this.db.run('DELETE FROM orders');
      this.db.run(`DELETE FROM sqlite_sequence WHERE name IN ('orders', 'order_items', 'order_status_history')`);
      this.db.run('COMMIT');
      this.save();
      return { success: true };
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // ignora rollback secundario
      }
      return { success: false, error: error.message || 'Nao foi possivel zerar os pedidos.' };
    }
  }

  close() {
    try {
      this.save();
      this.performAutoBackup();
      this.db.close();
      log('Banco de dados fechado com sucesso.');
    } catch (err) {
      logError('Erro ao fechar banco de dados', err);
    }
  }
}

export default DB;
