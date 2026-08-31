const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('athosAPI', {
  window: {
    minimize: () => ipcRenderer.invoke('window-minimize'),
    close: () => ipcRenderer.invoke('window-close'),
    openExternal: (url) => ipcRenderer.invoke('window-open-external', url),
    openPaymentWindow: (url) => ipcRenderer.invoke('window-open-payment-window', url),
  },
  products: {
    list: () => ipcRenderer.invoke('get-all-products'),
    categories: () => ipcRenderer.invoke('get-product-categories'),
    saveCategory: (category) => ipcRenderer.invoke('save-product-category', category),
    deleteCategory: (value) => ipcRenderer.invoke('delete-product-category', value),
    createMobileSession: (options) => ipcRenderer.invoke('create-mobile-product-session', options),
    save: (product) => ipcRenderer.invoke('save-product', product),
    remove: (id) => ipcRenderer.invoke('delete-product', id),
    onChanged: (callback) => {
      const listener = (_, detail) => callback(detail);
      ipcRenderer.on('products-changed', listener);
      return () => ipcRenderer.removeListener('products-changed', listener);
    },
  },
  inventory: {
    overview: () => ipcRenderer.invoke('inventory-overview'),
    createMobileSession: () => ipcRenderer.invoke('create-mobile-product-session', { mode: 'stock' }),
    saveItem: (item) => ipcRenderer.invoke('inventory-save-item', item),
    deleteItem: (id) => ipcRenderer.invoke('inventory-delete-item', id),
    getRecipe: (productId) => ipcRenderer.invoke('inventory-get-product-recipe', productId),
    saveRecipe: (productId, items) => ipcRenderer.invoke('inventory-save-product-recipe', productId, items),
    onChanged: (callback) => {
      const listener = (_, detail) => callback(detail);
      ipcRenderer.on('inventory-changed', listener);
      return () => ipcRenderer.removeListener('inventory-changed', listener);
    },
  },
  customers: {
    searchByPhone: (query) => ipcRenderer.invoke('search-customers-by-phone', query),
    searchByName: (query) => ipcRenderer.invoke('search-customers-by-name', query),
  },
  settings: {
    getDeliveryConfig: () => ipcRenderer.invoke('get-delivery-config'),
    saveDeliveryConfig: (config) => ipcRenderer.invoke('save-delivery-config', config),
    getPrinters: () => ipcRenderer.invoke('get-printers'),
    getPrinterConfig: () => ipcRenderer.invoke('get-printer-config'),
    savePrinterConfig: (config) => ipcRenderer.invoke('save-printer-config', config),
    resetOrdersData: () => ipcRenderer.invoke('reset-orders-data'),
    getOnlineOrdersConfig: () => ipcRenderer.invoke('get-online-orders-config'),
    saveOnlineOrdersConfig: (config) => ipcRenderer.invoke('save-online-orders-config', config),
    checkOnlineOrdersNow: () => ipcRenderer.invoke('check-online-orders-now'),
    createMotoboyPairingCode: () => ipcRenderer.invoke('create-motoboy-pairing-code'),
  },
  adminPanel: {
    getConfig: () => ipcRenderer.invoke('get-admin-panel-config'),
    saveConfig: (config) => ipcRenderer.invoke('save-admin-panel-config', config),
  },
  license: {
    getConfig: () => ipcRenderer.invoke('get-license-config'),
    saveConfig: (config) => ipcRenderer.invoke('save-license-config', config),
    checkStatus: () => ipcRenderer.invoke('check-license-status'),
    requestPaymentLink: () => ipcRenderer.invoke('request-license-payment-link'),
    requestPaymentPix: () => ipcRenderer.invoke('request-license-payment-pix'),
    onStatusChanged: (callback) => {
      ipcRenderer.removeAllListeners('license-status-changed');
      ipcRenderer.on('license-status-changed', (_, status) => callback(status));
    },
  },
  updater: {
    performUpdate: () => ipcRenderer.invoke('perform-in-app-update'),
    onStateChanged: (callback) => {
      ipcRenderer.removeAllListeners('app-update-state');
      ipcRenderer.on('app-update-state', (_, state) => callback(state));
    },
  },
  delivery: {
    calculateByCep: (cep) => ipcRenderer.invoke('calculate-delivery-by-cep', cep),
  },
  whatsapp: {
    start: () => ipcRenderer.invoke('whatsapp-start'),
    getStatus: () => ipcRenderer.invoke('whatsapp-status'),
    logout: () => ipcRenderer.invoke('whatsapp-logout'),
    sendMessage: (phone, text) => ipcRenderer.invoke('whatsapp-send', phone, text),
    onStatusChanged: (callback) => {
      ipcRenderer.removeAllListeners('whatsapp-status-changed');
      ipcRenderer.on('whatsapp-status-changed', (_, status) => callback(status));
    },
    onQrReady: (callback) => {
      ipcRenderer.removeAllListeners('whatsapp-qr');
      ipcRenderer.on('whatsapp-qr', (_, qrCodeUrl) => callback(qrCodeUrl));
    }
  },
  orders: {
    list: () => ipcRenderer.invoke('get-all-orders'),
    byStatus: (status) => ipcRenderer.invoke('get-orders-by-status', status),
    save: (order) => ipcRenderer.invoke('save-order', order),
    update: (id, order) => ipcRenderer.invoke('update-order', id, order),
    updateStatus: (id, status) => ipcRenderer.invoke('update-order-status', id, status),
    print: (html) => ipcRenderer.invoke('print-order', html),
    openCashDrawer: () => ipcRenderer.invoke('open-cash-drawer'),
  },
  reports: {
    getSales: (startDate, endDate) => ipcRenderer.invoke('get-sales-report', startDate, endDate),
    getPayments: (startDate, endDate) => ipcRenderer.invoke('get-payment-report', startDate, endDate),
    getItemsSold: (startDate, endDate) => ipcRenderer.invoke('get-items-sold', startDate, endDate),
    getAverageTicket: (startDate, endDate) => ipcRenderer.invoke('get-average-ticket', startDate, endDate),
    getPeriodComparison: (referenceDate) => ipcRenderer.invoke('get-period-comparison-report', referenceDate),
    getPeakHours: (startDate, endDate) => ipcRenderer.invoke('get-peak-hours-report', startDate, endDate),
    getRecurringCustomers: (startDate, endDate) => ipcRenderer.invoke('get-recurring-customers-report', startDate, endDate),
    getTicketOverview: (referenceDate) => ipcRenderer.invoke('get-ticket-overview-report', referenceDate),
    getSalesGoals: (referenceDate) => ipcRenderer.invoke('get-sales-goals-report', referenceDate),
    saveSalesGoals: (goals) => ipcRenderer.invoke('save-sales-goals', goals),
  },
  motoboy: {
    getReport: (startDate, endDate) => ipcRenderer.invoke('get-motoboy-report', startDate, endDate),
    getDayDetails: (date) => ipcRenderer.invoke('get-motoboy-day-details', date),
    saveManualEntry: (entry) => ipcRenderer.invoke('save-motoboy-manual-entry', entry),
    getLocation: () => ipcRenderer.invoke('get-motoboy-location'),
    getConfig: () => ipcRenderer.invoke('get-motoboy-config'),
    saveConfig: (config) => ipcRenderer.invoke('save-motoboy-config', config),
  },
  system: {
    getClientProfile: () => ipcRenderer.invoke('get-client-profile'),
  },
});
