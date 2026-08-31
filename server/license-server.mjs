import fs from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const LICENSE_ADMIN_TOKEN = String(process.env.LICENSE_ADMIN_TOKEN || 'adminathos').trim();
const PRODUCT_CODE = String(process.env.PRODUCT_CODE || 'athos-pdv').trim();
const PRODUCT_NAME = String(process.env.PRODUCT_NAME || 'Athos PDV').trim();
const STORE_PATH = path.join(__dirname, 'license-store.json');
const CORS_ORIGIN = String(process.env.CORS_ORIGIN || '*').trim() || '*';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_PREFIX = 'athos:session:';
const PORTAL_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PORTAL_TRIAL_DAYS = Number(process.env.PORTAL_TRIAL_DAYS || 30);
const PORTAL_DOWNLOAD_URL = String(process.env.PORTAL_DOWNLOAD_URL || '').trim();
const PORTAL_DOWNLOAD_PATH = String(
  process.env.PORTAL_DOWNLOAD_PATH || 'C:/Users/lsant/Desktop/PDV COM LICENSA/Sistema de Pedidos Athos Setup 1.0.5.exe',
).trim();
const PORTAL_DOWNLOAD_NAME = String(process.env.PORTAL_DOWNLOAD_NAME || 'Athos-PDV-Instalador.exe').trim();
const PORTAL_DEFAULT_PLAN = String(process.env.PORTAL_DEFAULT_PLAN || 'Teste Grátis 30 Dias').trim();

const ACTIVE_STATUSES = new Set(['active', 'trialing']);
const BLOCKING_STATUSES = new Set(['blocked', 'expired', 'past_due', 'canceled', 'unpaid', 'disabled', 'unconfigured']);

let storeCache = null;

function nowIso() {
  return new Date().toISOString();
}

function normalizeKey(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function hashPassword(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function generateToken() {
  return crypto.randomUUID().replace(/-/g, '');
}

function resolvePortalDownloadUrl() {
  if (PORTAL_DOWNLOAD_URL) {
    return PORTAL_DOWNLOAD_URL;
  }
  return '/portal/download/latest';
}

function safeJsonParse(value, fallback = null) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    Vary: 'Origin',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  if (!raw.length) {
    return { raw, json: {} };
  }
  return { raw, json: safeJsonParse(raw.toString('utf8'), {}) };
}

function defaultStore() {
  return {
    version: 1,
    products: {
      [PRODUCT_CODE]: {
        productCode: PRODUCT_CODE,
        name: PRODUCT_NAME,
        active: true,
      },
    },
    licenses: {},
    sessions: {},
    portalUsers: {},
    portalSessions: {},
  };
}

async function loadStore() {
  if (storeCache) {
    return storeCache;
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = safeJsonParse(raw, null);

    if (parsed && typeof parsed === 'object') {
      storeCache = {
        ...defaultStore(),
        ...parsed,
        products: {
          ...defaultStore().products,
          ...(parsed.products || {}),
        },
        licenses: {
          ...defaultStore().licenses,
          ...(parsed.licenses || {}),
        },
        sessions: {
          ...defaultStore().sessions,
          ...(parsed.sessions || {}),
        },
        portalUsers: {
          ...defaultStore().portalUsers,
          ...(parsed.portalUsers || {}),
        },
        portalSessions: {
          ...defaultStore().portalSessions,
          ...(parsed.portalSessions || {}),
        },
      };
      for (const [token, session] of Object.entries(storeCache.sessions || {})) {
        if (session?.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
          delete storeCache.sessions[token];
        }
      }
      for (const [token, session] of Object.entries(storeCache.portalSessions || {})) {
        if (session?.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
          delete storeCache.portalSessions[token];
        }
      }
      if (Object.keys(parsed.sessions || {}).length !== Object.keys(storeCache.sessions || {}).length) {
        await saveStore(storeCache);
      }
      return storeCache;
    }
  } catch {
    // Arquivo ainda não existe.
  }

  storeCache = defaultStore();
  await saveStore(storeCache);
  return storeCache;
}

async function saveStore(store) {
  storeCache = store;
  await fs.writeFile(STORE_PATH, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

async function authorizeAdmin(req) {
  if (!LICENSE_ADMIN_TOKEN) {
    throw new Error('Defina LICENSE_ADMIN_TOKEN para usar a área administrativa.');
  }

  const header = String(req.headers.authorization || '').trim();
  if (!header.startsWith('Bearer ')) {
    throw new Error('Acesso administrativo negado.');
  }

  const token = header.slice(7).trim();
  if (token === LICENSE_ADMIN_TOKEN) {
    return { token, kind: 'master' };
  }

  const store = await loadStore();
  const session = store.sessions?.[token];
  if (!session) {
    throw new Error('Sessão administrativa expirada.');
  }

  if (session.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
    delete store.sessions[token];
    await saveStore(store);
    throw new Error('Sessão administrativa expirada.');
  }

  return { token, kind: 'session' };
}

async function createAdminSession() {
  const token = generateToken();
  const store = await loadStore();
  store.sessions[token] = {
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };
  await saveStore(store);
  return { token, expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000) };
}

async function removeAdminSession(token) {
  if (!token) return;
  const store = await loadStore();
  if (store.sessions?.[token]) {
    delete store.sessions[token];
    await saveStore(store);
  }
}

function publicPortalUser(user, license = null) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    businessName: user.businessName,
    createdAt: user.createdAt,
    licenseKey: user.licenseKey,
    trialEndsAt: user.trialEndsAt || null,
    license: license
      ? {
          licenseKey: license.licenseKey,
          status: license.status,
          reason: license.reason || licenseReason(license.status),
          expiresAt: license.expiresAt || null,
          planName: license.planName || '',
          monthlyValue: Number(license.monthlyValue || 0) || 0,
          dueDay: Number(license.dueDay || 0) || 0,
          paymentLink: license.asaasInvoiceUrl || null,
        }
      : null,
  };
}

async function createPortalSession(userId) {
  const token = generateToken();
  const store = await loadStore();
  store.portalSessions[token] = {
    userId,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + PORTAL_SESSION_TTL_MS).toISOString(),
  };
  await saveStore(store);
  return { token, expiresInSeconds: Math.floor(PORTAL_SESSION_TTL_MS / 1000) };
}

async function removePortalSession(token) {
  if (!token) return;
  const store = await loadStore();
  if (store.portalSessions?.[token]) {
    delete store.portalSessions[token];
    await saveStore(store);
  }
}

async function authorizePortal(req) {
  const header = String(req.headers.authorization || '').trim();
  if (!header.startsWith('Bearer ')) {
    throw new Error('Sessão do portal inválida.');
  }

  const token = header.slice(7).trim();
  const store = await loadStore();
  const session = store.portalSessions?.[token];
  if (!session) {
    throw new Error('Sessão do portal expirada.');
  }

  if (session.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
    delete store.portalSessions[token];
    await saveStore(store);
    throw new Error('Sessão do portal expirada.');
  }

  const user = store.portalUsers?.[session.userId];
  if (!user) {
    delete store.portalSessions[token];
    await saveStore(store);
    throw new Error('Usuário do portal não encontrado.');
  }

  return { token, userId: session.userId, user, store };
}

function generateTrialLicenseKey(store) {
  let licenseKey = '';
  do {
    licenseKey = `ATHOS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  } while (store.licenses?.[licenseKey]);
  return licenseKey;
}

function normalizeStatus(status) {
  const normalized = String(status || '').trim().toLowerCase();
  if (ACTIVE_STATUSES.has(normalized)) {
    return normalized;
  }
  if (BLOCKING_STATUSES.has(normalized)) {
    return normalized;
  }
  return 'blocked';
}

function licenseReason(status) {
  const reasons = {
    active: '',
    trialing: 'Assinatura em teste.',
    blocked: 'Assinatura bloqueada.',
    expired: 'Assinatura expirada.',
    past_due: 'Pagamento em atraso.',
    canceled: 'Assinatura cancelada.',
    unpaid: 'Pagamento em aberto.',
    disabled: 'Licença desativada.',
    unconfigured: 'Licença não configurada.',
  };

  return reasons[String(status || '').toLowerCase()] || 'Licença indisponível.';
}

async function listLicenses() {
  const store = await loadStore();
  return Object.values(store.licenses || {}).sort((a, b) => String(a.licenseKey).localeCompare(String(b.licenseKey)));
}

async function registerPortalUser(body) {
  const store = await loadStore();
  const name = String(body.name || body.customerName || '').trim();
  const email = normalizeEmail(body.email || body.customerEmail || '');
  const phone = normalizePhone(body.phone || body.customerPhone || body.whatsapp || '');
  const businessName = String(body.businessName || body.delivery || body.company || '').trim();
  const password = String(body.password || '').trim();

  if (!name) throw new Error('Informe seu nome.');
  if (!email) throw new Error('Informe seu e-mail.');
  if (!phone) throw new Error('Informe seu WhatsApp.');
  if (!businessName) throw new Error('Informe o nome do seu delivery.');
  if (password.length < 4) throw new Error('A senha precisa ter pelo menos 4 caracteres.');

  const existingUser = Object.values(store.portalUsers || {}).find((user) => user.email === email);
  if (existingUser) {
    throw new Error('Já existe uma conta cadastrada com este e-mail.');
  }

  const userId = generateToken();
  const licenseKey = generateTrialLicenseKey(store);
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + PORTAL_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const license = {
    licenseKey,
    productCode: PRODUCT_CODE,
    customerName: name,
    customerEmail: email,
    customerPhone: phone,
    customerCpfCnpj: '',
    planName: PORTAL_DEFAULT_PLAN,
    monthlyValue: 99,
    dueDay: 0,
    notes: `Cadastro automático via portal (${businessName}).`,
    status: 'trialing',
    expiresAt: trialEndsAt,
    reason: 'Período grátis de 30 dias ativo.',
    createdAt: nowIso(),
    updatedAt: nowIso(),
    lastSyncedAt: nowIso(),
    lastEventType: 'portal.register',
    asaasCustomerId: '',
    asaasSubscriptionId: '',
    asaasInvoiceUrl: '',
    asaasBillingType: 'PIX',
  };

  const user = {
    id: userId,
    name,
    email,
    phone,
    businessName,
    passwordHash: hashPassword(password),
    licenseKey,
    role: 'client',
    createdAt: nowIso(),
    updatedAt: nowIso(),
    trialEndsAt,
  };

  store.portalUsers[userId] = user;
  store.licenses[licenseKey] = license;
  await saveStore(store);

  const session = await createPortalSession(userId);
  return {
    user: publicPortalUser(user, license),
    license,
    session,
  };
}

async function loginPortalUser(body) {
  const store = await loadStore();
  const email = normalizeEmail(body.email || '');
  const password = String(body.password || '').trim();
  const user = Object.values(store.portalUsers || {}).find((entry) => entry.email === email);

  if (!user || user.passwordHash !== hashPassword(password)) {
    throw new Error('E-mail ou senha inválidos.');
  }

  const license = store.licenses?.[user.licenseKey] || null;
  const session = await createPortalSession(user.id);
  return {
    user: publicPortalUser(user, license),
    session,
  };
}

async function upsertLicense(body) {
  const source = body?.license && typeof body.license === 'object' ? body.license : body;
  const store = await loadStore();
  const licenseKey = normalizeKey(source.licenseKey || source.license_key || source.key);

  if (!licenseKey) {
    throw new Error('licenseKey é obrigatório.');
  }

  const existing = store.licenses[licenseKey] || {};
  const status = normalizeStatus(source.status || existing.status || 'blocked');

  const record = {
    ...existing,
    licenseKey,
    productCode: String(source.productCode || source.product || existing.productCode || PRODUCT_CODE).trim() || PRODUCT_CODE,
    customerName: String(source.customerName || existing.customerName || '').trim(),
    customerEmail: String(source.customerEmail || existing.customerEmail || '').trim(),
    customerPhone: String(source.customerPhone || existing.customerPhone || '').trim(),
    planName: String(source.planName || existing.planName || '').trim(),
    monthlyValue: Number(source.monthlyValue ?? existing.monthlyValue ?? 0) || 0,
    dueDay: Number(source.dueDay ?? existing.dueDay ?? 0) || 0,
    notes: String(source.notes || existing.notes || '').trim(),
    status,
    expiresAt: source.expiresAt ? String(source.expiresAt) : existing.expiresAt || null,
    reason: String(source.reason || licenseReason(status) || existing.reason || '').trim(),
    createdAt: existing.createdAt || nowIso(),
    updatedAt: nowIso(),
    lastSyncedAt: nowIso(),
    lastEventType: source.lastEventType || 'admin.update',
    asaasCustomerId: String(source.asaasCustomerId || existing.asaasCustomerId || '').trim(),
    asaasSubscriptionId: String(source.asaasSubscriptionId || existing.asaasSubscriptionId || '').trim(),
    asaasInvoiceUrl: String(source.asaasInvoiceUrl || existing.asaasInvoiceUrl || '').trim(),
    asaasBillingType: String(source.asaasBillingType || existing.asaasBillingType || '').trim().toUpperCase(),
    customerCpfCnpj: String(source.customerCpfCnpj || existing.customerCpfCnpj || '').replace(/\D/g, ''),
  };

  store.licenses[licenseKey] = record;
  await saveStore(store);
  return record;
}

async function getLicenseResponse(body) {
  const store = await loadStore();
  const licenseKey = normalizeKey(body.licenseKey || body.license_key || body.key);
  const productCode = String(body.product || body.productCode || PRODUCT_CODE).trim() || PRODUCT_CODE;

  if (!licenseKey) {
    return {
      allowed: false,
      status: 'blocked',
      reason: 'Informe a chave da licença.',
    };
  }

  const record = store.licenses[licenseKey];
  if (!record) {
    return {
      allowed: false,
      status: 'blocked',
      reason: 'Licença não encontrada.',
      licenseKey,
      product: productCode,
    };
  }

  let status = normalizeStatus(record.status);
  let allowed = ACTIVE_STATUSES.has(status);

  // Auto-sync com Asaas se estiver bloqueado
  if (!allowed && record.asaasSubscriptionId) {
    try {
       const sub = await asaasRequest('GET', `/subscriptions/${record.asaasSubscriptionId}`);
       if (sub.status?.toUpperCase() === 'ACTIVE' || sub.status?.toUpperCase() === 'TRIALING') {
         status = 'active';
         allowed = true;
         record.status = 'active';
         record.reason = '';
         record.lastSyncedAt = nowIso();
         record.lastEventType = 'sync.auto';
         await saveStore(store);
       }
    } catch (e) {
       console.error('Falha no auto-sync local:', e.message);
    }
  }

  return {
    allowed,
    status,
    reason: allowed ? '' : record.reason || licenseReason(status),
    expiresAt: record.expiresAt || null,
    licenseKey: record.licenseKey,
    product: record.productCode || productCode,
    customerEmail: record.customerEmail || null,
    customerName: record.customerName || null,
    lastSyncedAt: record.lastSyncedAt || null,
    paymentLink: record.asaasInvoiceUrl || null,
  };
}

async function asaasRequest(method, path, body = null) {
  const apiKey = (process.env.ASAAS_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!apiKey) throw new Error('ASAAS_API_KEY não configurada no servidor.');
  
  // Debug (pode remover após validar)
  if (apiKey.length > 10) {
    console.log(`[Asaas] Usando chave iniciada em: ${apiKey.substring(0, 15)}...`);
  }

  const options = {
    method,
    hostname: 'api.asaas.com',
    port: 443,
    path: `/v3${path}`,
    headers: {
      'Content-Type': 'application/json',
      'access_token': apiKey,
      'User-Agent': 'Athos-PDV-Server',
    },
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        const parsed = safeJsonParse(data, {});
        if (res.statusCode >= 400) {
          const errMsg = parsed.errors?.[0]?.description || parsed.message || `Erro Asaas (${res.statusCode})`;
          reject(new Error(errMsg));
        } else {
          resolve(parsed);
        }
      });
    });
    req.on('error', (err) => { reject(err); });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function streamDownload(res) {
  const filePath = PORTAL_DOWNLOAD_PATH;
  const stat = await fs.stat(filePath);
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': stat.size,
    'Content-Disposition': `attachment; filename="${PORTAL_DOWNLOAD_NAME.replace(/"/g, '')}"`,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    Vary: 'Origin',
  });

  const stream = (await import('node:fs')).createReadStream(filePath);
  stream.pipe(res);
}

async function handleRequest(req, res) {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || `localhost:${PORT}`}`);

if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': CORS_ORIGIN,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/health') {
    sendJson(res, 200, {
      ok: true,
      productCode: PRODUCT_CODE,
      productName: PRODUCT_NAME,
      adminConfigured: Boolean(LICENSE_ADMIN_TOKEN),
      portalEnabled: true,
      demoLicenseKey: null,
    });
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/portal/register') {
    try {
      const { json } = await readJsonBody(req);
      const result = await registerPortalUser(json);
      sendJson(res, 200, {
        ok: true,
        token: result.session.token,
        expiresInSeconds: result.session.expiresInSeconds,
        user: result.user,
        license: result.license,
        downloadUrl: resolvePortalDownloadUrl(),
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/portal/login') {
    try {
      const { json } = await readJsonBody(req);
      const result = await loginPortalUser(json);
      sendJson(res, 200, {
        ok: true,
        token: result.session.token,
        expiresInSeconds: result.session.expiresInSeconds,
        user: result.user,
        downloadUrl: resolvePortalDownloadUrl(),
      });
    } catch (error) {
      sendJson(res, 401, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/portal/logout') {
    try {
      const portal = await authorizePortal(req);
      await removePortalSession(portal.token);
      sendJson(res, 200, { ok: true });
    } catch (error) {
      sendJson(res, 403, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/portal/me') {
    try {
      const portal = await authorizePortal(req);
      const license = portal.store.licenses?.[portal.user.licenseKey] || null;
      sendJson(res, 200, {
        ok: true,
        user: publicPortalUser(portal.user, license),
        downloadUrl: resolvePortalDownloadUrl(),
      });
    } catch (error) {
      sendJson(res, 401, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/portal/download/latest') {
    try {
      if (PORTAL_DOWNLOAD_URL) {
        res.writeHead(302, { Location: PORTAL_DOWNLOAD_URL, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      await streamDownload(res);
    } catch (error) {
      sendJson(res, 404, { ok: false, error: `Arquivo de download não encontrado: ${error.message}` });
    }
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/admin/login') {
    const { json } = await readJsonBody(req);
    const password = String(json?.password || '').trim();

    if (!LICENSE_ADMIN_TOKEN) {
      sendJson(res, 500, { ok: false, error: 'Defina LICENSE_ADMIN_TOKEN para usar a área administrativa.' });
      return;
    }

    if (password !== LICENSE_ADMIN_TOKEN) {
      sendJson(res, 401, { ok: false, error: 'Senha administrativa inválida.' });
      return;
    }

    const session = await createAdminSession();
    sendJson(res, 200, { ok: true, token: session.token, expiresInSeconds: session.expiresInSeconds });
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/admin/logout') {
    try {
      const auth = await authorizeAdmin(req);
      if (auth.kind === 'session') {
        await removeAdminSession(auth.token);
      }
      sendJson(res, 200, { ok: true });
    } catch (error) {
      sendJson(res, 403, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/licenses') {
    await authorizeAdmin(req);
    sendJson(res, 200, { ok: true, licenses: await listLicenses() });
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname.startsWith('/licenses/')) {
    await authorizeAdmin(req);
    const licenseKey = normalizeKey(decodeURIComponent(requestUrl.pathname.slice('/licenses/'.length)));
    const store = await loadStore();
    const record = store.licenses[licenseKey] || null;
    sendJson(res, record ? 200 : 404, { ok: Boolean(record), license: record });
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/license/payment-link') {
    const { json } = await readJsonBody(req);
    const licenseKey = normalizeKey(json.licenseKey || json.key);
    const store = await loadStore();
    const record = store.licenses[licenseKey];
    if (!record) return sendJson(res, 404, { ok: false, error: 'Licença não encontrada.' });
    
    // Tenta gerar/recuperar link dinâmico no Asaas para tela de checkout
    if (record.asaasCustomerId) {
      try {
        // 1. Buscar se já existe cobrança pendente
        const list = await asaasRequest('GET', `/payments?subscription=${record.asaasSubscriptionId}&status=PENDING&limit=1`);
        let dynamicUrl = list.data?.[0]?.invoiceUrl || list.data?.[0]?.bankSlipUrl;

        // 2. Se não houver pendente, criar uma nova cobrança do tipo UNDEFINED (libera o checkout)
        if (!dynamicUrl) {
          const dueDate = new Date();
          dueDate.setDate(dueDate.getDate() + 3);
          const newPayment = await asaasRequest('POST', '/payments', {
            customer: record.asaasCustomerId,
            billingType: 'UNDEFINED',
            value: Number(record.monthlyValue || 0) || 10,
            dueDate: dueDate.toISOString().split('T')[0],
            description: `Pagamento ${PRODUCT_NAME} - ${record.licenseKey}`,
            externalReference: record.licenseKey,
          });
          dynamicUrl = newPayment.invoiceUrl;
        }

        if (dynamicUrl) {
          return sendJson(res, 200, {
            ok: true,
            paymentUrl: dynamicUrl,
            asaasSubscriptionId: record.asaasSubscriptionId || null,
            asaasBillingType: 'UNDEFINED',
          });
        }
      } catch (err) {
        console.error('Falha ao gerar link dinâmico (checkout):', err.message);
      }
    }
    
    // Fallback para o link armazenado (apenas se estiver ativa)
    sendJson(res, 200, {
      ok: true,
      paymentUrl: (record.status === 'active' ? record.asaasInvoiceUrl : null),
      asaasSubscriptionId: record.asaasSubscriptionId || null,
      asaasBillingType: record.asaasBillingType || 'PIX',
    });
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/license/payment-pix') {
    const { json } = await readJsonBody(req);
    const licenseKey = normalizeKey(json.licenseKey || json.key);
    const store = await loadStore();
    const record = store.licenses[licenseKey];
    if (!record) return sendJson(res, 404, { ok: false, success: false, error: 'Licença não encontrada.' });

    if (!record.asaasCustomerId || !record.asaasSubscriptionId) {
      return sendJson(res, 400, {
        ok: false,
        success: false,
        error: 'Licença sem vínculo financeiro ativo para gerar PIX.'
      });
    }

    try {
      let payment = null;
      const pending = await asaasRequest('GET', `/payments?subscription=${record.asaasSubscriptionId}&status=PENDING&limit=1`);
      if (Array.isArray(pending?.data) && pending.data.length > 0) {
        payment = pending.data[0];
      } else {
        const overdue = await asaasRequest('GET', `/payments?subscription=${record.asaasSubscriptionId}&status=OVERDUE&limit=1`);
        if (Array.isArray(overdue?.data) && overdue.data.length > 0) {
          payment = overdue.data[0];
        }
      }

      if (!payment?.id) {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 3);
        payment = await asaasRequest('POST', '/payments', {
          customer: record.asaasCustomerId,
          billingType: 'PIX',
          value: Number(record.monthlyValue || 0) || 10,
          dueDate: dueDate.toISOString().split('T')[0],
          description: `Pagamento ${PRODUCT_NAME} - ${record.licenseKey}`,
          externalReference: record.licenseKey,
        });
      }

      const pixQrCode = await asaasRequest('GET', `/payments/${payment.id}/pixQrCode`);
      const invoiceUrl = payment.invoiceUrl || payment.bankSlipUrl || record.asaasInvoiceUrl || null;

      record.paymentUrl = invoiceUrl || '';
      record.asaasInvoiceUrl = invoiceUrl || '';
      record.updatedAt = nowIso();
      record.lastEventType = 'license.payment_pix';
      store.licenses[licenseKey] = record;
      await saveStore(store);

      return sendJson(res, 200, {
        ok: true,
        success: true,
        config: record,
        paymentUrl: invoiceUrl,
        pix: {
          paymentId: payment.id || null,
          payload: pixQrCode?.payload || null,
          encodedImage: pixQrCode?.encodedImage || null,
          expirationDate: pixQrCode?.expirationDate || payment?.dueDate || null,
          value: Number(payment?.value || record.monthlyValue || 0) || 0,
          invoiceUrl,
        },
      });
    } catch (error) {
      return sendJson(res, 502, {
        ok: false,
        success: false,
        error: `Falha ao gerar PIX: ${error.message}`,
      });
    }
  }

  if (req.method === 'POST' && requestUrl.pathname === '/license/check') {
    const { json } = await readJsonBody(req);
    const response = await getLicenseResponse(json);
    sendJson(res, 200, response);
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/admin/licenses/provision-asaas') {
    try {
      await authorizeAdmin(req);
      const { json } = await readJsonBody(req);
      const { license: licenseData, asaas: asaasData } = json || {};

      if (!licenseData || !licenseData.customerCpfCnpj) {
        throw new Error('Dados da licença e CPF/CNPJ são obrigatórios.');
      }

      // 1. Criar ou buscar cliente no Asaas
      let asaasCustomer;
      try {
        const list = await asaasRequest('GET', `/customers?cpfCnpj=${licenseData.customerCpfCnpj}`);
        if (list.data && list.data.length > 0) {
          asaasCustomer = list.data[0];
        } else {
          asaasCustomer = await asaasRequest('POST', '/customers', {
            name: licenseData.customerName,
            email: licenseData.customerEmail,
            phone: licenseData.customerPhone,
            cpfCnpj: licenseData.customerCpfCnpj,
            notificationDisabled: false,
          });
        }
      } catch (err) {
        throw new Error(`Falha ao processar cliente no Asaas: ${err.message}`);
      }

      // 2. Criar assinatura
      let subscription;
      try {
        subscription = await asaasRequest('POST', '/subscriptions', {
          customer: asaasCustomer.id,
          billingType: asaasData.billingType || 'PIX',
          value: licenseData.monthlyValue,
          nextDueDate: asaasData.nextDueDate,
          cycle: 'MONTHLY',
          description: `Assinatura ${PRODUCT_NAME} - ${licenseData.licenseKey}`,
        });
      } catch (err) {
        throw new Error(`Falha ao criar assinatura no Asaas: ${err.message}`);
      }

      // 3. Buscar o link de pagamento da primeira cobrança da assinatura
      let invoiceUrl = null;
      try {
        const payments = await asaasRequest('GET', `/payments?subscription=${subscription.id}&limit=1`);
        if (payments.data && payments.data.length > 0) {
          invoiceUrl = payments.data[0].invoiceUrl || payments.data[0].bankSlipUrl;
        }
      } catch (err) {
        console.error('Falha ao buscar link de pagamento da assinatura:', err.message);
      }

      // 4. Salvar localmente
      const license = await upsertLicense({
        ...licenseData,
        asaasCustomerId: asaasCustomer.id,
        asaasSubscriptionId: subscription.id,
        asaasInvoiceUrl: invoiceUrl || subscription.invoiceUrl || '',
        asaasBillingType: asaasData.billingType || 'PIX',
        lastEventType: 'asaas.provisioned',
      });

      sendJson(res, 200, { ok: true, license, asaas: { subscription } });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/admin/licenses') {
    try {
      await authorizeAdmin(req);
      const { json } = await readJsonBody(req);
      const license = await upsertLicense(json);
      sendJson(res, 200, { ok: true, license });
    } catch (error) {
      sendJson(res, 403, { ok: false, error: error.message });
    }
    return;
  }

  if (req.method === 'DELETE' && requestUrl.pathname.startsWith('/admin/licenses/')) {
    try {
      await authorizeAdmin(req);
      const licenseKey = normalizeKey(decodeURIComponent(requestUrl.pathname.slice('/admin/licenses/'.length)));
      if (!licenseKey) {
        sendJson(res, 400, { ok: false, error: 'licenseKey é obrigatório.' });
        return;
      }
      const store = await loadStore();
      if (!store.licenses[licenseKey]) {
        sendJson(res, 404, { ok: false, error: 'Licença não encontrada.' });
        return;
      }
      delete store.licenses[licenseKey];
      await saveStore(store);
      sendJson(res, 200, { ok: true, licenseKey });
    } catch (error) {
      sendJson(res, 403, { ok: false, error: error.message });
    }
    return;
  }

  sendJson(res, 404, {
    ok: false,
    error: 'Rota não encontrada.',
  });
}

async function bootstrap() {
  await loadStore();

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      sendJson(res, 500, {
        ok: false,
        error: error.message,
      });
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`Servidor de licenciamento Athos ouvindo em http://${HOST}:${PORT}`);
    console.log(`Validação do app: POST http://localhost:${PORT}/license/check`);
    console.log(`Lista administrativa: GET http://localhost:${PORT}/licenses`);
    console.log('Licenças iniciadas sem clientes demo.');
  });
}

bootstrap().catch((error) => {
  console.error('Falha ao iniciar o servidor de licenciamento:', error);
  process.exit(1);
});
