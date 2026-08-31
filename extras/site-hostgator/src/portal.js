import './style.css';

const PROD_API_BASE = 'https://athos-license-api.athos-pdv-api.workers.dev';
const DEV_API_BASE = 'http://127.0.0.1:8787';
const API_BASE = ['127.0.0.1', 'localhost'].includes(window.location.hostname) ? DEV_API_BASE : PROD_API_BASE;
const DOWNLOAD_FILENAME = 'Athos-PDV-Instalador.exe';

const STORAGE_KEYS = {
  clientToken: 'athos-site-client-token',
  adminToken: 'athos-site-admin-token',
};

const statusLabels = {
  active: 'Ativa',
  trialing: 'Teste grátis',
  blocked: 'Bloqueada',
  past_due: 'Em atraso',
  canceled: 'Cancelada',
  unpaid: 'Pagamento pendente',
  expired: 'Expirada',
};

const authTabs = document.querySelectorAll('[data-auth-tab]');
const authPanes = document.querySelectorAll('[data-auth-pane]');
const registerForm = document.querySelector('#register-form');
const loginForm = document.querySelector('#login-form');
const registerFeedback = document.querySelector('#register-feedback');
const loginFeedback = document.querySelector('#login-feedback');
const clientArea = document.querySelector('#client-area');
const authArea = document.querySelector('#auth-area');
const clientRefreshButton = document.querySelector('#client-refresh');
const clientLogoutButton = document.querySelector('#client-logout');
const clientTabs = document.querySelectorAll('[data-client-tab]');
const clientTabPanels = {
  resumo: document.querySelector('#client-tab-resumo'),
  download: document.querySelector('#client-tab-download'),
};

const state = {
  clientToken: localStorage.getItem(STORAGE_KEYS.clientToken) || '',
};

function setStoredToken(key, value) {
  if (value) {
    localStorage.setItem(key, value);
  } else {
    localStorage.removeItem(key);
  }
}

function setFeedback(element, message = '', type = 'error') {
  if (!element) return;
  if (!message) {
    element.textContent = '';
    element.classList.add('hidden');
    element.classList.remove('is-error', 'is-success');
    return;
  }

  element.textContent = message;
  element.classList.remove('hidden');
  element.classList.toggle('is-error', type === 'error');
  element.classList.toggle('is-success', type === 'success');
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR');
}

function formatPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return value || '—';
}

function resolveDownloadHref(downloadUrl) {
  const value = String(downloadUrl || '').trim();
  if (!value) return '#';
  if (/^https?:\/\//i.test(value)) return value;
  return `${API_BASE}${value.startsWith('/') ? value : `/${value}`}`;
}

async function apiRequest(path, options = {}, token = '') {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Não foi possível concluir a operação.');
  }
  return data;
}

function switchAuthTab(tab) {
  authTabs.forEach((button) => button.classList.toggle('active', button.dataset.authTab === tab));
  authPanes.forEach((pane) => pane.classList.toggle('active', pane.dataset.authPane === tab));
}

function setClientTab(tabName) {
  clientTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.clientTab === tabName));
  Object.entries(clientTabPanels).forEach(([key, panel]) => {
    panel?.classList.toggle('hidden', key !== tabName);
  });
}

function isAdminCredential(email, password) {
  return String(email || '').trim().toLowerCase() === 'admin' && String(password || '').trim() === 'adminathos';
}

function showClientArea() {
  authArea?.classList.add('hidden');
  clientArea?.classList.remove('hidden');
  setClientTab('resumo');
}

function showAuthArea() {
  clientArea?.classList.add('hidden');
  authArea?.classList.remove('hidden');
}

function updateClientPortal(user, downloadUrl = '/portal/download/latest') {
  const license = user?.license || {};
  document.querySelector('#client-business-name').textContent = user?.businessName || 'Seu delivery';
  document.querySelector('#client-license-status').textContent = statusLabels[license.status] || 'Licença em processamento';
  document.querySelector('#client-name').textContent = user?.name || '—';
  document.querySelector('#client-email').textContent = user?.email || '—';
  document.querySelector('#client-phone').textContent = formatPhone(user?.phone);
  document.querySelector('#metric-status').textContent = statusLabels[license.status] || '—';
  document.querySelector('#metric-license').textContent = user?.licenseKey || '—';
  document.querySelector('#metric-expiry').textContent = formatDate(license.expiresAt || user?.trialEndsAt);
  document.querySelector('#metric-value').textContent = formatCurrency(license.monthlyValue || 0);
  document.querySelector('#client-license-reason').textContent =
    license.reason || 'Seu acesso está pronto para instalação. Se precisar, nossa equipe termina a ativação com você.';

  const downloadLink = document.querySelector('#client-download-link');
  const fileNameLabel = document.querySelector('#client-download-filename');
  if (downloadLink) {
    downloadLink.href = resolveDownloadHref(downloadUrl);
    downloadLink.setAttribute('download', DOWNLOAD_FILENAME);
  }
  if (fileNameLabel) {
    fileNameLabel.textContent = DOWNLOAD_FILENAME;
  }
}

async function loadClientPortal() {
  if (!state.clientToken) return false;

  try {
    const data = await apiRequest('/portal/me', { method: 'GET' }, state.clientToken);
    updateClientPortal(data.user, data.downloadUrl);
    showClientArea();
    return true;
  } catch (error) {
    state.clientToken = '';
    setStoredToken(STORAGE_KEYS.clientToken, '');
    return false;
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  const originalText = button.textContent;
  const formData = new FormData(event.target);
  const payload = Object.fromEntries(formData);

  setFeedback(registerFeedback, '');
  button.disabled = true;
  button.textContent = 'Criando sua conta...';

  try {
    const data = await apiRequest('/portal/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    state.clientToken = data.token;
    setStoredToken(STORAGE_KEYS.clientToken, data.token);
    updateClientPortal(data.user, data.downloadUrl);
    event.target.reset();
    setFeedback(registerFeedback, 'Conta criada com sucesso.', 'success');
    showClientArea();
  } catch (error) {
    setFeedback(registerFeedback, error.message || 'Não foi possível criar sua conta.');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleClientLogin(event) {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  const originalText = button.textContent;
  const formData = new FormData(event.target);
  const payload = Object.fromEntries(formData);

  setFeedback(loginFeedback, '');
  button.disabled = true;
  button.textContent = 'Entrando...';

  try {
    if (isAdminCredential(payload.email, payload.password)) {
      const adminData = await apiRequest('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password: payload.password }),
      });

      setStoredToken(STORAGE_KEYS.adminToken, adminData.token);
      window.location.href = '/admin';
      return;
    }

    const data = await apiRequest('/portal/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    state.clientToken = data.token;
    setStoredToken(STORAGE_KEYS.clientToken, data.token);
    updateClientPortal(data.user, data.downloadUrl);
    event.target.reset();
    showClientArea();
  } catch (error) {
    setFeedback(loginFeedback, error.message || 'Usuário ou senha inválidos.');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function logoutClientPortal() {
  if (state.clientToken) {
    await apiRequest('/portal/logout', { method: 'POST' }, state.clientToken).catch(() => {});
  }
  state.clientToken = '';
  setStoredToken(STORAGE_KEYS.clientToken, '');
  showAuthArea();
}

clientRefreshButton?.addEventListener('click', () => loadClientPortal());
clientLogoutButton?.addEventListener('click', logoutClientPortal);
registerForm?.addEventListener('submit', handleRegister);
loginForm?.addEventListener('submit', handleClientLogin);
clientTabs.forEach((tab) => tab.addEventListener('click', () => setClientTab(tab.dataset.clientTab)));

authTabs.forEach((button) => {
  button.addEventListener('click', () => switchAuthTab(button.dataset.authTab));
});

const params = new URLSearchParams(window.location.search);
const initialMode = params.get('mode');
if (initialMode === 'login') {
  switchAuthTab('client-login');
}

(async function bootstrapPortal() {
  const loaded = await loadClientPortal();
  if (!loaded) {
    showAuthArea();
  }
})();
