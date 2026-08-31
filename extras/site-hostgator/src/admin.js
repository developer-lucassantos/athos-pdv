import './style.css';

const PROD_API_BASE = 'https://athos-license-api.athos-pdv-api.workers.dev';
const DEV_API_BASE = 'http://127.0.0.1:8787';
const API_BASE = ['127.0.0.1', 'localhost'].includes(window.location.hostname) ? DEV_API_BASE : PROD_API_BASE;

const STORAGE_KEYS = {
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

const adminCreateLicenseForm = document.querySelector('#admin-create-license');
const adminSearchInput = document.querySelector('#admin-search');
const adminRefreshButton = document.querySelector('#admin-refresh');
const adminLogoutButton = document.querySelector('#admin-logout');
const adminFeedback = document.querySelector('#admin-feedback');
const dashboardView = document.querySelector('#admin-dashboard');

const state = {
  adminToken: localStorage.getItem(STORAGE_KEYS.adminToken) || '',
  adminLicenses: [],
  adminSearch: '',
};

function setStoredToken(key, value) {
  if (value) {
    localStorage.setItem(key, value);
  } else {
    localStorage.removeItem(key);
  }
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

function parseMonthlyValue(value) {
  const normalized = String(value ?? '')
    .trim()
    .replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Number(parsed.toFixed(2));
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

function redirectToLogin() {
  window.location.replace('/portal?mode=login');
}

function countStatuses(list) {
  return list.reduce(
    (accumulator, item) => {
      accumulator.total += 1;
      if (item.status === 'active' || item.status === 'trialing') accumulator.active += 1;
      if (item.status === 'blocked') accumulator.blocked += 1;
      if (item.status === 'past_due') accumulator.pastDue += 1;
      return accumulator;
    },
    { total: 0, active: 0, blocked: 0, pastDue: 0 },
  );
}

function renderAdminMetrics(list) {
  const metrics = countStatuses(list);
  document.querySelector('#admin-total').textContent = String(metrics.total);
  document.querySelector('#admin-active').textContent = String(metrics.active);
  document.querySelector('#admin-blocked').textContent = String(metrics.blocked);
  document.querySelector('#admin-past-due').textContent = String(metrics.pastDue);
}

function renderAdminLicenses() {
  const container = document.querySelector('#admin-license-list');
  if (!container) return;

  const search = state.adminSearch.trim().toLowerCase();
  const list = state.adminLicenses.filter((license) => {
    if (!search) return true;
    return [license.customerName, license.customerEmail, license.customerPhone, license.licenseKey]
      .join(' ')
      .toLowerCase()
      .includes(search);
  });

  renderAdminMetrics(state.adminLicenses);

  if (!list.length) {
    container.innerHTML = '<div class="portal-card"><p>Nenhum cliente encontrado para esse filtro.</p></div>';
    return;
  }

  container.innerHTML = list
    .map(
      (license) => `
        <article class="license-item">
          <div class="license-item-top">
            <div>
              <h5>${license.customerName || 'Cliente sem nome'}</h5>
              <p>${license.customerEmail || 'Sem e-mail'} • ${license.licenseKey}</p>
            </div>
            <span class="license-status ${license.status}">${statusLabels[license.status] || license.status}</span>
          </div>
          <div class="license-meta">
            <span><strong>Plano:</strong> ${license.planName || 'Plano Mensal'}</span>
            <span><strong>Mensalidade:</strong> ${formatCurrency(license.monthlyValue || 0)}</span>
            <span><strong>Vence:</strong> ${license.dueDay ? `Dia ${license.dueDay}` : 'Não definido'}</span>
            <span><strong>Expira:</strong> ${formatDate(license.expiresAt)}</span>
          </div>
          <div class="license-monthly-editor">
            <label for="monthly-${license.licenseKey}">Alterar mensalidade (R$)</label>
            <div class="license-monthly-editor-row">
              <input
                id="monthly-${license.licenseKey}"
                type="number"
                min="0"
                step="0.01"
                value="${Number(license.monthlyValue || 0)}"
                data-monthly-input
                data-license-key="${license.licenseKey}"
              />
              <button
                type="button"
                class="btn btn-primary"
                data-license-action="update_monthly"
                data-license-key="${license.licenseKey}"
              >
                Salvar valor
              </button>
            </div>
          </div>
          <div class="license-actions">
            <button type="button" class="btn btn-secondary" data-license-action="active" data-license-key="${license.licenseKey}">Ativar</button>
            <button type="button" class="btn btn-secondary" data-license-action="blocked" data-license-key="${license.licenseKey}">Bloquear</button>
            <button type="button" class="btn btn-secondary" data-license-action="past_due" data-license-key="${license.licenseKey}">Em atraso</button>
            <button type="button" class="btn btn-secondary" data-license-action="delete" data-license-key="${license.licenseKey}">Excluir</button>
          </div>
        </article>
      `,
    )
    .join('');
}

async function validateSessionAndLoad() {
  if (!state.adminToken) {
    redirectToLogin();
    return;
  }

  try {
    const data = await apiRequest('/licenses', { method: 'GET' }, state.adminToken);
    state.adminLicenses = data.licenses || [];
    renderAdminLicenses();
    dashboardView?.classList.remove('hidden');
  } catch (error) {
    state.adminToken = '';
    setStoredToken(STORAGE_KEYS.adminToken, '');
    redirectToLogin();
  }
}

async function handleAdminCreateLicense(event) {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  const originalText = button.textContent;
  const formData = new FormData(event.target);
  const payload = Object.fromEntries(formData);

  setFeedback(adminFeedback, '');
  button.disabled = true;
  button.textContent = 'Salvando...';

  try {
    await apiRequest(
      '/admin/licenses',
      {
        method: 'POST',
        body: JSON.stringify({
          license: {
            ...payload,
            monthlyValue: Number(payload.monthlyValue || 0),
            dueDay: Number(payload.dueDay || 0),
            productCode: 'athos-pdv',
          },
        }),
      },
      state.adminToken,
    );

    event.target.reset();
    event.target.querySelector('input[name="planName"]').value = 'Plano Mensal';
    event.target.querySelector('input[name="monthlyValue"]').value = '99';
    setFeedback(adminFeedback, 'Cliente salvo com sucesso.', 'success');
    await validateSessionAndLoad();
  } catch (error) {
    setFeedback(adminFeedback, error.message || 'Não foi possível salvar o cliente.');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleLicenseAction(event) {
  const button = event.target.closest('[data-license-action]');
  if (!button) return;

  const { licenseAction, licenseKey } = button.dataset;
  const current = state.adminLicenses.find((license) => license.licenseKey === licenseKey);
  if (!current) return;

  setFeedback(adminFeedback, '');

  try {
    if (licenseAction === 'update_monthly') {
      const card = button.closest('.license-item');
      const input = card?.querySelector(`[data-monthly-input][data-license-key="${licenseKey}"]`);
      const monthlyValue = parseMonthlyValue(input?.value);

      if (monthlyValue === null) {
        setFeedback(adminFeedback, 'Informe uma mensalidade válida (maior ou igual a zero).');
        input?.focus();
        return;
      }

      await apiRequest(
        '/admin/licenses',
        {
          method: 'POST',
          body: JSON.stringify({
            license: {
              ...current,
              monthlyValue,
            },
          }),
        },
        state.adminToken,
      );
      setFeedback(adminFeedback, `Mensalidade de ${licenseKey} atualizada para ${formatCurrency(monthlyValue)}.`, 'success');
    } else if (licenseAction === 'delete') {
      await apiRequest(`/admin/licenses/${licenseKey}`, { method: 'DELETE' }, state.adminToken);
    } else {
      await apiRequest(
        '/admin/licenses',
        {
          method: 'POST',
          body: JSON.stringify({
            license: {
              ...current,
              status: licenseAction,
              reason:
                licenseAction === 'active'
                  ? 'Liberado manualmente pelo administrador.'
                  : licenseAction === 'past_due'
                    ? 'Pagamento em atraso.'
                    : 'Bloqueio manual pelo administrador.',
            },
          }),
        },
        state.adminToken,
      );
      setFeedback(adminFeedback, 'Ação executada com sucesso.', 'success');
    }

    await validateSessionAndLoad();
  } catch (error) {
    setFeedback(adminFeedback, error.message || 'Não foi possível atualizar o status.');
  }
}

async function logoutAdminPortal() {
  if (state.adminToken) {
    await apiRequest('/admin/logout', { method: 'POST' }, state.adminToken).catch(() => {});
  }
  state.adminToken = '';
  setStoredToken(STORAGE_KEYS.adminToken, '');
  redirectToLogin();
}

adminCreateLicenseForm?.addEventListener('submit', handleAdminCreateLicense);
adminRefreshButton?.addEventListener('click', () => validateSessionAndLoad());
adminLogoutButton?.addEventListener('click', logoutAdminPortal);
document.querySelector('#admin-license-list')?.addEventListener('click', handleLicenseAction);

adminSearchInput?.addEventListener('input', (event) => {
  state.adminSearch = event.target.value;
  renderAdminLicenses();
});

validateSessionAndLoad();
