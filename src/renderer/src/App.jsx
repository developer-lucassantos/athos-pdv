import React, { useEffect, useState } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import QRCode from 'qrcode';
import PDV from './pages/PDV';
import Kanban from './pages/Kanban';
import Produtos from './pages/Produtos';
import Relatorios from './pages/Relatorios';
import Configuracoes from './pages/Configuracoes';
import Estoque from './pages/Estoque';
import MargemProdutos from './pages/MargemProdutos';

import {
  LayoutDashboard, 
  ClipboardList, 
  Package, 
  Boxes,
  TrendingUp,
  BarChart3, 
  Settings, 
  ShieldAlert,
  RefreshCw,
  KeyRound,
  Copy,
  ExternalLink,
  QrCode,
  CreditCard,
} from 'lucide-react';
import { notify, notifyError, notifyInfo, notifySuccess, onToast } from './lib/feedback';

const api = window.athosAPI;
const DEFAULT_LICENSE_VALIDATION_URL = 'https://athos-license-api.athos-pdv-api.workers.dev/license/check';

const navSections = [
  {
    title: 'Operacional',
    items: [
      { path: '/', label: 'PDV', icon: <LayoutDashboard size={18} /> },
      { path: '/kanban', label: 'Pedidos', icon: <ClipboardList size={18} /> },
    ]
  },
  {
    title: 'Gestão',
    items: [
      { path: '/produtos', label: 'Produtos', icon: <Package size={18} /> },
      { path: '/estoque', label: 'Estoque', icon: <Boxes size={18} /> },
      { path: '/margem-produtos', label: 'Margem de produtos', icon: <TrendingUp size={18} /> },
      { path: '/relatorios', label: 'Relatórios', icon: <BarChart3 size={18} /> },
    ]
  },
    {
      title: 'Sistema',
      items: [
        { path: '/configuracoes', label: 'Configurações', icon: <Settings size={18} /> },
      ]
    }
  ];

const LICENSE_BLOCKING_STATUSES = new Set(['blocked', 'expired', 'past_due', 'canceled', 'unpaid', 'validation_error', 'unconfigured']);

const LICENSE_STATUS_LABELS = {
  active: 'Ativa',
  disabled: 'Desativada',
  unconfigured: 'Sem configuração',
  validation_error: 'Falha de validação',
  blocked: 'Bloqueada',
  expired: 'Expirada',
  past_due: 'Em atraso',
  canceled: 'Cancelada',
  unpaid: 'Em aberto',
};

const DEVELOPER_UNLOCK_PIN = 'admin';
const UPDATE_DISMISS_STORAGE_KEY = 'athos-update-dismissed-version';

function ToastViewport() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    return onToast((toast) => {
      setToasts((current) => [...current, toast]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id));
      }, Math.max(1400, toast.duration || 4200));
    });
  }, []);

  useEffect(() => {
    if (!api?.updater?.onStateChanged) return undefined;

    api.updater.onStateChanged((state) => {
      const stage = String(state?.stage || '');
      if (stage === 'downloading') {
        return;
      }
      if (stage === 'downloaded') {
        notifySuccess('Atualização pronta. O app será reiniciado para instalar.');
        return;
      }
      if (stage === 'error') {
        notifyError(state?.error || 'Falha durante atualização automática.');
      }
    });

    return undefined;
  }, []);

  const removeToast = (id) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  };

  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-card toast-${toast.type || 'info'}`}>
          <div className="toast-content">
            {toast.title ? <strong>{toast.title}</strong> : null}
            <span>{toast.message}</span>
          </div>
          <div className="toast-actions">
            {toast.actionLabel && toast.onAction ? (
              <button
                type="button"
                className="toast-action-btn"
                onClick={() => {
                  try {
                    toast.onAction();
                  } finally {
                    removeToast(toast.id);
                  }
                }}
              >
                {toast.actionLabel}
              </button>
            ) : null}
            <button type="button" className="toast-close-btn" onClick={() => removeToast(toast.id)}>×</button>
          </div>
        </div>
      ))}
    </div>
  );
}

class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Erro de rota capturado:', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false });
    window.location.hash = '#/';
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ margin: '18px', padding: '16px' }}>
          <h3 style={{ marginBottom: '8px' }}>Falha ao abrir esta tela</h3>
          <p style={{ marginBottom: '12px', color: 'var(--muted)' }}>
            O sistema encontrou um erro inesperado nesta rota. Clique abaixo para voltar ao PDV.
          </p>
          <button type="button" className="btn btn-primary" onClick={this.handleRecover}>
            Voltar para o PDV
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

function LicenseGate({ licenseState, activationDraft, onActivationDraftChange, onActivate, onRefresh, mode, onForceActivation }) {
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isCheckingCardPayment, setIsCheckingCardPayment] = useState(false);
  const [pixData, setPixData] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState('');
  const [showDeveloperAccess, setShowDeveloperAccess] = useState(false);
  const [developerPin, setDeveloperPin] = useState('');
  const [developerPinError, setDeveloperPinError] = useState('');
  const isActivationMode = mode === 'activation';

  useEffect(() => {
    if (isActivationMode) {
      setShowDeveloperAccess(false);
      setDeveloperPin('');
      setDeveloperPinError('');
    }
  }, [isActivationMode]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const statusLabel = LICENSE_STATUS_LABELS[licenseState?.lastStatus] || 'Desconhecida';
  const lastChecked = licenseState?.lastCheckedAt
    ? new Date(licenseState.lastCheckedAt).toLocaleString('pt-BR')
    : 'Nunca';
  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const handleDeveloperUnlock = () => {
    if (developerPin.trim() !== DEVELOPER_UNLOCK_PIN) {
      setDeveloperPinError('Acesso de desenvolvedor inválido.');
      return;
    }

    setDeveloperPin('');
    setDeveloperPinError('');
    setShowDeveloperAccess(false);
    onForceActivation();
  };

  const handleOpenPayment = async () => {
    setIsCheckingPayment(true);
    setCopyFeedback('');
    try {
      const pixResult = await api.license.requestPaymentPix?.();
      if (pixResult?.success && pixResult?.pix?.payload) {
        let encodedImage = String(pixResult.pix.encodedImage || '').trim();
        if (!encodedImage) {
          try {
            const generatedQr = await QRCode.toDataURL(String(pixResult.pix.payload || ''), {
              margin: 1,
              width: 360,
            });
            encodedImage = generatedQr.replace(/^data:image\/png;base64,/, '');
          } catch {
            encodedImage = '';
          }
        }

        setPixData({
          ...pixResult.pix,
          encodedImage,
          paymentUrl: pixResult.paymentUrl || pixResult.pix.invoiceUrl || '',
        });
        return;
      }
      notifyError(
        pixResult?.error || 'Não foi possível gerar o PIX no momento. Tente novamente em alguns segundos.'
      );
    } catch (err) {
      notifyError('Erro inesperado: ' + err.message);
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const handleOpenCardPayment = async () => {
    setIsCheckingCardPayment(true);
    try {
      const result = await api.license.requestPaymentLink?.();
      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível preparar o pagamento por cartão.');
        return;
      }

      const config = result?.config || {};
      const paymentUrl = String(
        result?.paymentUrl
        || config.paymentUrl
        || config.asaasInvoiceUrl
        || config.invoiceUrl
        || ''
      ).trim();

      if (!paymentUrl) {
        notifyError('O backend não retornou link para pagamento com cartão.');
        return;
      }

      const opened = await api.window.openPaymentWindow?.(paymentUrl);
      if (!opened?.success) {
        notifyError(opened?.error || 'Não foi possível abrir a janela de pagamento.');
      }
    } catch (err) {
      notifyError('Erro inesperado ao abrir pagamento com cartão: ' + err.message);
    } finally {
      setIsCheckingCardPayment(false);
    }
  };

  const handleCopyPixCode = async () => {
    const payload = String(pixData?.payload || '').trim();
    if (!payload) return;

    try {
      await navigator.clipboard.writeText(payload);
      setCopyFeedback('Código PIX copiado.');
      notifySuccess('Código PIX copiado para a área de transferência.');
    } catch {
      setCopyFeedback('Não foi possível copiar automaticamente.');
      notifyError('Não foi possível copiar automaticamente o código PIX.');
    }
  };

  return (
    <div className="license-gate">
      <div className="license-gate-card">
        <div className="license-gate-hero">
          <div className="license-gate-icon">
            <ShieldAlert size={30} />
          </div>
          <div>
            <div className="license-gate-kicker">{isActivationMode ? 'Primeiro acesso' : 'Assinatura pendente'}</div>
            <h2>{isActivationMode ? 'Ative seu Athos' : 'Acesso temporariamente bloqueado'}</h2>
            <p>
              {isActivationMode
                ? 'Informe a chave recebida do gestor para liberar o uso do sistema nesta máquina.'
                : 'Para continuar usando o Athos, regularize a assinatura ou fale com o gestor do software.'}
            </p>
          </div>
        </div>

        {isActivationMode ? (
          <>
            <div className="license-gate-form">
              <div className="license-gate-grid">
                <label>
                  <span>Chave de acesso</span>
                  <input
                    type="text"
                    value={activationDraft.licenseKey}
                    onChange={(event) => onActivationDraftChange((current) => ({ ...current, licenseKey: event.target.value.toUpperCase() }))}
                    placeholder="ATHOS-0001"
                  />
                </label>
                <label>
                  <span>Nome do cliente</span>
                  <input
                    type="text"
                    value={activationDraft.customerName}
                    onChange={(event) => onActivationDraftChange((current) => ({ ...current, customerName: event.target.value }))}
                    placeholder="Nome da empresa"
                  />
                </label>
                <label>
                  <span>Email do cliente</span>
                  <input
                    type="email"
                    value={activationDraft.customerEmail}
                    onChange={(event) => onActivationDraftChange((current) => ({ ...current, customerEmail: event.target.value }))}
                    placeholder="financeiro@cliente.com"
                  />
                </label>
              </div>
            </div>

            <div className="license-gate-status-grid">
              <div className="license-gate-status-card">
                <span>Status</span>
                <strong>{statusLabel}</strong>
              </div>
              <div className="license-gate-status-card">
                <span>Última checagem</span>
                <strong>{lastChecked}</strong>
              </div>
              <div className="license-gate-status-card">
                <span>Motivo</span>
                <strong>{licenseState?.blockedReason || 'Nenhum motivo informado.'}</strong>
              </div>
            </div>

            <div className="license-gate-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  setIsSaving(true);
                  try {
                    await onActivate();
                  } finally {
                    setIsSaving(false);
                  }
                }}
                disabled={isSaving}
              >
                <KeyRound size={16} />
                {isSaving ? 'Ativando...' : 'Ativar agora'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => api.window.close()}>
                Fechar aplicativo
              </button>
            </div>

            <div className="license-gate-footnote">
              <div>Depois da primeira ativação, o sistema abre normalmente nesta máquina.</div>
              <div>Se você trocar de computador, o gestor pode liberar a chave novamente.</div>
            </div>
          </>
        ) : (
          <>
            <div className="license-gate-status-grid">
              <div className="license-gate-status-card">
                <span>Status</span>
                <strong>{statusLabel}</strong>
              </div>
              <div className="license-gate-status-card">
                <span>Última checagem</span>
                <strong>{lastChecked}</strong>
              </div>
              <div className="license-gate-status-card">
                <span>Motivo</span>
                <strong>{licenseState?.blockedReason || 'Nenhum motivo informado.'}</strong>
              </div>
            </div>

            <div className="license-gate-actions">
              <button type="button" className="btn btn-success" onClick={handleOpenPayment} disabled={isCheckingPayment}>
                {isCheckingPayment ? 'Gerando PIX...' : 'Pagar com PIX'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleOpenCardPayment} disabled={isCheckingCardPayment}>
                <CreditCard size={16} />
                {isCheckingCardPayment ? 'Preparando cartão...' : 'Pagar com cartão'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleRefresh} disabled={isRefreshing}>
                <RefreshCw size={16} />
                {isRefreshing ? 'Verificando...' : 'Tentar novamente'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowDeveloperAccess(true);
                  setDeveloperPin('');
                  setDeveloperPinError('');
                }}
              >
                <KeyRound size={16} />
                Trocar licença
              </button>
              <button type="button" className="btn btn-primary" onClick={() => api.window.close()}>
                Fechar aplicativo
              </button>
            </div>

            {pixData ? (
              <div className="license-pix-panel">
                <div className="license-pix-title">
                  <QrCode size={18} />
                  <span>PIX para liberar acesso</span>
                </div>
                <div className="license-pix-grid">
                  <div className="license-pix-qr-wrap">
                    {pixData.encodedImage ? (
                      <img
                        className="license-pix-qr"
                        src={`data:image/png;base64,${pixData.encodedImage}`}
                        alt="QR Code PIX da assinatura"
                      />
                    ) : (
                      <div className="field-helper" style={{ textAlign: 'center' }}>
                        Não foi possível renderizar o QR automaticamente, use o código copia e cola.
                      </div>
                    )}
                  </div>
                  <div className="license-pix-code-wrap">
                    <span>Copia e cola PIX</span>
                    <textarea readOnly value={pixData.payload || ''} rows={4} />
                    <div className="license-pix-meta">
                      <strong>Valor:</strong> {formatCurrency(pixData.value)}
                    </div>
                    <div className="license-pix-meta">
                      <strong>Vencimento:</strong> {pixData.expirationDate || 'Não informado'}
                    </div>
                    <div className="license-gate-actions">
                      <button type="button" className="btn btn-primary" onClick={handleCopyPixCode}>
                        <Copy size={16} />
                        Copiar código
                      </button>
                    </div>
                    {copyFeedback ? <div className="field-helper">{copyFeedback}</div> : null}
                  </div>
                </div>
              </div>
            ) : null}

            {showDeveloperAccess ? (
              <div className="license-gate-form">
                <div className="license-gate-field-inline">
                  <label>
                    <span>Digite seu acesso de desenvolvedor</span>
                    <input
                      type="password"
                      value={developerPin}
                      onChange={(event) => {
                        setDeveloperPin(event.target.value);
                        if (developerPinError) {
                          setDeveloperPinError('');
                        }
                      }}
                      placeholder="Digite seu acesso de desenvolvedor"
                      autoFocus
                    />
                  </label>
                  {developerPinError ? (
                    <div className="field-helper field-error" style={{ marginTop: 0 }}>
                      {developerPinError}
                    </div>
                  ) : null}
                </div>

                <div className="license-gate-actions">
                  <button type="button" className="btn btn-primary" onClick={handleDeveloperUnlock}>
                    Liberar acesso técnico
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowDeveloperAccess(false);
                      setDeveloperPin('');
                      setDeveloperPinError('');
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}

            <div className="license-gate-footnote">
              <div>Se você já realizou o pagamento, peça ao gestor do software para revalidar a licença.</div>
              <div>Somente o desenvolvedor pode trocar a licença deste equipamento.</div>
              <div>Se quiser, o acesso volta automaticamente assim que a assinatura ficar ativa.</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function UpdateNoticeModal({ licenseState, onInstall, onLater, isInstalling }) {
  const versionLabel = licenseState?.updateTargetVersion || licenseState?.updateMinimumVersion || 'nova versão';
  const isRequired = Boolean(licenseState?.updateRequired);
  const notes = String(licenseState?.updateNotes || '').trim();

  return (
    <div className="update-modal-overlay" role="presentation">
      <div className="update-modal-card">
        <div className="update-modal-kicker">{isRequired ? 'Atualização obrigatória' : 'Atualização disponível'}</div>
        <h3>Existe uma correção para seu Athos</h3>
        <p>
          Versão recomendada: <strong>{versionLabel}</strong>
          {licenseState?.appVersion ? ` • atual ${licenseState.appVersion}` : ''}
        </p>
        {notes ? <div className="update-modal-notes">{notes}</div> : null}

        <div className="update-modal-actions">
          <button type="button" className="btn btn-primary" onClick={onInstall} disabled={isInstalling}>
            <ExternalLink size={16} />
            {isInstalling ? 'Baixando correção...' : 'Instalar correção'}
          </button>
          {!isRequired ? (
            <button type="button" className="btn btn-secondary" onClick={onLater} disabled={isInstalling}>
              Lembrar depois
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AppLayout() {
  const location = useLocation();
  const [licenseState, setLicenseState] = useState(null);
  const [forceActivation, setForceActivation] = useState(false);
  const [activationForm, setActivationForm] = useState({
    licenseKey: '',
    validationUrl: '',
    customerName: '',
    customerEmail: '',
    gracePeriodDays: 3,
  });
  const [isLicenseLoading, setIsLicenseLoading] = useState(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [isOpeningUpdate, setIsOpeningUpdate] = useState(false);
  
  // Theme state logic - Light by default
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('athos-theme') || 'light';
  });

  useEffect(() => {
    localStorage.setItem('athos-theme', theme);
  }, [theme]);

  useEffect(() => {
    const nativeAlert = window.alert;
    window.alert = (message) => {
      const text = String(message || '').trim();
      const normalized = text.toLowerCase();
      if (normalized.includes('sucesso') || normalized.includes('salvo')) {
        notifySuccess(text || 'Operação concluída.');
        return;
      }
      if (normalized.includes('erro') || normalized.includes('falha') || normalized.includes('não foi possível') || normalized.includes('nao foi possivel')) {
        notifyError(text || 'Não foi possível concluir a operação.');
        return;
      }
      notifyInfo(text || 'Atenção.');
    };

    return () => {
      window.alert = nativeAlert;
    };
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadLicenseState = async () => {
      try {
        const result = await api.license.getConfig();

        if (!isActive) {
          return;
        }

        if (result?.success) {
          setLicenseState(result.config);
        } else {
          setLicenseState({
            enabled: false,
            lastStatus: 'unconfigured',
            blockedReason: result?.error || 'Nao foi possivel carregar o estado da assinatura.',
          });
        }
      } finally {
        if (isActive) {
          setIsLicenseLoading(false);
        }
      }
    };

    loadLicenseState();
    api.license.onStatusChanged((status) => {
      setLicenseState(status);
      setIsLicenseLoading(false);
    });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    const recoverInputFocus = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      if (target.closest('.titlebar')) {
        return;
      }

      const field = target.closest('input, textarea, select, [contenteditable="true"]');
      if (!(field instanceof HTMLElement)) {
        return;
      }

      window.requestAnimationFrame(() => {
        if (!document.contains(field)) {
          return;
        }

        try {
          field.focus({ preventScroll: true });
        } catch {
          field.focus();
        }
      });
    };

    document.addEventListener('pointerdown', recoverInputFocus, true);
    return () => {
      document.removeEventListener('pointerdown', recoverInputFocus, true);
    };
  }, []);

  useEffect(() => {
    if (!licenseState || forceActivation) {
      return;
    }

    setActivationForm((current) => ({
      licenseKey: current.licenseKey || licenseState.licenseKey || '',
      validationUrl: current.validationUrl || licenseState.validationUrl || DEFAULT_LICENSE_VALIDATION_URL,
      customerName: current.customerName || licenseState.customerName || '',
      customerEmail: current.customerEmail || licenseState.customerEmail || '',
      gracePeriodDays: current.gracePeriodDays ?? licenseState.gracePeriodDays ?? 3,
    }));
  }, [licenseState, forceActivation]);

  useEffect(() => {
    setShowUpdateModal(false);
  }, [licenseState]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const handleRefreshLicense = async () => {
    const result = await api.license.checkStatus();
    if (!result?.success) {
      notifyError(result?.error || 'Nao foi possivel verificar a assinatura.');
      return;
    }

    setLicenseState(result.config);
  };

  const licenseStatus = String(licenseState?.lastStatus || '').toLowerCase();
  const isLicenseActivationMode = forceActivation || Boolean(
    !licenseState?.enabled
      || !String(licenseState?.licenseKey || '').trim()
      || !String(licenseState?.validationUrl || '').trim()
      || licenseStatus === 'unconfigured'
      || licenseStatus === 'disabled'
  );
  const isLicenseBlocked = Boolean(
    licenseState?.enabled && LICENSE_BLOCKING_STATUSES.has(licenseStatus)
  );
  const shouldShowGate = !isLicenseLoading && (isLicenseActivationMode || isLicenseBlocked);
  const shouldShowUpdateModal = false;

  const handleActivateLicense = async () => {
    const validationUrl = String(activationForm.validationUrl || licenseState?.validationUrl || DEFAULT_LICENSE_VALIDATION_URL).trim();

    const result = await api.license.saveConfig({
      ...(licenseState || {}),
      enabled: true,
      licenseKey: activationForm.licenseKey,
      validationUrl,
      customerName: activationForm.customerName,
      customerEmail: activationForm.customerEmail,
      gracePeriodDays: activationForm.gracePeriodDays,
    });

    if (!result?.success) {
      notifyError(result?.error || 'Nao foi possivel ativar a licenca.');
      return;
    }

    const refreshResult = await api.license.checkStatus();

    if (!refreshResult?.success) {
      notifyError(refreshResult?.error || 'Licenca salva, mas nao foi possivel validar agora.');
      return;
    }

    setLicenseState(refreshResult.config);
    setForceActivation(false);
    notifySuccess('Licença ativada com sucesso.');
  };

  const handleInstallUpdate = async () => {
    setIsOpeningUpdate(true);
    try {
      const result = await Promise.race([
        api.updater.performUpdate(),
        new Promise((resolve) =>
          window.setTimeout(
            () =>
              resolve({
                success: false,
                error: 'A atualização está demorando para responder. Tente novamente em alguns segundos.',
              }),
            65000
          )
        ),
      ]);
      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível atualizar o app.');
        return;
      }
      if (result?.alreadyUpdated) {
        notifyInfo(result?.message || 'Este app já está atualizado.');
        setShowUpdateModal(false);
        return;
      }
      notifySuccess(result?.message || 'Atualização iniciada. O app será reiniciado.');
    } finally {
      setIsOpeningUpdate(false);
    }
  };

  const handleUpdateLater = () => {
    const targetVersion = String(licenseState?.updateTargetVersion || licenseState?.updateMinimumVersion || '').trim();
    if (targetVersion) {
      localStorage.setItem(UPDATE_DISMISS_STORAGE_KEY, targetVersion);
    }
    setShowUpdateModal(false);
  };

  return (
    <div className={`app-shell ${theme === 'light' ? 'light-theme' : ''}`}>
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="titlebar-glyph">{'</>'}</span>
          <span className="titlebar-name">Sistema de Pedidos <span className="logo-athos">Athos</span></span>
        </div>

        <div className="titlebar-actions">
          <button 
            type="button" 
            className="titlebar-button" 
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            style={{ fontSize: '16px' }}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <button type="button" className="titlebar-button" onClick={() => api.window.minimize()}>
            _
          </button>
          <button type="button" className="titlebar-button titlebar-button-close" onClick={() => api.window.close()}>
            ×
          </button>
        </div>
      </header>

      <div className="app-container">
        <div className={`app-shell-content ${shouldShowGate ? 'app-shell-content-dimmed' : ''}`}>
          <nav className="sidebar">
            <div className="logo logo-compact">
              <h1>
                <span className="logo-glyph">{'</>'}</span>{' '}
                <span className="logo-athos">Athos</span>
              </h1>
              <p>Sistema de Pedidos</p>
            </div>

            <div className="nav-menu">
              {navSections.map((section) => (
                <div key={section.title} className="nav-section">
                  <div className="nav-section-title">{section.title}</div>
                  <ul>
                    {section.items.map((item) => (
                      <li key={item.path}>
                        <Link
                          to={item.path}
                          className={`nav-link ${location.pathname === item.path ? 'active' : ''}`}
                        >
                          <span className="nav-icon">{item.icon}</span>
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>

          <main key={licenseState?.lastStatus || 'loading'} className="main-content">
            <div className="route-page-shell">
              <RouteErrorBoundary>
                <Routes>
                  <Route path="/" element={<PDV />} />
                  <Route path="/kanban" element={<Kanban />} />
                  <Route path="/produtos" element={<Produtos />} />
                  <Route path="/estoque" element={<Estoque />} />
                  <Route path="/margem-produtos" element={<MargemProdutos />} />
                  <Route path="/relatorios" element={<Relatorios />} />
                  <Route path="/configuracoes" element={<Configuracoes />} />
                </Routes>
              </RouteErrorBoundary>
            </div>
          </main>
        </div>

        {shouldShowGate ? (
          <div className="license-modal-overlay" role="presentation">
            <LicenseGate
              licenseState={licenseState}
              activationDraft={activationForm}
              onActivationDraftChange={setActivationForm}
              onActivate={handleActivateLicense}
              onRefresh={handleRefreshLicense}
              mode={isLicenseActivationMode ? 'activation' : 'blocked'}
              onForceActivation={() => {
                setActivationForm({
                  licenseKey: '',
                  validationUrl: '',
                  customerName: '',
                  customerEmail: '',
                  gracePeriodDays: licenseState?.gracePeriodDays ?? 3,
                });
                setForceActivation(true);
              }}
            />
          </div>
        ) : null}

        {shouldShowUpdateModal ? (
          <UpdateNoticeModal
            licenseState={licenseState}
            onInstall={handleInstallUpdate}
            onLater={handleUpdateLater}
            isInstalling={isOpeningUpdate}
          />
        ) : null}
      </div>
      <ToastViewport />
    </div>
  );
}

function App() {
  return (
    <HashRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <AppLayout />
    </HashRouter>
  );
}

export default App;
