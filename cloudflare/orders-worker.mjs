const QUEUE_PREFIX = 'athos:orders:queue:';
const HISTORY_PREFIX = 'athos:orders:history:';
const MOTOBOY_PAIRING_PREFIX = 'athos:motoboy:pairing:';
const MOTOBOY_DEVICE_PREFIX = 'athos:motoboy:device:';
const MOTOBOY_LOCATION_PREFIX = 'athos:motoboy:location:';
const MOTOBOY_DELIVERIES_PREFIX = 'athos:motoboy:deliveries:';
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 30;
const MOTOBOY_PAIRING_TTL_SECONDS = 10 * 60;
const DEFAULT_DELIVERY_CONFIG = {
  localZoneCepPrefixes: ['08391'],
  localZoneFee: 3,
  pricingRules: [
    { maxDistanceKm: 3, fee: 3 },
    { maxDistanceKm: 5, fee: 5 },
    { maxDistanceKm: 7, fee: 8 },
  ],
};

function nowIso() {
  return new Date().toISOString();
}

function json(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      Vary: 'Origin',
    },
  });
}

function preflight(origin = '*') {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeStoreId(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-_]/g, '');
}

function normalizePairingCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

function secureRandomInt(maxExclusive) {
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % maxExclusive;
}

function createPairingCode() {
  return String(secureRandomInt(1000000)).padStart(6, '0');
}

function createDeviceToken() {
  return `mot_${crypto.randomUUID()}_${crypto.randomUUID().replace(/-/g, '')}`;
}

function parseStoreConfigs(env) {
  const fromJson = String(env.ORDER_STORES_JSON || '').trim();
  if (fromJson) {
    try {
      const parsed = JSON.parse(fromJson);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => ({
            storeId: normalizeStoreId(item.storeId),
            tokens: (() => {
              if (Array.isArray(item.tokens)) {
                return item.tokens.map((value) => String(value || '').trim()).filter(Boolean);
              }

              const singleToken = String(item.token || '').trim();
              return singleToken ? [singleToken] : [];
            })(),
            name: String(item.name || '').trim(),
          }))
          .filter((item) => item.storeId && item.tokens.length);
      }
    } catch {
      // Ignora JSON inválido e tenta fallback de variáveis.
    }
  }

  const fallbackStoreId = normalizeStoreId(env.ORDER_STORE_ID);
  const fallbackToken = String(env.ORDER_STORE_TOKEN || '').trim();
  if (fallbackStoreId && fallbackToken) {
    return [{ storeId: fallbackStoreId, tokens: [fallbackToken], name: String(env.ORDER_STORE_NAME || '').trim() }];
  }

  return [];
}

function parseDeliveryConfig(env) {
  const raw = String(env.ORDER_DELIVERY_CONFIG_JSON || '').trim();
  if (!raw) return DEFAULT_DELIVERY_CONFIG;

  try {
    const parsed = JSON.parse(raw);
    const localZoneCepPrefixes = Array.isArray(parsed.localZoneCepPrefixes)
      ? parsed.localZoneCepPrefixes.map((item) => normalizeDigits(item).slice(0, 5)).filter(Boolean)
      : DEFAULT_DELIVERY_CONFIG.localZoneCepPrefixes;
    const localZoneFee = Number.isFinite(Number(parsed.localZoneFee)) ? Number(parsed.localZoneFee) : DEFAULT_DELIVERY_CONFIG.localZoneFee;
    const pricingRules = Array.isArray(parsed.pricingRules)
      ? parsed.pricingRules
          .map((rule) => ({
            maxDistanceKm: Number(rule.maxDistanceKm),
            fee: Number(rule.fee),
          }))
          .filter((rule) => Number.isFinite(rule.maxDistanceKm) && Number.isFinite(rule.fee) && rule.maxDistanceKm > 0 && rule.fee >= 0)
          .sort((a, b) => a.maxDistanceKm - b.maxDistanceKm)
      : DEFAULT_DELIVERY_CONFIG.pricingRules;

    return {
      localZoneCepPrefixes: localZoneCepPrefixes.length ? localZoneCepPrefixes : DEFAULT_DELIVERY_CONFIG.localZoneCepPrefixes,
      localZoneFee,
      pricingRules: pricingRules.length ? pricingRules : DEFAULT_DELIVERY_CONFIG.pricingRules,
    };
  } catch {
    return DEFAULT_DELIVERY_CONFIG;
  }
}

function calculateDeliveryFeeByCep(cep, env) {
  const cepDigits = normalizeDigits(cep).slice(0, 8);
  if (cepDigits.length !== 8) {
    throw new Error('CEP inválido. Informe 8 dígitos.');
  }

  const config = parseDeliveryConfig(env);
  const isLocalZone = config.localZoneCepPrefixes.some((prefix) => cepDigits.startsWith(prefix));

  if (isLocalZone) {
    return {
      fee: Number(config.localZoneFee || 0),
      cep: cepDigits,
      rule: 'zona_local',
      message: 'CEP dentro da zona local.',
    };
  }

  const fallbackRule = config.pricingRules[config.pricingRules.length - 1] || { fee: 0, maxDistanceKm: null };
  return {
    fee: Number(fallbackRule.fee || 0),
    cep: cepDigits,
    rule: 'faixa_padrao',
    maxDistanceKm: fallbackRule.maxDistanceKm,
    message: 'Taxa padrão aplicada para fora da zona local.',
  };
}

function findStoreConfig(env, storeId) {
  const stores = parseStoreConfigs(env);
  return stores.find((entry) => entry.storeId === normalizeStoreId(storeId)) || null;
}

async function readQueue(env, storeId) {
  const key = `${QUEUE_PREFIX}${storeId}`;
  const raw = await env.ORDERS_STORE.get(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeQueue(env, storeId, queue) {
  const key = `${QUEUE_PREFIX}${storeId}`;
  await env.ORDERS_STORE.put(key, JSON.stringify(queue));
}

async function appendHistory(env, storeId, event) {
  const key = `${HISTORY_PREFIX}${storeId}`;
  const raw = await env.ORDERS_STORE.get(key);
  let history = [];
  if (raw) {
    try {
      history = Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    } catch {
      history = [];
    }
  }
  history.unshift(event);
  const limited = history.slice(0, 300);
  await env.ORDERS_STORE.put(key, JSON.stringify(limited));
}

async function findDeviceByToken(env, token) {
  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) return null;
  const raw = await env.ORDERS_STORE.get(`${MOTOBOY_DEVICE_PREFIX}${normalizedToken}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.storeId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function checkStoreToken(request, env, storeId) {
  const store = findStoreConfig(env, storeId);
  if (!store) {
    return { ok: false, response: json({ ok: false, error: 'Loja inválida.' }, 404) };
  }

  const header = String(request.headers.get('Authorization') || '').trim();
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const validTokens = Array.isArray(store.tokens) ? store.tokens : [];
  if (!token || !validTokens.includes(token)) {
    return { ok: false, response: json({ ok: false, error: 'Acesso negado.' }, 401) };
  }

  return { ok: true, store };
}

async function checkMotoboyToken(request, env) {
  const header = String(request.headers.get('Authorization') || '').trim();
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const device = await findDeviceByToken(env, token);
  if (!device) {
    return { ok: false, response: json({ ok: false, error: 'Aparelho não pareado.' }, 401) };
  }

  const store = findStoreConfig(env, device.storeId);
  if (!store) {
    return { ok: false, response: json({ ok: false, error: 'Loja do aparelho não encontrada.' }, 404) };
  }

  return { ok: true, device, store, token };
}

async function handleCatalog(request, env) {
  const url = new URL(request.url);
  const storeId = normalizeStoreId(url.searchParams.get('storeId') || env.ORDER_STORE_ID || '');
  const store = findStoreConfig(env, storeId);
  if (!store) {
    return json({ ok: false, error: 'Loja não encontrada.' }, 404);
  }

  const catalog = [
    { id: 101, name: 'Pizza Calabresa', price: 45, type: 'pizza' },
    { id: 102, name: 'Pizza Frango com Catupiry', price: 49, type: 'pizza' },
    { id: 103, name: 'Pizza Portuguesa', price: 48, type: 'pizza' },
    { id: 201, name: 'Coca-Cola 2L', price: 14, type: 'bebida' },
    { id: 202, name: 'Guaraná 2L', price: 12, type: 'bebida' },
  ];

  return json({
    ok: true,
    storeId,
    storeName: store.name || 'Athos',
    catalog,
  });
}

async function handlePublicDeliveryQuote(request, env) {
  try {
    const url = new URL(request.url);
    const storeId = normalizeStoreId(url.searchParams.get('storeId') || env.ORDER_STORE_ID || '');
    const store = findStoreConfig(env, storeId);
    if (!store) {
      return json({ ok: false, error: 'Loja não encontrada.' }, 404);
    }

    const cep = normalizeDigits(url.searchParams.get('cep') || '');
    const quote = calculateDeliveryFeeByCep(cep, env);
    return json({ ok: true, storeId, ...quote });
  } catch (error) {
    return json({ ok: false, error: error.message || 'Falha ao calcular taxa de entrega.' }, 400);
  }
}

function normalizeIncomingOrder(body = {}, env) {
  const storeId = normalizeStoreId(body.storeId);
  const customerName = String(body.customer_name || body.customerName || '').trim();
  const customerPhone = normalizeDigits(body.customer_phone || body.customerPhone || '');
  const orderType = String(body.order_type || body.orderType || 'delivery').trim().toLowerCase();
  const paymentMethod = String(body.payment_method || body.paymentMethod || '').trim();
  const address = String(body.address || '').trim();
  const notes = String(body.notes || '').trim();
  const customerCep = normalizeDigits(body.customer_cep || body.customerCep || '');
  const requestedTotal = Number(body.total);
  const sentDeliveryFee = body.delivery_fee === undefined || body.delivery_fee === null || body.delivery_fee === ''
    ? 0
    : Number(body.delivery_fee);
  const changeFor = body.change_for === undefined || body.change_for === null || body.change_for === ''
    ? null
    : Number(body.change_for);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems.map((item) => ({
    product_id: Number(item.product_id || item.productId),
    product_name: String(item.product_name || item.productName || '').trim(),
    product_description: item.product_description ? String(item.product_description).trim() : null,
    secondary_product_id: item.secondary_product_id ?? null,
    secondary_product_name: item.secondary_product_name ? String(item.secondary_product_name).trim() : null,
    border_name: item.border_name ? String(item.border_name).trim() : null,
    quantity: Number(item.quantity || 1),
    unit_price: Number(item.unit_price ?? item.unitPrice ?? 0),
    total: Number(item.total ?? 0),
    observations: item.observations ? String(item.observations).trim() : null,
  }));

  if (!storeId) throw new Error('storeId é obrigatório.');
  if (!customerName) throw new Error('Nome do cliente é obrigatório.');
  if (customerPhone.length < 10) throw new Error('Telefone inválido.');
  if (!['delivery', 'balcao'].includes(orderType)) throw new Error('Tipo de pedido inválido.');
  if (!paymentMethod) throw new Error('Forma de pagamento obrigatória.');
  if (!items.length) throw new Error('Pedido sem itens.');
  if (orderType === 'delivery' && !address) throw new Error('Endereço obrigatório para delivery.');

  const itemsTotal = items.reduce((sum, item) => sum + Number(item.total || 0), 0);
  if (!Number.isFinite(itemsTotal) || itemsTotal <= 0) throw new Error('Total dos itens inválido.');
  const calculatedDeliveryFee = orderType === 'delivery'
    ? (customerCep ? calculateDeliveryFeeByCep(customerCep, env).fee : (Number.isFinite(sentDeliveryFee) ? sentDeliveryFee : 0))
    : 0;
  const total = Number((itemsTotal + calculatedDeliveryFee).toFixed(2));
  const clientTotal = Number.isFinite(requestedTotal) ? Number(requestedTotal.toFixed(2)) : null;
  const finalTotal = clientTotal !== null && Math.abs(clientTotal - total) <= 0.5 ? clientTotal : total;

  return {
    storeId,
    payload: {
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_cep: customerCep,
      order_type: orderType,
      payment_method: paymentMethod,
      address,
      notes,
      total: finalTotal,
      delivery_fee: Number(calculatedDeliveryFee || 0),
      change_for: Number.isFinite(changeFor) ? changeFor : null,
      status: 'preparing',
      items,
    },
  };
}

async function handlePublicOrder(request, env) {
  try {
    const body = await request.json().catch(() => ({}));
    const normalized = normalizeIncomingOrder(body, env);
    const store = findStoreConfig(env, normalized.storeId);
    if (!store) {
      return json({ ok: false, error: 'Loja inválida para este pedido.' }, 404);
    }

    const queue = await readQueue(env, normalized.storeId);
    const orderId = `on_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const record = {
      id: orderId,
      storeId: normalized.storeId,
      payload: normalized.payload,
      status: 'pending',
      createdAt: nowIso(),
    };
    queue.push(record);
    await writeQueue(env, normalized.storeId, queue);
    await appendHistory(env, normalized.storeId, {
      id: orderId,
      event: 'public.created',
      at: nowIso(),
      customerName: normalized.payload.customer_name,
      total: normalized.payload.total,
    });

    return json({ ok: true, orderId });
  } catch (error) {
    return json({ ok: false, error: error.message || 'Pedido inválido.' }, 400);
  }
}

async function handlePending(request, env) {
  const url = new URL(request.url);
  const storeId = normalizeStoreId(url.searchParams.get('storeId'));
  const auth = checkStoreToken(request, env, storeId);
  if (!auth.ok) return auth.response;

  const limitRaw = Number(url.searchParams.get('limit') || DEFAULT_LIMIT);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), MAX_LIMIT) : DEFAULT_LIMIT;
  const queue = await readQueue(env, storeId);
  const pending = queue.filter((item) => item.status === 'pending').slice(0, limit);
  return json({ ok: true, orders: pending });
}

async function handleAck(request, env) {
  const body = await request.json().catch(() => ({}));
  const storeId = normalizeStoreId(body.storeId);
  const orderId = String(body.orderId || '').trim();
  const status = String(body.status || '').trim().toLowerCase();
  const message = String(body.message || '').trim();
  const pdvOrderId = body.pdvOrderId ?? null;

  const auth = checkStoreToken(request, env, storeId);
  if (!auth.ok) return auth.response;

  if (!orderId) return json({ ok: false, error: 'orderId é obrigatório.' }, 400);
  if (!['accepted', 'rejected'].includes(status)) return json({ ok: false, error: 'status inválido.' }, 400);

  const queue = await readQueue(env, storeId);
  const index = queue.findIndex((item) => item.id === orderId);
  if (index === -1) {
    return json({ ok: true, skipped: true });
  }

  const [record] = queue.splice(index, 1);
  await writeQueue(env, storeId, queue);
  await appendHistory(env, storeId, {
    id: orderId,
    event: `pdv.${status}`,
    at: nowIso(),
    message,
    pdvOrderId,
    customerName: record?.payload?.customer_name || '',
    total: record?.payload?.total || 0,
  });

  return json({ ok: true });
}

async function handleCreateMotoboyPairing(request, env) {
  const body = await request.json().catch(() => ({}));
  const storeId = normalizeStoreId(body.storeId);
  const auth = checkStoreToken(request, env, storeId);
  if (!auth.ok) return auth.response;

  let code = '';
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = createPairingCode();
    const existing = await env.ORDERS_STORE.get(`${MOTOBOY_PAIRING_PREFIX}${candidate}`);
    if (!existing) {
      code = candidate;
      break;
    }
  }

  if (!code) {
    return json({ ok: false, error: 'Não foi possível gerar código de pareamento agora.' }, 503);
  }

  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + MOTOBOY_PAIRING_TTL_SECONDS * 1000).toISOString();
  const record = {
    storeId,
    createdAt,
    expiresAt,
    used: false,
  };

  await env.ORDERS_STORE.put(`${MOTOBOY_PAIRING_PREFIX}${code}`, JSON.stringify(record), {
    expirationTtl: MOTOBOY_PAIRING_TTL_SECONDS,
  });

  const requestUrl = new URL(request.url);
  return json({
    ok: true,
    storeId,
    storeName: auth.store.name || 'Athos',
    code,
    expiresAt,
    expiresInSeconds: MOTOBOY_PAIRING_TTL_SECONDS,
    pairingUrl: `${requestUrl.origin}/motoboy/pair?code=${encodeURIComponent(code)}`,
    qrPayload: {
      type: 'athos-motoboy-pairing',
      apiBaseUrl: requestUrl.origin,
      code,
    },
  });
}

async function handlePairMotoboyDevice(request, env) {
  const body = await request.json().catch(() => ({}));
  const code = normalizePairingCode(body.code);
  const deviceName = String(body.deviceName || body.device_name || 'Celular do motoboy').trim().slice(0, 80);

  if (code.length !== 6) {
    return json({ ok: false, error: 'Código de pareamento inválido.' }, 400);
  }

  const pairingKey = `${MOTOBOY_PAIRING_PREFIX}${code}`;
  const raw = await env.ORDERS_STORE.get(pairingKey);
  if (!raw) {
    return json({ ok: false, error: 'Código expirado ou não encontrado.' }, 404);
  }

  let pairing = null;
  try {
    pairing = JSON.parse(raw);
  } catch {
    pairing = null;
  }

  if (!pairing?.storeId || pairing.used) {
    return json({ ok: false, error: 'Código de pareamento já foi utilizado.' }, 409);
  }

  const store = findStoreConfig(env, pairing.storeId);
  if (!store) {
    return json({ ok: false, error: 'Loja do pareamento não encontrada.' }, 404);
  }

  const token = createDeviceToken();
  const pairedAt = nowIso();
  await env.ORDERS_STORE.put(
    `${MOTOBOY_DEVICE_PREFIX}${token}`,
    JSON.stringify({
      storeId: pairing.storeId,
      deviceName,
      pairedAt,
      lastSeenAt: pairedAt,
    })
  );

  await env.ORDERS_STORE.delete(pairingKey);
  await appendHistory(env, pairing.storeId, {
    id: `pair_${Date.now()}`,
    event: 'motoboy.device_paired',
    at: pairedAt,
    deviceName,
  });

  return json({
    ok: true,
    storeId: pairing.storeId,
    storeName: store.name || 'Athos',
    deviceToken: token,
    pairedAt,
  });
}

async function handleMotoboyMe(request, env) {
  const auth = await checkMotoboyToken(request, env);
  if (!auth.ok) return auth.response;

  return json({
    ok: true,
    storeId: auth.device.storeId,
    storeName: auth.store.name || 'Athos',
    deviceName: auth.device.deviceName || 'Celular do motoboy',
    pairedAt: auth.device.pairedAt || null,
    lastSeenAt: auth.device.lastSeenAt || null,
  });
}

async function handleUpdateMotoboyLocation(request, env) {
  const auth = await checkMotoboyToken(request, env);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const lat = Number(body.lat ?? body.latitude);
  const lng = Number(body.lng ?? body.longitude);
  const accuracy = Number(body.accuracy ?? 0);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return json({ ok: false, error: 'Localização inválida.' }, 400);
  }

  let sentAt = nowIso();
  if (body.sentAt) {
    const parsedSentAt = new Date(body.sentAt);
    if (!Number.isNaN(parsedSentAt.getTime())) {
      sentAt = parsedSentAt.toISOString();
    }
  }
  const receivedAt = nowIso();
  const location = {
    storeId: auth.device.storeId,
    deviceName: auth.device.deviceName || 'Celular do motoboy',
    lat,
    lng,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
    sentAt,
    receivedAt,
  };

  await env.ORDERS_STORE.put(`${MOTOBOY_LOCATION_PREFIX}${auth.device.storeId}`, JSON.stringify(location));
  await env.ORDERS_STORE.put(
    `${MOTOBOY_DEVICE_PREFIX}${auth.token}`,
    JSON.stringify({
      ...auth.device,
      lastSeenAt: receivedAt,
    })
  );

  return json({ ok: true, location });
}

async function handleGetMotoboyLocation(request, env) {
  const url = new URL(request.url);
  const storeId = normalizeStoreId(url.searchParams.get('storeId') || '');
  const auth = checkStoreToken(request, env, storeId);
  if (!auth.ok) return auth.response;

  const raw = await env.ORDERS_STORE.get(`${MOTOBOY_LOCATION_PREFIX}${storeId}`);
  if (!raw) {
    return json({ ok: true, location: null });
  }

  try {
    return json({ ok: true, location: JSON.parse(raw) });
  } catch {
    return json({ ok: true, location: null });
  }
}

async function handleSyncMotoboyDeliveries(request, env) {
  const body = await request.json().catch(() => ({}));
  const storeId = normalizeStoreId(body.storeId || '');
  const auth = checkStoreToken(request, env, storeId);
  if (!auth.ok) return auth.response;

  const deliveries = Array.isArray(body.deliveries)
    ? body.deliveries
        .map((item, index) => {
          const date = String(item.date || '').trim();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
          return {
            id: String(item.id || `${date}-${index}`).slice(0, 80),
            date,
            time: String(item.time || '').trim().slice(0, 8),
            address: String(item.address || 'Endereco nao informado').trim().slice(0, 180),
            fee: Number.isFinite(Number(item.fee)) ? Number(item.fee) : 0,
            tip: Number.isFinite(Number(item.tip)) ? Number(item.tip) : 0,
            source: String(item.source || 'Athos').trim().slice(0, 60),
            status: String(item.status || 'entregue').trim().slice(0, 40),
          };
        })
        .filter(Boolean)
    : [];

  const payload = {
    storeId,
    deliveries: deliveries.slice(0, 500),
    motoboyConfig: body.motoboyConfig && typeof body.motoboyConfig === 'object'
      ? {
          calculationMode: body.motoboyConfig.calculationMode === 'fees_only' ? 'fees_only' : 'fixed_plus_fees',
          minimumFixedPay: Number.isFinite(Number(body.motoboyConfig.minimumFixedPay)) ? Number(body.motoboyConfig.minimumFixedPay) : 75,
          dailyFixedRate: Number.isFinite(Number(body.motoboyConfig.dailyFixedRate)) ? Number(body.motoboyConfig.dailyFixedRate) : 60,
          minimumDeliveriesThreshold: Number.isFinite(Number(body.motoboyConfig.minimumDeliveriesThreshold)) ? Number(body.motoboyConfig.minimumDeliveriesThreshold) : 5,
        }
      : null,
    syncedAt: nowIso(),
  };

  await env.ORDERS_STORE.put(`${MOTOBOY_DELIVERIES_PREFIX}${storeId}`, JSON.stringify(payload));
  return json({ ok: true, total: payload.deliveries.length, syncedAt: payload.syncedAt });
}

async function handleGetMotoboyDeliveries(request, env) {
  const auth = await checkMotoboyToken(request, env);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const days = Math.max(1, Math.min(31, Number(url.searchParams.get('days') || 15)));
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const sinceKey = since.toISOString().slice(0, 10);

  const raw = await env.ORDERS_STORE.get(`${MOTOBOY_DELIVERIES_PREFIX}${auth.device.storeId}`);
  if (!raw) {
    return json({ ok: true, deliveries: [], syncedAt: null });
  }

  try {
    const payload = JSON.parse(raw);
    const deliveries = Array.isArray(payload.deliveries)
      ? payload.deliveries.filter((item) => String(item.date || '') >= sinceKey)
      : [];
    return json({ ok: true, deliveries, motoboyConfig: payload.motoboyConfig || null, syncedAt: payload.syncedAt || null });
  } catch {
    return json({ ok: true, deliveries: [], motoboyConfig: null, syncedAt: null });
  }
}

async function handleHealth(env) {
  const stores = parseStoreConfigs(env);
  return json({
    ok: true,
    service: 'athos-orders-api',
    stores: stores.map((store) => ({ storeId: store.storeId, name: store.name || '' })),
    now: nowIso(),
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';

    if (request.method === 'OPTIONS') {
      return preflight(origin);
    }

    const url = new URL(request.url);

    if (url.pathname === '/' || url.pathname === '/health') {
      return handleHealth(env);
    }

    if (url.pathname === '/public/catalog' && request.method === 'GET') {
      return handleCatalog(request, env);
    }

    if (url.pathname === '/public/delivery-quote' && request.method === 'GET') {
      return handlePublicDeliveryQuote(request, env);
    }

    if (url.pathname === '/public/order' && request.method === 'POST') {
      return handlePublicOrder(request, env);
    }

    if (url.pathname === '/internal/pending' && request.method === 'GET') {
      return handlePending(request, env);
    }

    if (url.pathname === '/internal/ack' && request.method === 'POST') {
      return handleAck(request, env);
    }

    if (url.pathname === '/internal/motoboy/pairing/start' && request.method === 'POST') {
      return handleCreateMotoboyPairing(request, env);
    }

    if (url.pathname === '/motoboy/pair' && request.method === 'POST') {
      return handlePairMotoboyDevice(request, env);
    }

    if (url.pathname === '/motoboy/me' && request.method === 'GET') {
      return handleMotoboyMe(request, env);
    }

    if (url.pathname === '/motoboy/location' && request.method === 'POST') {
      return handleUpdateMotoboyLocation(request, env);
    }

    if (url.pathname === '/motoboy/deliveries' && request.method === 'GET') {
      return handleGetMotoboyDeliveries(request, env);
    }

    if (url.pathname === '/internal/motoboy/location' && request.method === 'GET') {
      return handleGetMotoboyLocation(request, env);
    }

    if (url.pathname === '/internal/motoboy/deliveries' && request.method === 'POST') {
      return handleSyncMotoboyDeliveries(request, env);
    }

    return json({ ok: false, error: 'Rota não encontrada.' }, 404);
  },
};
