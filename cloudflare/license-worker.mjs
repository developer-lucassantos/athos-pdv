const STORE_KEY = 'athos:license-store:v2';
const SESSION_PREFIX = 'admin:session:';
const SESSION_TTL_SECONDS = 60 * 60 * 24;
const PORTAL_SESSION_PREFIX = 'portal:session:';
const PORTAL_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const PORTAL_TRIAL_DAYS = 30;
const DEFAULT_PRODUCT_CODE = 'athos-pdv';
const DEFAULT_PRODUCT_NAME = 'Athos PDV';
const ADMIN_TOKEN_FALLBACK = '';
const ACTIVE_STATUSES = new Set(['active', 'trialing']);
const BLOCKED_STATUSES = new Set(['blocked', 'expired', 'past_due', 'canceled', 'unpaid', 'disabled', 'unconfigured']);
const PORTAL_DOWNLOAD_NAME_FALLBACK = 'Athos-PDV-Instalador.exe';
const FINANCIAL_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_UPDATE_POLICY = {
  targetVersion: '',
  minimumVersion: '',
  downloadUrl: '',
  feedUrl: '',
  forceUpdate: false,
  notes: '',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, asaas-access-token',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = Number(status) || 500;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeKey(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeCpfCnpj(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizePortalPhone(value) {
  return String(value || '').replace(/\D/g, '');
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

function normalizeUpdatePolicy(policy = {}) {
  return {
    targetVersion: normalizeVersion(policy.targetVersion || policy.version),
    minimumVersion: normalizeVersion(policy.minimumVersion || policy.minVersion),
    downloadUrl: String(policy.downloadUrl || policy.url || '').trim(),
    feedUrl: String(policy.feedUrl || policy.updateFeedUrl || '').trim().replace(/\/+$/, ''),
    forceUpdate: Boolean(policy.forceUpdate),
    notes: String(policy.notes || '').trim(),
  };
}

function resolveUpdatePolicyForLicense(store, license) {
  const globalPolicy = normalizeUpdatePolicy(store?.updatePolicy || DEFAULT_UPDATE_POLICY);
  const licensePolicy = normalizeUpdatePolicy({
    targetVersion: license?.updateTargetVersion,
    minimumVersion: license?.updateMinimumVersion,
    downloadUrl: license?.updateDownloadUrl,
    feedUrl: license?.updateFeedUrl,
    forceUpdate: license?.updateForce,
    notes: license?.updateNotes,
  });

  return {
    targetVersion: licensePolicy.targetVersion || globalPolicy.targetVersion,
    minimumVersion: licensePolicy.minimumVersion || globalPolicy.minimumVersion,
    downloadUrl: licensePolicy.downloadUrl || globalPolicy.downloadUrl,
    feedUrl: licensePolicy.feedUrl || globalPolicy.feedUrl,
    forceUpdate: licensePolicy.forceUpdate || globalPolicy.forceUpdate,
    notes: licensePolicy.notes || globalPolicy.notes,
    source: licensePolicy.targetVersion || licensePolicy.minimumVersion || licensePolicy.downloadUrl || licensePolicy.feedUrl
      ? 'license'
      : 'global',
  };
}

function randomToken() {
  return crypto.randomUUID().replace(/-/g, '');
}

function portalDownloadUrl(env) {
  return String(env.PORTAL_DOWNLOAD_URL || '/portal/download/latest').trim();
}

function portalDownloadUrlForToken(env, token) {
  const base = portalDownloadUrl(env);
  if (!token) return base;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}token=${encodeURIComponent(token)}`;
}

function normalizeStatus(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (ACTIVE_STATUSES.has(normalized)) return normalized;
  if (BLOCKED_STATUSES.has(normalized)) return normalized;
  return 'blocked';
}

function toDateOnly(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function addDays(dateValue, days) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  date.setDate(date.getDate() + days);
  return toDateOnly(date);
}

function getUtcTodayDateOnly() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getCurrentMonthDueDateOnly(dueDay) {
  const [year, month] = getUtcTodayDateOnly().split('-').map((part) => Number(part));
  const day = Math.min(Math.max(Number(dueDay || 10), 1), 28);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function diffDays(fromDateOnly, toDateOnly) {
  const from = new Date(`${fromDateOnly}T00:00:00Z`);
  const to = new Date(`${toDateOnly}T00:00:00Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  const delta = to.getTime() - from.getTime();
  return Math.floor(delta / (24 * 60 * 60 * 1000));
}

function isDateInPast(dateValue) {
  const dateOnly = toDateOnly(dateValue);
  if (!dateOnly) return false;
  return dateOnly < getUtcTodayDateOnly();
}

function shouldRunFinancialSync(license) {
  const lastSyncAt = String(license?.lastFinancialSyncAt || '').trim();
  if (!lastSyncAt) return true;
  const parsed = new Date(lastSyncAt);
  if (Number.isNaN(parsed.getTime())) return true;
  return (Date.now() - parsed.getTime()) >= FINANCIAL_SYNC_INTERVAL_MS;
}

function hasAccessCoveredByPayment(license, dueDateOnly) {
  const expiresAt = toDateOnly(license?.expiresAt || '');
  if (expiresAt && expiresAt >= getUtcTodayDateOnly()) return true;

  const lastPaymentAt = toDateOnly(license?.lastPaymentAt || '');
  return Boolean(lastPaymentAt && lastPaymentAt >= dueDateOnly);
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(String(value || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digest);
  return Array.from(view)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function calculateVerifier(digits) {
  const factorStart = digits.length + 1;
  const total = digits.reduce((acc, digit, index) => acc + digit * (factorStart - index), 0);
  const mod = (total * 10) % 11;
  return mod === 10 ? 0 : mod;
}

function generateTechnicalCpf(seedValue) {
  const seed = String(seedValue || '').trim() || crypto.randomUUID();
  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  const digits = [];
  let cursor = Math.abs(hash);
  for (let index = 0; index < 9; index += 1) {
    cursor = (cursor * 1103515245 + 12345) & 0x7fffffff;
    digits.push(cursor % 10);
  }

  if (digits.every((digit) => digit === digits[0])) {
    digits[8] = (digits[8] + 3) % 10;
  }

  const verifier1 = calculateVerifier(digits);
  const verifier2 = calculateVerifier([...digits, verifier1]);
  return [...digits, verifier1, verifier2].join('');
}

function licenseReason(status, customReason = '') {
  if (String(customReason || '').trim()) {
    return String(customReason).trim();
  }

  const map = {
    active: 'Licença liberada.',
    trialing: 'Licença em período de uso inicial.',
    blocked: 'Licença bloqueada manualmente. Realize o pagamento para continuar.',
    past_due: 'Pagamento em atraso. Realize o pagamento para continuar.',
    unpaid: 'Pagamento pendente. Realize o pagamento para continuar.',
    canceled: 'Assinatura cancelada.',
    expired: 'Licença expirada.',
    disabled: 'Licença desativada.',
    unconfigured: 'Licença não configurada.',
  };

  return map[normalizeStatus(status)] || 'Licença indisponível.';
}

function normalizeLicense(record, env) {
  const now = nowIso();
  const licenseKey = normalizeKey(record.licenseKey || record.key);
  const monthlyValueRaw = Number(record.monthlyValue ?? record.price ?? 0);
  const monthlyValue = Number.isFinite(monthlyValueRaw) && monthlyValueRaw >= 0 ? monthlyValueRaw : 0;
  const dueDayRaw = Number(record.dueDay ?? 10);
  const dueDay = Number.isFinite(dueDayRaw) && dueDayRaw >= 1 && dueDayRaw <= 28 ? Math.floor(dueDayRaw) : 10;
  const status = normalizeStatus(record.status || 'blocked');

  return {
    licenseKey,
    productCode: String(record.productCode || env.PRODUCT_CODE || DEFAULT_PRODUCT_CODE).trim() || DEFAULT_PRODUCT_CODE,
    customerName: String(record.customerName || '').trim(),
    customerEmail: normalizeEmail(record.customerEmail),
    customerPhone: String(record.customerPhone || '').trim(),
    customerCpfCnpj: normalizeCpfCnpj(record.customerCpfCnpj),
    planName: String(record.planName || 'Plano Mensal').trim() || 'Plano Mensal',
    monthlyValue,
    dueDay,
    notes: String(record.notes || '').trim(),
    status,
    reason: licenseReason(status, record.reason),
    enabled: record.enabled !== false,
    createdAt: String(record.createdAt || now),
    updatedAt: now,
    lastSyncedAt: String(record.lastSyncedAt || now),
    lastEventType: String(record.lastEventType || 'manual'),
    paymentUrl: String(record.paymentUrl || record.asaasInvoiceUrl || '').trim(),
    asaasBillingType: String(record.asaasBillingType || 'PIX').trim().toUpperCase() || 'PIX',
    asaasCustomerId: String(record.asaasCustomerId || '').trim(),
    asaasSubscriptionId: String(record.asaasSubscriptionId || '').trim(),
    asaasInvoiceUrl: String(record.asaasInvoiceUrl || '').trim(),
    updateTargetVersion: normalizeVersion(record.updateTargetVersion || record.updateVersion),
    updateMinimumVersion: normalizeVersion(record.updateMinimumVersion || record.updateMinVersion),
    updateDownloadUrl: String(record.updateDownloadUrl || record.updateUrl || '').trim(),
    updateFeedUrl: String(record.updateFeedUrl || '').trim().replace(/\/+$/, ''),
    updateForce: Boolean(record.updateForce),
    updateNotes: String(record.updateNotes || '').trim(),
    billingStartedAt: record.billingStartedAt ? String(record.billingStartedAt) : null,
    trialEndsAt: record.trialEndsAt ? String(record.trialEndsAt) : null,
    lastPaymentAt: record.lastPaymentAt ? String(record.lastPaymentAt) : null,
    expiresAt: record.expiresAt ? String(record.expiresAt) : null,
    lastFinancialSyncAt: record.lastFinancialSyncAt ? String(record.lastFinancialSyncAt) : null,
  };
}

function defaultStore(env) {
  const now = nowIso();
  return {
    version: 2,
    productCode: env.PRODUCT_CODE || DEFAULT_PRODUCT_CODE,
    productName: env.PRODUCT_NAME || DEFAULT_PRODUCT_NAME,
    licenses: {},
    portalUsers: {},
    updatePolicy: { ...DEFAULT_UPDATE_POLICY },
    createdAt: now,
    updatedAt: now,
  };
}

async function readStore(env) {
  const raw = await env.LICENSE_STORE.get(STORE_KEY);
  if (!raw) {
    return defaultStore(env);
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      ...defaultStore(env),
      ...parsed,
      licenses: parsed.licenses || {},
      portalUsers: parsed.portalUsers || {},
      updatePolicy: normalizeUpdatePolicy(parsed.updatePolicy || DEFAULT_UPDATE_POLICY),
    };
  } catch {
    return defaultStore(env);
  }
}

async function writeStore(env, store) {
  const payload = {
    ...store,
    updatedAt: nowIso(),
  };
  await env.LICENSE_STORE.put(STORE_KEY, JSON.stringify(payload));
  return payload;
}

function getAdminPassword(env) {
  return String(env.LICENSE_ADMIN_TOKEN || ADMIN_TOKEN_FALLBACK).trim();
}

async function createAdminSession(env) {
  const token = crypto.randomUUID().replace(/-/g, '');
  await env.LICENSE_STORE.put(`${SESSION_PREFIX}${token}`, JSON.stringify({ ok: true }), {
    expirationTtl: SESSION_TTL_SECONDS,
  });
  return token;
}

async function requireAdmin(request, env) {
  const header = String(request.headers.get('Authorization') || '').trim();
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    throw new HttpError(401, 'Não autorizado.');
  }

  // Compatibilidade retroativa:
  // alguns painéis antigos ainda enviam o token fixo direto no Authorization.
  if (token === getAdminPassword(env)) {
    return token;
  }

  const session = await env.LICENSE_STORE.get(`${SESSION_PREFIX}${token}`);
  if (!session) {
    throw new HttpError(401, 'Sessão administrativa inválida ou expirada.');
  }

  return token;
}

function portalUserResponse(user, license = null) {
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
          paymentLink: license.paymentUrl || license.asaasInvoiceUrl || null,
        }
      : null,
  };
}

async function upsertPortalUserForLicense(store, license, portalPassword) {
  const password = String(portalPassword || '').trim();
  if (!password) return null;
  if (password.length < 4) {
    throw new HttpError(400, 'A senha do portal precisa ter pelo menos 4 caracteres.');
  }

  const email = normalizeEmail(license.customerEmail);
  if (!email) {
    throw new HttpError(400, 'Informe o e-mail do cliente para criar acesso ao portal.');
  }

  const licenseKey = normalizeKey(license.licenseKey);
  const existingEntry = Object.entries(store.portalUsers || {}).find(([, user]) => {
    return normalizeEmail(user.email) === email || normalizeKey(user.licenseKey) === licenseKey;
  });
  const userId = existingEntry?.[0] || randomToken();
  const existing = existingEntry?.[1] || {};
  const passwordHash = await sha256(password);

  const user = {
    ...existing,
    id: existing.id || userId,
    role: 'client',
    name: license.customerName || existing.name || email,
    email,
    phone: normalizePortalPhone(license.customerPhone || existing.phone),
    businessName: existing.businessName || license.customerName || 'Cliente Athos',
    passwordHash,
    licenseKey,
    trialEndsAt: license.trialEndsAt || existing.trialEndsAt || null,
    createdAt: existing.createdAt || nowIso(),
    updatedAt: nowIso(),
  };

  store.portalUsers[userId] = user;
  return user;
}

async function createPortalSession(env, userId) {
  const token = randomToken();
  await env.LICENSE_STORE.put(
    `${PORTAL_SESSION_PREFIX}${token}`,
    JSON.stringify({ userId, createdAt: nowIso() }),
    { expirationTtl: PORTAL_SESSION_TTL_SECONDS },
  );
  return token;
}

async function requirePortal(request, env) {
  const header = String(request.headers.get('Authorization') || '').trim();
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    throw new Error('Sessão do portal inválida.');
  }

  const rawSession = await env.LICENSE_STORE.get(`${PORTAL_SESSION_PREFIX}${token}`);
  if (!rawSession) {
    throw new Error('Sessão do portal expirada.');
  }

  const session = JSON.parse(rawSession);
  const store = await readStore(env);
  const user = store.portalUsers?.[session.userId];
  if (!user) {
    throw new Error('Usuário do portal não encontrado.');
  }

  return { token, session, user, store };
}

async function requirePortalByTokenValue(token, env) {
  const rawToken = String(token || '').trim();
  if (!rawToken) {
    throw new Error('Sessão do portal inválida.');
  }

  const rawSession = await env.LICENSE_STORE.get(`${PORTAL_SESSION_PREFIX}${rawToken}`);
  if (!rawSession) {
    throw new Error('Sessão do portal expirada.');
  }

  const session = JSON.parse(rawSession);
  const store = await readStore(env);
  const user = store.portalUsers?.[session.userId];
  if (!user) {
    throw new Error('Usuário do portal não encontrado.');
  }

  return { token: rawToken, session, user, store };
}

function resolveRequestedProductCode(body = {}, env) {
  return String(
    body?.productCode
      || body?.product
      || body?.appId
      || env.PRODUCT_CODE
      || DEFAULT_PRODUCT_CODE
  ).trim().toLowerCase();
}

function getAsaasBaseUrl(env) {
  return String(env.ASAAS_API_URL || 'https://api.asaas.com/v3').replace(/\/$/, '');
}

function assertAsaasConfigured(env) {
  const apiKey = String(env.ASAAS_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('ASAAS_API_KEY não configurada no backend.');
  }
}

async function asaasRequest(env, path, options = {}) {
  assertAsaasConfigured(env);
  const response = await fetch(`${getAsaasBaseUrl(env)}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      access_token: String(env.ASAAS_API_KEY || '').trim(),
      'User-Agent': 'AthosLicenseAPI/2.0',
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.errors?.[0]?.description || data?.message || `Erro Asaas (${response.status})`);
  }
  return data;
}

async function findAsaasCustomer(env, license) {
  const cpfCnpj = normalizeCpfCnpj(license.customerCpfCnpj);
  if (cpfCnpj) {
    const byDocument = await asaasRequest(env, `/customers?cpfCnpj=${encodeURIComponent(cpfCnpj)}&limit=1`, { method: 'GET' });
    if (Array.isArray(byDocument?.data) && byDocument.data.length > 0) {
      return byDocument.data[0];
    }
  }

  const email = normalizeEmail(license.customerEmail);
  if (email) {
    const byEmail = await asaasRequest(env, `/customers?email=${encodeURIComponent(email)}&limit=1`, { method: 'GET' });
    if (Array.isArray(byEmail?.data) && byEmail.data.length > 0) {
      return byEmail.data[0];
    }
  }

  return null;
}

async function ensureAsaasCustomer(env, license) {
  if (license.asaasCustomerId) {
    try {
      return await asaasRequest(env, `/customers/${encodeURIComponent(license.asaasCustomerId)}`, { method: 'GET' });
    } catch {
      // Segue para tentar localizar novamente.
    }
  }

  const existing = await findAsaasCustomer(env, license);
  if (existing?.id) {
    return existing;
  }

  const technicalCpf = normalizeCpfCnpj(license.customerCpfCnpj) || generateTechnicalCpf(license.licenseKey);
  return asaasRequest(env, '/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: license.customerName || `Cliente ${license.licenseKey}`,
      cpfCnpj: technicalCpf,
      email: normalizeEmail(license.customerEmail) || undefined,
      mobilePhone: normalizePhone(license.customerPhone) || undefined,
      externalReference: license.licenseKey,
      notificationDisabled: false,
    }),
  });
}

function pickPendingPaymentUrl(payment) {
  if (!payment) return '';
  return String(payment.invoiceUrl || payment.bankSlipUrl || payment.transactionReceiptUrl || '').trim();
}

function isOpenPaymentStatus(status) {
  const normalized = String(status || '').trim().toUpperCase();
  return normalized === 'PENDING' || normalized === 'OVERDUE';
}

function hasMatchingPaymentValue(payment, expectedValue) {
  if (!payment) return false;
  const current = Number(payment.value || 0);
  const target = Number(expectedValue || 0);
  if (!Number.isFinite(current) || !Number.isFinite(target)) return false;
  return Math.abs(current - target) < 0.01;
}

async function findPendingSubscriptionPayment(env, subscriptionId) {
  if (!subscriptionId) return null;

  const statuses = ['PENDING', 'OVERDUE'];
  for (const status of statuses) {
    try {
      const response = await asaasRequest(
        env,
        `/payments?subscription=${encodeURIComponent(subscriptionId)}&status=${encodeURIComponent(status)}&limit=1`,
        { method: 'GET' }
      );
      if (Array.isArray(response?.data) && response.data.length > 0) {
        return response.data[0];
      }
    } catch {
      // Se uma busca falhar, tenta a próxima.
    }
  }

  try {
    const response = await asaasRequest(
      env,
      `/payments?subscription=${encodeURIComponent(subscriptionId)}&limit=5`,
      { method: 'GET' }
    );
    if (Array.isArray(response?.data)) {
      return response.data.find((item) => pickPendingPaymentUrl(item)) || null;
    }
  } catch {
    return null;
  }

  return null;
}

async function getPixQrCodeByPaymentId(env, paymentId) {
  if (!paymentId) return null;
  try {
    return await asaasRequest(
      env,
      `/payments/${encodeURIComponent(paymentId)}/pixQrCode`,
      { method: 'GET' }
    );
  } catch {
    return null;
  }
}

async function getPixQrCodeWithRetry(env, paymentId, attempts = 4) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const qr = await getPixQrCodeByPaymentId(env, paymentId);
    if (qr?.payload) {
      return qr;
    }
  }

  return null;
}

async function findLatestSubscriptionPaymentByStatuses(env, subscriptionId, statuses = []) {
  if (!subscriptionId || !Array.isArray(statuses) || statuses.length === 0) {
    return null;
  }

  for (const status of statuses) {
    try {
      const response = await asaasRequest(
        env,
        `/subscriptions/${encodeURIComponent(subscriptionId)}/payments?status=${encodeURIComponent(status)}&limit=1`,
        { method: 'GET' }
      );
      if (Array.isArray(response?.data) && response.data.length > 0) {
        return response.data[0];
      }
    } catch {
      // Ignora falha pontual de leitura e tenta o próximo status.
    }
  }

  return null;
}

async function syncLicenseFinancialStatus(env, license) {
  const current = normalizeLicense(license, env);
  const now = nowIso();
  const next = { ...current };

  // Expiração automática do trial (30 dias) mesmo sem ação manual.
  if (normalizeStatus(next.status) === 'trialing' && next.trialEndsAt && isDateInPast(next.trialEndsAt)) {
    next.status = 'blocked';
    next.reason = 'Período de teste finalizado. Realize o pagamento para continuar.';
    next.lastEventType = 'trial.expired';
    next.updatedAt = now;
    next.lastSyncedAt = now;
  }

  if (!next.asaasSubscriptionId && ACTIVE_STATUSES.has(normalizeStatus(next.status))) {
    const dueDate = getCurrentMonthDueDateOnly(next.dueDay);
    const today = getUtcTodayDateOnly();
    if (today >= dueDate && !hasAccessCoveredByPayment(next, dueDate)) {
      next.status = 'past_due';
      next.reason = 'Pagamento em atraso. Realize o pagamento para continuar.';
      next.lastEventType = 'license.auto_due_day';
      next.updatedAt = now;
      next.lastSyncedAt = now;
    }
  }

  if (!next.asaasSubscriptionId) {
    next.lastFinancialSyncAt = now;
    return next;
  }

  const pendingOrOverdue = await findPendingSubscriptionPayment(env, next.asaasSubscriptionId);
  const paid = await findLatestSubscriptionPaymentByStatuses(env, next.asaasSubscriptionId, ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']);

  const pendingDueDate = toDateOnly(pendingOrOverdue?.dueDate || '');
  const pendingInvoiceUrl = pickPendingPaymentUrl(pendingOrOverdue);

  if (pendingInvoiceUrl) {
    next.paymentUrl = pendingInvoiceUrl;
    next.asaasInvoiceUrl = pendingInvoiceUrl;
  }

  if (pendingOrOverdue && pendingDueDate) {
    const today = getUtcTodayDateOnly();
    const daysLate = diffDays(pendingDueDate, today);
    // Bloqueio automático com 1 dia de atraso.
    if (daysLate >= 1 && isFinancialStatus(next.status)) {
      next.status = 'past_due';
      next.reason = 'Pagamento em atraso. Realize o pagamento para continuar.';
      next.lastEventType = 'asaas.auto_overdue';
      next.updatedAt = now;
      next.lastSyncedAt = now;
    } else if (daysLate >= 1 && normalizeStatus(next.status) === 'active') {
      next.status = 'past_due';
      next.reason = 'Pagamento em atraso. Realize o pagamento para continuar.';
      next.lastEventType = 'asaas.auto_overdue';
      next.updatedAt = now;
      next.lastSyncedAt = now;
    }
  }

  if (paid?.id) {
    const paidDate = String(paid?.paymentDate || paid?.clientPaymentDate || paid?.confirmedDate || '').trim();
    const currentLastPayment = String(next.lastPaymentAt || '').trim();
    const shouldPromoteToActive = !currentLastPayment || !paidDate || new Date(paidDate).getTime() >= new Date(currentLastPayment).getTime();

    if (shouldPromoteToActive) {
      next.status = 'active';
      next.reason = 'Pagamento confirmado automaticamente.';
      next.lastPaymentAt = paidDate || now;
      next.expiresAt = addDays(paidDate || now, 30);
      next.paymentUrl = '';
      next.asaasInvoiceUrl = '';
      next.lastEventType = 'asaas.auto_paid_sync';
      next.updatedAt = now;
      next.lastSyncedAt = now;
    }
  }

  next.lastFinancialSyncAt = now;
  return next;
}

async function createEmergencyPayment(env, license, customerId, options = {}) {
  const value = Number(license.monthlyValue || 0);
  if (value <= 0) {
    throw new Error('Mensalidade inválida para gerar cobrança.');
  }

  const billingType = String(options.billingType || license.asaasBillingType || 'PIX').toUpperCase();

  return asaasRequest(env, '/payments', {
    method: 'POST',
    body: JSON.stringify({
      customer: customerId,
      billingType,
      value,
      dueDate: toDateOnly(new Date()),
      description: `${env.PRODUCT_NAME || DEFAULT_PRODUCT_NAME} - ${license.licenseKey}`,
      externalReference: license.licenseKey,
    }),
  });
}

async function ensureAsaasSubscription(env, license, options = {}) {
  const normalizedLicense = {
    ...license,
    customerName: license.customerName || `Cliente ${license.licenseKey}`,
    customerCpfCnpj: normalizeCpfCnpj(license.customerCpfCnpj) || generateTechnicalCpf(license.licenseKey),
  };

  const customer = await ensureAsaasCustomer(env, normalizedLicense);
  const customerId = String(customer?.id || normalizedLicense.asaasCustomerId || '').trim();
  const value = Number(normalizedLicense.monthlyValue || 0);
  if (!customerId) {
    throw new Error('Não foi possível identificar o cliente no Asaas.');
  }
  if (value <= 0) {
    throw new Error('Mensalidade inválida para criar assinatura.');
  }

  let subscription = null;
  if (normalizedLicense.asaasSubscriptionId) {
    try {
      subscription = await asaasRequest(env, `/subscriptions/${encodeURIComponent(normalizedLicense.asaasSubscriptionId)}`, { method: 'GET' });
    } catch {
      subscription = null;
    }
  }

  const billingType = String(normalizedLicense.asaasBillingType || 'PIX').toUpperCase();
  const billingStartDate = options.startToday === false
    ? (normalizedLicense.billingStartedAt || addDays(new Date(), 30))
    : toDateOnly(new Date());

  if (!subscription || subscription.deleted) {
    subscription = await asaasRequest(env, '/subscriptions', {
      method: 'POST',
      body: JSON.stringify({
        customer: customerId,
        billingType,
        value,
        cycle: 'MONTHLY',
        nextDueDate: billingStartDate,
        description: `${normalizedLicense.planName || 'Plano Mensal'} - ${normalizedLicense.licenseKey}`,
        externalReference: normalizedLicense.licenseKey,
      }),
    });
  } else if (options.syncValue !== false) {
    subscription = await asaasRequest(env, `/subscriptions/${encodeURIComponent(subscription.id)}`, {
      method: 'POST',
      body: JSON.stringify({
        value,
        billingType,
        updatePendingPayments: true,
      }),
    });
  }

  const requireMatchingCharge = options.requireMatchingCharge === true;
  let invoiceUrl = requireMatchingCharge
    ? ''
    : String(subscription?.invoiceUrl || subscription?.checkoutUrl || '').trim();
  let payment = null;
  let hasCompatibleCharge = false;

  payment = await findPendingSubscriptionPayment(env, subscription.id);
  if (payment) {
    hasCompatibleCharge = isOpenPaymentStatus(payment.status) && hasMatchingPaymentValue(payment, value);
    if (!invoiceUrl) {
      invoiceUrl = pickPendingPaymentUrl(payment);
    }
  }

  if (requireMatchingCharge && !hasCompatibleCharge) {
    payment = await createEmergencyPayment(env, normalizedLicense, customerId);
    hasCompatibleCharge = isOpenPaymentStatus(payment?.status) && hasMatchingPaymentValue(payment, value);
    invoiceUrl = pickPendingPaymentUrl(payment);
  }

  if (!invoiceUrl && options.allowEmergencyPayment !== false) {
    payment = await createEmergencyPayment(env, normalizedLicense, customerId);
    invoiceUrl = pickPendingPaymentUrl(payment);
  }

  return {
    ...normalizedLicense,
    asaasCustomerId: customerId,
    asaasSubscriptionId: String(subscription?.id || '').trim(),
    asaasInvoiceUrl: invoiceUrl,
    paymentUrl: invoiceUrl,
    billingStartedAt: normalizedLicense.billingStartedAt || billingStartDate,
  };
}

function shouldStartBilling(existing, next) {
  const nextStatus = normalizeStatus(next.status);
  const previousStatus = normalizeStatus(existing?.status || 'unconfigured');
  if (nextStatus !== 'blocked') return false;
  if (!next.enabled) return false;
  if (existing?.asaasSubscriptionId) return true;
  return previousStatus !== 'blocked';
}

function isFinancialStatus(status) {
  return ['blocked', 'past_due', 'unpaid'].includes(normalizeStatus(status));
}

function getBillingValidationError(license) {
  const value = Number(license?.monthlyValue || 0);
  if (!Number.isFinite(value) || value <= 0) {
    return 'Defina uma mensalidade maior que R$ 0,00 antes de bloquear ou cobrar esta licença.';
  }
  return '';
}

function matchLicenseByPayload(store, payload) {
  const directKey = normalizeKey(
    payload?.payment?.externalReference
    || payload?.subscription?.externalReference
    || payload?.externalReference
    || ''
  );
  if (directKey && store.licenses[directKey]) {
    return store.licenses[directKey];
  }

  const subscriptionId = String(payload?.payment?.subscription || payload?.subscription?.id || payload?.subscription || '').trim();
  const customerId = String(payload?.payment?.customer || payload?.customer || '').trim();

  return Object.values(store.licenses || {}).find((license) => {
    return (
      (subscriptionId && license.asaasSubscriptionId === subscriptionId) ||
      (customerId && license.asaasCustomerId === customerId)
    );
  }) || null;
}

function applyWebhookStatus(license, eventName, payload = {}) {
  const event = String(eventName || '').trim().toUpperCase();
  const next = { ...license };
  const webhookPaymentUrl = String(
    payload?.payment?.invoiceUrl
    || payload?.payment?.bankSlipUrl
    || payload?.payment?.transactionReceiptUrl
    || ''
  ).trim();

  if (event === 'PAYMENT_CREATED') {
    if (webhookPaymentUrl) {
      next.paymentUrl = webhookPaymentUrl;
      next.asaasInvoiceUrl = webhookPaymentUrl;
    }

    if (isFinancialStatus(next.status)) {
      next.reason = 'Pagamento pendente. Realize o pagamento para continuar.';
    }

    next.lastEventType = `asaas.${event.toLowerCase()}`;
    next.lastSyncedAt = nowIso();
    next.updatedAt = nowIso();
    return next;
  }

  if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_CREATED_RECEIVED'].includes(event)) {
    next.status = 'active';
    next.reason = 'Pagamento confirmado automaticamente.';
    next.paymentUrl = '';
    next.asaasInvoiceUrl = '';
    next.lastPaymentAt = nowIso();
    next.expiresAt = addDays(new Date(), 30);
    next.lastEventType = `asaas.${event.toLowerCase()}`;
    next.lastSyncedAt = nowIso();
    next.updatedAt = nowIso();
    return next;
  }

  if (['PAYMENT_OVERDUE', 'SUBSCRIPTION_OVERDUE'].includes(event)) {
    next.status = 'past_due';
    next.reason = 'Pagamento em atraso. Realize o pagamento para continuar.';
    next.lastEventType = `asaas.${event.toLowerCase()}`;
    next.lastSyncedAt = nowIso();
    next.updatedAt = nowIso();
    return next;
  }

  if (['SUBSCRIPTION_DELETED', 'PAYMENT_DELETED'].includes(event)) {
    next.status = 'canceled';
    next.reason = 'Assinatura cancelada.';
    next.lastEventType = `asaas.${event.toLowerCase()}`;
    next.lastSyncedAt = nowIso();
    next.updatedAt = nowIso();
    return next;
  }

  return next;
}

function createTrialLicenseKey(store) {
  let licenseKey = '';
  do {
    licenseKey = `ATHOS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  } while (store.licenses?.[licenseKey]);
  return licenseKey;
}

async function handlePortalRegister(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const email = normalizeEmail(body.email);
  const phone = normalizePortalPhone(body.phone || body.whatsapp);
  const businessName = String(body.businessName || body.delivery || '').trim();
  const password = String(body.password || '').trim();

  if (!name) return json({ error: 'Informe seu nome.' }, 400);
  if (!email) return json({ error: 'Informe seu e-mail.' }, 400);
  if (!phone) return json({ error: 'Informe seu WhatsApp.' }, 400);
  if (!businessName) return json({ error: 'Informe o nome do seu delivery.' }, 400);
  if (password.length < 4) return json({ error: 'A senha precisa ter pelo menos 4 caracteres.' }, 400);

  const store = await readStore(env);
  const existingUser = Object.values(store.portalUsers || {}).find((user) => normalizeEmail(user.email) === email);
  if (existingUser) {
    return json({ error: 'Já existe uma conta cadastrada com este e-mail.' }, 400);
  }

  const userId = randomToken();
  const licenseKey = createTrialLicenseKey(store);
  const trialEndsAt = new Date(Date.now() + PORTAL_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const passwordHash = await sha256(password);

  const license = normalizeLicense(
    {
      licenseKey,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      status: 'trialing',
      planName: 'Teste Grátis 30 Dias',
      monthlyValue: 99,
      dueDay: 10,
      reason: 'Período grátis de 30 dias ativo.',
      notes: `Cadastro automático via portal (${businessName}).`,
      trialEndsAt,
      expiresAt: trialEndsAt,
      lastEventType: 'portal.register',
    },
    env,
  );

  const user = {
    id: userId,
    role: 'client',
    name,
    email,
    phone,
    businessName,
    passwordHash,
    licenseKey,
    trialEndsAt,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  store.portalUsers[userId] = user;
  store.licenses[licenseKey] = license;
  await writeStore(env, store);

  const token = await createPortalSession(env, userId);
  return json({
    success: true,
    token,
    expiresInSeconds: PORTAL_SESSION_TTL_SECONDS,
    user: portalUserResponse(user, license),
    license,
    downloadUrl: portalDownloadUrlForToken(env, token),
  });
}

async function handlePortalLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  const password = String(body.password || '').trim();
  const passwordHash = await sha256(password);

  const store = await readStore(env);
  const user = Object.values(store.portalUsers || {}).find(
    (entry) => normalizeEmail(entry.email) === email && entry.passwordHash === passwordHash,
  );

  if (!user) {
    return json({ error: 'E-mail ou senha inválidos.' }, 401);
  }

  const license = normalizeLicense(store.licenses?.[user.licenseKey] || { licenseKey: user.licenseKey }, env);
  const token = await createPortalSession(env, user.id);
  return json({
    success: true,
    token,
    expiresInSeconds: PORTAL_SESSION_TTL_SECONDS,
    user: portalUserResponse(user, license),
    downloadUrl: portalDownloadUrlForToken(env, token),
  });
}

async function handlePortalMe(request, env) {
  const portal = await requirePortal(request, env);
  const license = normalizeLicense(portal.store.licenses?.[portal.user.licenseKey] || { licenseKey: portal.user.licenseKey }, env);
  return json({
    success: true,
    user: portalUserResponse(portal.user, license),
    downloadUrl: portalDownloadUrlForToken(env, portal.token),
  });
}

async function handlePortalLogout(request, env) {
  const portal = await requirePortal(request, env);
  await env.LICENSE_STORE.delete(`${PORTAL_SESSION_PREFIX}${portal.token}`);
  return json({ success: true });
}

async function handlePortalDownload(request, env) {
  const url = new URL(request.url);
  const queryToken = String(url.searchParams.get('token') || '').trim();
  const header = String(request.headers.get('Authorization') || '').trim();
  const headerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const token = queryToken || headerToken;

  try {
    await requirePortalByTokenValue(token, env);
  } catch (error) {
    return json({ error: error?.message || 'Acesso não autorizado ao download.' }, 401);
  }

  const targetUrl = String(env.PORTAL_DOWNLOAD_URL || '').trim();
  if (!targetUrl) {
    return json({ error: 'Download não configurado no servidor.' }, 404);
  }

  const downloadName = String(env.PORTAL_DOWNLOAD_NAME || PORTAL_DOWNLOAD_NAME_FALLBACK).trim() || PORTAL_DOWNLOAD_NAME_FALLBACK;

  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
    });

    if (!upstream.ok || !upstream.body) {
      return json({ error: 'Não foi possível obter o arquivo de download.' }, 502);
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${downloadName.replace(/"/g, '')}"`,
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    });
  } catch (error) {
    return json({ error: `Falha no download: ${error?.message || 'erro desconhecido'}` }, 502);
  }
}

async function handleAdminLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const password = String(body.password || body.token || '').trim();
  if (!password || password !== getAdminPassword(env)) {
    return json({ error: 'Senha incorreta.' }, 401);
  }

  const token = await createAdminSession(env);
  return json({ success: true, token, expiresInSeconds: SESSION_TTL_SECONDS });
}

async function handleAdminLogout(request, env) {
  const token = await requireAdmin(request, env);
  if (token !== getAdminPassword(env)) {
    await env.LICENSE_STORE.delete(`${SESSION_PREFIX}${token}`);
  }
  return json({ success: true });
}

async function handleListLicenses(request, env) {
  await requireAdmin(request, env);
  const store = await readStore(env);
  const url = new URL(request.url);
  const shouldSync = ['1', 'true', 'yes'].includes(String(url.searchParams.get('sync') || '').toLowerCase());
  const requestedProductCode = String(url.searchParams.get('productCode') || env.PRODUCT_CODE || DEFAULT_PRODUCT_CODE)
    .trim()
    .toLowerCase();

  const synchronizedLicenses = [];
  for (const raw of Object.values(store.licenses || {})) {
    const normalized = normalizeLicense(raw, env);
    const sameProduct = String(normalized.productCode || '').trim().toLowerCase() === requestedProductCode;
    if (!sameProduct) {
      continue;
    }

    let current = normalized;
    if (shouldSync && shouldRunFinancialSync(current)) {
      try {
        current = await syncLicenseFinancialStatus(env, current);
      } catch {
        current = {
          ...current,
          lastFinancialSyncAt: nowIso(),
        };
      }
      store.licenses[current.licenseKey] = current;
    }

    synchronizedLicenses.push(current);
  }

  if (shouldSync) {
    await writeStore(env, store);
  }

  const licenses = synchronizedLicenses.sort((a, b) => {
    return String(a.customerName || a.licenseKey).localeCompare(String(b.customerName || b.licenseKey));
  });
  return json({ licenses, updatePolicy: normalizeUpdatePolicy(store.updatePolicy || DEFAULT_UPDATE_POLICY) });
}

async function handleGetUpdatePolicy(request, env) {
  await requireAdmin(request, env);
  const store = await readStore(env);
  return json({
    success: true,
    policy: normalizeUpdatePolicy(store.updatePolicy || DEFAULT_UPDATE_POLICY),
  });
}

async function handleSaveUpdatePolicy(request, env) {
  await requireAdmin(request, env);
  const body = await request.json().catch(() => ({}));
  const store = await readStore(env);
  const nextPolicy = normalizeUpdatePolicy(body.policy || body);
  if (nextPolicy.targetVersion && !nextPolicy.downloadUrl) {
    return json({ error: 'Informe a URL de download para a versão alvo.' }, 400);
  }
  store.updatePolicy = nextPolicy;
  await writeStore(env, store);
  return json({ success: true, policy: nextPolicy });
}

async function handleSaveLicense(request, env) {
  await requireAdmin(request, env);
  const body = await request.json().catch(() => ({}));
  const rawLicense = body.license || body;
  const portalPassword = String(rawLicense.portalPassword || '').trim();
  const incoming = normalizeLicense(rawLicense, env);
  if (!incoming.licenseKey) {
    return json({ error: 'Chave da licença é obrigatória.' }, 400);
  }

  const store = await readStore(env);
  const existing = normalizeLicense(store.licenses[incoming.licenseKey] || { licenseKey: incoming.licenseKey }, env);
  const merged = {
    ...existing,
    ...incoming,
    createdAt: existing.createdAt || incoming.createdAt || nowIso(),
    updatedAt: nowIso(),
    lastSyncedAt: nowIso(),
    lastEventType: 'admin.update',
  };

  // Quando o admin ativa manualmente, deixamos o cliente usar sem cobrar ainda.
  if (normalizeStatus(merged.status) === 'active' && !merged.billingStartedAt) {
    merged.reason = body.license?.reason || body.reason || 'Liberado manualmente.';
    merged.paymentUrl = '';
    merged.asaasInvoiceUrl = '';
  }

  // Quando o admin bloqueia, começamos o fluxo financeiro.
  if (shouldStartBilling(existing, merged)) {
    const billingError = getBillingValidationError(merged);
    if (billingError) {
      return json({ error: billingError }, 400);
    }

    const provisioned = await ensureAsaasSubscription(env, merged, {
      startToday: true,
      syncValue: true,
      requireMatchingCharge: true,
      allowEmergencyPayment: true,
    });
    merged.asaasCustomerId = provisioned.asaasCustomerId;
    merged.asaasSubscriptionId = provisioned.asaasSubscriptionId;
    merged.asaasInvoiceUrl = provisioned.asaasInvoiceUrl;
    merged.paymentUrl = provisioned.paymentUrl;
    merged.billingStartedAt = provisioned.billingStartedAt;
    merged.customerCpfCnpj = provisioned.customerCpfCnpj;
    merged.status = 'blocked';
    merged.reason = 'Licença bloqueada manualmente. Realize o pagamento para continuar.';
    merged.lastEventType = 'admin.blocked_with_charge';
  } else if (existing.asaasSubscriptionId && merged.monthlyValue !== existing.monthlyValue) {
    try {
      const synced = await ensureAsaasSubscription(env, merged, {
        startToday: false,
        syncValue: true,
        allowEmergencyPayment: false,
      });
      merged.asaasCustomerId = synced.asaasCustomerId;
      merged.asaasSubscriptionId = synced.asaasSubscriptionId;
      merged.customerCpfCnpj = synced.customerCpfCnpj;
      merged.asaasInvoiceUrl = synced.asaasInvoiceUrl || merged.asaasInvoiceUrl;
      merged.paymentUrl = synced.paymentUrl || merged.paymentUrl;
    } catch {
      // Não bloqueia a edição se apenas a sincronização de valor falhar.
    }
  }

  store.licenses[merged.licenseKey] = merged;
  await upsertPortalUserForLicense(store, merged, portalPassword);
  await writeStore(env, store);
  return json({ success: true, license: merged });
}

async function handleDeleteLicense(request, env, keyParam) {
  await requireAdmin(request, env);
  const key = normalizeKey(decodeURIComponent(keyParam || ''));
  if (!key) {
    return json({ error: 'Licença inválida.' }, 400);
  }

  const store = await readStore(env);
  delete store.licenses[key];
  await writeStore(env, store);
  return json({ success: true, licenseKey: key });
}

async function handleLicenseCheck(request, env) {
  const body = await request.json().catch(() => ({}));
  const licenseKey = normalizeKey(body.licenseKey);
  const requestedProductCode = resolveRequestedProductCode(body, env);
  if (!licenseKey) {
    return json({ ok: false, success: false, allowed: false, status: 'unconfigured', reason: 'Chave não informada.' }, 400);
  }

  const store = await readStore(env);
  const record = store.licenses[licenseKey];
  if (!record) {
    return json({ ok: false, success: false, allowed: false, status: 'unconfigured', reason: 'Licença não encontrada.' });
  }

  const license = normalizeLicense(record, env);
  const licenseProductCode = String(license.productCode || '').trim().toLowerCase();
  if (requestedProductCode && licenseProductCode && requestedProductCode !== licenseProductCode) {
    return json({
      ok: false,
      success: false,
      allowed: false,
      status: 'unconfigured',
      reason: 'Esta licença não pertence ao produto informado.',
    }, 403);
  }

  let next = { ...license };
  const appVersion = normalizeVersion(body.appVersion || body.version || '');

  if (shouldRunFinancialSync(next)) {
    try {
      next = await syncLicenseFinancialStatus(env, next);
      store.licenses[licenseKey] = next;
      await writeStore(env, store);
    } catch {
      next = {
        ...next,
        lastFinancialSyncAt: nowIso(),
      };
    }
  }

  const blocked = BLOCKED_STATUSES.has(normalizeStatus(next.status));

  if (blocked && !next.paymentUrl) {
    const billingError = getBillingValidationError(next);
    if (billingError) {
      next = {
        ...next,
        reason: billingError,
      };
    } else {
    try {
      const provisioned = await ensureAsaasSubscription(env, next, {
        startToday: !next.billingStartedAt,
        syncValue: true,
        requireMatchingCharge: true,
        allowEmergencyPayment: true,
      });
      next = {
        ...next,
        asaasCustomerId: provisioned.asaasCustomerId,
        asaasSubscriptionId: provisioned.asaasSubscriptionId,
        asaasInvoiceUrl: provisioned.asaasInvoiceUrl,
        paymentUrl: provisioned.paymentUrl,
        billingStartedAt: provisioned.billingStartedAt,
        customerCpfCnpj: provisioned.customerCpfCnpj,
        updatedAt: nowIso(),
        lastSyncedAt: nowIso(),
        lastEventType: 'license.check.refresh_payment',
      };
      store.licenses[licenseKey] = next;
      await writeStore(env, store);
    } catch (error) {
      next = {
        ...next,
        reason: next.reason || error.message || 'Não foi possível preparar o pagamento.',
      };
    }
    }
  }

  const updatePolicy = resolveUpdatePolicyForLicense(store, next);
  const hasTarget = Boolean(updatePolicy.targetVersion && updatePolicy.downloadUrl);
  const hasMinimum = Boolean(updatePolicy.minimumVersion);
  const belowTarget = Boolean(appVersion && hasTarget && compareVersions(appVersion, updatePolicy.targetVersion) < 0);
  const belowMinimum = Boolean(appVersion && hasMinimum && compareVersions(appVersion, updatePolicy.minimumVersion) < 0);
  const updateAvailable = belowTarget || belowMinimum;
  const updateRequired = belowMinimum || (updatePolicy.forceUpdate && updateAvailable);

  return json({
    ok: true,
    success: true,
    allowed: ACTIVE_STATUSES.has(normalizeStatus(next.status)),
    status: normalizeStatus(next.status),
    reason: next.reason || licenseReason(next.status),
    expiresAt: next.expiresAt || null,
    config: next,
    paymentUrl: next.paymentUrl || next.asaasInvoiceUrl || null,
    asaasInvoiceUrl: next.asaasInvoiceUrl || null,
    asaasSubscriptionId: next.asaasSubscriptionId || null,
    asaasBillingType: next.asaasBillingType || null,
    update: {
      available: updateAvailable,
      required: updateRequired,
      targetVersion: updatePolicy.targetVersion || null,
      minimumVersion: updatePolicy.minimumVersion || null,
      downloadUrl: updatePolicy.downloadUrl || null,
      feedUrl: updatePolicy.feedUrl || null,
      notes: updatePolicy.notes || null,
      source: updatePolicy.source,
      appVersion: appVersion || null,
    },
  });
}

async function handlePaymentLink(request, env) {
  const body = await request.json().catch(() => ({}));
  const licenseKey = normalizeKey(body.licenseKey);
  const requestedProductCode = resolveRequestedProductCode(body, env);
  if (!licenseKey) {
    return json({ success: false, error: 'Chave não informada.' }, 400);
  }

  const store = await readStore(env);
  const record = store.licenses[licenseKey];
  if (!record) {
    return json({ success: false, error: 'Licença não encontrada.' }, 404);
  }

  const current = normalizeLicense(record, env);
  const licenseProductCode = String(current.productCode || '').trim().toLowerCase();
  if (requestedProductCode && licenseProductCode && requestedProductCode !== licenseProductCode) {
    return json({ success: false, error: 'Licença não pertence ao produto informado.' }, 403);
  }

  const billingError = getBillingValidationError(current);
  if (billingError) {
    return json({ success: false, error: billingError }, 400);
  }

  const provisioned = await ensureAsaasSubscription(env, current, {
    startToday: !current.billingStartedAt,
    syncValue: true,
    requireMatchingCharge: true,
    allowEmergencyPayment: true,
  });

  const next = {
    ...current,
    asaasCustomerId: provisioned.asaasCustomerId,
    asaasSubscriptionId: provisioned.asaasSubscriptionId,
    asaasInvoiceUrl: provisioned.asaasInvoiceUrl,
    paymentUrl: provisioned.paymentUrl,
    billingStartedAt: provisioned.billingStartedAt,
    customerCpfCnpj: provisioned.customerCpfCnpj,
    updatedAt: nowIso(),
    lastSyncedAt: nowIso(),
    lastEventType: 'license.payment_link',
  };

  store.licenses[licenseKey] = next;
  await writeStore(env, store);
  return json({
    success: true,
    config: next,
    paymentUrl: next.paymentUrl || null,
    asaasInvoiceUrl: next.asaasInvoiceUrl || null,
  });
}

async function handlePaymentPix(request, env) {
  try {
    const body = await request.json().catch(() => ({}));
    const licenseKey = normalizeKey(body.licenseKey);
    const requestedProductCode = resolveRequestedProductCode(body, env);
    if (!licenseKey) {
      return json({ success: false, error: 'Chave não informada.' }, 400);
    }

    const store = await readStore(env);
    const record = store.licenses[licenseKey];
    if (!record) {
      return json({ success: false, error: 'Licença não encontrada.' }, 404);
    }

    const current = normalizeLicense(record, env);
    const licenseProductCode = String(current.productCode || '').trim().toLowerCase();
    if (requestedProductCode && licenseProductCode && requestedProductCode !== licenseProductCode) {
      return json({ success: false, error: 'Licença não pertence ao produto informado.' }, 403);
    }

    const billingError = getBillingValidationError(current);
    if (billingError) {
      return json({ success: false, error: billingError }, 400);
    }

    const provisioned = await ensureAsaasSubscription(env, current, {
      startToday: !current.billingStartedAt,
      syncValue: true,
      requireMatchingCharge: true,
      allowEmergencyPayment: true,
    });

    let pendingPayment = null;
    if (provisioned.asaasSubscriptionId) {
      pendingPayment = await findPendingSubscriptionPayment(env, provisioned.asaasSubscriptionId);
    }

    const expectedValue = Number(current.monthlyValue || 0);
    const pendingIsPix = String(pendingPayment?.billingType || '').trim().toUpperCase() === 'PIX';
    const pendingMatchesValue = hasMatchingPaymentValue(pendingPayment, expectedValue);

    // Se a cobrança vinculada à assinatura não for PIX (ou tiver valor divergente),
    // gera uma cobrança PIX direta para obter QR + copia e cola imediatamente.
    if (!pendingPayment || !pendingIsPix || !pendingMatchesValue) {
      pendingPayment = await createEmergencyPayment(env, provisioned, provisioned.asaasCustomerId, { billingType: 'PIX' });
    }

    const pixQrCode = await getPixQrCodeWithRetry(env, pendingPayment?.id);
    const pix = {
      paymentId: String(pendingPayment?.id || '').trim() || null,
      payload: String(pixQrCode?.payload || '').trim() || null,
      encodedImage: String(pixQrCode?.encodedImage || '').trim() || null,
      expirationDate: String(pixQrCode?.expirationDate || pendingPayment?.dueDate || '').trim() || null,
      value: Number(pendingPayment?.value || current.monthlyValue || 0) || 0,
      invoiceUrl: String(
        pendingPayment?.invoiceUrl
        || pendingPayment?.bankSlipUrl
        || provisioned.paymentUrl
        || provisioned.asaasInvoiceUrl
        || ''
      ).trim() || null,
    };

    const next = {
      ...current,
      asaasCustomerId: provisioned.asaasCustomerId,
      asaasSubscriptionId: provisioned.asaasSubscriptionId,
      asaasInvoiceUrl: provisioned.asaasInvoiceUrl,
      paymentUrl: provisioned.paymentUrl,
      billingStartedAt: provisioned.billingStartedAt,
      customerCpfCnpj: provisioned.customerCpfCnpj,
      updatedAt: nowIso(),
      lastSyncedAt: nowIso(),
      lastEventType: 'license.payment_pix',
    };

    store.licenses[licenseKey] = next;
    await writeStore(env, store);

    if (!pix.payload) {
      return json({
        success: false,
        error: 'Não foi possível gerar o código PIX no momento.',
        config: next,
        paymentUrl: next.paymentUrl || next.asaasInvoiceUrl || null,
      }, 502);
    }

    return json({
      success: true,
      config: next,
      pix,
      paymentUrl: next.paymentUrl || next.asaasInvoiceUrl || null,
      asaasInvoiceUrl: next.asaasInvoiceUrl || null,
    });
  } catch (error) {
    return json({
      success: false,
      error: error?.message || 'Não foi possível obter o PIX no momento.',
    }, 502);
  }
}

async function handleWebhook(request, env) {
  const expectedToken = String(env.ASAAS_WEBHOOK_TOKEN || '').trim();
  const receivedToken = String(request.headers.get('asaas-access-token') || '').trim();
  if (expectedToken && expectedToken !== receivedToken) {
    return json({ ok: false, error: 'Webhook inválido.' }, 401);
  }

  const payload = await request.json().catch(() => ({}));
  const eventName = String(payload.event || '').trim().toUpperCase();
  if (!eventName) {
    return json({ ok: true, ignored: true });
  }

  const store = await readStore(env);
  const matched = matchLicenseByPayload(store, payload);
  if (!matched) {
    return json({ ok: true, ignored: true, reason: 'Licença não encontrada para o evento.' });
  }

  const updated = applyWebhookStatus(matched, eventName, payload);
  store.licenses[updated.licenseKey] = updated;
  await writeStore(env, store);
  return json({ ok: true, licenseKey: updated.licenseKey, status: updated.status });
}

async function handleHealth(env) {
  const store = await readStore(env);
  return json({
    ok: true,
    service: 'athos-license-api',
    productCode: env.PRODUCT_CODE || DEFAULT_PRODUCT_CODE,
    productName: env.PRODUCT_NAME || DEFAULT_PRODUCT_NAME,
    licenses: Object.keys(store.licenses || {}).length,
    portalEnabled: true,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      const url = new URL(request.url);
      const path = url.pathname;

      if ((path === '/' || path === '/health') && request.method === 'GET') {
        return handleHealth(env);
      }

      if (path === '/admin/login' && request.method === 'POST') {
        return handleAdminLogin(request, env);
      }

      if (path === '/portal/register' && request.method === 'POST') {
        return handlePortalRegister(request, env);
      }

      if (path === '/portal/login' && request.method === 'POST') {
        return handlePortalLogin(request, env);
      }

      if (path === '/portal/logout' && request.method === 'POST') {
        return handlePortalLogout(request, env);
      }

      if (path === '/portal/me' && request.method === 'GET') {
        return handlePortalMe(request, env);
      }

      if (path === '/portal/download/latest' && request.method === 'GET') {
        return handlePortalDownload(request, env);
      }

      if (path === '/admin/logout' && request.method === 'POST') {
        return handleAdminLogout(request, env);
      }

      if (path === '/licenses' && request.method === 'GET') {
        return handleListLicenses(request, env);
      }

      if (path === '/admin/update-policy' && request.method === 'GET') {
        return handleGetUpdatePolicy(request, env);
      }

      if (path === '/admin/update-policy' && request.method === 'POST') {
        return handleSaveUpdatePolicy(request, env);
      }

      if ((path === '/admin/licenses' || path === '/admin/licenses/provision-asaas') && request.method === 'POST') {
        return handleSaveLicense(request, env);
      }

      if (path.startsWith('/admin/licenses/') && request.method === 'DELETE') {
        return handleDeleteLicense(request, env, path.slice('/admin/licenses/'.length));
      }

      if (path === '/license/check' && request.method === 'POST') {
        return handleLicenseCheck(request, env);
      }

      if (path === '/license/payment-link' && request.method === 'POST') {
        return handlePaymentLink(request, env);
      }

      if (path === '/license/payment-pix' && request.method === 'POST') {
        return handlePaymentPix(request, env);
      }

      if (path === '/asaas/webhook' && request.method === 'POST') {
        return handleWebhook(request, env);
      }

      return json({ error: 'Rota não encontrada.' }, 404);
    } catch (error) {
      const status = Number(error?.status || 500);
      return json({ error: error?.message || 'Erro interno no servidor.' }, status >= 400 && status <= 599 ? status : 500);
    }
  },
};
