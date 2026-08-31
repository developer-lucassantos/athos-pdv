import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bike,
  CalendarDays,
  Camera,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Home,
  KeyRound,
  Link2,
  ListChecks,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  RefreshCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';

const STORAGE_KEY = 'athos_motoboy_pairing_v1';
const DEFAULT_API_BASE_URL = 'https://athos-orders-api.athos-pdv-api.workers.dev';
const APP_DISPLAY_STORE_NAME = 'Entregas Pizzaria Sophia';
const DEFAULT_MOTOBOY_CONFIG = {
  calculationMode: 'fixed_plus_fees',
  minimumFixedPay: 75,
  dailyFixedRate: 60,
  minimumDeliveriesThreshold: 5,
};

function normalizeCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

function normalizeApiBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function toDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function parseQrPayload(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    return {
      apiBaseUrl: normalizeApiBaseUrl(parsed.apiBaseUrl),
      code: normalizeCode(parsed.code),
    };
  } catch {
    const urlMatch = raw.match(/code=([^&]+)/i);
    return {
      apiBaseUrl: raw.startsWith('http') ? normalizeApiBaseUrl(raw.split('/motoboy/')[0]) : '',
      code: normalizeCode(urlMatch ? decodeURIComponent(urlMatch[1]) : raw),
    };
  }
}

function loadStoredPairing() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed?.deviceToken || !parsed?.apiBaseUrl) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createDemoPairing() {
  return {
    apiBaseUrl: DEFAULT_API_BASE_URL,
    deviceToken: 'demo-token',
    storeId: 'athos-tu8tz',
    storeName: APP_DISPLAY_STORE_NAME,
    pairedAt: new Date().toISOString(),
    deviceName: 'Celular do motoboy',
    demo: true,
  };
}

function createMockDeliveries() {
  const today = new Date();
  const addresses = [
    'Rua Miguel Ferreira, 122 - Jardim Santa Adelia',
    'Av. Sapopemba, 8450 - Vila Renato',
    'Rua Igarata, 44 - Conjunto Teotônio',
    'Rua Francisco Fett, 301 - São Mateus',
    'Av. Ragueb Chohfi, 1900 - Iguatemi',
    'Rua André de Almeida, 78 - Cidade Tiradentes',
    'Rua Forte do Araxá, 510 - Jardim Rodolfo Pirani',
    'Rua Padre Estanislau, 28 - São Rafael',
  ];

  return Array.from({ length: 15 }).flatMap((_, dayIndex) => {
    const date = toDateKey(addDays(today, -dayIndex));
    const count = dayIndex % 5 === 0 ? 3 : dayIndex % 3 === 0 ? 5 : 7;
    return Array.from({ length: count }).map((__, index) => ({
      id: `${date}-${index}`,
      date,
      time: `${18 + Math.floor(index / 2)}:${index % 2 === 0 ? '10' : '45'}`,
      address: addresses[(dayIndex + index) % addresses.length],
      fee: [6, 7, 8, 10, 12][(dayIndex + index) % 5],
      tip: index === 1 && dayIndex % 2 === 0 ? 5 : 0,
      source: index === 0 && dayIndex % 4 === 0 ? '99 por fora' : 'Athos PDV',
      status: dayIndex === 0 && index === count - 1 ? 'em rota' : 'concluída',
    }));
  });
}

function getNetworkErrorMessage(error, apiBaseUrl) {
  const message = String(error?.message || '');
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return `Não consegui conectar na API (${apiBaseUrl}). Confira a internet do celular e tente novamente.`;
  }
  return error?.message || 'Não foi possível concluir a operação.';
}

async function readErrorMessage(response) {
  const payload = await response.json().catch(() => null);
  return payload?.error || `Erro HTTP ${response.status}.`;
}

function filterDeliveries(deliveries, range) {
  const today = new Date();
  const todayKey = toDateKey(today);
  const day = today.getDay();
  const since = new Date(today);

  if (range === 'today') {
    return deliveries.filter((delivery) => delivery.date === todayKey);
  }

  if (range === 'week') {
    const daysSinceWednesday = (day + 4) % 7;
    since.setDate(today.getDate() - daysSinceWednesday);
    return deliveries.filter((delivery) => delivery.date >= toDateKey(since));
  }

  if (range === 'last7') {
    since.setDate(today.getDate() - 6);
    return deliveries.filter((delivery) => delivery.date >= toDateKey(since));
  }

  since.setDate(today.getDate() - 14);
  return deliveries.filter((delivery) => delivery.date >= toDateKey(since));
}

function getWeekStartKey(referenceDate = new Date()) {
  const date = new Date(referenceDate);
  const day = date.getDay();
  const daysSinceWednesday = (day + 4) % 7;
  date.setDate(date.getDate() - daysSinceWednesday);
  return toDateKey(date);
}

function getDayPay(deliveries, config = DEFAULT_MOTOBOY_CONFIG) {
  const totalFees = deliveries.reduce((sum, delivery) => sum + Number(delivery.fee || 0), 0);
  const totalTips = deliveries.reduce((sum, delivery) => sum + Number(delivery.tip || 0), 0);
  const deliveryCount = deliveries.filter((delivery) => delivery.status !== 'caixinha').length;
  const date = deliveries[0]?.date || '';
  const dayOfWeek = date ? new Date(`${date}T12:00:00`).getDay() : -1;
  const calculationMode = config?.calculationMode === 'fees_only' ? 'fees_only' : 'fixed_plus_fees';
  const dailyFixedRate = Number(config?.dailyFixedRate || DEFAULT_MOTOBOY_CONFIG.dailyFixedRate);
  const minimumFixedPay = Number(config?.minimumFixedPay || DEFAULT_MOTOBOY_CONFIG.minimumFixedPay);
  let fixedPay = 0;

  if (deliveryCount > 0 && calculationMode !== 'fees_only') {
    const baseWithFees = dailyFixedRate + totalFees + totalTips;
    fixedPay = dayOfWeek === 3 || dayOfWeek === 4
      ? Math.max(minimumFixedPay, baseWithFees) - totalFees - totalTips
      : dailyFixedRate;
  }

  return {
    totalFees,
    totalTips,
    deliveryCount,
    fixedPay: Math.max(fixedPay, 0),
    total: totalFees + totalTips + Math.max(fixedPay, 0),
  };
}

function summarize(deliveries, config = DEFAULT_MOTOBOY_CONFIG) {
  const totalFees = deliveries.reduce((sum, delivery) => sum + Number(delivery.fee || 0), 0);
  const totalTips = deliveries.reduce((sum, delivery) => sum + Number(delivery.tip || 0), 0);
  const grouped = groupByDate(deliveries);
  const totalFixedPay = Object.values(grouped).reduce((sum, dayDeliveries) => sum + getDayPay(dayDeliveries, config).fixedPay, 0);
  const days = new Set(deliveries.map((delivery) => delivery.date)).size || 1;
  const estimatedHours = Math.max(days * 4, 1);
  const total = totalFees + totalTips + totalFixedPay;

  return {
    count: deliveries.length,
    totalFees,
    totalTips,
    totalFixedPay,
    total,
    averagePerHour: total / estimatedHours,
  };
}

function groupByDate(deliveries) {
  return deliveries.reduce((acc, delivery) => {
    acc[delivery.date] = acc[delivery.date] || [];
    acc[delivery.date].push(delivery);
    return acc;
  }, {});
}

function PairingScreen({ onPaired }) {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState('Celular do motoboy');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [isPairing, setIsPairing] = useState(false);
  const [cameraState, setCameraState] = useState('idle');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const hasBarcodeDetector = useMemo(() => 'BarcodeDetector' in window, []);

  const stopScanner = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraState('idle');
  };

  useEffect(() => () => stopScanner(), []);

  const pairDevice = async ({ nextApiBaseUrl = apiBaseUrl, nextCode = code } = {}) => {
    const normalizedApiBaseUrl = normalizeApiBaseUrl(nextApiBaseUrl);
    const normalizedCode = normalizeCode(nextCode);
    setError('');
    setStatus('');

    if (!normalizedApiBaseUrl) {
      setError('Informe a URL da API ou escaneie o QR gerado no PDV.');
      return;
    }
    if (normalizedCode.length !== 6) {
      setError('Informe o código de 6 dígitos gerado no PDV.');
      return;
    }

    setIsPairing(true);
    try {
      const response = await fetch(`${normalizedApiBaseUrl}/motoboy/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: normalizedCode, deviceName: deviceName.trim() || 'Celular do motoboy' }),
      });
      if (!response.ok) throw new Error(await readErrorMessage(response));

      const payload = await response.json();
      if (!payload?.ok || !payload.deviceToken) {
        throw new Error(payload?.error || 'Pareamento não retornou token do aparelho.');
      }

      const nextPairing = {
        apiBaseUrl: normalizedApiBaseUrl,
        deviceToken: payload.deviceToken,
        storeId: payload.storeId || '',
        storeName: payload.storeName || 'Athos',
        pairedAt: payload.pairedAt || new Date().toISOString(),
        deviceName: deviceName.trim() || 'Celular do motoboy',
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPairing));
      stopScanner();
      setStatus('Aparelho pareado com sucesso.');
      onPaired(nextPairing);
    } catch (currentError) {
      setError(getNetworkErrorMessage(currentError, normalizedApiBaseUrl) || 'Não foi possível parear este aparelho.');
    } finally {
      setIsPairing(false);
    }
  };

  const handleQrValue = (rawValue) => {
    const payload = parseQrPayload(rawValue);
    if (!payload?.code) {
      setError('QR Code inválido. Gere um novo código no PDV.');
      return;
    }
    const nextApiBaseUrl = payload.apiBaseUrl || apiBaseUrl;
    setApiBaseUrl(nextApiBaseUrl);
    setCode(payload.code);
    pairDevice({ nextApiBaseUrl, nextCode: payload.code });
  };

  const startScanner = async () => {
    setError('');
    setStatus('');
    if (!hasBarcodeDetector) {
      setError('Este navegador não liberou leitura automática de QR. Use o código manual de 6 dígitos.');
      return;
    }

    try {
      setCameraState('starting');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      scanTimerRef.current = setInterval(async () => {
        if (!videoRef.current || isPairing) return;
        const barcodes = await detector.detect(videoRef.current).catch(() => []);
        if (barcodes.length) handleQrValue(barcodes[0].rawValue);
      }, 500);
      setCameraState('scanning');
    } catch {
      stopScanner();
      setError('Não consegui acessar a câmera. Autorize a câmera ou use o código manual.');
    }
  };

  return (
    <main className="pair-shell">
      <section className="pair-card">
        <div className="brand-row">
          <div className="brand-mark"><Smartphone size={24} /></div>
          <div>
            <strong>Athos Motoboy</strong>
            <span>Pareamento rápido</span>
          </div>
        </div>

        <div className="hero-copy">
          <h1>Escaneie o QR do PDV</h1>
          <p>O aplicativo fica vinculado a uma única loja e depois abre direto, sem login.</p>
        </div>

        <div className={`scanner-frame ${cameraState === 'scanning' ? 'active' : ''}`}>
          <video ref={videoRef} muted playsInline />
          {cameraState !== 'scanning' ? (
            <div className="scanner-placeholder">
              <QrCode size={54} />
              <span>{hasBarcodeDetector ? 'Toque para abrir a câmera' : 'Use o código manual abaixo'}</span>
            </div>
          ) : <div className="scan-line" />}
        </div>

        <button type="button" className="primary-button" onClick={cameraState === 'scanning' ? stopScanner : startScanner} disabled={cameraState === 'starting' || isPairing}>
          {cameraState === 'starting' ? <Loader2 className="spin" size={19} /> : <Camera size={19} />}
          {cameraState === 'scanning' ? 'Parar câmera' : cameraState === 'starting' ? 'Abrindo câmera...' : 'Ler QR Code'}
        </button>

        <div className="divider"><span>ou digite o código</span></div>

        <label>
          <span>Código de pareamento</span>
          <div className="input-with-icon">
            <KeyRound size={18} />
            <input value={code} onChange={(event) => setCode(normalizeCode(event.target.value))} inputMode="numeric" maxLength={6} placeholder="000000" />
          </div>
        </label>

        <label>
          <span>URL da API</span>
          <div className="input-with-icon">
            <Link2 size={18} />
            <input value={apiBaseUrl} onChange={(event) => setApiBaseUrl(event.target.value)} placeholder="https://sua-api.workers.dev" />
          </div>
        </label>

        <label>
          <span>Nome do aparelho</span>
          <div className="input-with-icon">
            <ShieldCheck size={18} />
            <input value={deviceName} onChange={(event) => setDeviceName(event.target.value)} placeholder="Celular do motoboy" />
          </div>
        </label>

        {status ? <div className="message success">{status}</div> : null}
        {error ? <div className="message error">{error}</div> : null}

        <button type="button" className="pair-button" onClick={() => pairDevice()} disabled={isPairing}>
          {isPairing ? <Loader2 className="spin" size={20} /> : <CheckCircle2 size={20} />}
          {isPairing ? 'Pareando...' : 'Parear aparelho'}
        </button>
      </section>
    </main>
  );
}

function StatCard({ icon: Icon, label, value, tone = 'blue' }) {
  return (
    <div className={`stat-card ${tone}`}>
      <div className="stat-icon"><Icon size={19} /></div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DeliveryRow({ delivery }) {
  return (
    <article className="delivery-row">
      <div className="delivery-pin"><MapPin size={18} /></div>
      <div>
        <div className="delivery-title">{delivery.address}</div>
        <div className="delivery-meta">{delivery.time} · {delivery.source} · {delivery.status}</div>
      </div>
      <strong>{formatCurrency(Number(delivery.fee || 0) + Number(delivery.tip || 0))}</strong>
    </article>
  );
}

function HomeScreen({ deliveries, pairing, motoboyConfig }) {
  const todayDeliveries = filterDeliveries(deliveries, 'today');
  const weekSummary = summarize(filterDeliveries(deliveries, 'week'), motoboyConfig);
  const todaySummary = summarize(todayDeliveries, motoboyConfig);
  const routeDelivery = todayDeliveries.find((delivery) => delivery.status === 'em rota');

  return (
    <div className="screen-stack">
      <header className="app-header">
        <div>
          <span>Hoje</span>
          <h1>{APP_DISPLAY_STORE_NAME}</h1>
        </div>
        <div className="online-pill"><span /> Online</div>
      </header>

      <section className="hero-panel">
        <span>Total da semana atual</span>
        <strong>{formatCurrency(weekSummary.total)}</strong>
        <p>{weekSummary.count} entregas · {formatCurrency(weekSummary.totalFixedPay)} de encosta · média de {formatCurrency(weekSummary.averagePerHour)} por hora</p>
      </section>

      <div className="stats-grid">
        <StatCard icon={Bike} label="Entregas hoje" value={todaySummary.count} />
        <StatCard icon={Wallet} label="Saldo hoje" value={formatCurrency(todaySummary.total)} tone="green" />
        <StatCard icon={CircleDollarSign} label="Caixinhas" value={formatCurrency(todaySummary.totalTips)} tone="yellow" />
        <StatCard icon={Clock3} label="Encosta" value={formatCurrency(todaySummary.totalFixedPay)} tone="gray" />
      </div>

      <section className="section-panel">
        <div className="section-title">
          <h2>Entrega atual</h2>
          <Navigation size={18} />
        </div>
        {routeDelivery ? (
          <DeliveryRow delivery={routeDelivery} />
        ) : (
          <div className="empty-state">Nenhuma entrega em rota agora.</div>
        )}
      </section>

      <section className="section-panel">
        <div className="section-title">
          <h2>Últimas entregas</h2>
          <ListChecks size={18} />
        </div>
        {todayDeliveries.length > 0 ? (
          todayDeliveries.slice(0, 4).map((delivery) => <DeliveryRow key={delivery.id} delivery={delivery} />)
        ) : (
          <div className="empty-state">Nenhuma entrega real sincronizada hoje.</div>
        )}
      </section>
    </div>
  );
}

function DeliveriesScreen({ deliveries, motoboyConfig }) {
  const [range, setRange] = useState('today');
  const visibleDeliveries = filterDeliveries(deliveries, range);
  const grouped = groupByDate(visibleDeliveries);

  return (
    <div className="screen-stack">
      <header className="app-header compact">
        <div>
          <span>Histórico</span>
          <h1>Entregas</h1>
        </div>
      </header>

      <div className="segmented">
        <button className={range === 'today' ? 'active' : ''} onClick={() => setRange('today')}>Hoje</button>
        <button className={range === 'week' ? 'active' : ''} onClick={() => setRange('week')}>Semana</button>
        <button className={range === 'last15' ? 'active' : ''} onClick={() => setRange('last15')}>15 dias</button>
      </div>

      {Object.entries(grouped).length > 0 ? (
        Object.entries(grouped).map(([date, dayDeliveries]) => {
          const daySummary = summarize(dayDeliveries, motoboyConfig);
          return (
            <section className="section-panel" key={date}>
              <div className="day-heading">
                <strong>{formatDate(date)}</strong>
                <span>{daySummary.count} entregas · {formatCurrency(daySummary.total)}</span>
              </div>
              {dayDeliveries.map((delivery) => <DeliveryRow key={delivery.id} delivery={delivery} />)}
            </section>
          );
        })
      ) : (
        <div className="empty-state">Nenhuma entrega real sincronizada nesse período.</div>
      )}
    </div>
  );
}

function ReportsScreen({ deliveries, motoboyConfig }) {
  const [range, setRange] = useState('week');
  const visibleDeliveries = filterDeliveries(deliveries, range);
  const summary = summarize(visibleDeliveries, motoboyConfig);
  const grouped = groupByDate(visibleDeliveries);
  const maxDayTotal = Math.max(...Object.values(grouped).map((items) => summarize(items, motoboyConfig).total), 1);

  return (
    <div className="screen-stack">
      <header className="app-header compact">
        <div>
          <span>Ganhos</span>
          <h1>Relatórios</h1>
        </div>
      </header>

      <div className="segmented">
        <button className={range === 'week' ? 'active' : ''} onClick={() => setRange('week')}>Qua-dom</button>
        <button className={range === 'last7' ? 'active' : ''} onClick={() => setRange('last7')}>7 dias</button>
        <button className={range === 'last15' ? 'active' : ''} onClick={() => setRange('last15')}>15 dias</button>
      </div>

      <section className="report-total">
        <span>Total acumulado</span>
        <strong>{formatCurrency(summary.total)}</strong>
        <p>{summary.count} entregas · {formatCurrency(summary.totalFixedPay)} de encosta · {formatCurrency(summary.averagePerHour)} por hora</p>
      </section>

      <div className="stats-grid">
        <StatCard icon={Bike} label="Entregas" value={summary.count} />
        <StatCard icon={Wallet} label="Taxas" value={formatCurrency(summary.totalFees)} tone="green" />
        <StatCard icon={CircleDollarSign} label="Caixinhas" value={formatCurrency(summary.totalTips)} tone="yellow" />
        <StatCard icon={CalendarDays} label="Encosta" value={formatCurrency(summary.totalFixedPay)} tone="gray" />
      </div>

      <section className="section-panel">
        <div className="section-title">
          <h2>Por dia</h2>
          <BarChart3 size={18} />
        </div>
        <div className="bar-list">
          {Object.entries(grouped).length > 0 ? (
            Object.entries(grouped).map(([date, items]) => {
              const daySummary = summarize(items, motoboyConfig);
              return (
                <div className="bar-row" key={date}>
                  <span>{formatDate(date)}</span>
                  <div><i style={{ width: `${Math.max((daySummary.total / maxDayTotal) * 100, 8)}%` }} /></div>
                  <strong>{formatCurrency(daySummary.total)}</strong>
                </div>
              );
            })
          ) : (
            <div className="empty-state">Aguardando dados reais sincronizados pelo Athos PDV.</div>
          )}
        </div>
      </section>
    </div>
  );
}

function SyncLocationPanel({ pairing }) {
  const [location, setLocation] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const shareLocation = () => {
    setError('');
    setStatus('');

    if (!navigator.geolocation) {
      setError('Este aparelho não liberou geolocalização.');
      return;
    }

    setIsSending(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const nextLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          sentAt: new Date().toISOString(),
        };
        setLocation(nextLocation);

        try {
          if (!pairing.demo) {
            const response = await fetch(`${pairing.apiBaseUrl}/motoboy/location`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${pairing.deviceToken}`,
              },
              body: JSON.stringify(nextLocation),
            });
            if (!response.ok) {
              throw new Error(await readErrorMessage(response));
            }
          }
          setStatus('Sincronização concluída com a loja.');
        } catch (currentError) {
          setError(currentError?.message || 'Não foi possível enviar a localização para a loja.');
        } finally {
          setIsSending(false);
        }
      },
      () => {
        setIsSending(false);
        setError('Não consegui pegar sua localização. Confira a permissão do aparelho.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <section className="section-panel">
      <div className="section-title">
        <h2>Sincronização</h2>
        <LocateFixed size={18} />
      </div>
      <p className="soft-text">Ao sincronizar, o aparelho pode pedir permissão de localização para atualizar a loja em tempo real.</p>
      {location ? <div className="sync-note">Última sincronização: {new Date(location.sentAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div> : null}
      {status ? <div className="message success">{status}</div> : null}
      {error ? <div className="message error">{error}</div> : null}
      <button type="button" className="primary-button" onClick={shareLocation} disabled={isSending}>
        {isSending ? <Loader2 className="spin" size={19} /> : <RefreshCcw size={19} />}
        {isSending ? 'Sincronizando...' : 'Sincronizar agora'}
      </button>
    </section>
  );
}

function SettingsScreen({ pairing, onClearPairing, onRefreshPairing }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  const checkPairing = async () => {
    setIsChecking(true);
    setError('');
    setStatus('');

    try {
      if (pairing.demo) {
        setStatus('Modo demonstrativo ativo.');
        return;
      }

      const response = await fetch(`${pairing.apiBaseUrl}/motoboy/me`, {
        headers: { Authorization: `Bearer ${pairing.deviceToken}` },
      });
      if (!response.ok) throw new Error(await readErrorMessage(response));

      const payload = await response.json();
      if (!payload?.ok) throw new Error(payload?.error || 'Token do aparelho não foi aceito.');

      const nextPairing = {
        ...pairing,
        storeId: payload.storeId || pairing.storeId,
        storeName: payload.storeName || pairing.storeName,
        deviceName: payload.deviceName || pairing.deviceName,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPairing));
      onRefreshPairing(nextPairing);
      setStatus('Conexão com a loja confirmada.');
    } catch (currentError) {
      setError(currentError?.message || 'Não foi possível validar o pareamento.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="screen-stack">
      <header className="app-header compact">
        <div>
          <span>Aparelho</span>
          <h1>Ajustes</h1>
        </div>
      </header>

      <section className="section-panel">
        <div className="paired-list">
          <div>
            <span>Loja</span>
            <strong>{pairing.storeName || pairing.storeId || 'Athos'}</strong>
          </div>
          <div>
            <span>Aparelho</span>
            <strong>{pairing.deviceName || 'Celular do motoboy'}</strong>
          </div>
          <div>
            <span>Pareado em</span>
            <strong>{new Date(pairing.pairedAt).toLocaleString('pt-BR')}</strong>
          </div>
          <div>
            <span>API</span>
            <strong>{pairing.apiBaseUrl}</strong>
          </div>
        </div>
      </section>

      <SyncLocationPanel pairing={pairing} />

      {status ? <div className="message success">{status}</div> : null}
      {error ? <div className="message error">{error}</div> : null}

      <div className="actions-grid">
        <button type="button" className="primary-button" onClick={checkPairing} disabled={isChecking}>
          {isChecking ? <Loader2 className="spin" size={19} /> : <RefreshCcw size={19} />}
          Validar conexão
        </button>
        <button type="button" className="ghost-button danger" onClick={onClearPairing}>
          <LogOut size={19} />
          Desparear
        </button>
      </div>
    </div>
  );
}

function MotoboyApp({ pairing, onClearPairing, onRefreshPairing }) {
  const [activeTab, setActiveTab] = useState('home');
  const [deliveries, setDeliveries] = useState(() => (pairing.demo ? createMockDeliveries() : []));
  const [deliveriesError, setDeliveriesError] = useState('');
  const [motoboyConfig, setMotoboyConfig] = useState(DEFAULT_MOTOBOY_CONFIG);

  useEffect(() => {
    let cancelled = false;
    async function loadReports() {
      if (pairing.demo) {
        setDeliveries(createMockDeliveries());
        return;
      }
      try {
        const response = await fetch(`${pairing.apiBaseUrl}/motoboy/deliveries?days=15`, {
          headers: { Authorization: `Bearer ${pairing.deviceToken}` },
        });
        if (!response.ok) throw new Error(await readErrorMessage(response));
        const payload = await response.json();
        if (!cancelled && Array.isArray(payload.deliveries)) {
          setDeliveries(payload.deliveries);
          setMotoboyConfig({
            ...DEFAULT_MOTOBOY_CONFIG,
            ...(payload.motoboyConfig || {}),
          });
          setDeliveriesError('');
        }
      } catch (currentError) {
        if (!cancelled) {
          setDeliveries([]);
          setDeliveriesError(getNetworkErrorMessage(currentError, pairing.apiBaseUrl) || 'Não consegui carregar as entregas reais.');
        }
      }
    }
    loadReports();
    return () => {
      cancelled = true;
    };
  }, [pairing]);

  const screens = {
    home: <HomeScreen deliveries={deliveries} pairing={pairing} motoboyConfig={motoboyConfig} />,
    deliveries: <DeliveriesScreen deliveries={deliveries} motoboyConfig={motoboyConfig} />,
    reports: <ReportsScreen deliveries={deliveries} motoboyConfig={motoboyConfig} />,
    settings: <SettingsScreen pairing={pairing} onClearPairing={onClearPairing} onRefreshPairing={onRefreshPairing} />,
  };

  const nav = [
    { id: 'home', label: 'Início', icon: Home },
    { id: 'deliveries', label: 'Entregas', icon: ListChecks },
    { id: 'reports', label: 'Ganhos', icon: BarChart3 },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <main className="mobile-shell">
      <div className="mobile-content">
        {deliveriesError ? <div className="message error">{deliveriesError}</div> : null}
        {screens[activeTab]}
      </div>
      <nav className="bottom-nav">
        {nav.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} type="button" className={activeTab === item.id ? 'active' : ''} onClick={() => setActiveTab(item.id)}>
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}

function App() {
  const isDemo = new URLSearchParams(window.location.search).get('demo') === '1';
  const [pairing, setPairing] = useState(() => (isDemo ? createDemoPairing() : loadStoredPairing()));

  const clearPairing = () => {
    localStorage.removeItem(STORAGE_KEY);
    setPairing(null);
  };

  if (!pairing) {
    return <PairingScreen onPaired={setPairing} />;
  }

  return <MotoboyApp pairing={pairing} onClearPairing={clearPairing} onRefreshPairing={setPairing} />;
}

export default App;
