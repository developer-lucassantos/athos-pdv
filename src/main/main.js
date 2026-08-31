import { app, BrowserWindow, ipcMain, screen, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import http from 'http';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { spawn } from 'child_process';
import electronUpdaterPkg from 'electron-updater';
import { calculateDeliveryByCep } from './delivery.js';
import { DEFAULT_ADMIN_PANEL_CONFIG, DEFAULT_LICENSE_CONFIG } from './database.js';
import { log, logError } from './logger.js';
import { buildMobileCatalogHtml as buildMobileCatalogHtmlV2, buildMobileStockHtml } from './mobile-catalog-page.js';
import { 
  startWhatsapp, 
  getWhatsappStatus, 
  logoutWhatsapp, 
  sendWhatsappMessage, 
  sendWhatsappImageFromFile,
  setWhatsappCallbacks 
} from './whatsapp-bot.js';

const { autoUpdater } = electronUpdaterPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isDev = !app.isPackaged;
const SPLASH_DURATION_MS = 5000;
const iconFileName = process.platform === 'win32' ? 'icon.ico' : 'athos-icon.png';
const DEFAULT_CLIENT_PROFILE = {
  variantName: 'default',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
};
let db = null;
let mainWindow;
let splashWindow;
let dbReady = false;
let suppressMoveSync = false;
let splashStartedAt = 0;
let splashRevealTimer = null;
let mainWindowHasBeenRevealed = false;
let licenseMonitorTimer = null;
let onlineOrdersMonitorTimer = null;
let onlineOrdersMonitorRetryTimer = null;
let onlineOrdersPollInFlight = false;
let motoboyDeliveriesSyncTimer = null;
let motoboyDeliveriesSyncInFlight = false;
let cachedLicenseState = { ...DEFAULT_LICENSE_CONFIG };
let paymentWindow = null;
let updaterListenersBound = false;
let updaterFeedUrl = '';
let updaterDownloaded = false;
let updaterLastError = '';
let mobileCatalogServer = null;
let mobileCatalogServerPort = 0;
let mobileCatalogServerStarting = null;
const mobileCatalogSessions = new Map();
const LICENSE_CHECK_INTERVAL_MS = 30 * 1000; // Checagem rápida de 30 em 30 segundos
const LICENSE_REQUEST_TIMEOUT_MS = 7000;
const LICENSE_APP_ID = 'athos-pdv';
const ONLINE_ORDERS_REQUEST_TIMEOUT_MS = 7000;
const ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS = 10;
const UPDATE_NETWORK_TIMEOUT_MS = 45000;
const MOBILE_CATALOG_SESSION_MS = 12 * 60 * 60 * 1000;
const MOBILE_CATALOG_MAX_BODY_BYTES = 128 * 1024;
const MOBILE_CATALOG_SCANNER_URL = String(process.env.MOBILE_CATALOG_SCANNER_URL || 'https://athos-scanner-vercel.vercel.app').trim();
const DEFAULT_PRINTER_CONFIG = {
  printerName: '',
  paperWidthMm: 80,
};
const CASH_DRAWER_OPEN_BYTES = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]);
const ONLINE_ORDERS_DEFAULT_CONFIG = {
  enabled: false,
  apiBaseUrl: String(process.env.ORDERS_API_BASE_URL || '').trim(),
  storeId: String(process.env.ORDERS_STORE_ID || '').trim(),
  storeToken: String(process.env.ORDERS_STORE_TOKEN || '').trim(),
  autoPrint: true,
  pollIntervalSeconds: Number(process.env.ORDERS_POLL_INTERVAL_SECONDS || ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS),
};
const ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG = {
  enabled: String(process.env.ATHOS_TU8TZ_ORDERS_ENABLED || '').trim().toLowerCase() === 'true',
  apiBaseUrl: String(process.env.ATHOS_TU8TZ_ORDERS_API_BASE_URL || '').trim(),
  storeId: String(process.env.ATHOS_TU8TZ_ORDERS_STORE_ID || '').trim(),
  storeToken: String(process.env.ATHOS_TU8TZ_ORDERS_STORE_TOKEN || '').trim(),
  autoPrint: true,
  pollIntervalSeconds: ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS,
};

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
}

function normalizeVersion(value) {
  return String(value || '')
    .trim()
    .replace(/^v/i, '')
    .replace(/[^0-9.]/g, '');
}

function compareVersions(left, right) {
  const a = normalizeVersion(left).split('.').map((chunk) => Number(chunk || 0));
  const b = normalizeVersion(right).split('.').map((chunk) => Number(chunk || 0));
  const max = Math.max(a.length, b.length, 3);

  for (let index = 0; index < max; index += 1) {
    const x = Number(a[index] || 0);
    const y = Number(b[index] || 0);
    if (x > y) return 1;
    if (x < y) return -1;
  }

  return 0;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(html);
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    request.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MOBILE_CATALOG_MAX_BODY_BYTES) {
        reject(new Error('Dados enviados são grandes demais.'));
        request.destroy();
        return;
      }

      chunks.push(chunk);
    });

    request.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    request.on('error', reject);
  });
}

function cleanupMobileCatalogSessions() {
  const now = Date.now();
  for (const [token, session] of mobileCatalogSessions.entries()) {
    if (!session?.expiresAt || session.expiresAt <= now) {
      mobileCatalogSessions.delete(token);
    }
  }
}

function isMobileCatalogTokenValid(token) {
  cleanupMobileCatalogSessions();
  const session = mobileCatalogSessions.get(String(token || '').trim());
  return Boolean(session && session.expiresAt > Date.now());
}

function normalizeMobileCatalogPrice(value) {
  if (typeof value === 'number') {
    return value;
  }

  let normalized = String(value || '').trim().replace(/[^\d,.-]/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  }

  return Number(normalized);
}

function getLocalNetworkHosts() {
  const hosts = [];
  const interfaces = os.networkInterfaces();

  for (const entries of Object.values(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) {
        continue;
      }

      if (!hosts.includes(entry.address)) {
        hosts.push(entry.address);
      }
    }
  }

  return hosts.length ? hosts : ['127.0.0.1'];
}

function buildMobileCatalogScannerUrl(localUrl) {
  if (!MOBILE_CATALOG_SCANNER_URL) {
    return localUrl;
  }

  try {
    const scannerUrl = new URL(MOBILE_CATALOG_SCANNER_URL);
    scannerUrl.searchParams.set('returnUrl', localUrl);
    return scannerUrl.toString();
  } catch (error) {
    return localUrl;
  }
}

function broadcastProductsChanged(detail = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('products-changed', {
      changedAt: new Date().toISOString(),
      ...detail,
    });
  }
}

function broadcastInventoryChanged(detail = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('inventory-changed', {
      changedAt: new Date().toISOString(),
      ...detail,
    });
  }
}

function buildMobileCatalogHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <title>Athos | Cadastro por código</title>
  <style>
    :root {
      --bg: #f2f6ff;
      --card: #ffffff;
      --primary: #0f7fe5;
      --primary-2: #7d4df4;
      --text: #171b2d;
      --muted: #61708d;
      --border: #dce5f5;
      --success: #147a31;
      --danger: #a32121;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background:
        radial-gradient(circle at top left, rgba(125, 77, 244, 0.22), transparent 34%),
        linear-gradient(145deg, #f8fbff, var(--bg));
      color: var(--text);
      padding: 18px;
    }
    .shell { max-width: 520px; margin: 0 auto; }
    .hero {
      background: linear-gradient(135deg, #073b5d, #0f7fe5);
      color: #fff;
      border-radius: 28px;
      padding: 24px;
      box-shadow: 0 20px 40px rgba(15, 127, 229, 0.22);
      margin-bottom: 16px;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 6px 10px;
      background: rgba(255, 255, 255, 0.16);
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    h1 { margin: 0; font-size: 30px; line-height: 1.05; }
    .hero p { margin: 10px 0 0; color: rgba(255, 255, 255, 0.84); font-size: 15px; line-height: 1.45; }
    .card {
      background: rgba(255, 255, 255, 0.96);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 18px;
      box-shadow: 0 16px 36px rgba(36, 50, 88, 0.1);
    }
    label {
      display: block;
      margin: 14px 0 6px;
      color: #34405a;
      font-size: 13px;
      font-weight: 800;
    }
    input, select, textarea {
      width: 100%;
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      min-height: 52px;
      background: #fff;
      color: var(--text);
      font-size: 16px;
      outline: none;
      transition: border 160ms ease, box-shadow 160ms ease;
    }
    textarea { min-height: 88px; resize: vertical; }
    input:focus, select:focus, textarea:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(15, 127, 229, 0.12);
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin-top: 18px;
    }
    button {
      border: 0;
      border-radius: 16px;
      min-height: 54px;
      padding: 14px 16px;
      font-size: 16px;
      font-weight: 900;
      cursor: pointer;
    }
    .btn-scan { background: #eaf4ff; color: #0b67be; border: 1px solid #b8dfff; }
    .btn-primary { background: linear-gradient(135deg, var(--primary), var(--primary-2)); color: #fff; }
    .btn-ghost { background: #f3f6fb; color: #41506c; }
    .hint { color: var(--muted); font-size: 13px; line-height: 1.35; margin-top: 8px; }
    .status {
      display: none;
      margin-top: 14px;
      border-radius: 16px;
      padding: 12px 14px;
      font-size: 14px;
      line-height: 1.35;
      border: 1px solid transparent;
    }
    .status.show { display: block; }
    .status.success { color: var(--success); background: #ecfff1; border-color: #b9edc7; }
    .status.error { color: var(--danger); background: #fff0f0; border-color: #ffc4c4; }
    .status.info { color: #31527d; background: #eef6ff; border-color: #cbe4ff; }
    .divider { height: 1px; background: var(--border); margin: 18px 0 4px; }
    .footer { text-align: center; color: var(--muted); font-size: 12px; margin-top: 14px; }
    @media (max-width: 420px) {
      body { padding: 12px; }
      h1 { font-size: 26px; }
      .grid { grid-template-columns: 1fr; }
      .hero, .card { border-radius: 22px; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <section class="hero">
      <div class="eyebrow">Athos Adega</div>
      <h1>Cadastro por código</h1>
      <p>Bipe ou fotografe o código de barras, informe os dados do produto e salve direto neste PDV.</p>
    </section>

    <section class="card">
      <button type="button" class="btn-scan" id="scanButton">Abrir câmera para ler código</button>
      <input id="barcodeFile" type="file" accept="image/*" capture="environment" style="display:none" />
      <div class="hint">Se o celular não detectar automaticamente, digite o código no campo abaixo.</div>

      <form id="productForm">
        <label for="code">Código de barras / SKU</label>
        <input id="code" name="code" inputmode="numeric" autocomplete="off" placeholder="Ex: 7891234567890" required />

        <label for="name">Nome do produto</label>
        <input id="name" name="name" autocomplete="off" placeholder="Ex: Heineken long neck" required />

        <div class="grid">
          <div>
            <label for="type">Categoria</label>
            <select id="type" name="type" required></select>
          </div>
          <div>
            <label for="size">Tamanho</label>
            <select id="size" name="size"></select>
          </div>
        </div>

        <label for="price">Preço de venda</label>
        <input id="price" name="price" inputmode="decimal" autocomplete="off" placeholder="Ex: 12,90" required />

        <label for="description">Descrição opcional</label>
        <textarea id="description" name="description" placeholder="Ex: lata 350ml, gelada, retornável..."></textarea>

        <div class="actions">
          <button type="submit" class="btn-primary" id="saveButton">Salvar produto no PDV</button>
          <button type="button" class="btn-ghost" id="clearButton">Limpar para próximo produto</button>
        </div>
      </form>

      <div id="status" class="status"></div>
    </section>
    <div class="footer">Este cadastro salva apenas na loja conectada por este QR Code.</div>
  </div>

  <script>
    const token = new URLSearchParams(window.location.search).get('token') || '';
    const typeSelect = document.getElementById('type');
    const sizeSelect = document.getElementById('size');
    const statusBox = document.getElementById('status');
    const codeInput = document.getElementById('code');
    const fileInput = document.getElementById('barcodeFile');
    const scanButton = document.getElementById('scanButton');
    const productForm = document.getElementById('productForm');
    const saveButton = document.getElementById('saveButton');
    const clearButton = document.getElementById('clearButton');

    function setStatus(type, message) {
      statusBox.className = 'status show ' + type;
      statusBox.textContent = message;
    }

    function normalizePrice(value) {
      let text = String(value || '').trim().replace(/[^0-9,.-]/g, '');
      if (text.includes(',') && text.includes('.')) {
        text = text.replace(/\\./g, '').replace(',', '.');
      } else if (text.includes(',')) {
        text = text.replace(',', '.');
      }
      return Number(text);
    }

    function fillSizeOptions(type) {
      const options = type === 'pizza'
        ? [['tradicional', 'Tradicional'], ['broto', 'Broto']]
        : [['unico', 'Preço único'], ['P', 'Pequeno (P)'], ['M', 'Médio (M)'], ['G', 'Grande (G)']];

      sizeSelect.innerHTML = options.map(function(option) {
        return '<option value="' + option[0] + '">' + option[1] + '</option>';
      }).join('');
      sizeSelect.disabled = type === 'bebida' || type === 'adicional';
      sizeSelect.value = type === 'pizza' ? 'tradicional' : 'unico';
    }

    async function loadCategories() {
      try {
        const response = await fetch('/api/mobile-catalog/categories?token=' + encodeURIComponent(token));
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Não foi possível carregar categorias.');
        }

        typeSelect.innerHTML = result.categories.map(function(category) {
          return '<option value="' + category.value + '">' + category.label + '</option>';
        }).join('');
        typeSelect.value = result.categories.some(function(category) { return category.value === 'bebida'; }) ? 'bebida' : result.categories[0]?.value;
        fillSizeOptions(typeSelect.value);
      } catch (error) {
        setStatus('error', error.message || 'Falha ao carregar categorias.');
      }
    }

    async function detectBarcodeFromFile(file) {
      if (!file) return;
      if (!('BarcodeDetector' in window)) {
        setStatus('info', 'Seu navegador abriu a câmera, mas não tem detector automático. Digite o código manualmente.');
        return;
      }

      try {
        setStatus('info', 'Lendo o código de barras...');
        const image = 'createImageBitmap' in window
          ? await createImageBitmap(file)
          : await new Promise(function(resolve, reject) {
              const img = new Image();
              img.onload = function() { resolve(img); };
              img.onerror = reject;
              img.src = URL.createObjectURL(file);
            });

        const preferredFormats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
        const supported = BarcodeDetector.getSupportedFormats
          ? await BarcodeDetector.getSupportedFormats()
          : preferredFormats;
        const formats = preferredFormats.filter(function(format) { return supported.includes(format); });
        const detector = new BarcodeDetector(formats.length ? { formats: formats } : undefined);
        const codes = await detector.detect(image);

        if (!codes.length) {
          setStatus('error', 'Não consegui ler o código. Tente uma foto mais perto e bem iluminada, ou digite manualmente.');
          return;
        }

        codeInput.value = codes[0].rawValue || '';
        codeInput.focus();
        setStatus('success', 'Código lido com sucesso. Agora complete nome, categoria e preço.');
      } catch (error) {
        setStatus('error', 'Não consegui ler automaticamente. Digite o código manualmente.');
      }
    }

    scanButton.addEventListener('click', function() {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', function(event) {
      detectBarcodeFromFile(event.target.files && event.target.files[0]);
    });

    typeSelect.addEventListener('change', function(event) {
      fillSizeOptions(event.target.value);
    });

    clearButton.addEventListener('click', function() {
      const selectedType = typeSelect.value;
      productForm.reset();
      typeSelect.value = selectedType;
      fillSizeOptions(selectedType);
      statusBox.className = 'status';
      codeInput.focus();
    });

    productForm.addEventListener('submit', async function(event) {
      event.preventDefault();
      const price = normalizePrice(document.getElementById('price').value);
      if (!Number.isFinite(price) || price < 0) {
        setStatus('error', 'Informe um preço válido.');
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Salvando...';
      try {
        const payload = {
          code: codeInput.value,
          name: document.getElementById('name').value,
          type: typeSelect.value,
          size: sizeSelect.value,
          price: price,
          description: document.getElementById('description').value
        };

        const response = await fetch('/api/mobile-catalog/products?token=' + encodeURIComponent(token), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Não foi possível salvar o produto.');
        }

        setStatus('success', 'Produto salvo no Athos. Você já pode vender pelo código no PDV.');
        const selectedType = typeSelect.value;
        productForm.reset();
        typeSelect.value = selectedType;
        fillSizeOptions(selectedType);
        codeInput.focus();
      } catch (error) {
        setStatus('error', error.message || 'Erro ao salvar produto.');
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Salvar produto no PDV';
      }
    });

    loadCategories();
  </script>
</body>
</html>`;
}

async function handleMobileCatalogRequest(request, response) {
  if (request.method === 'OPTIONS') {
    sendJson(response, 200, { success: true });
    return;
  }

  let requestUrl;
  try {
    requestUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  } catch {
    sendJson(response, 400, { success: false, error: 'URL inválida.' });
    return;
  }

  const token = requestUrl.searchParams.get('token');
  if (request.method === 'GET' && requestUrl.pathname === '/assets/zxing-browser.min.js') {
    const scriptPath = resolveBuildAssetPath('zxing-browser.min.js');
    if (!fs.existsSync(scriptPath)) {
      sendJson(response, 404, { success: false, error: 'Leitor de código não encontrado.' });
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    });
    fs.createReadStream(scriptPath).pipe(response);
    return;
  }

  if (!isMobileCatalogTokenValid(token)) {
    if (requestUrl.pathname === '/mobile-catalog') {
      sendHtml(response, 403, '<h1>QR Code expirado</h1><p>Gere um novo QR Code no Athos desta loja.</p>');
      return;
    }
    sendJson(response, 403, { success: false, error: 'Sessão expirada. Gere um novo QR Code no Athos.' });
    return;
  }

  try {
    if (request.method === 'GET' && requestUrl.pathname === '/mobile-catalog') {
      const mode = requestUrl.searchParams.get('mode') === 'stock' ? 'stock' : 'catalog';
      sendHtml(response, 200, mode === 'stock' ? buildMobileStockHtml() : buildMobileCatalogHtmlV2());
      return;
    }

    if (request.method === 'GET' && requestUrl.pathname === '/api/mobile-catalog/categories') {
      const categories = withDbGuard(() => db.getProductCategories());
      sendJson(response, 200, { success: true, categories });
      return;
    }

    if (request.method === 'POST' && requestUrl.pathname === '/api/mobile-catalog/categories') {
      const bodyText = await readRequestBody(request);
      const body = JSON.parse(bodyText || '{}');
      const result = withDbGuard(() => db.saveProductCategory({
        label: body?.label,
        value: body?.value,
      }));

      if (!result?.success) {
        sendJson(response, 400, { success: false, error: result?.error || 'Não foi possível salvar categoria.' });
        return;
      }

      sendJson(response, 200, { success: true, category: result.category, categories: result.categories });
      return;
    }

    if (request.method === 'GET' && requestUrl.pathname === '/api/mobile-catalog/products/by-code') {
      const code = requestUrl.searchParams.get('code');
      const product = withDbGuard(() => db.getProductByCode(code));
      sendJson(response, 200, { success: true, found: Boolean(product), product });
      return;
    }

    if (request.method === 'GET' && requestUrl.pathname === '/api/mobile-stock/items/by-code') {
      const code = requestUrl.searchParams.get('code');
      const result = withDbGuard(() => {
        const product = db.getProductByCode(code);
        if (product?.id) {
          return {
            source: 'product',
            item: {
              id: product.id,
              product_id: product.id,
              source: 'product',
              code: product.code,
              name: product.name,
              category: product.type,
              kind: 'mercadoria',
              unit: product.stock_unit || 'un',
              quantity: Number(product.stock_quantity || 0),
              min_quantity: Number(product.min_stock || 0),
              cost_per_unit: Number(product.cost_price || 0),
              price: Number(product.price || 0),
            },
          };
        }

        const stockItem = db.getStockItemByCode(code);
        return stockItem?.id
          ? { source: 'stock_item', item: { ...stockItem, source: 'stock_item' } }
          : { source: '', item: null };
      });
      sendJson(response, 200, { success: true, found: Boolean(result.item), source: result.source, item: result.item });
      return;
    }

    if (request.method === 'POST' && requestUrl.pathname === '/api/mobile-stock/items') {
      const bodyText = await readRequestBody(request);
      const body = JSON.parse(bodyText || '{}');
      const quantityDelta = normalizeMobileCatalogPrice(body?.quantity_delta);
      const code = String(body?.code || '').trim();

      if (!code) {
        sendJson(response, 400, { success: false, error: 'Bipe ou digite o código do item de estoque.' });
        return;
      }

      if (!Number.isFinite(quantityDelta) || quantityDelta <= 0) {
        sendJson(response, 400, { success: false, error: 'Informe uma quantidade maior que zero.' });
        return;
      }

      const kind = String(body?.kind || 'insumo').trim().toLowerCase() === 'mercadoria'
        ? 'mercadoria'
        : 'insumo';

      if (kind === 'mercadoria') {
        const hasPriceInput = body?.price !== undefined
          && body?.price !== null
          && String(body.price).trim() !== '';
        const price = hasPriceInput ? normalizeMobileCatalogPrice(body.price) : null;
        const existingProduct = withDbGuard(() => {
          const productById = body?.product_id ? db.getProductById(body.product_id) : null;
          return productById || db.getProductByCode(code);
        });

        if (!existingProduct?.id && (!hasPriceInput || !Number.isFinite(price) || price < 0)) {
          sendJson(response, 400, { success: false, error: 'Informe o preço de venda da mercadoria.' });
          return;
        }

        const categoryLabel = String(body?.category || existingProduct?.type || 'Mercadorias').trim() || 'Mercadorias';
        const categoryResult = withDbGuard(() => db.saveProductCategory({ label: categoryLabel }));
        const productType = existingProduct?.type || categoryResult?.category?.value || 'mercadorias';
        const productPayload = sanitizeProductPayload({
          id: existingProduct?.id || null,
          code,
          name: body?.name || existingProduct?.name,
          type: productType,
          size: null,
          price: hasPriceInput && Number.isFinite(price) && price >= 0 ? price : existingProduct?.price,
          stock_quantity: existingProduct?.stock_quantity || 0,
          stock_enabled: true,
          stock_unit: body?.unit || existingProduct?.stock_unit || 'un',
          min_stock: body?.min_quantity ?? existingProduct?.min_stock ?? 0,
          cost_price: body?.cost_per_unit ?? existingProduct?.cost_price ?? 0,
          description: existingProduct?.description || '',
        });
        const saveProductResult = withDbGuard(() => db.saveProduct(productPayload));
        if (!saveProductResult?.success) {
          sendJson(response, 400, { success: false, error: saveProductResult?.error || 'Não foi possível salvar a mercadoria em produtos.' });
          return;
        }

        const savedProduct = withDbGuard(() => (
          productPayload.id ? db.getProductById(productPayload.id) : db.getProductByCode(code)
        ));
        const stockResult = withDbGuard(() => db.addProductStock(savedProduct?.id, quantityDelta, existingProduct?.id ? 'Entrada de mercadoria pelo celular' : 'Entrada inicial de mercadoria pelo celular'));
        if (!stockResult?.success) {
          sendJson(response, 400, { success: false, error: stockResult?.error || 'Não foi possível adicionar estoque da mercadoria.' });
          return;
        }

        broadcastProductsChanged({ source: 'mobile-stock-product', productCode: code, productName: productPayload.name });
        broadcastInventoryChanged({ source: 'mobile-stock-product', itemCode: code, itemName: productPayload.name });
        sendJson(response, 200, { success: true, result: stockResult });
        return;
      }

      const existingItem = withDbGuard(() => {
        const itemById = body?.id ? db.getStockItemById(body.id) : null;
        return itemById || db.getStockItemByCode(code);
      });

      const duplicatedProduct = withDbGuard(() => db.getProductByCode(code));
      if (duplicatedProduct?.id) {
        sendJson(response, 400, { success: false, error: 'Este código já pertence a um produto vendido. Use o tipo Mercadoria para somar estoque nele.' });
        return;
      }

      const stockItemPayload = {
        id: existingItem?.id || null,
        code: code || existingItem?.code,
        name: body?.name || existingItem?.name,
        category: body?.category ?? existingItem?.category,
        kind,
        unit: existingItem?.unit || body?.unit || 'un',
        quantity: existingItem?.quantity || 0,
        min_quantity: body?.min_quantity ?? existingItem?.min_quantity ?? 0,
        cost_per_unit: body?.cost_per_unit ?? existingItem?.cost_per_unit ?? 0,
      };

      const saveResult = withDbGuard(() => db.saveStockItem(stockItemPayload));
      if (!saveResult?.success) {
        sendJson(response, 400, { success: false, error: saveResult?.error || 'Não foi possível salvar item de estoque.' });
        return;
      }

      const savedItem = withDbGuard(() => (
        stockItemPayload.id ? db.getStockItemById(stockItemPayload.id) : db.getStockItemByCode(stockItemPayload.code)
      ));
      const stockResult = withDbGuard(() => db.addStockItemQuantity(savedItem?.id, quantityDelta, existingItem?.id ? 'Entrada pelo celular' : 'Entrada inicial pelo celular'));
      if (!stockResult?.success) {
        sendJson(response, 400, { success: false, error: stockResult?.error || 'Não foi possível adicionar estoque.' });
        return;
      }

      broadcastInventoryChanged({ source: 'mobile-stock', itemCode: stockItemPayload.code, itemName: stockItemPayload.name });
      sendJson(response, 200, { success: true, result: stockResult });
      return;
    }

    if (request.method === 'POST' && requestUrl.pathname === '/api/mobile-catalog/products') {
      const bodyText = await readRequestBody(request);
      const body = JSON.parse(bodyText || '{}');
      const type = String(body?.type || '').trim();
      const stockOperation = String(body?.stock_operation || '').trim().toLowerCase();

      if (stockOperation === 'add') {
        const adjustmentQuantity = normalizeMobileCatalogPrice(body?.stock_adjustment_quantity ?? body?.stock_quantity);
        if (!Number.isFinite(adjustmentQuantity) || adjustmentQuantity <= 0) {
          sendJson(response, 400, { success: false, error: 'Informe uma quantidade válida para adicionar ao estoque.' });
          return;
        }

        const existingProduct = withDbGuard(() => {
          const productById = body?.id ? db.getProductById(body.id) : null;
          return productById || db.getProductByCode(body?.code);
        });

        if (existingProduct?.id) {
          const updatePayload = sanitizeProductPayload({
            id: existingProduct.id,
            code: body?.code || existingProduct.code,
            name: body?.name || existingProduct.name,
            type: type || existingProduct.type,
            size: body?.size || existingProduct.size,
            price: body?.price ?? existingProduct.price,
            stock_quantity: existingProduct.stock_quantity ?? 0,
            stock_enabled: true,
            stock_unit: body?.stock_unit || existingProduct.stock_unit || 'un',
            min_stock: body?.min_stock ?? existingProduct.min_stock ?? 2,
            cost_price: body?.cost_price ?? existingProduct.cost_price ?? 0,
            description: body?.description ?? existingProduct.description,
          });
          const updateResult = withDbGuard(() => db.saveProduct(updatePayload));
          if (!updateResult?.success) {
            sendJson(response, 400, { success: false, error: updateResult?.error || 'Não foi possível atualizar produto.' });
            return;
          }

          const stockResult = withDbGuard(() => db.addProductStock(existingProduct.id, adjustmentQuantity, 'Entrada pelo celular'));
          if (!stockResult?.success) {
            sendJson(response, 400, { success: false, error: stockResult?.error || 'Não foi possível adicionar estoque.' });
            return;
          }

          broadcastProductsChanged({ source: 'mobile-stock', productCode: updatePayload.code, productName: updatePayload.name });
          sendJson(response, 200, { success: true, result: stockResult });
          return;
        }

        const createPayload = sanitizeProductPayload({
          id: null,
          code: body?.code,
          name: body?.name,
          type,
          size: type === 'pizza' ? body?.size : type === 'adicional' ? 'tradicional' : null,
          price: normalizeMobileCatalogPrice(body?.price),
          stock_quantity: 0,
          stock_enabled: true,
          stock_unit: body?.stock_unit || 'un',
          min_stock: body?.min_stock ?? 2,
          cost_price: body?.cost_price ?? 0,
          description: body?.description,
        });
        const createResult = withDbGuard(() => db.saveProduct(createPayload));
        if (!createResult?.success) {
          sendJson(response, 400, { success: false, error: createResult?.error || 'Não foi possível salvar produto.' });
          return;
        }

        const createdProduct = withDbGuard(() => db.getProductByCode(createPayload.code));
        const stockResult = withDbGuard(() => db.addProductStock(createdProduct?.id, adjustmentQuantity, 'Entrada inicial pelo celular'));
        if (!stockResult?.success) {
          sendJson(response, 400, { success: false, error: stockResult?.error || 'Não foi possível adicionar estoque inicial.' });
          return;
        }

        broadcastProductsChanged({ source: 'mobile-stock', productCode: createPayload.code, productName: createPayload.name });
        sendJson(response, 200, { success: true, result: stockResult });
        return;
      }

      const payload = sanitizeProductPayload({
        id: body?.id,
        code: body?.code,
        name: body?.name,
        type,
        size: type === 'pizza' ? body?.size : type === 'adicional' ? 'tradicional' : null,
        price: normalizeMobileCatalogPrice(body?.price),
        stock_quantity: normalizeMobileCatalogPrice(body?.stock_quantity),
        stock_enabled: body?.stock_enabled !== false,
        stock_unit: body?.stock_unit || 'un',
        min_stock: body?.min_stock ?? 2,
        cost_price: body?.cost_price ?? 0,
        description: body?.description,
      });
      const result = withDbGuard(() => db.saveProduct(payload));

      if (!result?.success) {
        sendJson(response, 400, { success: false, error: result?.error || 'Não foi possível salvar produto.' });
        return;
      }

      broadcastProductsChanged({ source: 'mobile-catalog', productCode: payload.code, productName: payload.name });
      sendJson(response, 200, { success: true, result });
      return;
    }

    sendJson(response, 404, { success: false, error: 'Rota não encontrada.' });
  } catch (error) {
    logError('Falha no cadastro mobile de produto', error);
    sendJson(response, 500, { success: false, error: error.message || 'Erro interno no cadastro mobile.' });
  }
}

async function ensureMobileCatalogServer() {
  if (mobileCatalogServer && mobileCatalogServer.listening && mobileCatalogServerPort) {
    return { success: true, port: mobileCatalogServerPort };
  }

  if (mobileCatalogServerStarting) {
    return await mobileCatalogServerStarting;
  }

  mobileCatalogServerStarting = new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      handleMobileCatalogRequest(request, response).catch((error) => {
        logError('Falha inesperada no servidor mobile de produtos', error);
        sendJson(response, 500, { success: false, error: 'Erro interno no servidor mobile.' });
      });
    });

    server.on('error', (error) => {
      logError('Falha ao iniciar servidor mobile de produtos', error);
      mobileCatalogServer = null;
      mobileCatalogServerPort = 0;
      resolve({ success: false, error: error.message });
    });

    server.listen(0, '0.0.0.0', () => {
      const address = server.address();
      mobileCatalogServer = server;
      mobileCatalogServerPort = Number(address?.port || 0);
      log(`Servidor mobile de produtos iniciado na porta ${mobileCatalogServerPort}.`);
      resolve({ success: true, port: mobileCatalogServerPort });
    });
  }).finally(() => {
    mobileCatalogServerStarting = null;
  });

  return await mobileCatalogServerStarting;
}

async function createMobileCatalogSession(options = {}) {
  if (!dbReady || !db) {
    return { success: false, error: 'Banco não inicializado.' };
  }

  const serverResult = await ensureMobileCatalogServer();
  if (!serverResult.success) {
    return serverResult;
  }

  cleanupMobileCatalogSessions();
  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + MOBILE_CATALOG_SESSION_MS;
  const mode = options?.mode === 'stock' ? 'stock' : 'catalog';
  mobileCatalogSessions.set(token, { createdAt: Date.now(), expiresAt, mode });

  const hosts = getLocalNetworkHosts();
  const localUrls = hosts.map((host) => `http://${host}:${serverResult.port}/mobile-catalog?token=${token}&mode=${mode}`);
  const scannerUrls = localUrls.map((localUrl) => buildMobileCatalogScannerUrl(localUrl));
  return {
    success: true,
    mode,
    url: scannerUrls[0] || localUrls[0],
    urls: scannerUrls.length ? scannerUrls : localUrls,
    scannerUrl: scannerUrls[0] || '',
    scannerUrls,
    localUrl: localUrls[0] || '',
    localUrls,
    token,
    expiresAt: new Date(expiresAt).toISOString(),
    port: serverResult.port,
  };
}

function restoreMainWindowAfterBackgroundWork() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  try {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
    if (!mainWindow.isFocused()) {
      mainWindow.focus();
    }
  } catch (error) {
    // Ignora falhas transitórias de foco da janela.
  }
}

function resolveWindowIconPath() {
  if (isDev) {
    return path.join(app.getAppPath(), 'build', iconFileName);
  }

  return path.join(process.resourcesPath, 'build', iconFileName);
}

function resolveBuildAssetPath(fileName) {
  if (isDev) {
    return path.join(app.getAppPath(), 'build', fileName);
  }

  const directPath = path.join(process.resourcesPath, 'build', fileName);
  if (fs.existsSync(directPath)) {
    return directPath;
  }

  return path.join(process.resourcesPath, 'app.asar.unpacked', 'build', fileName);
}

function getClientProfilePath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar.unpacked', 'build', 'client-profile.json');
  }

  return path.join(app.getAppPath(), 'build', 'client-profile.json');
}

function getClientProfile() {
  try {
    const raw = fs.readFileSync(getClientProfilePath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CLIENT_PROFILE,
      ...parsed,
      motoboyFeesOnly: Boolean(parsed?.motoboyFeesOnly),
      lockMotoboyCalculationMode: Boolean(parsed?.lockMotoboyCalculationMode),
    };
  } catch (error) {
    return { ...DEFAULT_CLIENT_PROFILE };
  }
}

function normalizeMotoboyConfig(config) {
  const clientProfile = getClientProfile();
  return {
    calculationMode: clientProfile.motoboyFeesOnly
      ? 'fees_only'
      : config?.calculationMode === 'fees_only'
        ? 'fees_only'
        : 'fixed_plus_fees',
    minimumFixedPay: Number(config?.minimumFixedPay) || 75,
    dailyFixedRate: Number(config?.dailyFixedRate) || 60,
    minimumDeliveriesThreshold: Number(config?.minimumDeliveriesThreshold) || 5,
  };
}

function normalizePrinterConfig(config = {}) {
  const paperWidthRaw = Number(config?.paperWidthMm);
  const paperWidthMm = paperWidthRaw === 58 ? 58 : 80;
  return {
    ...DEFAULT_PRINTER_CONFIG,
    ...config,
    printerName: String(config?.printerName || '').trim(),
    paperWidthMm,
  };
}

function runPowerShell(command, env = {}) {
  return new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
      windowsHide: true,
      env: {
        ...process.env,
        ...env,
      },
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('close', (code) => {
      resolve({
        success: code === 0,
        code,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
    child.on('error', (error) => {
      resolve({
        success: false,
        code: -1,
        stdout: '',
        stderr: error.message,
      });
    });
  });
}

async function sendRawBytesToPrinter(printerName, bytes) {
  if (process.platform !== 'win32') {
    return { success: false, error: 'A abertura de gaveta está disponível apenas no Windows.' };
  }

  const normalizedPrinterName = String(printerName || '').trim();
  if (!normalizedPrinterName) {
    return { success: false, error: 'Selecione uma impressora nas configurações antes de abrir a gaveta.' };
  }

  const script = `
$ErrorActionPreference = 'Stop'
$printerName = $env:ATHOS_PRINTER_NAME
$payload = [Convert]::FromBase64String($env:ATHOS_PRINTER_PAYLOAD)
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class AthosRawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
  }

  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

  [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool ClosePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

  [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

  public static void SendBytes(string printerName, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) {
      throw new Exception("Nao foi possivel abrir a impressora.");
    }

    IntPtr unmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
    try {
      Marshal.Copy(bytes, 0, unmanagedBytes, bytes.Length);
      DOCINFOA docInfo = new DOCINFOA();
      docInfo.pDocName = "Athos Abrir Gaveta";
      docInfo.pDataType = "RAW";

      if (!StartDocPrinter(hPrinter, 1, docInfo)) throw new Exception("Nao foi possivel iniciar documento RAW.");
      try {
        if (!StartPagePrinter(hPrinter)) throw new Exception("Nao foi possivel iniciar pagina RAW.");
        try {
          int written;
          if (!WritePrinter(hPrinter, unmanagedBytes, bytes.Length, out written) || written != bytes.Length) {
            throw new Exception("Nao foi possivel enviar comando para a gaveta.");
          }
        } finally {
          EndPagePrinter(hPrinter);
        }
      } finally {
        EndDocPrinter(hPrinter);
      }
    } finally {
      Marshal.FreeCoTaskMem(unmanagedBytes);
      ClosePrinter(hPrinter);
    }
  }
}
"@
[AthosRawPrinter]::SendBytes($printerName, $payload)
`;

  const result = await runPowerShell(script, {
    ATHOS_PRINTER_NAME: normalizedPrinterName,
    ATHOS_PRINTER_PAYLOAD: Buffer.from(bytes).toString('base64'),
  });

  if (!result.success) {
    return { success: false, error: result.stderr || result.stdout || 'Falha ao abrir a gaveta.' };
  }

  return { success: true };
}

async function openCashDrawer(printerConfig = null) {
  const normalizedPrinterConfig = normalizePrinterConfig(printerConfig || {});
  return sendRawBytesToPrinter(normalizedPrinterConfig.printerName, CASH_DRAWER_OPEN_BYTES);
}

async function printHtmlSilently(html, printerConfig = {}) {
  const normalizedPrinterConfig = normalizePrinterConfig(printerConfig);
  const paperWidthMicrons = normalizedPrinterConfig.paperWidthMm * 1000;
  const printWindow = new BrowserWindow({
    show: false,
    width: 1100,
    height: 1600,
    focusable: false,
    skipTaskbar: true,
    minimizable: false,
    maximizable: false,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  try {
    await printWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(html)}`);
    await printWindow.webContents.executeJavaScript(`
      new Promise((resolve) => {
        const finish = () => requestAnimationFrame(() => requestAnimationFrame(resolve));
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(finish).catch(finish);
        } else {
          finish();
        }
      });
    `);
    await new Promise((resolve) => setTimeout(resolve, 250));

    await new Promise((resolve, reject) => {
      printWindow.webContents.print(
        {
          silent: true,
          printBackground: true,
          scaleFactor: 96,
          pageSize: {
            width: paperWidthMicrons,
            height: 300000,
          },
          deviceName: normalizedPrinterConfig.printerName || undefined,
          margins: {
            marginType: 'none',
          },
        },
        (success, failureReason) => {
          if (!success) {
            reject(new Error(failureReason || 'Falha ao enviar a impressao'));
            return;
          }

          resolve();
        }
      );
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  } finally {
    if (!printWindow.isDestroyed()) {
      printWindow.close();
    }

    // Garante que o app principal recupere foco após qualquer ciclo de impressão.
    setTimeout(() => {
      restoreMainWindowAfterBackgroundWork();
    }, 60);
  }
}

function normalizeOnlineOrdersConfig(config = {}) {
  const enabled = Boolean(config?.enabled);
  const apiBaseUrl = String(config?.apiBaseUrl || '').trim().replace(/\/+$/, '');
  const storeId = String(config?.storeId || '').trim();
  const storeToken = String(config?.storeToken || '').trim();
  const autoPrint = config?.autoPrint === undefined ? true : Boolean(config.autoPrint);
  const pollIntervalSecondsRaw = Number(config?.pollIntervalSeconds);
  const pollIntervalSeconds = Number.isFinite(pollIntervalSecondsRaw) && pollIntervalSecondsRaw >= 5
    ? Math.floor(pollIntervalSecondsRaw)
    : ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS;

  return {
    enabled,
    apiBaseUrl,
    storeId,
    storeToken,
    autoPrint,
    pollIntervalSeconds,
  };
}

function validateOnlineOrdersConfig(config = {}) {
  if (!config.enabled) {
    return null;
  }

  if (!config.apiBaseUrl) {
    return 'Informe a URL base da API de pedidos online.';
  }

  try {
    const parsed = new URL(config.apiBaseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return 'A URL da API de pedidos online precisa usar http ou https.';
    }
  } catch {
    return 'A URL da API de pedidos online é inválida.';
  }

  if (!config.storeId) {
    return 'Informe o ID da loja para os pedidos online.';
  }

  if (!config.storeToken) {
    return 'Informe o token da loja para os pedidos online.';
  }

  return null;
}

async function requestMotoboyPairingCode() {
  const config = getOnlineOrdersConfig();
  const validationError = validateOnlineOrdersConfig({
    ...config,
    enabled: true,
  });

  if (validationError) {
    return { success: false, error: validationError };
  }

  const response = await fetch(`${config.apiBaseUrl}/internal/motoboy/pairing/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.storeToken}`,
    },
    body: JSON.stringify({
      storeId: config.storeId,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    return {
      success: false,
      error: payload?.error || `HTTP ${response.status} ao criar pareamento do motoboy.`,
    };
  }

  return {
    success: true,
    pairing: {
      storeId: payload.storeId || config.storeId,
      storeName: payload.storeName || 'Athos',
      code: payload.code,
      expiresAt: payload.expiresAt,
      expiresInSeconds: payload.expiresInSeconds,
      pairingUrl: payload.pairingUrl,
      qrPayload: payload.qrPayload,
    },
  };
}

async function requestMotoboyLocation() {
  const config = getOnlineOrdersConfig();
  const validationError = validateOnlineOrdersConfig({
    ...config,
    enabled: true,
  });

  if (validationError) {
    return { success: false, error: validationError };
  }

  const query = new URLSearchParams({ storeId: config.storeId });
  const response = await fetch(`${config.apiBaseUrl}/internal/motoboy/location?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${config.storeToken}`,
    },
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    return {
      success: false,
      error: payload?.error || `HTTP ${response.status} ao buscar localização do motoboy.`,
    };
  }

  return {
    success: true,
    location: payload.location || null,
  };
}

function getOnlineOrdersConfig() {
  const fallback = { ...ONLINE_ORDERS_DEFAULT_CONFIG };

  if (!dbReady || !db) {
    return normalizeOnlineOrdersConfig(fallback);
  }

  const saved = db.getSetting('online_orders_config') || {};
  const merged = {
    ...fallback,
    ...saved,
  };
  return normalizeOnlineOrdersConfig(merged);
}

function ensureAthosTu8tzOnlineOrdersConfig() {
  if (!dbReady || !db) return;

  const savedRaw = db.getSetting('online_orders_config') || {};
  const saved = normalizeOnlineOrdersConfig(savedRaw);
  const next = { ...saved };
  let changed = false;

  if (!saved.apiBaseUrl) {
    next.apiBaseUrl = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.apiBaseUrl;
    changed = true;
  }
  if (!saved.storeId) {
    next.storeId = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.storeId;
    changed = true;
  }
  if (!saved.storeToken) {
    next.storeToken = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.storeToken;
    changed = true;
  }
  if (savedRaw.enabled === undefined) {
    next.enabled = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.enabled;
    changed = true;
  }
  if (savedRaw.autoPrint === undefined) {
    next.autoPrint = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.autoPrint;
    changed = true;
  }
  if (savedRaw.pollIntervalSeconds === undefined) {
    next.pollIntervalSeconds = ATHOS_TU8TZ_ONLINE_ORDERS_CONFIG.pollIntervalSeconds;
    changed = true;
  }

  if (changed) {
    db.setSetting('online_orders_config', normalizeOnlineOrdersConfig(next));
    db.save();
    log('Configuracao online ATHOS-TU8TZ completada sem substituir dados existentes.');
  }
}

function getDateKeyOffset(daysOffset = 0) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysOffset);
  return date.toISOString().slice(0, 10);
}

function buildMotoboyDeliverySyncPayload(days = 15) {
  if (!dbReady || !db) return [];

  const deliveries = [];
  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const date = getDateKeyOffset(offset);
    const details = db.getDeliveryDetailsByDay(date);
    details.forEach((entry, index) => {
      deliveries.push({
        id: `${entry.source_type || 'entry'}-${entry.order_id || `${date}-${index}`}`,
        date,
        time: String(entry.entry_time || '').slice(0, 5),
        address: entry.address || 'Endereco nao informado',
        fee: Number(entry.delivery_fee || 0),
        tip: Number(entry.tip_amount || 0),
        source: entry.source_type === 'order'
          ? 'Athos PDV'
          : entry.source || (entry.source_type === 'tip' ? 'Caixinha manual' : 'Rota por fora'),
        status: entry.source_type === 'tip' ? 'caixinha' : 'entregue',
      });
    });
  }

  return deliveries;
}

async function syncMotoboyDeliveriesToCloud(reason = 'manual') {
  if (motoboyDeliveriesSyncInFlight || !dbReady || !db) return;

  const config = getOnlineOrdersConfig();
  const validationError = validateOnlineOrdersConfig({ ...config, enabled: true });
  if (validationError) return;

  motoboyDeliveriesSyncInFlight = true;
  try {
    const deliveries = buildMotoboyDeliverySyncPayload(15);
    const response = await fetch(`${config.apiBaseUrl}/internal/motoboy/deliveries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.storeToken}`,
      },
      body: JSON.stringify({
        storeId: config.storeId,
        deliveries,
        motoboyConfig: normalizeMotoboyConfig(db.getSetting('motoboy_config')),
        reason,
      }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error || `HTTP ${response.status}`);
    }

    log(`Entregas do motoboy sincronizadas: ${payload.total || deliveries.length}.`);
  } catch (error) {
    logError('Falha ao sincronizar entregas do motoboy', error);
  } finally {
    motoboyDeliveriesSyncInFlight = false;
  }
}

function scheduleMotoboyDeliveriesSync(reason = 'change', delayMs = 1500) {
  if (motoboyDeliveriesSyncTimer) {
    clearTimeout(motoboyDeliveriesSyncTimer);
  }

  motoboyDeliveriesSyncTimer = setTimeout(() => {
    motoboyDeliveriesSyncTimer = null;
    syncMotoboyDeliveriesToCloud(reason);
  }, delayMs);
}

function formatCurrencyBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const WHATSAPP_BOT_TRIGGER_REGEX = /^(pedido|cardapio|cardápio|menu|oi bot|ola bot|olá bot|oi|ola|olá|quero pedir)$/i;
const WHATSAPP_BOT_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const WHATSAPP_BOT_TYPE_LABELS = {
  pizza: 'Pizzas',
  lanche: 'Lanches',
  espetinho: 'Espetinhos',
  porcao: 'Porções',
  feijoada: 'Feijoadas',
  bebida: 'Bebidas',
  adicional: 'Extras',
};
const whatsappOrderSessions = new Map();
const WHATSAPP_BOT_CONFIRM_REGEX = /\b(confirmar|finalizar|fechar pedido|pode fechar|pode finalizar|ok pode fechar|isso mesmo|tudo certo)\b/i;
const WHATSAPP_BOT_NEGATIVE_REGEX = /\b(nao|não|n|mais nada|so isso|só isso|fechar|finalizar|encerrar)\b/i;
const WHATSAPP_BOT_ADDRESS_HINT_REGEX = /\b(rua|r\.|avenida|av\.|travessa|alameda|estrada|numero|nº|bairro|casa|apto|apartamento|condominio|condomínio)\b/i;
const DEFAULT_MENU_IMAGE_PATH = String(process.env.WHATSAPP_MENU_IMAGE_PATH || 'C:\\Users\\lsant\\Downloads\\cardapio.jpeg').trim();

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanWhatsappPhone(rawFrom) {
  return String(rawFrom || '').replace(/@c\.us$/i, '').replace(/\D/g, '');
}

function removeExpiredWhatsappSessions() {
  const now = Date.now();
  for (const [phone, session] of whatsappOrderSessions.entries()) {
    if (!session?.updatedAt || now - session.updatedAt > WHATSAPP_BOT_SESSION_TTL_MS) {
      whatsappOrderSessions.delete(phone);
    }
  }
}

function createWhatsappSession(chatId, customerPhone) {
  return {
    phone: customerPhone || '',
    chatId,
    stage: 'collecting_details',
    customerName: '',
    orderType: 'delivery',
    paymentMethod: '',
    changeFor: null,
    cep: '',
    addressBase: '',
    addressNumber: '',
    addressComplement: '',
    address: '',
    deliveryFee: 0,
    deliveryDistanceKm: null,
    cart: [],
    categories: [],
    selectedCategoryIndex: -1,
    selectedProducts: [],
    menuImageSent: false,
    updatedAt: Date.now(),
  };
}

function getWhatsappBotMenuData() {
  const products = withDbGuard(() => db.getAllProducts());
  const grouped = new Map();

  for (const product of products) {
    const key = String(product?.type || '').trim();
    if (!key) continue;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(product);
  }

  const categories = Array.from(grouped.entries()).map(([type, items]) => {
    items.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
    return {
      type,
      label: WHATSAPP_BOT_TYPE_LABELS[type] || type,
      products: items,
    };
  });

  categories.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  return categories;
}

async function sendWhatsappBotMessage(incoming, session, text) {
  const message = String(text || '').trim();
  if (!message) {
    return { success: false, error: 'Mensagem vazia' };
  }

  if (incoming?.reply) {
    const replied = await incoming.reply(message);
    if (replied?.success) {
      return replied;
    }
  }

  return sendWhatsappMessage(session?.chatId || incoming?.from || '', message);
}

async function sendWhatsappMenuImage(incoming, session) {
  if (!DEFAULT_MENU_IMAGE_PATH || session?.menuImageSent) {
    return { success: false, skipped: true };
  }

  try {
    const result = await sendWhatsappImageFromFile(
      session?.chatId || incoming?.from || '',
      DEFAULT_MENU_IMAGE_PATH,
      'Segue nosso cardápio 👇'
    );
    if (result?.success) {
      session.menuImageSent = true;
    }
    return result;
  } catch {
    return { success: false };
  }
}

function buildWhatsappCategoriesText(categories) {
  const lines = categories.map((category) => `${category.label}: ${category.products.length} item(ns)`);
  return [
    '📚 *Cardápio por categorias:*',
    ...lines,
    '',
    'Me diga o item que você quer e a quantidade.',
  ].join('\n');
}

function buildWhatsappMenuPreview(categories) {
  const lines = [];
  for (const category of categories) {
    const productsPreview = category.products.slice(0, 6);
    for (const product of productsPreview) {
      lines.push(`• ${formatProductForCart(product)} — ${formatCurrencyBRL(product.price)}`);
    }
  }

  const compactLines = lines.slice(0, 30);
  return [
    '🧾 *Cardápio disponível agora:*',
    ...compactLines,
    lines.length > compactLines.length ? '... e mais itens no cardápio.' : null,
    '',
    'Me diga o item desejado que eu já adiciono no seu pedido.',
  ].filter(Boolean).join('\n');
}

function formatProductForCart(product) {
  const size = String(product?.size || '').trim();
  if (size) {
    const sizeLabel = size === 'tradicional' ? 'tradicional' : size;
    return `${product.name} (${sizeLabel})`;
  }
  return String(product?.name || 'Produto');
}

function buildWhatsappProductsText(session) {
  const category = session.categories[session.selectedCategoryIndex];
  if (!category) {
    return 'Categoria inválida. Digite novamente, por exemplo *C1*.';
  }

  const maxItems = 20;
  const selectedProducts = category.products.slice(0, maxItems);
  session.selectedProducts = selectedProducts;

  const lines = selectedProducts.map((product, index) => {
    const label = formatProductForCart(product);
    return `${index + 1}. ${label} — ${formatCurrencyBRL(product.price)}`;
  });

  const hasMore = category.products.length > maxItems;
  return [
    `🍽️ *${category.label}*`,
    ...lines,
    hasMore ? `... e mais ${category.products.length - maxItems} item(ns).` : '',
    '',
    'Para adicionar, digite: *A1 1* (item 1, qtd 1)',
  ].filter(Boolean).join('\n');
}

function buildWhatsappCartText(session) {
  if (!session.cart.length) {
    return '🛒 Seu carrinho ainda está vazio.';
  }

  const lines = session.cart.map((item, index) => {
    const total = item.quantity * item.unitPrice;
    return `${index + 1}. ${item.quantity}x ${item.productName} — ${formatCurrencyBRL(total)}`;
  });
  const subtotal = session.cart.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const total = subtotal + Number(session.deliveryFee || 0);

  return [
    '🛒 *Carrinho atual*',
    ...lines,
    '',
    `Subtotal: ${formatCurrencyBRL(subtotal)}`,
    session.orderType === 'delivery' ? `Taxa entrega: ${formatCurrencyBRL(session.deliveryFee || 0)}` : null,
    `Total parcial: ${formatCurrencyBRL(total)}`,
  ].filter(Boolean).join('\n');
}

function buildWhatsappOrderSummary(session) {
  const subtotal = session.cart.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const deliveryFee = session.orderType === 'delivery' ? Number(session.deliveryFee || 0) : 0;
  const total = subtotal + deliveryFee;
  const items = session.cart.map((item) => `${item.quantity}x ${item.productName}`).join(', ');
  const paymentLabelMap = {
    pix: 'PIX',
    dinheiro: 'Dinheiro',
    cartao_credito: 'Cartão crédito',
    cartao_debito: 'Cartão débito',
  };
  const paymentLabel = paymentLabelMap[session.paymentMethod] || session.paymentMethod || '-';

  return [
    '🧾 *Comanda do seu pedido*',
    `Cliente: ${session.customerName}`,
    `Tipo: ${session.orderType === 'delivery' ? 'Delivery' : 'Balcão'}`,
    `Itens: ${items}`,
    `Subtotal: ${formatCurrencyBRL(subtotal)}`,
    session.orderType === 'delivery' ? `Taxa: ${formatCurrencyBRL(deliveryFee)}` : null,
    `Total: ${formatCurrencyBRL(total)}`,
    `Pagamento: ${paymentLabel}`,
    session.changeFor ? `Troco para: ${formatCurrencyBRL(session.changeFor)}` : null,
    session.orderType === 'delivery' ? `Endereço: ${session.address}` : null,
    '',
    'Se quiser algo mais, me avisa.',
    'Se estiver tudo certo, me confirme com: *confirmar pedido*.',
  ].filter(Boolean).join('\n');
}

function mapWhatsappPayment(value) {
  const normalized = normalizeText(value);
  if (normalized.includes('pix')) return 'pix';
  if (normalized.includes('dinheiro')) return 'dinheiro';
  if (normalized.includes('credito') || normalized.includes('cartao de credito') || normalized.includes('cartao credito')) return 'cartao_credito';
  if (normalized.includes('debito') || normalized.includes('cartao de debito') || normalized.includes('cartao debito')) return 'cartao_debito';
  return '';
}

function extractNameFromMessage(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';

  const explicit = raw.match(/(?:meu nome(?: e| é)?|sou)\s+(.+)/i);
  const candidate = (explicit?.[1] || raw).trim();
  if (!candidate) return '';

  const limited = candidate.replace(/[^\p{L}\s'-]/gu, '').trim().slice(0, 80);
  if (limited.length < 2) return '';
  return limited;
}

function detectOrderTypeFromText(text) {
  const normalized = normalizeText(text);
  if (/\b(balcao|balcaoo|retirada|retirar no local)\b/i.test(normalized)) return 'balcao';
  if (/\b(delivery|entrega|entregar|motoboy)\b/i.test(normalized)) return 'delivery';
  return '';
}

function looksLikeAddress(text) {
  const raw = String(text || '').trim();
  return WHATSAPP_BOT_ADDRESS_HINT_REGEX.test(raw) || (raw.includes(',') && /\d/.test(raw));
}

function parseQuantityFromText(text) {
  const normalized = normalizeText(text);
  if (!normalized) return 1;

  const numberWords = new Map([
    ['um', 1],
    ['uma', 1],
    ['dois', 2],
    ['duas', 2],
    ['tres', 3],
    ['três', 3],
    ['quatro', 4],
    ['cinco', 5],
    ['seis', 6],
    ['sete', 7],
    ['oito', 8],
    ['nove', 9],
    ['dez', 10],
  ]);

  const addressTokenMatch = normalized.match(/\b(entrega|entregar|endereco|endereço|rua|avenida|av\.|travessa|alameda|estrada|bairro|numero|nº|cep)\b/);
  const productScopeText = addressTokenMatch
    ? normalized.slice(0, Math.max(0, addressTokenMatch.index || 0))
    : normalized;

  const explicitNumericMatch = productScopeText.match(/\b(\d{1,2})\s*(x|un|unidade|unidades|pizza|pizzas|lanche|lanches|item|itens)\b/);
  if (explicitNumericMatch) {
    return Math.max(1, Number(explicitNumericMatch[1] || 1));
  }

  const explicitWordMatch = productScopeText.match(/\b(um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|dez)\s+(pizza|pizzas|lanche|lanches|item|itens)\b/);
  if (explicitWordMatch) {
    return numberWords.get(explicitWordMatch[1]) || 1;
  }

  const isolatedNumericPrefix = productScopeText.match(/^\s*(\d{1,2})\b/);
  if (isolatedNumericPrefix) {
    return Math.max(1, Number(isolatedNumericPrefix[1] || 1));
  }

  const isolatedWordPrefix = productScopeText.match(/^\s*(um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|dez)\b/);
  if (isolatedWordPrefix) {
    return numberWords.get(isolatedWordPrefix[1]) || 1;
  }

  return 1;
}

function findBestProductByMessage(session, text) {
  const normalizedMessage = normalizeText(text);
  const allProducts = (session?.categories || []).flatMap((category) => category.products || []);
  if (!allProducts.length) return null;

  let bestProduct = null;
  let bestScore = 0;

  for (const product of allProducts) {
    const productName = normalizeText(product?.name || '');
    const productSize = normalizeText(product?.size || '');
    const fullName = `${productName} ${productSize}`.trim();
    let score = 0;

    if (fullName && normalizedMessage.includes(fullName)) {
      score = 100 + fullName.length;
    } else if (productName && normalizedMessage.includes(productName)) {
      score = 80 + productName.length;
    } else {
      const tokens = productName.split(/\s+/).filter((token) => token.length > 2);
      const hits = tokens.filter((token) => normalizedMessage.includes(token)).length;
      score = hits * 12;
      if (productSize && normalizedMessage.includes(productSize)) {
        score += 8;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestProduct = product;
    }
  }

  if (bestScore < 12) {
    return null;
  }

  return bestProduct;
}

function updateSessionAddressFromMessage(session, text) {
  let changed = false;
  const cep = normalizeDigits(text);
  if (cep.length === 8 && session.cep !== cep) {
    session.cep = cep;
    changed = true;
  }
  if (looksLikeAddress(text)) {
    const nextAddress = String(text || '').trim().slice(0, 180);
    if (nextAddress && session.address !== nextAddress) {
      session.address = nextAddress;
      changed = true;
    }
  }
  return changed;
}

function shouldShowMenu(normalizedText) {
  return /\b(cardapio|cardápio|menu|opcoes|opções|sabores|itens)\b/i.test(normalizedText);
}

function isRemovalIntent(normalizedText) {
  return /\b(remover|retirar|tirar|apagar)\b/i.test(normalizedText);
}

function isCartIntent(normalizedText) {
  return /\b(carrinho|comanda|resumo)\b/i.test(normalizedText);
}

function isFinalizeIntent(normalizedText) {
  return /\b(finalizar|fechar pedido|encerrar|concluir)\b/i.test(normalizedText);
}

function isQuantityCorrectionIntent(normalizedText) {
  return /\b(so|só)\s*(uma|1)\s*(pizza|lanche|item)?\b/i.test(normalizedText)
    || /\b(nao|não)\s*(duas|2)\b/i.test(normalizedText)
    || /\b(apenas)\s*(uma|1)\b/i.test(normalizedText);
}

function isAlreadyOrderedIntent(normalizedText) {
  return /\b(ja pedi|já pedi|ja falei|já falei|como eu disse)\b/i.test(normalizedText);
}

function getNextMissingWhatsappField(session) {
  if (!session?.customerName) return 'name';
  if (!Array.isArray(session?.cart) || session.cart.length === 0) return 'item';
  if (session.orderType === 'delivery' && !String(session.address || '').trim()) return 'address';
  if (!String(session.paymentMethod || '').trim()) return 'payment';
  return '';
}

function buildWhatsappOrderPayloadFromSession(session) {
  const subtotal = session.cart.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const deliveryFee = session.orderType === 'delivery' ? Number(session.deliveryFee || 0) : 0;
  const total = subtotal + deliveryFee;

  return {
    customer_name: session.customerName,
    customer_phone: session.phone,
    customer_cep: session.orderType === 'delivery' ? session.cep : '',
    order_type: session.orderType,
    status: 'preparing',
    total,
    delivery_fee: deliveryFee,
    delivery_distance_km: session.orderType === 'delivery' ? session.deliveryDistanceKm : null,
    payment_method: session.paymentMethod,
    address: session.orderType === 'delivery' ? session.address : '',
    notes: 'Pedido lançado automaticamente via WhatsApp Bot local',
    change_for: session.changeFor,
    items: session.cart.map((item) => ({
      product_id: item.productId,
      product_name: item.productName,
      product_description: item.productDescription || null,
      secondary_product_id: null,
      secondary_product_name: null,
      border_name: null,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      total: item.quantity * item.unitPrice,
      observations: null,
    })),
  };
}

async function handleIncomingWhatsappOrderBotMessage(incoming) {
  if (!incoming || incoming.fromMe) return;
  const rawFrom = String(incoming.from || '');
  if (!rawFrom.includes('@')) return;

  removeExpiredWhatsappSessions();

  const phone = cleanWhatsappPhone(rawFrom);
  const chatId = rawFrom;
  const text = String(incoming.body || '').trim();
  const normalizedText = normalizeText(text);

  if (!phone || !text) return;

  let session = whatsappOrderSessions.get(chatId);
  if (!session) {
    session = createWhatsappSession(chatId, phone);
    session.categories = getWhatsappBotMenuData();
    whatsappOrderSessions.set(chatId, session);
    await sendWhatsappMenuImage(incoming, session);
    await sendWhatsappBotMessage(
      incoming,
      session,
      [
        'Boa Noite, como podemos ajudar você hoje?',
        'Para agilizar, me envie o item desejado, endereço de entrega e forma de pagamento.',
      ].join('\n')
    );
    return;
  }

  if (!session) return;
  session.updatedAt = Date.now();

  if (normalizedText === 'cancelar') {
    whatsappOrderSessions.delete(chatId);
    await sendWhatsappBotMessage(incoming, session, 'Pedido cancelado. Quando quiser, me chama novamente e eu te ajudo com o novo pedido.');
    return;
  }

  if (!session.categories.length) {
    session.categories = getWhatsappBotMenuData();
  }

  if (!session.customerName && !shouldShowMenu(normalizedText)) {
    const nameCandidate = extractNameFromMessage(text);
    if (nameCandidate && nameCandidate.split(/\s+/).length <= 4) {
      session.customerName = nameCandidate;
    }
  }

  const previousPaymentMethod = session.paymentMethod;
  const orderTypeFromText = detectOrderTypeFromText(text);
  if (orderTypeFromText) {
    session.orderType = orderTypeFromText;
    if (orderTypeFromText === 'balcao') {
      session.deliveryFee = 0;
      session.deliveryDistanceKm = null;
      session.address = '';
      session.cep = '';
    }
  }

  let addressChanged = false;
  if (session.orderType === 'delivery') {
    addressChanged = updateSessionAddressFromMessage(session, text);
    if (session.cep && !session.deliveryDistanceKm) {
      try {
        const deliveryConfig = withDbGuard(() => db.getDeliveryConfig());
        const feeResult = await calculateDeliveryByCep(session.cep, deliveryConfig);
        if (feeResult?.success) {
          session.deliveryFee = Number(feeResult.fee || 0);
          session.deliveryDistanceKm = Number(feeResult.distance_km || 0);
          const baseAddress = String(feeResult.address_base || feeResult.address || '').trim();
          if (baseAddress && !session.address) {
            session.address = baseAddress;
          }
        }
      } catch (error) {
        logError('Falha ao calcular taxa no fluxo do WhatsApp', error);
      }
    }
  }

  const payment = mapWhatsappPayment(text);
  if (payment) {
    session.paymentMethod = payment;
  }
  const paymentChanged = Boolean(payment && previousPaymentMethod !== session.paymentMethod);

  if (session.paymentMethod === 'dinheiro') {
    const changeMatch = normalizeText(text).match(/troco\s*(?:para)?\s*(\d+[.,]?\d*)/i);
    if (changeMatch) {
      const changeValue = Number(String(changeMatch[1]).replace(',', '.'));
      if (Number.isFinite(changeValue) && changeValue > 0) {
        session.changeFor = changeValue;
      }
    } else if (/\bsem troco\b/i.test(normalizeText(text))) {
      session.changeFor = null;
    }
  }

  if (isQuantityCorrectionIntent(normalizedText) && session.cart.length === 1) {
    const [firstItem] = session.cart;
    if (firstItem.quantity !== 1) {
      firstItem.quantity = 1;
    }
    await sendWhatsappBotMessage(
      incoming,
      session,
      `Perfeito, ajustei para 1 unidade.\n\n${buildWhatsappCartText(session)}\n\nDeseja algo mais?`
    );
    return;
  }

  if (shouldShowMenu(normalizedText)) {
    await sendWhatsappMenuImage(incoming, session);
    await sendWhatsappBotMessage(incoming, session, 'Te enviei o cardápio. Me fala o item e a quantidade que eu já monto seu pedido.');
    return;
  }

  if (isCartIntent(normalizedText)) {
    await sendWhatsappBotMessage(incoming, session, buildWhatsappCartText(session));
    return;
  }

  if (isRemovalIntent(normalizedText)) {
    const product = findBestProductByMessage(session, text);
    if (!product) {
      await sendWhatsappBotMessage(incoming, session, 'Não consegui identificar qual item remover. Me diga o nome exato do item.');
      return;
    }
    const existing = session.cart.find((item) => item.productId === product.id);
    if (!existing) {
      await sendWhatsappBotMessage(incoming, session, `Esse item ainda não está no pedido: ${formatProductForCart(product)}.`);
      return;
    }
    existing.quantity -= 1;
    if (existing.quantity <= 0) {
      session.cart = session.cart.filter((item) => item.productId !== product.id);
    }
    await sendWhatsappBotMessage(incoming, session, `Pronto, removi 1 unidade de ${formatProductForCart(product)}.\n${buildWhatsappCartText(session)}`);
    return;
  }

  const matchedProduct = findBestProductByMessage(session, text);
  if (matchedProduct) {
    const quantity = parseQuantityFromText(text);
    const productName = formatProductForCart(matchedProduct);
    const unitPrice = Number(matchedProduct.price || 0);
    const existing = session.cart.find((item) => item.productId === matchedProduct.id);

    if (existing && isAlreadyOrderedIntent(normalizedText)) {
      await sendWhatsappBotMessage(
        incoming,
        session,
        `Perfeito, mantive seu pedido como está.\n\n${buildWhatsappCartText(session)}\n\nDeseja algo mais?`
      );
      return;
    }

    if (existing) {
      existing.quantity += quantity;
    } else {
      session.cart.push({
        productId: matchedProduct.id,
        productName,
        productDescription: matchedProduct.description || '',
        unitPrice,
        quantity,
      });
    }

    session.stage = 'awaiting_more_or_confirm';
    await sendWhatsappBotMessage(
      incoming,
      session,
      `Perfeito! Adicionei ${quantity}x ${productName}.\n\n${buildWhatsappCartText(session)}\n\nDeseja algo mais?`
    );
    return;
  }

  if (addressChanged && session.cart.length > 0 && !session.paymentMethod) {
    await sendWhatsappBotMessage(incoming, session, 'Perfeito, endereço anotado. Qual será a forma de pagamento? PIX, dinheiro, crédito ou débito?');
    return;
  }

  if (paymentChanged && session.cart.length > 0) {
    const nextMissing = getNextMissingWhatsappField(session);
    if (!nextMissing) {
      await sendWhatsappBotMessage(incoming, session, `${buildWhatsappOrderSummary(session)}\n\nSe estiver tudo certo, responda: *confirmar pedido*.`);
      return;
    }
    if (nextMissing === 'address') {
      await sendWhatsappBotMessage(incoming, session, 'Perfeito. Agora me envie o endereço completo com número para entrega.');
      return;
    }
  }

  if (isFinalizeIntent(normalizedText) || WHATSAPP_BOT_CONFIRM_REGEX.test(normalizedText) || (session.stage === 'awaiting_more_or_confirm' && WHATSAPP_BOT_NEGATIVE_REGEX.test(normalizedText))) {
    if (!session.customerName) {
      await sendWhatsappBotMessage(incoming, session, 'Antes de fechar, me informe seu nome para identificar o pedido.');
      return;
    }

    if (!session.cart.length) {
      await sendWhatsappBotMessage(incoming, session, 'Seu pedido está vazio ainda. Me diga o item desejado e eu adiciono agora.');
      return;
    }

    if (session.orderType === 'delivery' && !session.address) {
      await sendWhatsappBotMessage(incoming, session, 'Para delivery, preciso do endereço completo com número.');
      return;
    }

    if (!session.paymentMethod) {
      await sendWhatsappBotMessage(incoming, session, 'Qual será a forma de pagamento? Pode ser PIX, dinheiro, crédito ou débito.');
      return;
    }

    if (!WHATSAPP_BOT_CONFIRM_REGEX.test(normalizedText)) {
      await sendWhatsappBotMessage(incoming, session, `${buildWhatsappOrderSummary(session)}\n\nSe estiver tudo certo, responda exatamente: *confirmar pedido*.`);
      return;
    }

    try {
      const payload = buildWhatsappOrderPayloadFromSession(session);
      const sanitizedPayload = sanitizeOrderPayload(payload);
      const saveResult = withDbGuard(() => db.saveOrder(sanitizedPayload));
      if (!saveResult?.success) {
        await sendWhatsappBotMessage(incoming, session, `Não consegui lançar no sistema agora: ${saveResult?.error || 'erro'}`);
        return;
      }
      if (sanitizedPayload.order_type === 'delivery') {
        scheduleMotoboyDeliveriesSync('whatsapp-order');
      }

      let printErrorMessage = '';
      try {
        let printerConfig = { ...DEFAULT_PRINTER_CONFIG };
        try {
          printerConfig = normalizePrinterConfig(db.getSetting('printer_config') || {});
        } catch {
          printerConfig = { ...DEFAULT_PRINTER_CONFIG };
        }
        const ticketHtml = buildOnlineOrderPrintHtml(sanitizedPayload, saveResult.id);
        const printResult = await printHtmlSilently(ticketHtml, printerConfig);
        if (!printResult?.success) {
          printErrorMessage = '\n⚠️ Pedido salvo, mas não consegui imprimir automaticamente.';
        }
      } catch (printError) {
        logError('Falha ao imprimir pedido vindo do WhatsApp', printError);
        printErrorMessage = '\n⚠️ Pedido salvo, mas não consegui imprimir automaticamente.';
      }

      whatsappOrderSessions.delete(chatId);
      await sendWhatsappBotMessage(
        incoming,
        session,
        `Pedido confirmado com sucesso ✅\nNúmero do pedido: *#${saveResult.id}*${printErrorMessage}\n\nObrigado!`
      );
      return;
    } catch (error) {
      logError('Falha ao lançar pedido do bot WhatsApp', error);
      await sendWhatsappBotMessage(incoming, session, `Erro ao concluir pedido: ${error?.message || 'desconhecido'}`);
      return;
    }
  }

  await sendWhatsappBotMessage(
    incoming,
    session,
    [
      (() => {
        const nextMissing = getNextMissingWhatsappField(session);
        if (nextMissing === 'item') return 'Perfeito. Me passa o item que você deseja.';
        if (nextMissing === 'address') return 'Perfeito. Agora me envie o endereço completo com número.';
        if (nextMissing === 'payment') return 'Perfeito. Qual será a forma de pagamento? PIX, dinheiro, crédito ou débito?';
        return 'Se estiver tudo certo, me confirme com: *confirmar pedido*.';
      })(),
    ].join('\n')
  );
}

function buildOnlineOrderPrintHtml(order, orderId) {
  const paymentLabels = {
    dinheiro: 'Dinheiro',
    cartao_credito: 'Cartao de credito',
    cartao_debito: 'Cartao de debito',
    pix: 'PIX',
  };
  const escapeHtml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const formatPrintableText = (value) => escapeHtml(value).replace(/\r?\n/g, '<br/>');
  const formatCep = (value) => {
    const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  };

  const numericTotal = Number(order.total || 0);
  const numericChangeFor = Number(order.change_for || 0);
  const calculatedChange = numericChangeFor > numericTotal ? (numericChangeFor - numericTotal) : 0;
  const paymentLabel = escapeHtml(paymentLabels[String(order.payment_method || '').toLowerCase()] || order.payment_method || '-');
  const hasItems = Array.isArray(order.items) && order.items.length > 0;
  const itemsList = (order.items || [])
    .map(
      (item) => `
        <div class="item-row">
          <div class="item-main">
            <div class="item-head">
              <span class="item-qty">${item.quantity}x</span>
              <span class="item-name">${escapeHtml(item.product_name)}</span>
            </div>
            <strong class="item-total">${formatCurrencyBRL(item.total)}</strong>
          </div>
          ${item.border_name ? `<div class="item-highlight">Borda recheada: ${escapeHtml(item.border_name)}</div>` : ''}
          ${item.product_description ? `<div class="item-sub">${formatPrintableText(item.product_description)}</div>` : ''}
          ${item.observations ? `<div class="item-sub">Obs: ${formatPrintableText(item.observations)}</div>` : ''}
        </div>
      `
    )
    .join('');

  return `
    <html>
      <head>
        <title>Comanda Cozinha - Pedido #${orderId}</title>
        <style>
          * { box-sizing: border-box; }
          @page { margin: 0; }
          html, body { width: 100%; margin: 0; padding: 0; }
          body { font-family: Arial, Helvetica, sans-serif; padding: 0; font-size: 11.2px; line-height: 1.24; color: #000; overflow-wrap: anywhere; word-break: break-word; }
          .ticket { width: calc(100% - 3.2mm); max-width: calc(100% - 3.2mm); margin: 0 auto; padding: 0.9mm 0; }
          .header { border: 1px solid #000; padding: 3px 3px 4px; text-align: center; margin-bottom: 4px; }
          .brand-row { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
          .title { font-size: 12px; font-weight: 800; text-transform: uppercase; text-align: left; }
          .model-tag { font-size: 9px; font-weight: 800; border: 1px solid #000; padding: 1px 3px; white-space: nowrap; }
          .order-id { border: 1px solid #000; display: inline-block; padding: 2px 6px; font-size: 16px; font-weight: 900; margin: 4px 0 3px; }
          .meta { font-size: 10px; }
          .section { border: 1px solid #000; margin-bottom: 4px; }
          .section-title { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 2px 3px; border-bottom: 1px solid #000; text-align: center; }
          .section-body { padding: 3px; }
          .item-row { border: 1px solid #000; padding: 3px; margin-bottom: 3px; }
          .item-main { display: grid; grid-template-columns: 1fr auto; column-gap: 4px; align-items: start; }
          .item-head { display: flex; align-items: baseline; gap: 4px; }
          .item-name { display: block; font-size: 12.8px; line-height: 1.17; font-weight: 800; text-align: left; }
          .item-qty { font-size: 15px; font-weight: 900; }
          .item-total { display: block; font-size: 11.8px; text-align: right; margin-top: 0; white-space: nowrap; }
          .item-highlight { margin-top: 3px; border: 1px solid #000; padding: 2px 3px; font-size: 12.4px; line-height: 1.17; font-weight: 900; text-align: left; }
          .item-sub { font-size: 9.8px; margin-top: 2px; }
          .kitchen-note { margin-top: 4px; border: 1px solid #000; padding: 3px; }
          .kitchen-note-title { font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; text-align: center; }
          .kitchen-note-value { font-size: 13.4px; font-weight: 900; line-height: 1.2; text-align: left; }
          .empty { border: 1px dashed #000; padding: 6px 3px; text-align: center; font-size: 10px; }
          .info-line { margin: 2px 0; font-size: 10.8px; }
          .address-box { border: 1px solid #000; padding: 4px; margin: 4px 0 2px; }
          .address-title { font-size: 9.8px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; text-align: center; }
          .address-line { font-size: 14px; font-weight: 900; line-height: 1.2; text-align: center; }
          .money-row { border: 1px solid #000; padding: 2px 3px; margin-bottom: 3px; }
          .money-label { font-size: 10px; font-weight: 700; text-align: left; }
          .money-value { display: block; width: 100%; text-align: center; font-size: 12px; font-weight: 800; margin-top: 1px; }
          .money-total .money-label { font-size: 10.6px; }
          .money-total .money-value { font-size: 15px; font-weight: 900; }
          .money-instruction { border: 2px solid #000; padding: 3px; text-align: center; margin-top: 4px; }
          .money-instruction-label { font-size: 9.8px; font-weight: 700; text-transform: uppercase; }
          .money-instruction-value { font-size: 13.2px; font-weight: 900; margin-top: 1px; }
        </style>
      </head>
      <body>
        <div class="ticket">
          <div class="header">
            <div class="brand-row">
              <div class="title">Athos • Producao</div>
              <div class="model-tag">ONLINE</div>
            </div>
            <div class="order-id">Pedido #${orderId}</div>
            <div class="meta">${new Date().toLocaleString('pt-BR')}</div>
            <div class="meta">${order.order_type === 'delivery' ? 'Delivery' : 'Balcao'}</div>
          </div>

          <div class="section">
            <div class="section-title">Cozinha • Pedido a Preparar</div>
            <div class="section-body">
              ${hasItems ? itemsList : '<div class="empty">Sem itens para producao</div>'}
              ${order.notes
                ? `
                  <div class="kitchen-note">
                    <div class="kitchen-note-title">Obs gerais da cozinha</div>
                    <div class="kitchen-note-value">${formatPrintableText(order.notes)}</div>
                  </div>
                `
                : ''}
            </div>
          </div>

          <div class="section">
            <div class="section-title">${order.order_type === 'delivery' ? 'Motoboy • Entrega' : 'Cliente • Balcao'}</div>
            <div class="section-body">
              <div class="info-line">Nome: ${escapeHtml(order.customer_name || 'Nao informado')}</div>
              <div class="info-line">Telefone: ${escapeHtml(order.customer_phone || 'Nao informado')}</div>
              ${order.customer_cep ? `<div class="info-line">CEP: ${formatCep(order.customer_cep)}</div>` : ''}
              ${order.order_type === 'delivery'
                ? `
                  <div class="address-box">
                    <div class="address-title">Endereco para entrega</div>
                    <div class="address-line">${escapeHtml(order.address || 'Nao informado')}</div>
                  </div>
                `
                : '<div class="info-line"><strong>Retirada no balcao</strong></div>'}
            </div>
          </div>

          <div class="section">
            <div class="section-title">Resumo Financeiro</div>
            <div class="section-body">
              <div class="money-row">
                <div class="money-label">Pagamento</div>
                <div class="money-value">${paymentLabel}</div>
              </div>
              ${order.order_type === 'delivery'
                ? `
                  <div class="money-row">
                    <div class="money-label">Taxa de entrega</div>
                    <div class="money-value">${formatCurrencyBRL(order.delivery_fee || 0)}</div>
                  </div>
                `
                : ''}
              <div class="money-row money-total">
                <div class="money-label">Total</div>
                <div class="money-value">${formatCurrencyBRL(order.total)}</div>
              </div>
              ${order.change_for
                ? `
                  <div class="money-row">
                    <div class="money-label">Troco para</div>
                    <div class="money-value">${formatCurrencyBRL(order.change_for)}</div>
                  </div>
                `
                : ''}
              <div class="money-instruction">
                <div class="money-instruction-label">Cobrar do cliente</div>
                <div class="money-instruction-value">${formatCurrencyBRL(order.total)} • ${paymentLabel}</div>
              </div>
              ${calculatedChange > 0
                ? `
                  <div class="money-instruction">
                    <div class="money-instruction-label">Entregar de troco</div>
                    <div class="money-instruction-value">${formatCurrencyBRL(calculatedChange)}</div>
                  </div>
                `
                : ''}
            </div>
          </div>
        </div>
      </body>
    </html>
  `.trim();
}

function sanitizeIncomingOnlinePayload(payload) {
  const incoming = payload?.payload || payload || {};
  return sanitizeOrderPayload({
    customer_name: incoming.customer_name || incoming.customerName || '',
    customer_phone: incoming.customer_phone || incoming.customerPhone || '',
    customer_cep: incoming.customer_cep || incoming.customerCep || '',
    order_type: incoming.order_type || incoming.orderType || 'delivery',
    payment_method: incoming.payment_method || incoming.paymentMethod || '',
    address: incoming.address || '',
    notes: incoming.notes || '',
    change_for: incoming.change_for ?? incoming.changeFor ?? null,
    total: incoming.total,
    delivery_fee: incoming.delivery_fee ?? incoming.deliveryFee ?? 0,
    delivery_distance_km: incoming.delivery_distance_km ?? incoming.deliveryDistanceKm ?? null,
    status: 'preparing',
    items: incoming.items || [],
  });
}

async function processOnlineOrderRecord(orderRecord, config) {
  try {
    const payload = sanitizeIncomingOnlinePayload(orderRecord);
    const saveResult = withDbGuard(() => db.saveOrder(payload));

    if (!saveResult?.success) {
      return { success: false, message: saveResult?.error || 'Falha ao salvar pedido no PDV.' };
    }
    if (payload.order_type === 'delivery') {
      scheduleMotoboyDeliveriesSync('online-order');
    }

    if (config.autoPrint) {
      let printerConfig = { ...DEFAULT_PRINTER_CONFIG };
      try {
        printerConfig = normalizePrinterConfig(db.getSetting('printer_config') || {});
      } catch {
        printerConfig = { ...DEFAULT_PRINTER_CONFIG };
      }
      const ticketHtml = buildOnlineOrderPrintHtml(payload, saveResult.id);
      const printResult = await printHtmlSilently(ticketHtml, printerConfig);
      if (!printResult?.success) {
        logError('Falha ao imprimir pedido online automaticamente', new Error(printResult?.error || 'Erro desconhecido'));
      }
    }

    return { success: true, pdvOrderId: saveResult.id };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

async function ackOnlineOrder(config, orderId, status, message = '', pdvOrderId = null) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ONLINE_ORDERS_REQUEST_TIMEOUT_MS);

  try {
    await fetch(`${config.apiBaseUrl}/internal/ack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.storeToken}`,
      },
      body: JSON.stringify({
        storeId: config.storeId,
        orderId,
        status,
        message,
        pdvOrderId,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    logError('Falha ao enviar ACK do pedido online', error);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function pollOnlineOrders() {
  if (onlineOrdersPollInFlight || !dbReady || !db) {
    return;
  }

  const config = getOnlineOrdersConfig();
  if (!config.enabled || !config.apiBaseUrl || !config.storeId || !config.storeToken) {
    return;
  }

  onlineOrdersPollInFlight = true;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ONLINE_ORDERS_REQUEST_TIMEOUT_MS);

  try {
    const query = new URLSearchParams({
      storeId: config.storeId,
      limit: '8',
    });
    const response = await fetch(`${config.apiBaseUrl}/internal/pending?${query.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${config.storeToken}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status} ao buscar pedidos online: ${body}`);
    }

    const payload = await response.json().catch(() => ({}));
    const orders = Array.isArray(payload?.orders) ? payload.orders : [];
    if (!orders.length) {
      return;
    }

    for (const order of orders) {
      const orderId = String(order?.id || '').trim();
      if (!orderId) {
        continue;
      }

      const result = await processOnlineOrderRecord(order, config);
      await ackOnlineOrder(
        config,
        orderId,
        result.success ? 'accepted' : 'rejected',
        result.success ? 'Pedido integrado ao PDV.' : (result.message || 'Falha ao integrar pedido.'),
        result.pdvOrderId ?? null
      );
    }
  } catch (error) {
    logError('Falha ao sincronizar pedidos online', error);
  } finally {
    clearTimeout(timeoutId);
    onlineOrdersPollInFlight = false;
  }
}

function startOnlineOrdersMonitor() {
  if (onlineOrdersMonitorTimer) {
    clearInterval(onlineOrdersMonitorTimer);
    onlineOrdersMonitorTimer = null;
  }

  const config = getOnlineOrdersConfig();
  log(
    `Monitor de pedidos online configurado: enabled=${config.enabled ? 'sim' : 'nao'}, storeId=${config.storeId || '-'}, token=${config.storeToken ? 'ok' : 'vazio'}, intervalo=${config.pollIntervalSeconds || ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS}s`
  );
  const pollIntervalSeconds = Number(config.pollIntervalSeconds || ONLINE_ORDERS_DEFAULT_INTERVAL_SECONDS);
  const intervalMs = Math.max(5000, pollIntervalSeconds * 1000);

  onlineOrdersMonitorTimer = setInterval(() => {
    pollOnlineOrders().catch((error) => {
      logError('Falha no ciclo do monitor de pedidos online', error);
    });
  }, intervalMs);

  pollOnlineOrders().catch((error) => {
    logError('Falha na primeira checagem de pedidos online', error);
  });
}

function scheduleOnlineOrdersMonitorRetry(reason = 'boot', delayMs = 15000) {
  if (onlineOrdersMonitorRetryTimer) {
    clearTimeout(onlineOrdersMonitorRetryTimer);
    onlineOrdersMonitorRetryTimer = null;
  }

  onlineOrdersMonitorRetryTimer = setTimeout(() => {
    onlineOrdersMonitorRetryTimer = null;
    log(`Revalidando monitor de pedidos online (${reason}).`);
    startOnlineOrdersMonitor();
  }, Math.max(1000, Number(delayMs) || 15000));
}

function normalizeLicenseState(config = {}) {
  let validationUrl = String(config?.validationUrl || DEFAULT_LICENSE_CONFIG.validationUrl).trim();
  
  if (validationUrl === 'https://athos-license-api.athos-pdv-api.workers.dev' || validationUrl === 'https://athos-license-api.athos-pdv-api.workers.dev/') {
    validationUrl = 'https://athos-license-api.athos-pdv-api.workers.dev/license/check';
  }

  const licenseKey = String(config?.licenseKey || '').trim();
  const productCode = String(config?.productCode || DEFAULT_LICENSE_CONFIG.productCode || 'athos-pdv').trim().toLowerCase() || 'athos-pdv';
  const hasRemoteUrl = (() => {
    try {
      const parsed = new URL(validationUrl);
      const host = parsed.hostname.toLowerCase();
      return !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host);
    } catch {
      return false;
    }
  })();
  const hasRequiredFields = Boolean(licenseKey && validationUrl && hasRemoteUrl);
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
  const paymentUrl = String(config?.paymentUrl || config?.asaasInvoiceUrl || '').trim();
  const asaasSubscriptionId = String(config?.asaasSubscriptionId || '').trim();
  const asaasBillingType = String(config?.asaasBillingType || '').trim().toUpperCase();
  // Atualizações por push desativadas por decisão operacional.
  const updateTargetVersion = '';
  const updateMinimumVersion = '';
  const updateDownloadUrl = '';
  const updateFeedUrl = '';
  const updateRequired = false;
  const updateAvailable = false;
  const updateNotes = '';
  const appVersion = normalizeVersion(config?.appVersion || app.getVersion());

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
    blockedReason,
    paymentUrl, // Nome unificado
    asaasSubscriptionId,
    asaasBillingType,
    updateTargetVersion,
    updateMinimumVersion,
    updateDownloadUrl,
    updateFeedUrl,
    updateRequired,
    updateAvailable,
    updateNotes,
    appVersion,
  };
}

function isLicenseAccessBlocked(state = cachedLicenseState) {
  const currentState = normalizeLicenseState(state);

  // Se não houver chave ou se o sistema for explicitamente desabilitado (o que não deve ocorrer agora), BLOQUEIE.
  if (!currentState.licenseKey || !currentState.enabled) {
    return true;
  }

  return ['blocked', 'expired', 'past_due', 'canceled', 'unpaid', 'validation_error', 'unconfigured'].includes(currentState.lastStatus);
}

function syncCachedLicenseState(nextState) {
  cachedLicenseState = normalizeLicenseState(nextState);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('license-status-changed', cachedLicenseState);
  }

  return cachedLicenseState;
}

async function fetchLicenseValidation(currentState) {
  if (!currentState.validationUrl || !currentState.licenseKey) {
    return {
      ...currentState,
      lastStatus: currentState.enabled ? 'blocked' : 'unconfigured',
      blockedReason: currentState.enabled
        ? 'Informe a chave de acesso e a URL de validação da assinatura.'
        : '',
      lastCheckedAt: new Date().toISOString(),
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LICENSE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(currentState.validationUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appId: LICENSE_APP_ID,
        appVersion: app.getVersion(),
        accountName: app.getName(),
        licenseKey: currentState.licenseKey,
        productCode: currentState.productCode || 'athos-pdv',
        customerEmail: currentState.customerEmail,
        customerName: currentState.customerName,
        product: 'athos-pdv',
      }),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => ({}));
    const responseStatus = String(payload?.status || '').trim().toLowerCase();
    const allowed = typeof payload?.allowed === 'boolean'
      ? payload.allowed
      : ['active', 'paid', 'ok', 'valid'].includes(responseStatus);
    const expiresAt = payload?.expiresAt || payload?.expires_at || null;
    const blockedReason = String(payload?.reason || payload?.message || '').trim();
    const paymentUrl = String(
      payload?.paymentUrl
      || payload?.invoiceUrl
      || payload?.asaasInvoiceUrl
      || payload?.checkoutUrl
      || currentState.paymentUrl
      || ''
    ).trim();
    const asaasSubscriptionId = String(payload?.asaasSubscriptionId || currentState.asaasSubscriptionId || '').trim();
    const asaasBillingType = String(payload?.asaasBillingType || currentState.asaasBillingType || '').trim().toUpperCase();
    const updateTargetVersion = '';
    const updateMinimumVersion = '';
    const updateDownloadUrl = '';
    const updateFeedUrl = '';
    const updateNotes = '';
    const updateAvailable = false;
    const updateRequired = false;
    const appVersion = normalizeVersion(app.getVersion());

    if (!response.ok) {
      return {
        ...currentState,
        lastStatus: 'validation_error',
        blockedReason: blockedReason || `Falha na validacao: HTTP ${response.status}`,
        paymentUrl,
        asaasSubscriptionId,
        asaasBillingType,
        updateTargetVersion,
        updateMinimumVersion,
        updateDownloadUrl,
        updateFeedUrl,
        updateAvailable,
        updateRequired,
        updateNotes,
        appVersion,
        lastCheckedAt: new Date().toISOString(),
      };
    }

    if (!allowed) {
      return {
        ...currentState,
        lastStatus: responseStatus || 'blocked',
        expiresAt: expiresAt ? String(expiresAt) : currentState.expiresAt,
        blockedReason: blockedReason || 'Assinatura bloqueada pelo servidor de licenciamento.',
        paymentUrl,
        asaasSubscriptionId,
        asaasBillingType,
        updateTargetVersion,
        updateMinimumVersion,
        updateDownloadUrl,
        updateFeedUrl,
        updateAvailable,
        updateRequired,
        updateNotes,
        appVersion,
        lastCheckedAt: new Date().toISOString(),
      };
    }

    return {
      ...currentState,
      lastStatus: 'active',
      expiresAt: expiresAt ? String(expiresAt) : currentState.expiresAt,
      blockedReason: '',
      paymentUrl,
      asaasSubscriptionId,
      asaasBillingType,
      updateTargetVersion,
      updateMinimumVersion,
      updateDownloadUrl,
      updateFeedUrl,
      updateAvailable,
      updateRequired,
      updateNotes,
      appVersion,
      lastCheckedAt: new Date().toISOString(),
    };
  } catch (error) {
    logError('Falha ao validar licenca', error);

    return {
      ...currentState,
      lastStatus: currentState.lastStatus === 'active' ? 'active' : 'validation_error',
      blockedReason: currentState.lastStatus === 'active'
        ? ''
        : 'Nao foi possivel confirmar o status da assinatura agora.',
      paymentUrl: currentState.paymentUrl || '',
      asaasSubscriptionId: currentState.asaasSubscriptionId || '',
      asaasBillingType: currentState.asaasBillingType || '',
      updateTargetVersion: '',
      updateMinimumVersion: '',
      updateDownloadUrl: '',
      updateFeedUrl: '',
      updateAvailable: false,
      updateRequired: false,
      updateNotes: '',
      appVersion: normalizeVersion(app.getVersion()),
      lastCheckedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function refreshLicenseState({ persist = true } = {}) {
  if (!dbReady || !db) {
    return cachedLicenseState;
  }

  const currentState = normalizeLicenseState(db.getLicenseConfig());
  let nextState = currentState;

  if (currentState.enabled) {
    nextState = await fetchLicenseValidation(currentState);
  } else {
    nextState = {
      ...currentState,
      lastStatus: 'disabled',
      blockedReason: '',
      lastCheckedAt: new Date().toISOString(),
    };
  }

  const normalized = syncCachedLicenseState(nextState);

  if (persist) {
    db.saveLicenseConfig(normalized);
  }

  return normalized;
}


function startLicenseMonitor() {
  if (licenseMonitorTimer) {
    clearInterval(licenseMonitorTimer);
  }

  licenseMonitorTimer = setInterval(() => {
    refreshLicenseState({ persist: true }).catch((error) => {
      logError('Falha ao atualizar licenca em segundo plano', error);
    });
  }, LICENSE_CHECK_INTERVAL_MS);
}

function resolveUpdateFeedUrl(state = cachedLicenseState) {
  const explicitFeed = String(state?.updateFeedUrl || '').trim().replace(/\/+$/, '');
  if (explicitFeed) return explicitFeed;

  const downloadUrl = String(state?.updateDownloadUrl || '').trim();
  if (!downloadUrl) return '';

  try {
    const parsed = new URL(downloadUrl);
    if (parsed.pathname.toLowerCase().endsWith('/latest.yml')) {
      parsed.pathname = parsed.pathname.replace(/\/latest\.yml$/i, '');
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    return '';
  }

  return '';
}

function bindUpdaterEvents() {
  if (updaterListenersBound) return;
  updaterListenersBound = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('update-available', (info) => {
    updaterDownloaded = false;
    updaterLastError = '';
    log(`Atualização disponível: ${JSON.stringify(info || {})}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-update-state', { stage: 'available', info });
    }
  });

  autoUpdater.on('update-not-available', (info) => {
    updaterDownloaded = false;
    updaterLastError = '';
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-update-state', { stage: 'not-available', info });
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-update-state', { stage: 'downloading', progress });
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    updaterDownloaded = true;
    updaterLastError = '';
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-update-state', { stage: 'downloaded', info });
    }
  });

  autoUpdater.on('error', (error) => {
    updaterLastError = String(error?.message || error || 'Falha no atualizador');
    logError('Falha no auto-updater', error);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-update-state', { stage: 'error', error: updaterLastError });
    }
  });
}

function withTimeout(promise, timeoutMs, timeoutMessage) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) {
      clearTimeout(timer);
    }
  });
}

async function fetchWithTimeout(url, timeoutMs = UPDATE_NETWORK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveInstallerDownloadUrl(url) {
  const normalized = String(url || '').trim();
  if (!normalized) return '';

  try {
    const parsed = new URL(normalized);
    const lowerPath = parsed.pathname.toLowerCase();

    if (lowerPath.endsWith('.exe')) {
      return parsed.toString();
    }

    if (lowerPath.endsWith('/latest.yml') || lowerPath.endsWith('/latest.yaml')) {
      const response = await fetchWithTimeout(parsed.toString());
      if (!response.ok) {
        throw new Error(`Falha ao ler latest.yml (${response.status}).`);
      }
      const yamlText = await response.text();
      const pathMatch = yamlText.match(/^\s*path:\s*(.+)\s*$/im);
      if (!pathMatch?.[1]) {
        throw new Error('Arquivo latest.yml sem campo path.');
      }
      const filePath = pathMatch[1].trim().replace(/^['"]|['"]$/g, '');
      return new URL(filePath, `${parsed.origin}${parsed.pathname.replace(/\/latest\.ya?ml$/i, '/')}`).toString();
    }
  } catch (error) {
    throw new Error(`URL de atualização inválida: ${error?.message || 'desconhecido'}`);
  }

  return normalized;
}

function configureUpdaterFeed(feedUrl) {
  const normalized = String(feedUrl || '').trim().replace(/\/+$/, '');
  if (!normalized) {
    throw new Error('Feed de atualização não configurado.');
  }

  if (!app.isPackaged) {
    throw new Error('Atualização automática disponível apenas no app instalado.');
  }

  bindUpdaterEvents();
  if (updaterFeedUrl !== normalized) {
    autoUpdater.setFeedURL({ provider: 'generic', url: normalized });
    updaterFeedUrl = normalized;
    updaterDownloaded = false;
  }
}

async function downloadInstallerAndRun(downloadUrl) {
  const normalized = await resolveInstallerDownloadUrl(downloadUrl);
  if (!normalized) {
    throw new Error('URL do instalador não informada.');
  }

  const parsed = new URL(normalized);
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new Error('URL do instalador inválida.');
  }

  const downloadDir = path.join(app.getPath('userData'), 'updates');
  fs.mkdirSync(downloadDir, { recursive: true });

  const suffix = Date.now();
  const fileName = `Athos-Update-${suffix}.exe`;
  const destination = path.join(downloadDir, fileName);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app-update-state', { stage: 'manual-download-started' });
  }

  const response = await fetchWithTimeout(parsed.toString());
  if (!response.ok || !response.body) {
    throw new Error(`Falha no download do instalador (${response.status}).`);
  }

  const output = fs.createWriteStream(destination);
  const nodeReadable = Readable.fromWeb(response.body);
  await pipeline(nodeReadable, output);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app-update-state', { stage: 'manual-download-finished' });
  }

  try {
    spawn(destination, ['/S'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    }).unref();
  } catch {
    spawn(destination, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    }).unref();
  }

  setTimeout(() => {
    try {
      app.quit();
    } catch {
      // ignora
    }
  }, 450);
}

async function performInAppUpdate() {
  const state = normalizeLicenseState(cachedLicenseState);
  const feedUrl = resolveUpdateFeedUrl(state);
  const fallbackDownload = String(state.updateDownloadUrl || '').trim();
  const currentVersion = normalizeVersion(app.getVersion());
  const targetVersion = normalizeVersion(state.updateTargetVersion || state.updateMinimumVersion);

  if (targetVersion && compareVersions(currentVersion, targetVersion) >= 0) {
    return { success: true, alreadyUpdated: true, message: 'Este app já está na versão mais nova.' };
  }

  if (!feedUrl) {
    if (fallbackDownload) {
      await downloadInstallerAndRun(fallbackDownload);
      return {
        success: true,
        openedExternal: false,
        downloadedInstaller: true,
        message: 'Instalador baixado e iniciado dentro do app. O sistema será fechado para atualizar.',
      };
    }

    return { success: false, error: 'Feed de atualização não configurado para esta licença.' };
  }

  try {
    configureUpdaterFeed(feedUrl);

    const checkResult = await withTimeout(
      autoUpdater.checkForUpdates(),
      UPDATE_NETWORK_TIMEOUT_MS,
      'Tempo esgotado ao verificar atualização automática.'
    );
    if (!checkResult || !checkResult.updateInfo) {
      throw new Error('Não foi possível verificar atualização agora.');
    }

    const availableVersion = normalizeVersion(checkResult.updateInfo.version);
    if (availableVersion && compareVersions(currentVersion, availableVersion) >= 0) {
      return { success: true, alreadyUpdated: true, message: 'Este app já está na versão mais nova.' };
    }

    await withTimeout(
      autoUpdater.downloadUpdate(),
      UPDATE_NETWORK_TIMEOUT_MS,
      'Tempo esgotado ao baixar atualização automática.'
    );
    updaterDownloaded = true;

    setTimeout(() => {
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch (error) {
        logError('Falha ao finalizar instalação automática', error);
      }
    }, 400);

    return {
      success: true,
      downloaded: true,
      version: checkResult.updateInfo.version || targetVersion || null,
      message: 'Atualização baixada. O app será reiniciado para concluir a instalação.',
    };
  } catch (autoUpdateError) {
    logError('Fallback do auto-updater para instalador manual', autoUpdateError);

    if (!fallbackDownload) {
      return {
        success: false,
        error: autoUpdateError?.message || 'Falha ao atualizar automaticamente.',
      };
    }

    await downloadInstallerAndRun(fallbackDownload);
    return {
      success: true,
      openedExternal: false,
      downloadedInstaller: true,
      message: 'Atualização automática indisponível. Instalador baixado e iniciado dentro do app.',
    };
  }
}

function createWindow() {
  const windowIconPath = resolveWindowIconPath();

  mainWindow = new BrowserWindow({
    show: false,
    width: 1560,
    height: 980,
    backgroundColor: '#09090f',
    title: 'Sistema de Pedidos Athos',
    icon: windowIconPath,
    frame: false,
    autoHideMenuBar: true,
    resizable: true,
    movable: true,
    maximizable: true,
    transparent: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      webviewTag: true,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('focus', () => {
    refreshLicenseState({ persist: true }).catch(() => {});
  });
}

function buildSplashHtml() {
  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Athos Splash</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');

          :root {
            --accent: #8C52FF;
            --accent-2: #5A7CFF;
            --text: #1A1D23;
            --muted: #6B7280;
            --bg: #FFFFFF;
            --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
          }

          * { box-sizing: border-box; }

          html, body {
            margin: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: var(--bg);
            font-family: 'Inter', sans-serif;
            color: var(--text);
            transition: opacity 1s ease-out;
          }

          body {
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
          }

          .grid {
            position: absolute;
            inset: 0;
            background-image: 
              linear-gradient(rgba(140, 82, 255, 0.04) 1px, transparent 1px),
              linear-gradient(90deg, rgba(140, 82, 255, 0.04) 1px, transparent 1px);
            background-size: 60px 60px;
            z-index: 1;
          }

          .grid::after {
            content: '';
            position: absolute;
            inset: 0;
            background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
            opacity: 0.04;
            pointer-events: none;
            animation: flicker 0.15s infinite;
          }

          @keyframes flicker {
            0% { opacity: 0.035; }
            50% { opacity: 0.045; }
            100% { opacity: 0.035; }
          }

          .bg-icon {
            position: absolute;
            color: var(--accent);
            opacity: 0.12;
            z-index: 0;
            pointer-events: none;
            filter: blur(4px);
          }

          .hero-container {
            position: relative;
            z-index: 10;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0;
            white-space: pre;
          }

          #master-cursor {
            position: absolute;
            width: 3px;
            height: 45px;
            background: var(--accent);
            z-index: 20;
            transition: all 0.15s var(--ease);
            animation: blink 0.9s step-end infinite;
            pointer-events: none;
            opacity: 0;
          }

          @keyframes blink {
            from, to { opacity: 1; }
            50% { opacity: 0; }
          }

          .text-segment {
            font-size: 42px;
            font-weight: 700;
            color: var(--muted);
            letter-spacing: -0.01em;
          }

          .glyph-box {
            width: 70px;
            height: 70px;
            background: linear-gradient(135deg, var(--accent), var(--accent-2));
            border-radius: 18px;
            display: inline-grid;
            place-items: center;
            color: #FFFFFF;
            font-size: 30px;
            font-weight: 800;
            box-shadow: 0 8px 30px rgba(140, 82, 255, 0.2);
            margin: 0 45px;
            opacity: 0;
            transform: scale(0.8);
            transition: all 0.5s var(--ease);
            vertical-align: middle;
          }

          .glyph-box.visible {
            opacity: 1;
            transform: scale(1);
          }

          .brand-text {
            font-size: 78px;
            font-weight: 900;
            letter-spacing: -0.04em;
            background: linear-gradient(135deg, #1A1D23 0%, var(--accent) 100%);
            -webkit-background-clip: text;
            background-clip: text;
            color: transparent;
            vertical-align: middle;
          }

          .like-icon {
            width: 60px;
            height: 60px;
            color: var(--accent);
            opacity: 0;
            transform: scale(0.5) rotate(-10deg);
            transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            margin-left: 20px;
            vertical-align: middle;
          }

          .like-icon.visible {
            opacity: 1;
            transform: scale(1) rotate(0deg);
          }

          .fade-exit body {
            opacity: 0;
          }
        </style>
      </head>
      <body>
        <!-- Scattered Background Icons -->
        <div class="bg-icon" style="top: 10%; left: 5%; transform: rotate(-15deg); width: 120px; height: 120px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 11l-3 3M12 11l-3 3M19 11l-4 4M10 11l4 4M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>
        </div>
        <div class="bg-icon" style="top: 70%; left: 85%; transform: rotate(20deg); width: 100px; height: 100px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </div>
        <div class="bg-icon" style="top: 15%; left: 80%; transform: rotate(10deg); width: 80px; height: 80px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h10M7 12h10M7 17h10"/></svg>
        </div>
        <div class="bg-icon" style="top: 80%; left: 10%; transform: rotate(-10deg); width: 140px; height: 140px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        </div>

        <div id="master-cursor"></div>
        <div class="grid"></div>
        
        <div class="hero-container">
          <span id="prefix" class="text-segment"></span>
          <div id="box" class="glyph-box"></div>
          <span id="suffix" class="brand-text"></span>
          <div id="like" class="like-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.53l-1.1 4.67a2 2 0 0 1-1.92 1.47H10.5a2 2 0 0 1-2-2V10a2 2 0 0 1 .59-1.41L14 4.41a2 2 0 0 1 1 1.47z"/></svg>
          </div>
        </div>

        <script>
          const { ipcRenderer } = require('electron');
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          let audioCtx = null;

          function playTypewriterClick() {
            if (!audioCtx) audioCtx = new AudioContext();
            const now = audioCtx.currentTime;
            
            const strikeOsc = audioCtx.createOscillator();
            const strikeGain = audioCtx.createGain();
            strikeOsc.type = 'sine';
            strikeOsc.frequency.setValueAtTime(3200, now);
            strikeOsc.frequency.exponentialRampToValueAtTime(800, now + 0.03);
            
            strikeGain.gain.setValueAtTime(0.06, now);
            strikeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

            const noise = audioCtx.createOscillator();
            const noiseGain = audioCtx.createGain();
            noise.type = 'square';
            noise.frequency.setValueAtTime(140, now);
            noiseGain.gain.setValueAtTime(0.08, now);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

            const hpFilter = audioCtx.createBiquadFilter();
            hpFilter.type = 'highpass';
            hpFilter.frequency.value = 150;

            strikeOsc.connect(strikeGain);
            strikeGain.connect(hpFilter);
            noise.connect(noiseGain);
            noiseGain.connect(hpFilter);
            hpFilter.connect(audioCtx.destination);
            
            strikeOsc.start(now);
            strikeOsc.stop(now + 0.03);
            noise.start(now);
            noise.stop(now + 0.06);
          }

          const cursor = document.getElementById('master-cursor');

          function updateCursor(targetEl) {
            cursor.style.opacity = '1';
            const rect = targetEl.getBoundingClientRect();
            const offset = rect.height / 2;
            cursor.style.top = (rect.top + offset - 22) + 'px';
            cursor.style.left = (rect.left + rect.width + 5) + 'px';
            cursor.style.height = rect.height + 'px';
          }

          async function type(text, elementId, options = {}) {
            const { delay = 60, random = 20 } = options;
            const el = document.getElementById(elementId);
            
            for (let i = 0; i < text.length; i++) {
              if (audioCtx && audioCtx.state === 'suspended') {
                await audioCtx.resume();
              }
              if (text[i] === ' ') {
                el.innerHTML += '&nbsp;';
              } else {
                el.innerText += text[i];
              }
              updateCursor(el);
              playTypewriterClick();
              await new Promise(r => setTimeout(r, delay + Math.random() * random));
            }
          }

          async function start() {
            await new Promise(r => setTimeout(r, 800));
            
            // 1. "sistema       é"
            await type("SISTEMA       É", "prefix", { delay: 65 });
            
            // 2. Glyph Box reveal
            await new Promise(r => setTimeout(r, 400));
            document.getElementById('box').classList.add('visible');
            await type("</>", "box", { delay: 100 });
            
            // 3. " Athos!"
            await new Promise(r => setTimeout(r, 400));
            await type(" Athos!", "suffix", { delay: 80 });

            // 4. Like "pop"
            await new Promise(r => setTimeout(r, 350));
            playTypewriterClick();
            document.getElementById('like').classList.add('visible');

            await new Promise(r => setTimeout(r, 1000));
            cursor.style.opacity = '0';
            
            await new Promise(r => setTimeout(r, 400));
            document.documentElement.classList.add('fade-exit');
            
            await new Promise(r => setTimeout(r, 600));
            ipcRenderer.send('splash-done');
          }

          window.addEventListener('load', start);
        </script>
      </body>
    </html>
  `;
}

function createSplashWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.bounds;

  splashStartedAt = Date.now();

  splashWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    frame: false,
    transparent: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    fullscreen: true,
    backgroundColor: '#FFFFFF',
    focusable: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
    },
  });

  splashWindow.setAlwaysOnTop(true, 'screen-saver');
  splashWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  splashWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(buildSplashHtml())}`);

  // Listen for manual signal from splash
  ipcMain.once('splash-done', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      showMainWindowAfterSplash();
    }
  });

  splashWindow.once('ready-to-show', () => {
    if (!splashWindow || splashWindow.isDestroyed()) {
      return;
    }

    splashWindow.show();
    splashWindow.focus();
  });

  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function destroySplashWindow() {
  if (!splashWindow || splashWindow.isDestroyed()) {
    splashWindow = null;
    return;
  }

  const windowToDestroy = splashWindow;
  splashWindow = null;

  try {
    windowToDestroy.removeAllListeners('closed');
    windowToDestroy.setAlwaysOnTop(false);
    windowToDestroy.setVisibleOnAllWorkspaces(false);

    if (windowToDestroy.isFullScreen()) {
      windowToDestroy.setFullScreen(false);
    }

    if (windowToDestroy.isVisible()) {
      windowToDestroy.hide();
    }

    windowToDestroy.destroy();
  } catch (error) {
    if (!windowToDestroy.isDestroyed()) {
      windowToDestroy.destroy();
    }
  }
}

function showMainWindowAfterSplash() {
  const revealMainWindow = () => {
    if (mainWindowHasBeenRevealed) {
      return;
    }

    mainWindowHasBeenRevealed = true;

    if (mainWindow && !mainWindow.isDestroyed()) {
      if (!mainWindow.isMaximized()) {
        mainWindow.maximize();
      }
      
      // Start hidden for fade-in
      mainWindow.setOpacity(0);
      mainWindow.show();
      mainWindow.focus();

      // Smooth Fade-In Animation
      let opacity = 0;
      const fadeInterval = setInterval(() => {
        opacity += 0.05;
        if (opacity >= 1) {
          mainWindow.setOpacity(1);
          clearInterval(fadeInterval);
          destroySplashWindow();
        } else {
          mainWindow.setOpacity(opacity);
        }
      }, 20);
    } else {
      destroySplashWindow();
    }
  };

  const scheduleReveal = () => {
    if (splashRevealTimer || mainWindowHasBeenRevealed) {
      return;
    }

    const elapsed = Date.now() - splashStartedAt;
    const remaining = Math.max(0, SPLASH_DURATION_MS - elapsed);

    splashRevealTimer = setTimeout(() => {
      splashRevealTimer = null;
      revealMainWindow();
    }, remaining);
  };

  if (mainWindow && mainWindow.webContents.isLoadingMainFrame()) {
    mainWindow.webContents.once('did-finish-load', scheduleReveal);
    mainWindow.webContents.once('did-fail-load', scheduleReveal);
    return;
  }

  scheduleReveal();
}

function fitWindowToDisplay(targetDisplay) {
  if (!mainWindow || mainWindow.isDestroyed() || !targetDisplay) {
    return;
  }

  const { x, y, width, height } = targetDisplay.workArea;
  const currentBounds = mainWindow.getBounds();

  if (
    currentBounds.x === x &&
    currentBounds.y === y &&
    currentBounds.width === width &&
    currentBounds.height === height
  ) {
    return;
  }

  suppressMoveSync = true;
  mainWindow.setBounds({ x, y, width, height }, false);
  setTimeout(() => {
    suppressMoveSync = false;
  }, 120);
}

function fitWindowToActiveDisplay() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  const targetDisplay = screen.getDisplayMatching(mainWindow.getBounds());
  fitWindowToDisplay(targetDisplay);
}

async function initDatabase() {
  try {
    const Database = (await import('./database.js')).default;
    db = await Database.create();
    dbReady = true;
    log('Banco de dados inicializado com sucesso.');
    ensureAthosTu8tzOnlineOrdersConfig();
  } catch (error) {
    logError('Erro crítico ao inicializar banco de dados', error);
    dbReady = false;
  }
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.athos.pedidos');
  }

  try {
    await initDatabase();
  } catch (e) {
    logError('Falha no initDatabase no boot', e);
  }

  try {
    // Tenta validar licença com timeout para não travar o boot
    await Promise.race([
      refreshLicenseState({ persist: true }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout na licença')), 3000))
    ]).catch(err => logError('Aviso: Licença demorou ou falhou no boot', err));
  } catch (e) {
    logError('Erro na licença no boot', e);
  }

  startLicenseMonitor();
  startOnlineOrdersMonitor();
  scheduleMotoboyDeliveriesSync('boot', 3500);
  scheduleOnlineOrdersMonitorRetry('boot', 15000);
  createSplashWindow();
  createWindow();
  showMainWindowAfterSplash();

  app.on('activate', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }

      mainWindow.show();
      mainWindow.focus();
      return;
    }

    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        const revealWindow = () => {
          if (!mainWindow || mainWindow.isDestroyed()) {
            return;
          }
          mainWindow.show();
          mainWindow.focus();
        };

        if (mainWindow.webContents.isLoadingMainFrame()) {
          mainWindow.webContents.once('did-finish-load', revealWindow);
        } else {
          revealWindow();
        }
      }
    }
  });

  setWhatsappCallbacks(
    (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('whatsapp-status-changed', status);
      }
    },
    (qrCodeUrl) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('whatsapp-qr', qrCodeUrl);
      }
    },
    (message) => {
      handleIncomingWhatsappOrderBotMessage(message).catch((error) => {
        logError('Falha no fluxo local do bot de pedidos WhatsApp', error);
      });
    }
  );

  // Inicia automaticamente o WhatsApp no boot para o bot ficar ativo sem ação manual.
  startWhatsapp().catch((error) => {
    logError('Falha ao iniciar WhatsApp automaticamente no boot', error);
  });
});

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (mobileCatalogServer) {
    try {
      mobileCatalogServer.close();
    } catch (error) {
      logError('Falha ao fechar servidor mobile de produtos', error);
    }
    mobileCatalogServer = null;
    mobileCatalogServerPort = 0;
  }
  if (licenseMonitorTimer) {
    clearInterval(licenseMonitorTimer);
    licenseMonitorTimer = null;
  }
  if (onlineOrdersMonitorTimer) {
    clearInterval(onlineOrdersMonitorTimer);
    onlineOrdersMonitorTimer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

function sanitizeProductPayload(product) {
  const parseNumber = (value) => {
    if (typeof value === 'number') return value;
    return Number(String(value ?? '').replace(',', '.'));
  };
  const name = String(product?.name || '').trim();
  const code = String(product?.code || '').trim().slice(0, 64) || null;
  const type = String(product?.type || '').trim();
  const size = product?.size ? String(product.size).trim() : null;
  const description = product?.description ? String(product.description).trim() : null;
  const price = parseNumber(product?.price);
  const hasStockQuantity = product?.stock_quantity !== undefined && product?.stock_quantity !== null && product?.stock_quantity !== '';
  const stockQuantity = hasStockQuantity ? parseNumber(product.stock_quantity) : null;
  const minStock = product?.min_stock === undefined || product?.min_stock === null || product?.min_stock === ''
    ? 0
    : parseNumber(product.min_stock);
  const costPrice = product?.cost_price === undefined || product?.cost_price === null || product?.cost_price === ''
    ? 0
    : parseNumber(product.cost_price);
  const stockUnit = String(product?.stock_unit || 'un').trim().toLowerCase();
  const stockEnabled = Boolean(product?.stock_enabled);

  if (!name) {
    throw new Error('Nome do produto é obrigatório.');
  }

  if (!/^[a-z0-9_]{2,32}$/.test(type)) {
    throw new Error('Tipo de produto inválido.');
  }

  if (['pizza', 'adicional'].includes(type)) {
    if (!['tradicional', 'broto'].includes(size || 'tradicional')) {
      throw new Error('Tamanho inválido para pizzas.');
    }
  } else if (type !== 'bebida') {
    if (size && !['unico', 'P', 'M', 'G'].includes(size)) {
      throw new Error('Tamanho inválido para este tipo de produto.');
    }
  }

  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Preço inválido.');
  }

  if (hasStockQuantity && (!Number.isFinite(stockQuantity) || stockQuantity < 0)) {
    throw new Error('Quantidade inválida.');
  }

  if (!['un', 'kg', 'g', 'l', 'ml'].includes(stockUnit)) {
    throw new Error('Unidade de estoque inválida.');
  }

  if (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(costPrice) || costPrice < 0) {
    throw new Error('Dados de estoque inválidos.');
  }

  return {
    id: product?.id ?? null,
    code,
    name,
    type,
    size: ['pizza', 'adicional'].includes(type) ? size || 'tradicional' : null,
    description,
    price,
    stock_quantity: stockQuantity,
    stock_unit: stockUnit,
    min_stock: minStock,
    cost_price: costPrice,
    stock_enabled: stockEnabled,
  };
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function sanitizeOrderItem(item) {
  const quantity = Number(item?.quantity);
  const unitPrice = Number(item?.unit_price);
  const total = Number(item?.total);
  const secondaryProductId =
    item?.secondary_product_id === null || item?.secondary_product_id === undefined || item?.secondary_product_id === ''
      ? null
      : Number(item.secondary_product_id);

  if (!item?.product_id || !item?.product_name) {
    throw new Error('Item do pedido está incompleto.');
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Quantidade inválida no pedido.');
  }

  if (!Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(total) || total < 0) {
    throw new Error('Valores inválidos no pedido.');
  }

  if (secondaryProductId !== null && (!Number.isFinite(secondaryProductId) || secondaryProductId <= 0)) {
    throw new Error('Segundo sabor inválido no pedido.');
  }

  return {
    product_id: item.product_id,
    product_name: String(item.product_name).trim(),
    product_description: item?.product_description ? String(item.product_description).trim() : null,
    secondary_product_id: secondaryProductId,
    secondary_product_name: item?.secondary_product_name ? String(item.secondary_product_name).trim() : null,
    border_name: item?.border_name ? String(item.border_name).trim() : null,
    quantity,
    unit_price: unitPrice,
    total,
    observations: item?.observations ? String(item.observations).trim() : null
  };
}

function sanitizeOrderPayload(order) {
  const orderType = String(order?.order_type || '').trim();
  const paymentMethod = String(order?.payment_method || '').trim();
  const address = order?.address ? String(order.address).trim() : '';
  const customerCep = normalizeDigits(order?.customer_cep);
  const items = Array.isArray(order?.items) ? order.items.map(sanitizeOrderItem) : [];
  const total = Number(order?.total);
  const deliveryFee =
    order?.delivery_fee === null || order?.delivery_fee === undefined || order?.delivery_fee === ''
      ? 0
      : Number(order.delivery_fee);
  const deliveryDistanceKm =
    order?.delivery_distance_km === null || order?.delivery_distance_km === undefined || order?.delivery_distance_km === ''
      ? null
      : Number(order.delivery_distance_km);
  const changeFor = order?.change_for === null || order?.change_for === undefined || order?.change_for === ''
    ? null
    : Number(order.change_for);

  if (!['delivery', 'balcao'].includes(orderType)) {
    throw new Error('Tipo de pedido inválido.');
  }

  if (!paymentMethod) {
    throw new Error('Forma de pagamento obrigatória.');
  }

  if (orderType === 'delivery' && !address) {
    throw new Error('Endereço é obrigatório para delivery.');
  }

  if (orderType === 'delivery' && customerCep && customerCep.length !== 8) {
    throw new Error('CEP inválido para delivery.');
  }

  if (!items.length) {
    throw new Error('O pedido precisa ter ao menos um item.');
  }

  if (!Number.isFinite(total) || total <= 0) {
    throw new Error('Total do pedido inválido.');
  }

  if (changeFor !== null && (!Number.isFinite(changeFor) || changeFor < total)) {
    throw new Error('Troco informado é inválido.');
  }

  if (orderType === 'delivery' && (!Number.isFinite(deliveryFee) || deliveryFee < 0)) {
    throw new Error('Taxa de entrega inválida.');
  }

  if (
    orderType === 'delivery' &&
    deliveryDistanceKm !== null &&
    (!Number.isFinite(deliveryDistanceKm) || deliveryDistanceKm < 0)
  ) {
    throw new Error('Distância de entrega inválida.');
  }

  return {
    customer_name: order?.customer_name ? String(order.customer_name).trim() : '',
    customer_phone: order?.customer_phone ? String(order.customer_phone).trim() : '',
    customer_cep: orderType === 'delivery' ? customerCep : '',
    order_type: orderType,
    status: ['preparing', 'ready', 'delivering', 'completed', 'cancelled'].includes(order?.status)
      ? order.status
      : 'preparing',
    total,
    delivery_fee: orderType === 'delivery' ? deliveryFee : 0,
    delivery_distance_km: orderType === 'delivery' ? deliveryDistanceKm : null,
    payment_method: paymentMethod,
    address,
    notes: order?.notes ? String(order.notes).trim() : '',
    change_for: changeFor,
    items
  };
}

function withDbGuard(action) {
  if (!dbReady || !db) {
    throw new Error('Banco não inicializado.');
  }

  if (!app.isPackaged) {
    return action();
  }

  if (isLicenseAccessBlocked()) {
    throw new Error('Assinatura vencida ou bloqueada. Atualize o pagamento para continuar usando o sistema.');
  }

  return action();
}

// IPC Handlers para comunicação com o banco de dados

// WhatsApp
ipcMain.handle('whatsapp-start', async () => await startWhatsapp());
ipcMain.handle('whatsapp-status', async () => getWhatsappStatus());
ipcMain.handle('whatsapp-logout', async () => await logoutWhatsapp());
ipcMain.handle('whatsapp-send', async (event, phone, text) => await sendWhatsappMessage(phone, text));

// Produtos
ipcMain.handle('get-all-products', () => {
  try {
    return withDbGuard(() => db.getAllProducts());
  } catch (error) {
    logError('get-all-products failed', error);
    return [];
  }
});

ipcMain.handle('get-product-categories', () => {
  try {
    return withDbGuard(() => db.getProductCategories());
  } catch (error) {
    logError('get-product-categories failed', error);
    return [];
  }
});

ipcMain.handle('save-product-category', (event, category) => {
  try {
    return withDbGuard(() => db.saveProductCategory(category));
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-product-category', (event, value) => {
  try {
    return withDbGuard(() => db.deleteProductCategory(value));
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('create-mobile-product-session', async (event, options = {}) => {
  try {
    return await createMobileCatalogSession(options);
  } catch (error) {
    logError('Falha ao criar sessão mobile de produtos', error);
    return { success: false, error: error.message || 'Não foi possível criar o QR Code de cadastro.' };
  }
});

ipcMain.handle('search-customers-by-phone', (event, query) => {
  try {
    return withDbGuard(() => db.searchCustomersByPhoneSuffix(query));
  } catch (error) {
    logError('search-customers-by-phone failed', error);
    return [];
  }
});

ipcMain.handle('search-customers-by-name', (event, query) => {
  try {
    return withDbGuard(() => db.searchCustomersByName(query));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-delivery-config', () => {
  try {
    return withDbGuard(() => db.getDeliveryConfig());
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-delivery-config', (event, config) => {
  try {
    return withDbGuard(() => db.saveDeliveryConfig(config));
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-online-orders-config', () => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const config = getOnlineOrdersConfig();
    return { success: true, config };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-online-orders-config', (event, config) => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const normalized = normalizeOnlineOrdersConfig(config);
    const validationError = validateOnlineOrdersConfig(normalized);
    if (validationError) {
      return { success: false, error: validationError };
    }

    db.setSetting('online_orders_config', normalized);
    db.save();
    startOnlineOrdersMonitor();
    scheduleOnlineOrdersMonitorRetry('config-save', 1500);
    return { success: true, config: normalized };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('check-online-orders-now', async () => {
  try {
    await pollOnlineOrders();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('create-motoboy-pairing-code', async () => {
  try {
    return await requestMotoboyPairingCode();
  } catch (error) {
    logError('Falha ao criar pareamento do motoboy', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-motoboy-location', async () => {
  try {
    return await requestMotoboyLocation();
  } catch (error) {
    logError('Falha ao buscar localização do motoboy', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-license-config', () => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const config = db.getLicenseConfig();
    cachedLicenseState = normalizeLicenseState(config);
    return { success: true, config: cachedLicenseState };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-admin-panel-config', () => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const config = db.getAdminPanelConfig ? db.getAdminPanelConfig() : DEFAULT_ADMIN_PANEL_CONFIG;
    return { success: true, config };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-admin-panel-config', (event, config) => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const result = db.saveAdminPanelConfig ? db.saveAdminPanelConfig(config) : { success: false, error: 'Método indisponível.' };
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-license-config', (event, config) => {
  try {
    if (!dbReady || !db) {
      return { success: false, error: 'Banco não inicializado.' };
    }

    const result = db.saveLicenseConfig(config);
    const normalized = normalizeLicenseState(result.config);
    cachedLicenseState = normalized;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('license-status-changed', normalized);
    }
    return { success: true, config: normalized };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('check-license-status', async () => {
  try {
    const state = await refreshLicenseState({ persist: true });
    return { success: true, config: state };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

function buildLicenseEndpoint(validationUrl, endpointSuffix) {
  let endpoint = validationUrl;
  try {
    const url = new URL(validationUrl);
    const cleanPath = url.pathname.replace(/\/license\/check$/, '').replace(/\/+$/, '');
    url.pathname = `${cleanPath}/${endpointSuffix}`;
    endpoint = url.toString();
  } catch (error) {
    logError(`Falha ao processar URL do endpoint ${endpointSuffix}`, error);
  }
  return endpoint;
}

function persistLicenseState(nextState) {
  cachedLicenseState = normalizeLicenseState(nextState);
  if (dbReady && db) {
    db.saveLicenseConfig(cachedLicenseState);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('license-status-changed', cachedLicenseState);
  }
  return cachedLicenseState;
}

async function requestLicensePaymentLink() {
  const currentState = normalizeLicenseState(cachedLicenseState);
  if (!currentState.licenseKey) {
    return { success: false, error: 'Chave de licença não configurada.' };
  }

  const endpoint = buildLicenseEndpoint(currentState.validationUrl, 'license/payment-link');

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId: LICENSE_APP_ID,
        licenseKey: currentState.licenseKey,
        productCode: currentState.productCode || 'athos-pdv',
        product: 'athos-pdv'
      })
    });
    
    const results = await response.json().catch(() => ({}));

    if (!response.ok) {
       return { success: false, error: results.error || results.message || `O servidor respondeu com erro ${response.status}` };
    }

    const updatedConfig = results.config || {};
    const paymentUrl = results.paymentUrl || updatedConfig.paymentUrl || updatedConfig.asaasInvoiceUrl || '';

    const persisted = persistLicenseState({
      ...currentState, 
      ...updatedConfig, 
      paymentUrl, 
      lastCheckedAt: new Date().toISOString() 
    });

    return { success: true, config: persisted };
  } catch (err) {
    logError('Falha ao solicitar link de pagamento', err);
    return { success: false, error: 'Erro de conexão: ' + err.message };
  }
}

async function requestLicensePaymentPix() {
  const currentState = normalizeLicenseState(cachedLicenseState);
  if (!currentState.licenseKey) {
    return { success: false, error: 'Chave de licença não configurada.' };
  }

  const endpoint = buildLicenseEndpoint(currentState.validationUrl, 'license/payment-pix');

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId: LICENSE_APP_ID,
        licenseKey: currentState.licenseKey,
        productCode: currentState.productCode || 'athos-pdv',
        product: 'athos-pdv'
      })
    });

    const results = await response.json().catch(() => ({}));
    if (!response.ok || !results?.success) {
      return {
        success: false,
        error: results?.error || results?.message || `Não foi possível obter o PIX (${response.status}).`
      };
    }

    const updatedConfig = results.config || {};
    const paymentUrl = results.paymentUrl || updatedConfig.paymentUrl || updatedConfig.asaasInvoiceUrl || '';
    const persisted = persistLicenseState({
      ...currentState,
      ...updatedConfig,
      paymentUrl,
      lastCheckedAt: new Date().toISOString()
    });

    return {
      success: true,
      config: persisted,
      pix: results.pix || null,
      paymentUrl: paymentUrl || null,
    };
  } catch (err) {
    logError('Falha ao solicitar dados PIX', err);
    return { success: false, error: 'Erro de conexão: ' + err.message };
  }
}

ipcMain.handle('request-license-payment-link', async () => {
  return await requestLicensePaymentLink();
});

ipcMain.handle('request-license-payment-pix', async () => {
  return await requestLicensePaymentPix();
});

ipcMain.handle('perform-in-app-update', async () => {
  return {
    success: false,
    disabled: true,
    error: 'Atualização por push está desativada nesta versão do Athos.',
  };
});

ipcMain.handle('calculate-delivery-by-cep', async (event, cep) => {
  try {
    const normalizedCep = normalizeDigits(cep);

    if (normalizedCep.length !== 8) {
      throw new Error('CEP inválido.');
    }

    const deliveryConfig = withDbGuard(() => db.getDeliveryConfig());
    return await calculateDeliveryByCep(normalizedCep, deliveryConfig);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.minimize();
  }
});

ipcMain.handle('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
});

ipcMain.handle('window-open-external', async (event, url) => {
  try {
    const raw = String(url || '').trim();
    if (!raw) {
      return { success: false, error: 'URL vazia.' };
    }

    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { success: false, error: 'URL inválida para abertura externa.' };
    }

    await shell.openExternal(parsed.toString());
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message || 'Não foi possível abrir o link.' };
  }
});

ipcMain.handle('window-open-payment-window', async (event, url) => {
  try {
    const raw = String(url || '').trim();
    if (!raw) {
      return { success: false, error: 'URL de pagamento vazia.' };
    }

    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { success: false, error: 'URL inválida para pagamento.' };
    }

    if (paymentWindow && !paymentWindow.isDestroyed()) {
      paymentWindow.focus();
      paymentWindow.loadURL(parsed.toString());
      return { success: true };
    }

    paymentWindow = new BrowserWindow({
      width: 460,
      height: 760,
      minWidth: 420,
      minHeight: 700,
      parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
      modal: Boolean(mainWindow && !mainWindow.isDestroyed()),
      show: false,
      autoHideMenuBar: true,
      title: 'Pagamento da assinatura',
      icon: resolveWindowIconPath(),
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
      },
    });

    paymentWindow.on('closed', () => {
      paymentWindow = null;
    });

    paymentWindow.once('ready-to-show', () => {
      if (paymentWindow && !paymentWindow.isDestroyed()) {
        paymentWindow.show();
        paymentWindow.focus();
      }
    });

    await paymentWindow.loadURL(parsed.toString());
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message || 'Não foi possível abrir o pagamento no aplicativo.' };
  }
});

ipcMain.handle('save-product', (event, product) => {
  try {
    const payload = sanitizeProductPayload(product);
    const result = withDbGuard(() => db.saveProduct(payload));
    if (result?.success) {
      broadcastProductsChanged({ source: 'desktop', productCode: payload.code, productName: payload.name });
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-product', (event, id) => {
  try {
    if (!id) {
      throw new Error('Produto inválido.');
    }

    const result = withDbGuard(() => db.deleteProduct(id));
    if (result?.success) {
      broadcastProductsChanged({ source: 'desktop-delete', productId: id });
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('inventory-overview', () => {
  try {
    return withDbGuard(() => db.getInventoryOverview());
  } catch (error) {
    logError('inventory-overview failed', error);
    return {
      products: [],
      stockItems: [],
      lowStock: [],
      totals: {
        stockValue: 0,
        productValue: 0,
        inputsValue: 0,
        controlledProducts: 0,
        stockItems: 0,
      },
      error: error.message,
    };
  }
});

ipcMain.handle('inventory-save-item', (event, item) => {
  try {
    const kind = String(item?.kind || 'insumo').trim().toLowerCase() === 'mercadoria'
      ? 'mercadoria'
      : 'insumo';
    const code = String(item?.code || '').trim();

    const result = withDbGuard(() => {
      if (kind === 'mercadoria') {
        const quantity = normalizeMobileCatalogPrice(item?.quantity);
        const price = normalizeMobileCatalogPrice(item?.sale_price ?? item?.price);
        const categoryLabel = String(item?.category || 'Mercadorias').trim() || 'Mercadorias';
        const categoryResult = db.saveProductCategory({ label: categoryLabel });
        const existingProduct = code ? db.getProductByCode(code) : null;

        if (!Number.isFinite(quantity) || quantity < 0) {
          return { success: false, error: 'Informe uma quantidade válida para a mercadoria.' };
        }

        if (!Number.isFinite(price) || price < 0) {
          return { success: false, error: 'Informe o preço de venda da mercadoria.' };
        }

        const payload = sanitizeProductPayload({
          id: existingProduct?.id || null,
          code,
          name: item?.name,
          description: '',
          type: categoryResult?.category?.value || 'mercadorias',
          size: null,
          price,
          stock_quantity: quantity,
          stock_enabled: true,
          stock_unit: item?.unit || existingProduct?.stock_unit || 'un',
          min_stock: item?.min_quantity ?? existingProduct?.min_stock ?? 0,
          cost_price: item?.cost_per_unit ?? existingProduct?.cost_price ?? 0,
        });

        return db.saveProduct(payload);
      }

      const duplicatedProduct = code ? db.getProductByCode(code) : null;
      if (duplicatedProduct?.id) {
        return {
          success: false,
          error: 'Este código já pertence a um produto vendido. Use o tipo Mercadoria vendida para controlar esse estoque.',
        };
      }

      return db.saveStockItem({ ...item, kind });
    });
    if (result?.success) {
      if (kind === 'mercadoria') {
        broadcastProductsChanged({ source: 'desktop-stock-product', productCode: code, productName: item?.name });
      }
      broadcastInventoryChanged({ source: 'desktop-stock', itemName: item?.name });
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('inventory-delete-item', (event, id) => {
  try {
    const result = withDbGuard(() => db.deleteStockItem(id));
    if (result?.success) {
      broadcastInventoryChanged({ source: 'desktop-stock-delete', itemId: id });
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('inventory-get-product-recipe', (event, productId) => {
  try {
    return withDbGuard(() => db.getProductStockRecipe(productId));
  } catch (error) {
    logError('inventory-get-product-recipe failed', error);
    return [];
  }
});

ipcMain.handle('inventory-save-product-recipe', (event, productId, items) => {
  try {
    const result = withDbGuard(() => db.saveProductStockRecipe(productId, items));
    if (result?.success) {
      broadcastInventoryChanged({ source: 'desktop-recipe', productId });
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Pedidos
ipcMain.handle('get-all-orders', () => {
  try {
    return withDbGuard(() => db.getAllOrders());
  } catch (error) {
    return [];
  }
});

ipcMain.handle('reset-orders-data', () => {
  try {
    return withDbGuard(() => db.resetOrdersData());
  } catch (error) {
    return { success: false, error: error.message || 'Nao foi possivel zerar os pedidos.' };
  }
});

ipcMain.handle('save-order', (event, order) => {
  try {
    const payload = sanitizeOrderPayload(order);
    const result = withDbGuard(() => db.saveOrder(payload));
    if (result?.success && payload.order_type === 'delivery') {
      scheduleMotoboyDeliveriesSync('save-order');
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('update-order', (event, id, order) => {
  try {
    const normalizedId = Number(id);

    if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
      throw new Error('Pedido inválido para edição.');
    }

    const payload = sanitizeOrderPayload(order);
    const result = withDbGuard(() => db.updateOrder(normalizedId, payload));
    if (result?.success) {
      scheduleMotoboyDeliveriesSync('update-order');
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('print-order', async (event, html) => {
  if (!html) {
    return { success: false, error: 'Conteudo de impressao nao informado' };
  }

  let printerConfig = { ...DEFAULT_PRINTER_CONFIG };
  try {
    if (dbReady && db) {
      const config = db.getSetting('printer_config') || {};
      printerConfig = normalizePrinterConfig(config);
    }
  } catch (e) {
    logError('Falha ao obter config de impressora para impressao', e);
  }

  return printHtmlSilently(html, printerConfig);
});

ipcMain.handle('open-cash-drawer', async () => {
  try {
    let printerConfig = { ...DEFAULT_PRINTER_CONFIG };
    if (dbReady && db) {
      printerConfig = normalizePrinterConfig(db.getSetting('printer_config') || {});
    }

    const result = await openCashDrawer(printerConfig);
    if (!result?.success) {
      logError('Falha ao abrir gaveta', new Error(result?.error || 'Erro desconhecido'));
    }
    return result;
  } catch (error) {
    logError('Falha ao abrir gaveta', error);
    return { success: false, error: error.message || 'Falha ao abrir a gaveta.' };
  }
});

ipcMain.handle('update-order-status', (event, id, status) => {
  try {
    if (!['preparing', 'ready', 'delivering', 'completed', 'cancelled'].includes(status)) {
      throw new Error('Status inválido.');
    }

    const result = withDbGuard(() => db.updateOrderStatus(id, status));
    if (result?.success) {
      scheduleMotoboyDeliveriesSync('update-order-status');
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-orders-by-status', (event, status) => {
  try {
    return withDbGuard(() => db.getOrdersByStatus(status));
  } catch (error) {
    return [];
  }
});

// Relatórios
ipcMain.handle('get-sales-report', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getSalesReport(startDate, endDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-items-sold', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getItemsSold(startDate, endDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-average-ticket', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getAverageTicket(startDate, endDate));
  } catch (error) {
    return null;
  }
});

ipcMain.handle('get-period-comparison-report', (event, referenceDate) => {
  try {
    return withDbGuard(() => db.getPeriodComparisonReport(referenceDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-peak-hours-report', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getPeakHoursReport(startDate, endDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-recurring-customers-report', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getRecurringCustomersReport(startDate, endDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-ticket-overview-report', (event, referenceDate) => {
  try {
    return withDbGuard(() => db.getTicketOverview(referenceDate));
  } catch (error) {
    return null;
  }
});

ipcMain.handle('get-sales-goals-report', (event, referenceDate) => {
  try {
    return withDbGuard(() => db.getSalesGoalsProgress(referenceDate));
  } catch (error) {
    return null;
  }
});

ipcMain.handle('save-sales-goals', (event, goals) => {
  try {
    return withDbGuard(() => db.saveReportGoals(goals));
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Motoboy
ipcMain.handle('get-motoboy-report', (event, startDate, endDate) => {
  try {
    return withDbGuard(() => db.getDeliveryReportByDay(startDate, endDate));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('get-motoboy-day-details', (event, date) => {
  try {
    return withDbGuard(() => db.getDeliveryDetailsByDay(date));
  } catch (error) {
    return [];
  }
});

ipcMain.handle('save-motoboy-manual-entry', (event, entry) => {
  try {
    const result = withDbGuard(() => db.saveMotoboyManualEntry(entry));
    if (result?.success) {
      scheduleMotoboyDeliveriesSync('manual-entry');
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-motoboy-config', () => {
  try {
    return withDbGuard(() => {
      return normalizeMotoboyConfig(db.getSetting('motoboy_config'));
    });
  } catch (error) {
    return normalizeMotoboyConfig(null);
  }
});

ipcMain.handle('save-motoboy-config', (event, config) => {
  try {
    return withDbGuard(() => {
      const normalized = normalizeMotoboyConfig(config);
      db.setSetting('motoboy_config', normalized);
      db.save();
      return { success: true, config: normalized };
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-client-profile', () => {
  try {
    return getClientProfile();
  } catch (error) {
    return { ...DEFAULT_CLIENT_PROFILE };
  }
});
ipcMain.handle('get-payment-report', (event, start, end) => {
  try {
    return withDbGuard(() => db.getPaymentMethodsReport(start, end));
  } catch (error) {
    logError('get-payment-report failed', error);
    return [];
  }
});

// Configurações de Impressora
ipcMain.handle('get-printers', async () => {
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers;
  } catch (error) {
    logError('Falha ao listar impressoras', error);
    return [];
  }
});

ipcMain.handle('get-printer-config', () => {
  try {
    if (!dbReady || !db) return { ...DEFAULT_PRINTER_CONFIG };
    return normalizePrinterConfig(db.getSetting('printer_config') || {});
  } catch (error) {
    return { ...DEFAULT_PRINTER_CONFIG };
  }
});

ipcMain.handle('save-printer-config', (event, config) => {
  try {
    if (!dbReady || !db) throw new Error('Banco não inicializado');
    const normalized = normalizePrinterConfig(config || {});
    db.setSetting('printer_config', normalized);
    db.save();
    return { success: true, config: normalized };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
