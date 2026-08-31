export const demoLicenses = [];

export const defaultDashboardConfig = {
  serverUrl: import.meta.env.VITE_LICENSE_API_URL || 'https://athos-license-api.athos-pdv-api.workers.dev',
  productCode: 'athos-pdv',
  companyName: 'Athos',
  refreshMinutes: 5,
  asaasProvisionEnabled: true,
  asaasBillingType: 'PIX',
};

export function createDemoLicense() {
  const now = new Date().toISOString();
  return {
    licenseKey: `ATHOS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    productCode: 'athos-pdv',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerCpfCnpj: '',
    planName: 'Plano Mensal',
    monthlyValue: 99,
    dueDay: 10,
    notes: '',
    status: 'active',
    expiresAt: null,
    reason: 'Liberado manualmente.',
    createdAt: now,
    updatedAt: now,
    lastSyncedAt: now,
    lastEventType: 'manual',
  };
}
