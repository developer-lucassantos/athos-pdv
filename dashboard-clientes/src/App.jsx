import { useEffect, useState } from 'react';
import { defaultDashboardConfig, demoLicenses } from './mock';
import BottomNav from './components/BottomNav';
import HomeTab from './tabs/HomeTab';
import ClientsTab from './tabs/ClientsTab';
import SettingsTab from './tabs/SettingsTab';
import './styles.css';

const DEFAULT_SERVER_URL = defaultDashboardConfig.serverUrl;
const STORAGE_KEYS = {
  config: 'athos-dashboard-clientes-config',
  licenses: 'athos-dashboard-clientes-licenses-v3',
};
const SESSION_KEY = 'athos-dashboard-clientes-session-v1';
const DEFAULT_UPDATE_POLICY = {
  targetVersion: '',
  minimumVersion: '',
  downloadUrl: '',
  feedUrl: '',
  forceUpdate: false,
  notes: '',
};

const statusLabels = {
  active: 'Ativo',
  blocked: 'Bloqueado',
  past_due: 'Em atraso',
  canceled: 'Cancelado',
  unpaid: 'Nao pago',
  trialing: 'Teste',
  expired: 'Expirado',
};

const statusTone = {
  active: 'positive',
  trialing: 'warning',
  blocked: 'danger',
  past_due: 'danger',
  canceled: 'danger',
  unpaid: 'danger',
  expired: 'danger',
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));
}

function sanitizeServerUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return DEFAULT_SERVER_URL;

  try {
    const url = new URL(raw);
    const hostname = String(url.hostname || '').toLowerCase();
    const isLocalHost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.endsWith('.local') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

    // Quando o dashboard está publicado na Netlify, uma URL local salva no navegador
    // faz o bloqueio parecer "queda do servidor". Nesses casos voltamos para a API oficial.
    if (isLocalHost) {
      return DEFAULT_SERVER_URL;
    }

    return url.toString().replace(/\/$/, '');
  } catch {
    return DEFAULT_SERVER_URL;
  }
}

function normalizeConfig(config) {
  return {
    ...defaultDashboardConfig,
    ...(config || {}),
    serverUrl: sanitizeServerUrl(config?.serverUrl || defaultDashboardConfig.serverUrl),
  };
}

function normalizeLicense(record, config) {
  const now = new Date().toISOString();
  const licenseKey = String(record.licenseKey || '').trim().toUpperCase() || `ATHOS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  return {
    licenseKey,
    productCode: String(record.productCode || config.productCode || 'athos-pdv').trim(),
    customerName: String(record.customerName || '').trim(),
    customerEmail: String(record.customerEmail || '').trim(),
    customerPhone: String(record.customerPhone || '').trim(),
    customerCpfCnpj: String(record.customerCpfCnpj || '').replace(/\D/g, ''),
    planName: String(record.planName || 'Plano Mensal').trim() || 'Plano Mensal',
    monthlyValue: Number(record.monthlyValue || 0) || 0,
    dueDay: Number(record.dueDay || 0) || 0,
    notes: String(record.notes || '').trim(),
    status: String(record.status || 'active').trim(),
    expiresAt: record.expiresAt || null,
    reason: String(record.reason || '').trim(),
    createdAt: record.createdAt || now,
    updatedAt: now,
    lastSyncedAt: now,
    lastEventType: 'manual',
    asaasBillingType: String(record.asaasBillingType || config.asaasBillingType || 'PIX').trim().toUpperCase(),
    asaasCustomerId: String(record.asaasCustomerId || '').trim(),
    asaasSubscriptionId: record.licenseKey !== record.originalKey ? '' : String(record.asaasSubscriptionId || '').trim(),
    asaasInvoiceUrl: record.licenseKey !== record.originalKey ? '' : String(record.asaasInvoiceUrl || '').trim(),
    paymentUrl: record.licenseKey !== record.originalKey ? '' : String(record.paymentUrl || '').trim(),
    billingStartedAt: record.billingStartedAt || null,
    lastPaymentAt: record.lastPaymentAt || null,
    updateTargetVersion: String(record.updateTargetVersion || '').trim(),
    updateMinimumVersion: String(record.updateMinimumVersion || '').trim(),
    updateDownloadUrl: String(record.updateDownloadUrl || '').trim(),
    updateFeedUrl: String(record.updateFeedUrl || '').trim(),
    updateForce: Boolean(record.updateForce),
    updateNotes: String(record.updateNotes || '').trim(),
  };
}

function normalizeUpdatePolicy(policy = {}) {
  return {
    targetVersion: String(policy.targetVersion || '').trim(),
    minimumVersion: String(policy.minimumVersion || '').trim(),
    downloadUrl: String(policy.downloadUrl || '').trim(),
    feedUrl: String(policy.feedUrl || '').trim(),
    forceUpdate: Boolean(policy.forceUpdate),
    notes: String(policy.notes || '').trim(),
  };
}

async function apiRequest(config, path, authToken, options = {}) {
  const serverUrl = sanitizeServerUrl(config?.serverUrl);
  let response;
  try {
    response = await fetch(`${serverUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new Error('Não foi possível conectar no servidor. Confira a URL do backend.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Falha na requisição (${response.status})`);
  }
  return data;
}

export default function App() {
  const [currentTab, setCurrentTab] = useState('home');
  const [config, setConfig] = useState(() => normalizeConfig(readJson(STORAGE_KEYS.config, {})));
  const [licenses, setLicenses] = useState(() => readJson(STORAGE_KEYS.licenses, demoLicenses));
  const [sessionToken, setSessionToken] = useState(() => sessionStorage.getItem(SESSION_KEY) || '');
  const [adminPassword, setAdminPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatePolicy, setUpdatePolicy] = useState(DEFAULT_UPDATE_POLICY);

  useEffect(() => saveJson(STORAGE_KEYS.config, normalizeConfig(config)), [config]);
  useEffect(() => saveJson(STORAGE_KEYS.licenses, licenses), [licenses]);

  useEffect(() => {
    const normalized = normalizeConfig(config);
    if (JSON.stringify(normalized) !== JSON.stringify(config)) {
      setConfig(normalized);
    }
  }, [config]);

  useEffect(() => {
    if (sessionToken) {
      sessionStorage.setItem(SESSION_KEY, sessionToken);
      return;
    }
    sessionStorage.removeItem(SESSION_KEY);
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken) {
      return undefined;
    }

    loadRemoteLicenses(sessionToken, { silentUnauthorized: true });
    loadUpdatePolicy(sessionToken, { silentUnauthorized: true });

    const refreshMinutesRaw = Number(config.refreshMinutes);
    const refreshMinutes = Number.isFinite(refreshMinutesRaw) && refreshMinutesRaw > 0 ? refreshMinutesRaw : 5;
    const intervalMs = Math.max(30_000, refreshMinutes * 60_000);

    const timer = window.setInterval(() => {
      loadRemoteLicenses(sessionToken, { silentUnauthorized: true });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [sessionToken, config.serverUrl, config.refreshMinutes]);

  async function ensureAdminSession() {
    if (sessionToken) return sessionToken;
    throw new Error('Faça login na aba Ajustes.');
  }

  async function loginAdmin() {
    setLoading(true);
    try {
      const data = await apiRequest(config, '/admin/login', '', {
        method: 'POST',
        body: JSON.stringify({ password: adminPassword }),
      });
      setSessionToken(data.token);
      await loadRemoteLicenses(data.token);
      await loadUpdatePolicy(data.token);
    } catch (err) {
      alert(err?.message || 'Erro ao logar');
    } finally {
      setLoading(false);
    }
  }

  function logoutAdmin() {
    if (sessionToken) {
      apiRequest(config, '/admin/logout', sessionToken, { method: 'POST' }).catch(() => {});
    }
    setSessionToken('');
    setAdminPassword('');
  }

  async function loadRemoteLicenses(tokenOverride, options = {}) {
    const token = tokenOverride || sessionToken;
    if (!token) {
      return;
    }

    setLoading(true);
    try {
      const productCode = encodeURIComponent(String(config.productCode || 'athos-pdv').trim().toLowerCase());
      const data = await apiRequest(config, `/licenses?sync=1&productCode=${productCode}`, token);
      if (Array.isArray(data.licenses)) {
        setLicenses(data.licenses);
      }
      if (data?.updatePolicy) {
        setUpdatePolicy(normalizeUpdatePolicy(data.updatePolicy));
      }
    } catch (err) {
      console.error(err);
      const message = String(err?.message || '');
      if (message.includes('Sessão') || message.includes('Não autorizado') || message.includes('401')) {
        setSessionToken('');
        if (!options.silentUnauthorized) {
          alert('Sua sessão administrativa expirou. Faça login novamente.');
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadUpdatePolicy(tokenOverride, options = {}) {
    const token = tokenOverride || sessionToken;
    if (!token) return;

    try {
      const data = await apiRequest(config, '/admin/update-policy', token, { method: 'GET' });
      if (data?.policy) {
        setUpdatePolicy(normalizeUpdatePolicy(data.policy));
      }
    } catch (err) {
      console.error(err);
      const message = String(err?.message || '');
      if (message.includes('Sessão') || message.includes('Não autorizado') || message.includes('401')) {
        setSessionToken('');
        if (!options.silentUnauthorized) {
          alert('Sua sessão administrativa expirou. Faça login novamente.');
        }
      }
    }
  }

  async function persistUpdatePolicy(nextPolicy) {
    const token = await ensureAdminSession();
    const payload = normalizeUpdatePolicy(nextPolicy);
    const data = await apiRequest(config, '/admin/update-policy', token, {
      method: 'POST',
      body: JSON.stringify({ policy: payload }),
    });
    const savedPolicy = normalizeUpdatePolicy(data?.policy || payload);
    setUpdatePolicy(savedPolicy);
    return savedPolicy;
  }

  async function persistLicense(nextLicense) {
    setSaving(true);
    try {
      const token = await ensureAdminSession();
      const payload = normalizeLicense(nextLicense, config);
      payload.productCode = String(payload.productCode || config.productCode || 'athos-pdv').trim().toLowerCase();
      const data = await apiRequest(config, '/admin/licenses', token, {
        method: 'POST',
        body: JSON.stringify({ license: payload }),
      });

      const updated = data.license || payload;
      setLicenses((current) => {
        const exists = current.some((item) => item.licenseKey === updated.licenseKey);
        return exists
          ? current.map((item) => (item.licenseKey === updated.licenseKey ? updated : item))
          : [updated, ...current];
      });
      return updated;
    } catch (error) {
      alert(error.message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function deleteLicense(licenseKey) {
    setSaving(true);
    try {
      const token = await ensureAdminSession();
      await apiRequest(config, `/admin/licenses/${licenseKey}`, token, {
        method: 'DELETE',
      });
      setLicenses((current) => current.filter((item) => item.licenseKey !== licenseKey));
      return true;
    } catch (error) {
      alert(`Falha ao excluir cliente: ${error.message}`);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function quickUpdate(license, status) {
    return persistLicense({
      ...license,
      status,
      reason: status === 'active'
        ? 'Liberado manualmente.'
        : 'Licença bloqueada manualmente. Realize o pagamento para continuar.',
    });
  }

  return (
    <div className="mobile-app-shell">
      <div className="mobile-app-content">
        {currentTab === 'home' && <HomeTab licenses={licenses} formatCurrency={formatCurrency} onNavigate={setCurrentTab} />}

        {currentTab === 'clients' && (
          <ClientsTab
            licenses={licenses}
            statusLabels={statusLabels}
            statusTone={statusTone}
            formatCurrency={formatCurrency}
            onQuickUpdate={quickUpdate}
            onSave={persistLicense}
            onDelete={deleteLicense}
            isSaving={saving}
            defaultBillingType={config.asaasBillingType || 'PIX'}
            asaasProvisionEnabled={Boolean(config.asaasProvisionEnabled)}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsTab
            config={config}
            setConfig={setConfig}
            saveConfig={() => {
              const normalized = normalizeConfig(config);
              setConfig(normalized);
              saveJson(STORAGE_KEYS.config, normalized);
            }}
            resetServerUrl={() => setConfig((current) => ({ ...current, serverUrl: DEFAULT_SERVER_URL }))}
            adminPassword={adminPassword}
            setAdminPassword={setAdminPassword}
            loginAdmin={loginAdmin}
            logoutAdmin={logoutAdmin}
            sessionToken={sessionToken}
            loading={loading}
            updatePolicy={updatePolicy}
            setUpdatePolicy={setUpdatePolicy}
            saveUpdatePolicy={persistUpdatePolicy}
          />
        )}
      </div>

      <BottomNav currentTab={currentTab} onChangeTab={setCurrentTab} />
    </div>
  );
}
