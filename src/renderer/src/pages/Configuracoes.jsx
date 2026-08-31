import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

import { 
  Home, 
  MapPin, 
  Truck,
  Printer,
  Globe,
  QrCode,
  Smartphone
} from 'lucide-react';
import { notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function parseDecimal(value) {
  const normalized = String(value || '').replace(',', '.').trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function createRuleRow(rule = {}) {
  return {
    maxDistanceKm: rule.maxDistanceKm === undefined || rule.maxDistanceKm === null ? '' : String(rule.maxDistanceKm),
    fee: rule.fee === undefined || rule.fee === null ? '' : String(rule.fee),
  };
}

function Configuracoes() {
  const [storeAddressQuery, setStoreAddressQuery] = useState('');
  const [localZoneCepPrefixesText, setLocalZoneCepPrefixesText] = useState('');
  const [localZoneFee, setLocalZoneFee] = useState('');
  const [pricingRules, setPricingRules] = useState([createRuleRow()]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [printers, setPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [paperWidthMm, setPaperWidthMm] = useState('80');
  const [onlineOrdersConfig, setOnlineOrdersConfig] = useState({
    enabled: false,
    apiBaseUrl: '',
    storeId: '',
    storeToken: '',
    autoPrint: true,
    pollIntervalSeconds: 10,
  });
  const [isSyncingOnlineOrdersNow, setIsSyncingOnlineOrdersNow] = useState(false);
  const [isCreatingMotoboyPairing, setIsCreatingMotoboyPairing] = useState(false);
  const [motoboyPairing, setMotoboyPairing] = useState(null);

  const loadDeliveryConfig = async () => {
    setIsLoading(true);

    try {
      const result = await api.settings.getDeliveryConfig();

      if (result?.success === false) {
        notifyError(result.error || 'Não foi possível carregar as configurações de entrega.');
        return;
      }

      setStoreAddressQuery(result?.storeAddressQuery || '');
      setLocalZoneCepPrefixesText(Array.isArray(result?.localZoneCepPrefixes) ? result.localZoneCepPrefixes.join(', ') : '');
      setLocalZoneFee(result?.localZoneFee === undefined || result?.localZoneFee === null ? '' : String(result.localZoneFee));
      setPricingRules(
        Array.isArray(result?.pricingRules) && result.pricingRules.length
          ? result.pricingRules.map((rule) => createRuleRow(rule))
          : [createRuleRow()]
      );
    } finally {
      setIsLoading(false);
    }
  };

  const loadPrinterConfig = async () => {
    try {
      const availablePrinters = await api.settings.getPrinters();
      setPrinters(availablePrinters || []);
      const config = await api.settings.getPrinterConfig();
      setSelectedPrinter(config?.printerName || '');
      setPaperWidthMm(String(config?.paperWidthMm || 80));
    } catch (error) {
      console.error('Falha ao carregar impressoras', error);
    }
  };

  const loadOnlineOrdersConfig = async () => {
    try {
      const result = await api.settings.getOnlineOrdersConfig();
      if (!result?.success) {
        return;
      }

      setOnlineOrdersConfig({
        enabled: Boolean(result.config?.enabled),
        apiBaseUrl: result.config?.apiBaseUrl || '',
        storeId: result.config?.storeId || '',
        storeToken: result.config?.storeToken || '',
        autoPrint: result.config?.autoPrint !== false,
        pollIntervalSeconds: Number(result.config?.pollIntervalSeconds) || 10,
      });
    } catch (error) {
      console.error('Falha ao carregar configuracao de pedidos online', error);
    }
  };

  useEffect(() => {
    loadDeliveryConfig();
    loadPrinterConfig();
    loadOnlineOrdersConfig();
  }, []);

  const updateRule = (index, field, value) => {
    setPricingRules((currentRules) =>
      currentRules.map((rule, currentIndex) =>
        currentIndex === index
          ? {
              ...rule,
              [field]: value,
            }
          : rule
      )
    );
  };

  const addRule = () => {
    setPricingRules((currentRules) => [...currentRules, createRuleRow()]);
  };

  const removeRule = (index) => {
    setPricingRules((currentRules) => {
      if (currentRules.length === 1) {
        return [createRuleRow()];
      }

      return currentRules.filter((_, currentIndex) => currentIndex !== index);
    });
  };

  const handleSave = async () => {
    const normalizedAddress = storeAddressQuery.trim();
    const normalizedOnlineApiBaseUrl = String(onlineOrdersConfig.apiBaseUrl || '').trim();
    const normalizedOnlineStoreId = String(onlineOrdersConfig.storeId || '').trim();
    const normalizedOnlineStoreToken = String(onlineOrdersConfig.storeToken || '').trim();

    if (!normalizedAddress) {
      notifyError('Informe o endereço base da loja.');
      return;
    }

    const normalizedLocalZoneFee = parseDecimal(localZoneFee);
    const normalizedLocalZoneCepPrefixes = Array.from(
      new Set(
        localZoneCepPrefixesText
          .split(',')
          .map((prefix) => prefix.replace(/\D/g, '').trim())
          .filter((prefix) => prefix.length >= 5)
      )
    );

    if (normalizedLocalZoneFee === null || normalizedLocalZoneFee <= 0) {
      notifyError('Informe uma taxa válida para a zona local.');
      return;
    }

    const normalizedRules = pricingRules
      .map((rule) => ({
        maxDistanceKm: parseDecimal(rule.maxDistanceKm),
        fee: parseDecimal(rule.fee),
      }))
      .filter((rule) => rule.maxDistanceKm !== null || rule.fee !== null);

    if (!normalizedRules.length) {
      notifyError('Cadastre pelo menos uma faixa de frete.');
      return;
    }

    if (normalizedRules.some((rule) => rule.maxDistanceKm === null || rule.maxDistanceKm <= 0 || rule.fee === null || rule.fee <= 0)) {
      notifyError('Preencha as faixas com distância e valor maiores que zero.');
      return;
    }

    const sortedRules = [...normalizedRules].sort((a, b) => a.maxDistanceKm - b.maxDistanceKm);

    for (let index = 1; index < sortedRules.length; index += 1) {
      if (sortedRules[index].maxDistanceKm <= sortedRules[index - 1].maxDistanceKm) {
        notifyError('As distâncias precisam estar em ordem crescente e sem repetir.');
        return;
      }
    }

    if (onlineOrdersConfig.enabled) {
      if (!normalizedOnlineApiBaseUrl) {
        notifyError('Informe a URL base da API de pedidos online.');
        return;
      }

      if (!normalizedOnlineStoreId) {
        notifyError('Informe o ID da loja para os pedidos online.');
        return;
      }

      if (!normalizedOnlineStoreToken) {
        notifyError('Informe o token da loja para os pedidos online.');
        return;
      }
    }

    setIsSaving(true);

    try {
      // Salvar Entrega
      const deliveryResult = await api.settings.saveDeliveryConfig({
        storeAddressQuery: normalizedAddress,
        localZoneCepPrefixes: normalizedLocalZoneCepPrefixes,
        localZoneFee: normalizedLocalZoneFee,
        pricingRules: sortedRules,
      });

      // Salvar Impressora
      await api.settings.savePrinterConfig({
        printerName: selectedPrinter,
        paperWidthMm: Number(paperWidthMm) === 58 ? 58 : 80,
      });

      // Salvar Pedidos Online
      const onlineResult = await api.settings.saveOnlineOrdersConfig({
        enabled: Boolean(onlineOrdersConfig.enabled),
        apiBaseUrl: normalizedOnlineApiBaseUrl,
        storeId: normalizedOnlineStoreId,
        storeToken: normalizedOnlineStoreToken,
        autoPrint: Boolean(onlineOrdersConfig.autoPrint),
        pollIntervalSeconds: Number(onlineOrdersConfig.pollIntervalSeconds) || 10,
      });

      if (!onlineResult?.success) {
        notifyError(onlineResult?.error || 'Não foi possível salvar configurações de pedidos online.');
        return;
      }

      if (!deliveryResult?.success) {
        notifyError(deliveryResult?.error || 'Não foi possível salvar as configurações.');
        return;
      }

      setStoreAddressQuery(deliveryResult.config.storeAddressQuery);
      setLocalZoneCepPrefixesText((deliveryResult.config.localZoneCepPrefixes || []).join(', '));
      setLocalZoneFee(String(deliveryResult.config.localZoneFee ?? ''));
      setPricingRules(deliveryResult.config.pricingRules.map((rule) => createRuleRow(rule)));
      notifySuccess('Configurações salvas com sucesso.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncOnlineOrdersNow = async () => {
    setIsSyncingOnlineOrdersNow(true);
    try {
      const result = await api.settings.checkOnlineOrdersNow();
      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível sincronizar pedidos online agora.');
        return;
      }
      notifySuccess('Sincronização executada com sucesso.');
    } finally {
      setIsSyncingOnlineOrdersNow(false);
    }
  };

  const handleCreateMotoboyPairing = async () => {
    setIsCreatingMotoboyPairing(true);

    try {
      const result = await api.settings.createMotoboyPairingCode();
      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível gerar o pareamento do motoboy.');
        return;
      }

      const payload = result.pairing?.qrPayload || {
        type: 'athos-motoboy-pairing',
        apiBaseUrl: onlineOrdersConfig.apiBaseUrl,
        code: result.pairing?.code,
      };
      const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(payload), {
        width: 260,
        margin: 1,
        color: {
          dark: '#111827',
          light: '#ffffff',
        },
      });

      setMotoboyPairing({
        ...result.pairing,
        qrCodeDataUrl,
      });
      notifySuccess('Código de pareamento gerado.');
    } catch (error) {
      notifyError(error?.message || 'Não foi possível gerar o pareamento do motoboy.');
    } finally {
      setIsCreatingMotoboyPairing(false);
    }
  };

  const sortedPreviewRules = [...pricingRules]
    .map((rule) => ({
      maxDistanceKm: parseDecimal(rule.maxDistanceKm),
      fee: parseDecimal(rule.fee),
    }))
    .filter((rule) => rule.maxDistanceKm !== null && rule.fee !== null)
    .sort((a, b) => a.maxDistanceKm - b.maxDistanceKm);

  return (
    <div className="page page-lowres-aware configuracoes-page">
      <div className="page-header">
        <div>
          <h2>Configuracoes</h2>
          <p className="page-subtitle">Defina o endereco base da loja e as faixas de frete por distancia.</p>
        </div>

        <button className="btn btn-primary" onClick={handleSave} disabled={isLoading || isSaving}>
          {isSaving ? 'Salvando...' : 'Salvar configuracoes'}
        </button>
      </div>

      <div className="grid grid-2 section-fill configuracoes-layout" style={{ gridTemplateColumns: 'minmax(0, 1.15fr) minmax(320px, 0.85fr)' }}>
        <div className="card section-fill" style={{ display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto' }}>
          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Home size={18} /> Base do cálculo
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
              Esse endereco sera usado como origem para geolocalizar o CEP e medir a distancia em linha reta.
            </p>
          </div>

          <div>
            <label>Endereco da loja</label>
            <textarea
              rows={4}
              value={storeAddressQuery}
              onChange={(event) => setStoreAddressQuery(event.target.value)}
              placeholder="Rua, numero, bairro, cidade, estado, CEP, Brasil"
              disabled={isLoading}
            />
          </div>

          <div className="grid grid-2">
            <div>
              <label>Prefixos de CEP da zona local</label>
              <input
                type="text"
                value={localZoneCepPrefixesText}
                onChange={(event) => setLocalZoneCepPrefixesText(event.target.value)}
                placeholder="Ex: 08391, 08390"
                disabled={isLoading}
              />
              <div className="field-helper">CEP que comecar com esses prefixos entra na taxa fixa local.</div>
            </div>

            <div>
              <label>Taxa fixa da zona local</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={localZoneFee}
                onChange={(event) => setLocalZoneFee(event.target.value)}
                placeholder="Ex: 3"
                disabled={isLoading}
              />
            </div>
          </div>

          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Printer size={18} /> Impressora Térmica
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
              Selecione a impressora onde os pedidos serao impressos automaticamente.
            </p>
          </div>

          <div>
            <label>Selecione a impressora</label>
            <select
              value={selectedPrinter}
              onChange={(event) => setSelectedPrinter(event.target.value)}
              disabled={isLoading}
            >
              <option value="">Impressora Padrão do Sistema</option>
              {printers.map((printer) => (
                <option key={printer.name} value={printer.name}>
                  {printer.name} {printer.isDefault ? '(Padrão)' : ''}
                </option>
              ))}
            </select>
            <div className="field-helper">Escolha a impressora fisica (ex: POS-58 ou TM-T20) para evitar o dialogo "Salvar Como".</div>
          </div>

          <div>
            <label>Largura do papel térmico</label>
            <select
              value={paperWidthMm}
              onChange={(event) => setPaperWidthMm(event.target.value)}
              disabled={isLoading}
            >
              <option value="80">80mm (Epson TM-T20)</option>
              <option value="58">58mm (POS-58)</option>
            </select>
            <div className="field-helper">Ajusta a comanda para ocupar corretamente toda a largura do papel.</div>
          </div>

          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Globe size={18} /> Pedidos Online
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
              Conecta o site de pedidos ao PDV. A API aqui deve ser separada da API de licenciamento.
            </p>
          </div>

          <label className="license-toggle-row">
            <input
              type="checkbox"
              checked={Boolean(onlineOrdersConfig.enabled)}
              onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, enabled: event.target.checked }))}
            />
            <span>Ativar recebimento de pedidos online</span>
          </label>

          <div className="grid grid-2">
            <div>
              <label>URL base da API de pedidos</label>
              <input
                type="text"
                value={onlineOrdersConfig.apiBaseUrl}
                onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, apiBaseUrl: event.target.value }))}
                placeholder="https://sua-api-pedidos.workers.dev"
              />
            </div>
            <div>
              <label>ID da loja (storeId)</label>
              <input
                type="text"
                value={onlineOrdersConfig.storeId}
                onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, storeId: event.target.value }))}
                placeholder="athos-pizzaria-centro"
              />
            </div>
          </div>

          <div className="grid grid-2">
            <div>
              <label>Token da loja</label>
              <input
                type="password"
                value={onlineOrdersConfig.storeToken}
                onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, storeToken: event.target.value }))}
                placeholder="token-secreto-da-loja"
              />
            </div>
            <div>
              <label>Intervalo de sincronizacao (segundos)</label>
              <input
                type="number"
                min="5"
                value={onlineOrdersConfig.pollIntervalSeconds}
                onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, pollIntervalSeconds: Number(event.target.value) || 10 }))}
                placeholder="10"
              />
            </div>
          </div>

          <label className="license-toggle-row">
            <input
              type="checkbox"
              checked={Boolean(onlineOrdersConfig.autoPrint)}
              onChange={(event) => setOnlineOrdersConfig((current) => ({ ...current, autoPrint: event.target.checked }))}
            />
            <span>Imprimir automaticamente pedidos online</span>
          </label>

          <div className="flex" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={handleSyncOnlineOrdersNow} disabled={isSyncingOnlineOrdersNow}>
              {isSyncingOnlineOrdersNow ? 'Sincronizando...' : 'Sincronizar agora'}
            </button>
          </div>

          <div className="motoboy-pairing-panel">
            <div className="motoboy-pairing-copy">
              <h3>
                <Smartphone size={18} /> Parear app do motoboy
              </h3>
              <p>
                Gere um código temporário para vincular o celular do motoboy a esta loja. O token da loja fica protegido no PDV.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateMotoboyPairing}
                disabled={isCreatingMotoboyPairing}
              >
                <QrCode size={18} />
                {isCreatingMotoboyPairing ? 'Gerando...' : 'Gerar código de pareamento'}
              </button>
            </div>

            {motoboyPairing ? (
              <div className="motoboy-pairing-result">
                <div className="motoboy-pairing-code">{motoboyPairing.code}</div>
                <div className="motoboy-pairing-qr">
                  <img src={motoboyPairing.qrCodeDataUrl} alt="QR Code de pareamento do motoboy" />
                </div>
                <div className="motoboy-pairing-meta">
                  Loja: {motoboyPairing.storeName || 'Athos'} · válido até{' '}
                  {motoboyPairing.expiresAt
                    ? new Date(motoboyPairing.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                    : 'expirar'}
                </div>
              </div>
            ) : (
              <div className="motoboy-pairing-empty">
                <QrCode size={34} />
                <span>Nenhum código gerado ainda.</span>
              </div>
            )}
          </div>

          <div>
            <div className="flex-between mb-20">
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Truck size={18} /> Faixas de frete
                </h3>
                <p style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
                  O sistema cobra a primeira faixa que cobrir a distancia calculada. Acima da ultima faixa, a entrega fica indisponivel.
                </p>
              </div>

              <button type="button" className="btn btn-secondary" onClick={addRule} disabled={isLoading}>
                Nova faixa
              </button>
            </div>

            <div style={{ display: 'grid', gap: '12px' }}>
              {pricingRules.map((rule, index) => (
                <div
                  key={`delivery-rule-${index}`}
                  className="card"
                  style={{
                    padding: '14px',
                    display: 'grid',
                    gap: '12px',
                    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto',
                    alignItems: 'end',
                  }}
                >
                  <div>
                    <label>Entrega ate (km)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={rule.maxDistanceKm}
                      onChange={(event) => updateRule(index, 'maxDistanceKm', event.target.value)}
                      placeholder="Ex: 3"
                      disabled={isLoading}
                    />
                  </div>

                  <div>
                    <label>Valor do frete</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={rule.fee}
                      onChange={(event) => updateRule(index, 'fee', event.target.value)}
                      placeholder="Ex: 5"
                      disabled={isLoading}
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => removeRule(index)}
                    disabled={isLoading || pricingRules.length === 1}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card section-fill" style={{ display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto' }}>
          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={18} /> Resumo atual
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
              Conferencia rapida do que sera usado no calculo de frete.
            </p>
          </div>

          <div className="card" style={{ padding: '14px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Endereço base
            </div>
            <div>{storeAddressQuery || 'Não informado.'}</div>
          </div>

          <div className="card section-fill" style={{ padding: '14px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Faixas ordenadas
            </div>

            {sortedPreviewRules.length === 0 ? (
              <div style={{ color: 'var(--muted)' }}>Preencha pelo menos uma faixa valida.</div>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {sortedPreviewRules.map((rule) => (
                  <div key={`${rule.maxDistanceKm}-${rule.fee}`} className="flex-between">
                    <span>Ate {String(rule.maxDistanceKm).replace('.', ',')} km</span>
                    <strong>{formatCurrency(rule.fee)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card" style={{ padding: '14px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Zona local
            </div>
            <div style={{ marginBottom: '6px' }}>
              Prefixos: {localZoneCepPrefixesText || 'Nenhum'}
            </div>
            <div>Taxa fixa: {localZoneFee ? formatCurrency(localZoneFee) : 'Não informada'}</div>
          </div>

          <div className="card" style={{ padding: '14px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Regra final
            </div>
            <div style={{ lineHeight: '1.4' }}>
              {sortedPreviewRules.length
                ? `Pedidos acima de ${String(sortedPreviewRules[sortedPreviewRules.length - 1].maxDistanceKm).replace('.', ',')} km serão recusados automaticamente.`
                : 'Sem regra final definida.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Configuracoes;
