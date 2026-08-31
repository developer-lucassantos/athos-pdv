import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

document.addEventListener('wheel', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.type === 'number') {
    target.blur();
  }
}, { capture: true });

if (!window.athosAPI) {
  const previewProducts = [
    { id: 1, name: 'Moda da Casa', description: '1/2 Alho frito e 1/2 Abobrinha com bacon', type: 'pizza', size: 'tradicional', price: 49.99 },
    { id: 2, name: 'Moda da Casa', description: '1/2 Alho frito e 1/2 Abobrinha com bacon', type: 'pizza', size: 'broto', price: 34.99 },
    { id: 3, name: 'Calabresa', description: 'Molho, mussarela e calabresa', type: 'pizza', size: 'tradicional', price: 45.9 },
    { id: 4, name: 'Calabresa', description: 'Molho, mussarela e calabresa', type: 'pizza', size: 'broto', price: 31.9 },
    { id: 5, name: 'Catupiry', description: 'Recheio cremoso para borda', type: 'adicional', size: 'tradicional', price: 12 },
    { id: 6, name: 'Refrigerante 2L', description: 'Gelado', type: 'bebida', size: 'unico', price: 14, stock_enabled: true, stock_quantity: 12, stock_unit: 'un', min_stock: 2, cost_price: 8.5 },
    { id: 7, name: 'X-Burguer', description: 'Pão, carne e queijo', type: 'lanche', size: 'unico', price: 24.9 },
  ];

  const previewLicense = {
    success: true,
    config: {
      enabled: true,
      licenseKey: 'ATHOS-PREVIEW',
      validationUrl: 'http://127.0.0.1/preview',
      customerName: 'Modo Preview',
      customerEmail: '',
      gracePeriodDays: 3,
      lastStatus: 'active',
      blockedReason: '',
      lastCheckedAt: new Date().toISOString(),
    },
  };

  window.athosAPI = {
    window: {
      minimize: async () => ({ success: true }),
      close: async () => ({ success: true }),
      openExternal: async () => ({ success: true }),
    },
    products: {
      list: async () => previewProducts,
      categories: async () => [
        { value: 'pizza', label: 'Pizza' },
        { value: 'lanche', label: 'Lanche / Hambúrguer' },
        { value: 'espetinho', label: 'Espetinho' },
        { value: 'porcao', label: 'Porção' },
        { value: 'feijoada', label: 'Feijoada' },
        { value: 'bebida', label: 'Bebida' },
        { value: 'adicional', label: 'Adicional / Borda' },
      ],
      saveCategory: async (category) => ({
        success: true,
        category,
        categories: [
          { value: 'pizza', label: 'Pizza' },
          { value: 'lanche', label: 'Lanche / Hambúrguer' },
          { value: 'espetinho', label: 'Espetinho' },
          { value: 'porcao', label: 'Porção' },
          { value: 'feijoada', label: 'Feijoada' },
          { value: 'bebida', label: 'Bebida' },
          { value: 'adicional', label: 'Adicional / Borda' },
          category,
        ],
      }),
      deleteCategory: async () => ({
        success: true,
        categories: [
          { value: 'pizza', label: 'Pizza' },
          { value: 'lanche', label: 'Lanche / Hambúrguer' },
          { value: 'espetinho', label: 'Espetinho' },
          { value: 'porcao', label: 'Porção' },
          { value: 'feijoada', label: 'Feijoada' },
          { value: 'bebida', label: 'Bebida' },
          { value: 'adicional', label: 'Adicional / Borda' },
        ],
      }),
      createMobileSession: async () => ({
        success: true,
        url: window.location.href,
        urls: [window.location.href],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
      save: async () => ({ success: true }),
      remove: async () => ({ success: true }),
      onChanged: () => () => {},
    },
    inventory: {
      overview: async () => ({
        products: previewProducts,
        stockItems: [
          {
            id: 1,
            code: 'ATHOS-EMBALAGEM-PIZZA',
            name: 'Embalagem para pizza',
            category: 'Embalagens',
            kind: 'insumo',
            unit: 'un',
            quantity: 0,
            min_quantity: 0,
            cost_per_unit: 1.2,
            stock_value: 0,
          },
          {
            id: 2,
            code: '',
            name: 'Mussarela',
            category: 'Queijos',
            kind: 'insumo',
            unit: 'kg',
            quantity: 8,
            min_quantity: 2,
            cost_per_unit: 35,
            stock_value: 280,
          },
          {
            id: 3,
            code: '',
            name: 'Calabresa',
            category: 'Carnes',
            kind: 'insumo',
            unit: 'kg',
            quantity: 4,
            min_quantity: 1,
            cost_per_unit: 28,
            stock_value: 112,
          },
        ],
        lowStock: [],
        totals: {
          stockValue: 392,
          controlledProducts: 1,
          stockItems: 3,
        },
      }),
      getRecipe: async (productId) => (
        Number(productId) === 3
          ? [
            { stock_item_id: 2, quantity: 250, unit: 'g' },
            { stock_item_id: 3, quantity: 120, unit: 'g' },
          ]
          : []
      ),
      saveItem: async (item) => {
        const id = Math.floor(Math.random() * 9000) + 1000;
        return {
          success: true,
          id,
          item: {
            id,
            ...item,
          },
        };
      },
      deleteItem: async () => ({ success: true }),
      saveRecipe: async () => ({ success: true }),
      createMobileSession: async () => ({
        success: true,
        url: window.location.href,
        urls: [window.location.href],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
      onChanged: () => () => {},
    },
    customers: {
      searchByPhone: async () => [],
      searchByName: async () => [],
    },
    settings: {
      getDeliveryConfig: async () => ({ success: true, config: { rules: [] } }),
      saveDeliveryConfig: async () => ({ success: true }),
      getPrinters: async () => [],
      getPrinterConfig: async () => ({ success: true, config: {} }),
      savePrinterConfig: async () => ({ success: true }),
      resetOrdersData: async () => ({ success: true }),
      getOnlineOrdersConfig: async () => ({ success: true, config: {} }),
      saveOnlineOrdersConfig: async () => ({ success: true }),
      checkOnlineOrdersNow: async () => ({ success: true }),
      createMotoboyPairingCode: async () => ({
        success: true,
        pairing: {
          storeId: 'athos-tu8tz',
          storeName: 'Athos',
          code: '123456',
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          expiresInSeconds: 600,
          qrPayload: {
            type: 'athos-motoboy-pairing',
            apiBaseUrl: 'https://athos-orders-api.workers.dev',
            code: '123456',
          },
        },
      }),
    },
    adminPanel: {
      getConfig: async () => ({ success: true, config: {} }),
      saveConfig: async () => ({ success: true }),
    },
    license: {
      getConfig: async () => previewLicense,
      saveConfig: async () => ({ success: true }),
      checkStatus: async () => previewLicense,
      requestPaymentLink: async () => ({ success: false, error: 'Modo preview.' }),
      requestPaymentPix: async () => ({
        success: true,
        paymentUrl: 'https://www.asaas.com/i/exemplo',
        pix: {
          payload: '00020126580014BR.GOV.BCB.PIX0136athos-preview-pix520400005303986540510.005802BR5925ATHOS SISTEMAS LTDA6009SAO PAULO62070503***6304ABCD',
          encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAAOEAAADhCAIAAACg2eRRAAABrUlEQVR4nO3RMQ0AAAgDIN8/9K3hHFQgE/TZPTMLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8G9YAAQABH0wY1QAAAABJRU5ErkJggg==',
          expirationDate: new Date().toISOString().slice(0, 10),
          value: 10,
          invoiceUrl: 'https://www.asaas.com/i/exemplo',
        },
      }),
      onStatusChanged: () => {},
    },
    delivery: {
      calculateByCep: async () => ({
        success: true,
        distance_km: 3.2,
        fee: 6,
        address: 'Rua Exemplo - Centro - São Paulo/SP',
      }),
    },
    whatsapp: {
      start: async () => ({ success: true }),
      getStatus: async () => ({ status: 'DISCONNECTED' }),
      logout: async () => ({ success: true }),
      sendMessage: async () => ({ success: true }),
      onStatusChanged: () => {},
      onQrReady: () => {},
    },
    orders: {
      list: async () => [],
      byStatus: async () => [],
      save: async () => ({ success: true, id: Math.floor(Math.random() * 9000) + 1000 }),
      update: async () => ({ success: true }),
      updateStatus: async () => ({ success: true }),
      print: async () => ({ success: true }),
    },
    reports: {
      getSales: async () => [],
      getPayments: async () => [],
      getItemsSold: async () => [],
      getAverageTicket: async () => null,
      getPeriodComparison: async () => [],
      getPeakHours: async () => [],
      getRecurringCustomers: async () => [],
      getTicketOverview: async () => null,
      getSalesGoals: async () => null,
    },
    motoboy: {
      getReport: async () => [
        {
          date: new Date().toISOString().slice(0, 10),
          total_deliveries: 2,
          total_delivery_fees: 18,
        },
      ],
      getDayDetails: async () => [
        {
          source_type: 'order',
          order_id: 1001,
          address: 'Rua Exemplo, 123 - Centro',
          delivery_fee: 8,
          tip_amount: 0,
          customer_name: 'Cliente Preview',
        },
        {
          source_type: 'external_route',
          source: '99',
          address: 'Av. Teste, 45 - Bairro',
          delivery_fee: 10,
          tip_amount: 0,
        },
      ],
      saveManualEntry: async () => ({ success: true }),
      getLocation: async () => ({
        success: true,
        location: {
          storeId: 'athos-tu8tz',
          deviceName: 'Celular do motoboy',
          lat: -23.60473,
          lng: -46.49418,
          accuracy: 18,
          sentAt: new Date().toISOString(),
          receivedAt: new Date().toISOString(),
        },
      }),
      getConfig: async () => ({
        calculationMode: 'fixed_plus_fees',
        minimumFixedPay: 75,
        dailyFixedRate: 60,
        minimumDeliveriesThreshold: 5,
      }),
      saveConfig: async () => ({ success: true }),
    },
    system: {
      getClientProfile: async () => ({
        variantName: 'preview',
        motoboyFeesOnly: false,
        lockMotoboyCalculationMode: false,
      }),
    },
  };
}

// Relatório visual de erros catastróficos para depuração no cliente
window.onerror = (message, source, lineno, colno, error) => {
  const textMessage = String(message || '');
  const knownBenignErrors = [
    'ResizeObserver loop limit exceeded',
    'ResizeObserver loop completed with undelivered notifications.',
  ];

  if (knownBenignErrors.some((snippet) => textMessage.includes(snippet))) {
    console.warn('Erro visual ignorado:', textMessage);
    return true;
  }

  const alreadyTriedRecovery = sessionStorage.getItem('athos-runtime-recovery') === '1';
  if (!alreadyTriedRecovery) {
    sessionStorage.setItem('athos-runtime-recovery', '1');
    try {
      if (window.location.hash !== '#/') {
        window.location.hash = '#/';
      }
    } catch {
      // Ignora falhas de hash em ambientes restritos.
    }
    window.location.reload();
    return true;
  }

  const previous = document.getElementById('athos-runtime-error');
  if (previous) {
    previous.remove();
  }

  const overlay = document.createElement('div');
  overlay.id = 'athos-runtime-error';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;padding:20px;background:#c62828;color:white;font-family:sans-serif;overflow:auto;';
  overlay.innerHTML = `
    <h1>Erro Crítico no Aplicativo</h1>
    <p>Ocorreu um erro ao iniciar o sistema. Por favor, tire uma foto desta tela e envie ao suporte.</p>
    <pre style="background: rgba(0,0,0,0.2); padding: 10px; border-radius: 5px; overflow: auto; max-height: 50vh; white-space: pre-wrap;">
${message}
Arquivo: ${source}
Linha: ${lineno}:${colno}
Stack: ${error?.stack || 'N/A'}
    </pre>
    <button onclick="location.reload()" style="padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; margin-top: 10px;">Tentar Reiniciar</button>
  `;

  document.body.appendChild(overlay);
};

window.onunhandledrejection = (event) => {
  console.error('Promessa não tratada:', event.reason);
};

const root = ReactDOM.createRoot(document.getElementById('root'));

const startApp = async () => {
  const { default: App } = await import('./App');

  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
};

startApp();

window.setTimeout(() => {
  try {
    sessionStorage.removeItem('athos-runtime-recovery');
  } catch {
    // Ignora limpeza de sessão em ambiente restrito.
  }
}, 2500);
