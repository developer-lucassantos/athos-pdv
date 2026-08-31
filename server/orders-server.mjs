import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.join(__dirname, 'orders-store.json');
const HOST = process.env.ORDERS_HOST || '127.0.0.1';
const PORT = Number(process.env.ORDERS_PORT || 8788);

const STORES = [
  {
    storeId: String(process.env.ORDERS_STORE_ID || 'athos-loja-01').trim().toLowerCase(),
    token: String(process.env.ORDERS_STORE_TOKEN || 'trocar-token-aqui').trim(),
    name: String(process.env.ORDERS_STORE_NAME || 'Athos Loja 01').trim(),
  },
];

function nowIso() {
  return new Date().toISOString();
}

function json(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  res.end(JSON.stringify(data));
}

async function readStore() {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed ? parsed : { queues: {}, history: {} };
  } catch {
    return { queues: {}, history: {} };
  }
}

async function writeStore(store) {
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeStoreId(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9\-_]/g, '');
}

function getStoreConfig(storeId) {
  return STORES.find((store) => store.storeId === normalizeStoreId(storeId)) || null;
}

function requireStoreAuth(req, storeId) {
  const store = getStoreConfig(storeId);
  if (!store) {
    return { ok: false, status: 404, error: 'Loja inválida.' };
  }

  const header = String(req.headers.authorization || '').trim();
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token !== store.token) {
    return { ok: false, status: 401, error: 'Acesso negado.' };
  }

  return { ok: true, store };
}

async function parseBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
}

function normalizeIncomingOrder(body = {}) {
  const storeId = normalizeStoreId(body.storeId);
  const customerName = String(body.customer_name || body.customerName || '').trim();
  const customerPhone = normalizeDigits(body.customer_phone || body.customerPhone || '');
  const orderType = String(body.order_type || body.orderType || 'delivery').trim().toLowerCase();
  const paymentMethod = String(body.payment_method || body.paymentMethod || '').trim();
  const address = String(body.address || '').trim();
  const notes = String(body.notes || '').trim();
  const customerCep = normalizeDigits(body.customer_cep || body.customerCep || '');
  const total = Number(body.total);
  const deliveryFee = body.delivery_fee === undefined || body.delivery_fee === null || body.delivery_fee === ''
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
  if (!Number.isFinite(total) || total <= 0) throw new Error('Total inválido.');
  if (orderType === 'delivery' && !address) throw new Error('Endereço obrigatório para delivery.');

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
      total,
      delivery_fee: Number.isFinite(deliveryFee) ? deliveryFee : 0,
      change_for: Number.isFinite(changeFor) ? changeFor : null,
      status: 'preparing',
      items,
    },
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'OPTIONS') {
      return json(res, 204, { ok: true });
    }

    if ((url.pathname === '/' || url.pathname === '/health') && req.method === 'GET') {
      return json(res, 200, {
        ok: true,
        service: 'athos-orders-local',
        stores: STORES.map((store) => ({ storeId: store.storeId, name: store.name })),
        now: nowIso(),
      });
    }

    if (url.pathname === '/public/catalog' && req.method === 'GET') {
      const storeId = normalizeStoreId(url.searchParams.get('storeId'));
      const store = getStoreConfig(storeId);
      if (!store) return json(res, 404, { ok: false, error: 'Loja não encontrada.' });
      return json(res, 200, {
        ok: true,
        storeId,
        storeName: store.name,
        catalog: [
          { id: 101, name: 'Pizza Calabresa', price: 45, type: 'pizza' },
          { id: 102, name: 'Pizza Frango com Catupiry', price: 49, type: 'pizza' },
          { id: 103, name: 'Pizza Portuguesa', price: 48, type: 'pizza' },
          { id: 201, name: 'Coca-Cola 2L', price: 14, type: 'bebida' },
          { id: 202, name: 'Guaraná 2L', price: 12, type: 'bebida' },
        ],
      });
    }

    if (url.pathname === '/public/order' && req.method === 'POST') {
      const body = await parseBody(req).catch(() => ({}));
      const normalized = normalizeIncomingOrder(body);
      const store = getStoreConfig(normalized.storeId);
      if (!store) return json(res, 404, { ok: false, error: 'Loja inválida para este pedido.' });

      const storeData = await readStore();
      const queue = Array.isArray(storeData.queues[normalized.storeId]) ? storeData.queues[normalized.storeId] : [];
      const orderId = `on_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      queue.push({
        id: orderId,
        storeId: normalized.storeId,
        payload: normalized.payload,
        status: 'pending',
        createdAt: nowIso(),
      });
      storeData.queues[normalized.storeId] = queue;
      const history = Array.isArray(storeData.history[normalized.storeId]) ? storeData.history[normalized.storeId] : [];
      history.unshift({ id: orderId, event: 'public.created', at: nowIso() });
      storeData.history[normalized.storeId] = history.slice(0, 300);
      await writeStore(storeData);
      return json(res, 200, { ok: true, orderId });
    }

    if (url.pathname === '/internal/pending' && req.method === 'GET') {
      const storeId = normalizeStoreId(url.searchParams.get('storeId'));
      const auth = requireStoreAuth(req, storeId);
      if (!auth.ok) return json(res, auth.status, { ok: false, error: auth.error });

      const limitRaw = Number(url.searchParams.get('limit') || 10);
      const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 30) : 10;
      const storeData = await readStore();
      const queue = Array.isArray(storeData.queues[storeId]) ? storeData.queues[storeId] : [];
      const pending = queue.filter((item) => item.status === 'pending').slice(0, limit);
      return json(res, 200, { ok: true, orders: pending });
    }

    if (url.pathname === '/internal/ack' && req.method === 'POST') {
      const body = await parseBody(req).catch(() => ({}));
      const storeId = normalizeStoreId(body.storeId);
      const auth = requireStoreAuth(req, storeId);
      if (!auth.ok) return json(res, auth.status, { ok: false, error: auth.error });

      const orderId = String(body.orderId || '').trim();
      const status = String(body.status || '').trim().toLowerCase();
      if (!orderId) return json(res, 400, { ok: false, error: 'orderId é obrigatório.' });
      if (!['accepted', 'rejected'].includes(status)) return json(res, 400, { ok: false, error: 'status inválido.' });

      const storeData = await readStore();
      const queue = Array.isArray(storeData.queues[storeId]) ? storeData.queues[storeId] : [];
      const index = queue.findIndex((item) => item.id === orderId);
      if (index === -1) return json(res, 200, { ok: true, skipped: true });

      queue.splice(index, 1);
      storeData.queues[storeId] = queue;
      const history = Array.isArray(storeData.history[storeId]) ? storeData.history[storeId] : [];
      history.unshift({
        id: orderId,
        event: `pdv.${status}`,
        at: nowIso(),
        message: String(body.message || '').trim(),
        pdvOrderId: body.pdvOrderId ?? null,
      });
      storeData.history[storeId] = history.slice(0, 300);
      await writeStore(storeData);
      return json(res, 200, { ok: true });
    }

    return json(res, 404, { ok: false, error: 'Rota não encontrada.' });
  } catch (error) {
    return json(res, 500, { ok: false, error: error.message || 'Erro interno.' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Orders API local em http://${HOST}:${PORT}`);
  console.log(`Site usa: POST http://${HOST}:${PORT}/public/order`);
  console.log(`PDV usa: GET http://${HOST}:${PORT}/internal/pending`);
});
