import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Bike, Clock3, DollarSign, Download, Gift, LocateFixed, MapPin, PlusCircle, RefreshCcw, Target, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function formatLocalDate(value) {
  return String(value || '').replace(/(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1');
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatPhone(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '-';
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function getDaysSince(dateString) {
  if (!dateString) return null;
  const [year, month, day] = String(dateString).split('-').map(Number);
  const lastDate = new Date(year, (month || 1) - 1, day || 1);
  const today = new Date();
  const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffMs = todayOnly.getTime() - lastDate.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function getGrowthLabel(value) {
  const numericValue = Number(value || 0);
  if (numericValue > 0) return `+${numericValue.toFixed(1)}%`;
  if (numericValue < 0) return `${numericValue.toFixed(1)}%`;
  return '0,0%';
}

function getGrowthTone(value) {
  const numericValue = Number(value || 0);
  if (numericValue > 0) return 'var(--success)';
  if (numericValue < 0) return 'var(--danger)';
  return 'var(--muted)';
}

function getProgressPercent(current, target) {
  const safeTarget = Number(target || 0);
  if (safeTarget <= 0) return 0;
  return Math.min(100, Math.max(0, (Number(current || 0) / safeTarget) * 100));
}

const DAY_LABELS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DEFAULT_MOTOBOY_CONFIG = {
  calculationMode: 'fixed_plus_fees',
  minimumFixedPay: 75,
  dailyFixedRate: 60,
  minimumDeliveriesThreshold: 5,
};
const DEFAULT_CLIENT_PROFILE = {
  variantName: 'default',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
};

const initialMotoboyManualEntry = {
  kind: 'external_route',
  entry_date: getLocalDateString(new Date()),
  source: '99',
  address: '',
  delivery_fee: '',
  tip_amount: '',
  notes: '',
};

function getMotoboyWeekRange(referenceDate) {
  const date = new Date(referenceDate);
  const dow = date.getDay();
  const offsetToWed = dow >= 3 ? -(dow - 3) : -(dow + 4);
  const wed = new Date(date);
  wed.setDate(wed.getDate() + offsetToWed);
  const sun = new Date(wed);
  sun.setDate(sun.getDate() + 4);
  return { start: getLocalDateString(wed), end: getLocalDateString(sun) };
}

function buildMotoboyDays(startDateStr, deliveryData, config) {
  const dataMap = {};
  deliveryData.forEach((entry) => {
    dataMap[entry.date] = entry;
  });

  const [year, month, day] = startDateStr.split('-').map(Number);
  const days = [];
  const calculationMode = config?.calculationMode === 'fees_only' ? 'fees_only' : 'fixed_plus_fees';

  for (let i = 0; i < 5; i += 1) {
    const date = new Date(year, month - 1, day + i);
    const dateStr = getLocalDateString(date);
    const dayOfWeek = date.getDay();
    const entry = dataMap[dateStr];
    const deliveries = entry ? Number(entry.total_deliveries) : 0;
    const fees = entry ? Number(entry.total_delivery_fees || 0) : 0;
    const baseWithFees = Number(config?.dailyFixedRate || 0) + fees;
    let pay = 0;
    let ruleLabel = 'Sem entregas';

    if (deliveries > 0) {
      if (calculationMode === 'fees_only') {
        pay = fees;
        ruleLabel = 'Somente taxas de entrega';
      } else if (dayOfWeek === 3 || dayOfWeek === 4) {
        pay = Math.max(Number(config?.minimumFixedPay || 0), baseWithFees);
        ruleLabel = pay === Number(config?.minimumFixedPay || 0)
          ? `Garantia mínima de ${formatCurrency(config?.minimumFixedPay)}`
          : `${formatCurrency(config?.dailyFixedRate)} + taxas`;
      } else {
        pay = baseWithFees;
        ruleLabel = `${formatCurrency(config?.dailyFixedRate)} + taxas`;
      }
    }

    days.push({ date: dateStr, dayOfWeek, deliveries, fees, pay, ruleLabel });
  }

  return days;
}

const paymentLabels = {
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  pix: 'PIX',
  credito: 'Crédito',
  debito: 'Débito',
};

function Relatorios() {
  const [filters, setFilters] = useState({
    start: getLocalDateString(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
    end: getLocalDateString(new Date()),
  });
  const [reportData, setReportData] = useState({
    sales: [],
    items: [],
    payments: [],
    averageTicket: null,
    periodComparison: [],
    peakHours: [],
    recurringCustomers: [],
    ticketOverview: null,
    salesGoals: null,
  });
  const [summary, setSummary] = useState({
    totalOrders: 0,
    totalSales: 0,
    averageTicket: 0,
    deliverySales: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [monthlyTargetDraft, setMonthlyTargetDraft] = useState('');
  const [isSavingGoals, setIsSavingGoals] = useState(false);

  const [showMotoboy, setShowMotoboy] = useState(false);
  const [motoboyWeekRef, setMotoboyWeekRef] = useState(new Date());
  const [motoboyData, setMotoboyData] = useState([]);
  const [motoboyConfig, setMotoboyConfig] = useState(DEFAULT_MOTOBOY_CONFIG);
  const [motoboyDayDetails, setMotoboyDayDetails] = useState([]);
  const [selectedMotoboyDate, setSelectedMotoboyDate] = useState(getLocalDateString(new Date()));
  const [isLoadingMotoboy, setIsLoadingMotoboy] = useState(false);
  const [showMotoboyConfig, setShowMotoboyConfig] = useState(false);
  const [showMotoboyManualModal, setShowMotoboyManualModal] = useState(false);
  const [manualMotoboyEntry, setManualMotoboyEntry] = useState(initialMotoboyManualEntry);
  const [motoboyLocation, setMotoboyLocation] = useState(null);
  const [motoboyLocationError, setMotoboyLocationError] = useState('');
  const [isLoadingMotoboyLocation, setIsLoadingMotoboyLocation] = useState(false);
  const [clientProfile, setClientProfile] = useState(DEFAULT_CLIENT_PROFILE);
  const [editingConfig, setEditingConfig] = useState({
    calculationMode: 'fixed_plus_fees',
    minimumFixedPay: '75',
    dailyFixedRate: '60',
    minimumDeliveriesThreshold: '5',
  });

  useEffect(() => {
    loadReports();
  }, []);

  useEffect(() => {
    let active = true;

    const loadClientProfile = async () => {
      try {
        const profile = await api.system?.getClientProfile?.();
        if (!active || !profile) return;
        setClientProfile({
          variantName: profile.variantName || 'default',
          motoboyFeesOnly: Boolean(profile.motoboyFeesOnly),
          lockMotoboyCalculationMode: Boolean(profile.lockMotoboyCalculationMode),
        });
      } catch (error) {
        console.error('Erro ao carregar perfil do cliente:', error);
      }
    };

    loadClientProfile();

    return () => {
      active = false;
    };
  }, []);

  const loadReports = async () => {
    setIsLoading(true);

    try {
      const referenceDate = filters.end || getLocalDateString(new Date());
      const [
        sales,
        items,
        payments,
        averageTicket,
        periodComparison,
        peakHours,
        recurringCustomers,
        ticketOverview,
        salesGoals,
      ] = await Promise.all([
        api.reports.getSales(filters.start, filters.end),
        api.reports.getItemsSold(filters.start, filters.end),
        api.reports.getPayments(filters.start, filters.end),
        api.reports.getAverageTicket(filters.start, filters.end),
        api.reports.getPeriodComparison(referenceDate),
        api.reports.getPeakHours(filters.start, filters.end),
        api.reports.getRecurringCustomers(filters.start, filters.end),
        api.reports.getTicketOverview(referenceDate),
        api.reports.getSalesGoals(referenceDate),
      ]);

      const normalizedSales = Array.isArray(sales) ? sales : [];
      const normalizedItems = Array.isArray(items) ? items : [];
      const normalizedPayments = Array.isArray(payments) ? payments : [];

      setReportData({
        sales: normalizedSales,
        items: normalizedItems,
        payments: normalizedPayments,
        averageTicket,
        periodComparison: Array.isArray(periodComparison) ? periodComparison : [],
        peakHours: Array.isArray(peakHours) ? peakHours : [],
        recurringCustomers: Array.isArray(recurringCustomers) ? recurringCustomers : [],
        ticketOverview: ticketOverview || null,
        salesGoals: salesGoals || null,
      });
      setMonthlyTargetDraft(String(salesGoals?.monthly?.target || salesGoals?.goals?.monthlyTarget || 15000));

      const totalOrders = normalizedSales.reduce((sum, entry) => sum + Number(entry.total_orders || 0), 0);
      const totalSales = normalizedSales.reduce((sum, entry) => sum + Number(entry.total_sales || 0), 0);
      const deliverySales = normalizedSales
        .filter((entry) => entry.order_type === 'delivery')
        .reduce((sum, entry) => sum + Number(entry.total_sales || 0), 0);

      setSummary({
        totalOrders,
        totalSales,
        deliverySales,
        averageTicket: Number(averageTicket?.average_ticket || 0),
      });
    } catch (error) {
      console.error('Erro ao carregar relatórios:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const exportToCSV = () => {
    const headers = ['Produto', 'Quantidade', 'Total'];
    const rows = reportData.items.map((item) => [
      item.product_name,
      item.total_quantity,
      Number(item.total_revenue || 0).toFixed(2),
    ]);

    const csv = [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `relatorio-athos-${filters.start}-${filters.end}.csv`;
    anchor.click();
    window.URL.revokeObjectURL(url);
  };

  const saveMonthlyTarget = async (event) => {
    event.preventDefault();
    const monthlyTarget = Number(monthlyTargetDraft);

    if (!Number.isFinite(monthlyTarget) || monthlyTarget <= 0) {
      notifyError('Informe uma meta mensal válida.');
      return;
    }

    setIsSavingGoals(true);

    try {
      const result = await api.reports.saveSalesGoals?.({
        dailyTarget: todayGoal.target || 500,
        monthlyTarget,
      });

      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível salvar a meta mensal.');
        return;
      }

      await loadReports();
      notifySuccess('Meta mensal atualizada com sucesso.');
    } finally {
      setIsSavingGoals(false);
    }
  };

  const motoboyWeek = getMotoboyWeekRange(motoboyWeekRef);
  const motoboyDays = buildMotoboyDays(motoboyWeek.start, motoboyData, motoboyConfig);
  const motoboyTotal = motoboyDays.reduce((sum, d) => sum + d.pay, 0);
  const motoboyTotalDeliveries = motoboyDays.reduce((sum, d) => sum + d.deliveries, 0);
  const motoboyTotalFees = motoboyDays.reduce((sum, d) => sum + d.fees, 0);
  const motoboyLocationAgeSeconds = motoboyLocation?.receivedAt
    ? Math.max(0, Math.round((Date.now() - new Date(motoboyLocation.receivedAt).getTime()) / 1000))
    : null;
  const motoboyLocationFresh = motoboyLocationAgeSeconds !== null && motoboyLocationAgeSeconds <= 90;
  const motoboyLat = Number(motoboyLocation?.lat);
  const motoboyLng = Number(motoboyLocation?.lng);
  const hasMotoboyCoordinates = Number.isFinite(motoboyLat) && Number.isFinite(motoboyLng);
  const motoboyGoogleMapsUrl = hasMotoboyCoordinates
    ? `https://www.google.com/maps/search/?api=1&query=${motoboyLat},${motoboyLng}`
    : '';

  const selectedMotoboyDay = motoboyDays.find((day) => day.date === selectedMotoboyDate) || motoboyDays[0];
  const selectedDayDeliveryTotal = motoboyDayDetails.reduce((sum, entry) => sum + Number(entry.delivery_fee || 0), 0);
  const selectedDayTipTotal = motoboyDayDetails.reduce((sum, entry) => sum + Number(entry.tip_amount || 0), 0);
  const selectedDayRouteCount = motoboyDayDetails.filter((entry) => entry.source_type !== 'tip').length;

  const loadMotoboyDayDetails = async (date = selectedMotoboyDate) => {
    try {
      const details = await api.motoboy.getDayDetails?.(date);
      setMotoboyDayDetails(Array.isArray(details) ? details : []);
    } catch (error) {
      console.error('Erro ao carregar entregas do dia:', error);
      setMotoboyDayDetails([]);
    }
  };

  const loadMotoboyData = async () => {
    setIsLoadingMotoboy(true);
    try {
      const week = getMotoboyWeekRange(motoboyWeekRef);
      const [report, config] = await Promise.all([
        api.motoboy.getReport(week.start, week.end),
        api.motoboy.getConfig(),
      ]);
      setMotoboyData(Array.isArray(report) ? report : []);
      const selectedInsideWeek = selectedMotoboyDate >= week.start && selectedMotoboyDate <= week.end;
      const detailsDate = selectedInsideWeek ? selectedMotoboyDate : week.start;
      if (!selectedInsideWeek) {
        setSelectedMotoboyDate(week.start);
      }
      await loadMotoboyDayDetails(detailsDate);
      if (config) {
        const normalizedConfig = {
          ...DEFAULT_MOTOBOY_CONFIG,
          ...config,
          calculationMode: clientProfile.motoboyFeesOnly || config.calculationMode === 'fees_only'
            ? 'fees_only'
            : 'fixed_plus_fees',
        };
        setMotoboyConfig(normalizedConfig);
        setEditingConfig({
          calculationMode: normalizedConfig.calculationMode,
          minimumFixedPay: String(normalizedConfig.minimumFixedPay),
          dailyFixedRate: String(normalizedConfig.dailyFixedRate),
          minimumDeliveriesThreshold: String(normalizedConfig.minimumDeliveriesThreshold),
        });
      }
    } catch (error) {
      console.error('Erro ao carregar dados do motoboy:', error);
    } finally {
      setIsLoadingMotoboy(false);
    }
  };

  const loadMotoboyLocation = async () => {
    setIsLoadingMotoboyLocation(true);
    setMotoboyLocationError('');

    try {
      const result = await api.motoboy.getLocation?.();
      if (!result?.success) {
        setMotoboyLocationError(result?.error || 'Não foi possível buscar a localização do motoboy.');
        return;
      }
      setMotoboyLocation(result.location || null);
    } catch (error) {
      setMotoboyLocationError(error?.message || 'Não foi possível buscar a localização do motoboy.');
    } finally {
      setIsLoadingMotoboyLocation(false);
    }
  };

  const openMotoboy = () => {
    setShowMotoboy(true);
    loadMotoboyData();
    loadMotoboyLocation();
  };

  const navigateMotoboyWeek = (direction) => {
    const newDate = new Date(motoboyWeekRef);
    newDate.setDate(newDate.getDate() + direction * 7);
    setMotoboyWeekRef(newDate);
  };

  const openMotoboyManualModal = (kind = 'external_route') => {
    setManualMotoboyEntry({
      ...initialMotoboyManualEntry,
      kind,
      entry_date: selectedMotoboyDate || getLocalDateString(new Date()),
      source: kind === 'external_route' ? '99' : '',
    });
    setShowMotoboyManualModal(true);
  };

  const closeMotoboyManualModal = () => {
    setShowMotoboyManualModal(false);
    setManualMotoboyEntry(initialMotoboyManualEntry);
  };

  const selectMotoboyDay = async (date) => {
    setSelectedMotoboyDate(date);
    await loadMotoboyDayDetails(date);
  };

  const saveMotoboyManualEntry = async (event) => {
    event.preventDefault();

    const payload = {
      ...manualMotoboyEntry,
      delivery_fee: manualMotoboyEntry.kind === 'external_route' ? Number(manualMotoboyEntry.delivery_fee || 0) : 0,
      tip_amount: Number(manualMotoboyEntry.tip_amount || 0),
    };

    if (payload.kind === 'external_route' && !String(payload.address || '').trim()) {
      notifyError('Informe o endereço da rota por fora.');
      return;
    }

    if (payload.kind === 'tip' && (!Number.isFinite(payload.tip_amount) || payload.tip_amount <= 0)) {
      notifyError('Informe o valor da caixinha.');
      return;
    }

    const result = await api.motoboy.saveManualEntry?.(payload);
    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível salvar o lançamento do motoboy.');
      return;
    }

    closeMotoboyManualModal();
    await loadMotoboyData();
    await loadMotoboyDayDetails(payload.entry_date);
    setSelectedMotoboyDate(payload.entry_date);
    notifySuccess('Lançamento do motoboy salvo com sucesso.');
  };

  useEffect(() => {
    if (showMotoboy) {
      loadMotoboyData();
    }
  }, [motoboyWeekRef]);

  useEffect(() => {
    if (!showMotoboy) return undefined;

    const intervalId = window.setInterval(() => {
      loadMotoboyLocation();
    }, 10000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [showMotoboy]);

  const saveMotoboyConfig = async () => {
    const newConfig = {
      calculationMode: clientProfile.motoboyFeesOnly || editingConfig.calculationMode === 'fees_only'
        ? 'fees_only'
        : 'fixed_plus_fees',
      minimumFixedPay: Number(editingConfig.minimumFixedPay) || 0,
      dailyFixedRate: Number(editingConfig.dailyFixedRate) || 0,
      minimumDeliveriesThreshold: Number(editingConfig.minimumDeliveriesThreshold) || 0,
    };
    const result = await api.motoboy.saveConfig(newConfig);
    if (result?.success) {
      const normalizedConfig = {
        ...DEFAULT_MOTOBOY_CONFIG,
        ...result.config,
        calculationMode: result.config?.calculationMode === 'fees_only' ? 'fees_only' : 'fixed_plus_fees',
      };
      setMotoboyConfig(normalizedConfig);
      setShowMotoboyConfig(false);
      loadMotoboyData();
      notifySuccess('Configuração do motoboy salva com sucesso.');
    } else {
      notifyError(result?.error || 'Erro ao salvar configuração.');
    }
  };

  const salesChartData = useMemo(() => {
    const map = new Map();
    reportData.sales.forEach((entry) => {
      const existing = map.get(entry.date) || 0;
      map.set(entry.date, existing + Number(entry.total_sales || 0));
    });
    return Array.from(map.entries())
      .map(([date, total_sales]) => ({ date, total_sales }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [reportData.sales]);

  const itemsByRevenue = useMemo(
    () => [...reportData.items].sort((a, b) => Number(b.total_revenue || 0) - Number(a.total_revenue || 0)),
    [reportData.items]
  );

  const paymentHighlights = useMemo(() => {
    if (!Array.isArray(reportData.payments) || reportData.payments.length === 0) {
      return [];
    }

    return reportData.payments
      .map((payment) => ({
        ...payment,
        label: paymentLabels[payment.payment_method] || payment.payment_method || 'Pagamento',
      }))
      .sort((a, b) => Number(b.total_sales || 0) - Number(a.total_sales || 0));
  }, [reportData.payments]);

  const highlightedPeakHour = useMemo(() => {
    return [...reportData.peakHours].sort((a, b) => Number(b.total_orders || 0) - Number(a.total_orders || 0))[0] || null;
  }, [reportData.peakHours]);

  const todayGoal = reportData.salesGoals?.daily || { current: 0, target: 0 };
  const monthGoal = reportData.salesGoals?.monthly || { current: 0, target: 0 };
  const todayProgress = getProgressPercent(todayGoal.current, todayGoal.target);
  const monthProgress = getProgressPercent(monthGoal.current, monthGoal.target);

  const ticketToday = Number(reportData.ticketOverview?.today?.average_ticket || 0);
  const ticket7Days = Number(reportData.ticketOverview?.last7Days?.average_ticket || 0);
  const ticketMonth = Number(reportData.ticketOverview?.month?.average_ticket || 0);

  return (
    <div className="page page-lowres-aware relatorios-page">
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className="header-icon-box">
            <BarChart3 className="text-accent" size={24} />
          </div>
          <div>
            <h1>Relatórios Analíticos</h1>
            <p className="text-muted">Acompanhe o desempenho do seu delivery em tempo real.</p>
          </div>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={exportToCSV}>
            <Download size={18} style={{ marginRight: '8px' }} />
            Exportar CSV
          </button>
          <button className="btn btn-primary" onClick={openMotoboy}>
            <Bike size={18} style={{ marginRight: '8px' }} />
            Motoboys
          </button>
        </div>
      </div>

      <div className="card mb-20">
        <div className="report-filters">
          <div>
            <label>Data inicial</label>
            <input
              type="date"
              value={filters.start}
              onChange={(event) => setFilters({ ...filters, start: event.target.value })}
            />
          </div>

          <div>
            <label>Data final</label>
            <input
              type="date"
              value={filters.end}
              onChange={(event) => setFilters({ ...filters, end: event.target.value })}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button className="btn btn-primary" onClick={loadReports} disabled={isLoading}>
              {isLoading ? 'Atualizando...' : 'Aplicar filtro'}
            </button>
          </div>
        </div>
      </div>

      <div className="reports-top-cards">
        <div className="report-mini-card">
          <div className="card-lbl">Pedidos</div>
          <div className="card-val">{summary.totalOrders}</div>
        </div>
        <div className="report-mini-card">
          <div className="card-lbl">Total de vendas</div>
          <div className="card-val text-accent">{formatCurrency(summary.totalSales)}</div>
        </div>
        <div className="report-mini-card">
          <div className="card-lbl">Ticket médio</div>
          <div className="card-val">{formatCurrency(summary.averageTicket)}</div>
        </div>
        <div className="report-mini-card">
          <div className="card-lbl">Delivery</div>
          <div className="card-val" style={{ color: 'var(--accent-2)' }}>{formatCurrency(summary.deliverySales)}</div>
        </div>
      </div>

      <div className="card mb-24">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          <DollarSign size={20} className="text-accent" />
          <h3 style={{ margin: 0 }}>Meios de pagamento do período</h3>
        </div>

        {paymentHighlights.length === 0 ? (
          <div className="ui-empty-state" style={{ padding: '24px' }}>
            <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>💳</div>
            <h4>Nenhum pagamento registrado nesse período</h4>
          </div>
        ) : (
          <div className="payment-top-grid">
            {paymentHighlights.map((payment) => (
              <div className="payment-top-card" key={payment.payment_method}>
                <div className="card-lbl">{payment.label}</div>
                <div className="card-val">{formatCurrency(payment.total_sales)}</div>
                <div className="field-helper" style={{ marginTop: '6px' }}>
                  {payment.total_orders} pedido(s)
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-3 mb-24" style={{ gap: '24px' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Target size={20} className="text-accent" />
            <h3 style={{ margin: 0 }}>Meta de faturamento</h3>
          </div>

          <div>
            <div className="flex-between" style={{ marginBottom: '8px' }}>
              <strong>Meta diária</strong>
              <span>{formatCurrency(todayGoal.current)} / {formatCurrency(todayGoal.target)}</span>
            </div>
            <div style={{ height: '10px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div style={{ width: `${todayProgress}%`, height: '100%', background: 'var(--accent)', borderRadius: '999px' }} />
            </div>
            <div className="field-helper" style={{ marginTop: '6px' }}>{todayProgress.toFixed(0)}% concluído hoje</div>
          </div>

          <div>
            <div className="flex-between" style={{ marginBottom: '8px' }}>
              <strong>Meta mensal</strong>
              <span>{formatCurrency(monthGoal.current)} / {formatCurrency(monthGoal.target)}</span>
            </div>
            <div style={{ height: '10px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div style={{ width: `${monthProgress}%`, height: '100%', background: 'var(--success)', borderRadius: '999px' }} />
            </div>
            <div className="field-helper" style={{ marginTop: '6px' }}>{monthProgress.toFixed(0)}% do mês atual</div>
          </div>

          <form onSubmit={saveMonthlyTarget} style={{ display: 'grid', gap: '10px' }}>
            <div>
              <label>Alterar meta mensal</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={monthlyTargetDraft}
                onChange={(event) => setMonthlyTargetDraft(event.target.value)}
                placeholder="Ex: 15000"
              />
            </div>
            <button className="btn btn-secondary" type="submit" disabled={isSavingGoals}>
              {isSavingGoals ? 'Salvando...' : 'Salvar meta'}
            </button>
          </form>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <DollarSign size={20} className="text-accent" />
            <h3 style={{ margin: 0 }}>Ticket médio inteligente</h3>
          </div>

          <div className="flex-between">
            <span>Hoje</span>
            <strong>{formatCurrency(ticketToday)}</strong>
          </div>
          <div className="flex-between">
            <span>Últimos 7 dias</span>
            <strong>{formatCurrency(ticket7Days)}</strong>
          </div>
          <div className="flex-between">
            <span>Mês atual</span>
            <strong>{formatCurrency(ticketMonth)}</strong>
          </div>

          <div className="field-helper">
            Visão rápida do valor médio por pedido para acompanhar a saúde do seu delivery.
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Clock3 size={20} className="text-accent" />
            <h3 style={{ margin: 0 }}>Horário de pico</h3>
          </div>

          <div style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--title-text)', lineHeight: 1 }}>
            {highlightedPeakHour ? highlightedPeakHour.label : '--'}
          </div>
          <div className="field-helper">
            {highlightedPeakHour
              ? `${highlightedPeakHour.total_orders} pedidos e ${formatCurrency(highlightedPeakHour.total_sales)} faturados no melhor horário do período.`
              : 'Ainda não há pedidos suficientes para destacar um pico.'}
          </div>

          <div className="flex-between">
            <span>Faixa mais forte</span>
            <strong>{highlightedPeakHour ? `${highlightedPeakHour.label} às ${String((highlightedPeakHour.hour + 1) % 24).padStart(2, '0')}h` : '--'}</strong>
          </div>
        </div>
      </div>

      <div className="card mb-24">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          <TrendingUp size={20} className="text-accent" />
          <h3 style={{ margin: 0 }}>Comparativo por período</h3>
        </div>

        <div className="app-scroll-area">
          <table>
            <thead>
              <tr>
                <th>Período</th>
                <th>Atual</th>
                <th>Anterior</th>
                <th>Pedidos</th>
                <th>Variação</th>
              </tr>
            </thead>
            <tbody>
              {reportData.periodComparison.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="ui-empty-state" style={{ padding: '30px' }}>
                      <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>📈</div>
                      <h4>Nenhum comparativo disponível</h4>
                    </div>
                  </td>
                </tr>
              ) : (
                reportData.periodComparison.map((period) => (
                  <tr key={period.key}>
                    <td>
                      <strong>{period.label}</strong>
                      <div className="field-helper" style={{ marginTop: '4px' }}>
                        {formatLocalDate(period.currentStart)} até {formatLocalDate(period.currentEnd)}
                      </div>
                    </td>
                    <td>{formatCurrency(period.current?.total_sales)}</td>
                    <td>{formatCurrency(period.previous?.total_sales)}</td>
                    <td>
                      {Number(period.current?.total_orders || 0)} / {Number(period.previous?.total_orders || 0)}
                    </td>
                    <td style={{ color: getGrowthTone(period.growthPercent), fontWeight: 800 }}>
                      {getGrowthLabel(period.growthPercent)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-2 mb-24" style={{ gap: '24px' }}>
        <div className="card" style={{ height: '350px' }}>
          <h3 className="mb-20">Faturamento diário</h3>
          {salesChartData.length === 0 ? (
            <div className="chart-empty-state">
              <div className="ui-empty-state-icon" style={{ fontSize: '34px' }}>📈</div>
              <h4>Sem vendas no período</h4>
              <p className="field-helper">Escolha outro intervalo ou aguarde novas vendas para visualizar o gráfico.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={salesChartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                <XAxis dataKey="date" tickFormatter={formatLocalDate} fontSize={12} tick={{ fill: 'var(--muted)' }} />
                <YAxis fontSize={12} tick={{ fill: 'var(--muted)' }} tickFormatter={(val) => `R$ ${val}`} />
                <Tooltip
                  formatter={(val) => formatCurrency(val)}
                  labelFormatter={formatLocalDate}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="total_sales" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card" style={{ height: '350px' }}>
          <h3 className="mb-20">Horários de pico</h3>
          {reportData.peakHours.every((entry) => Number(entry.total_orders || 0) === 0) ? (
            <div className="chart-empty-state">
              <div className="ui-empty-state-icon" style={{ fontSize: '34px' }}>🕒</div>
              <h4>Sem pedidos para mapear pico</h4>
              <p className="field-helper">Quando houver vendas, o sistema mostrará os horários mais fortes aqui.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={reportData.peakHours}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                <XAxis dataKey="label" fontSize={12} tick={{ fill: 'var(--muted)' }} />
                <YAxis fontSize={12} tick={{ fill: 'var(--muted)' }} allowDecimals={false} />
                <Tooltip
                  formatter={(value, name, payload) => {
                    if (name === 'Pedidos') return [value, name];
                    return [formatCurrency(payload?.payload?.total_sales), 'Faturamento'];
                  }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="total_orders" name="Pedidos" fill="var(--accent-2)" radius={[4, 4, 0, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-2 mb-24" style={{ gap: '24px' }}>
        <div className="card" style={{ height: '350px' }}>
          <h3 className="mb-20">Formas de pagamento</h3>
          {reportData.payments.length === 0 ? (
            <div className="chart-empty-state">
              <div className="ui-empty-state-icon" style={{ fontSize: '34px' }}>💳</div>
              <h4>Nenhum pagamento no período</h4>
              <p className="field-helper">Os meios de pagamento aparecerão aqui assim que existirem vendas.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="90%">
              <PieChart>
                <Pie
                  data={reportData.payments}
                  dataKey="total_sales"
                  nameKey="payment_method"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                >
                  {reportData.payments.map((entry, index) => (
                    <Cell key={`cell-${entry.payment_method}-${index}`} fill={['#8C52FF', '#5A7CFF', '#FFB444', '#FF4477', '#34C759'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend verticalAlign="bottom" height={36} formatter={(value) => paymentLabels[value] || value} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3>Vendas por dia</h3>

          <div className="app-scroll-area" style={{ maxHeight: '360px' }}>
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Tipo</th>
                  <th>Pedidos</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {reportData.sales.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <div className="ui-empty-state" style={{ padding: '30px' }}>
                        <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>📅</div>
                        <h4>Sem vendas registradas</h4>
                      </div>
                    </td>
                  </tr>
                ) : (
                  reportData.sales.map((sale, index) => (
                    <tr key={`${sale.date}-${sale.order_type}-${index}`}>
                      <td>{formatLocalDate(sale.date)}</td>
                      <td>{sale.order_type === 'delivery' ? 'Delivery' : 'Balcão'}</td>
                      <td>{sale.total_orders}</td>
                      <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatCurrency(sale.total_sales)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-3" style={{ gap: '24px', marginBottom: '24px' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3>Produtos mais vendidos</h3>

          <div className="app-scroll-area" style={{ maxHeight: '360px' }}>
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Qtd</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {reportData.items.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <div className="ui-empty-state" style={{ padding: '30px' }}>
                        <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>📦</div>
                        <h4>Nenhum item vendido</h4>
                      </div>
                    </td>
                  </tr>
                ) : (
                  reportData.items.map((item, index) => (
                    <tr key={`${item.product_name}-${index}`}>
                      <td>{item.product_name}</td>
                      <td>{item.total_quantity}</td>
                      <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatCurrency(item.total_revenue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3>Produtos por faturamento</h3>

          <div className="app-scroll-area" style={{ maxHeight: '360px' }}>
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Qtd</th>
                  <th style={{ textAlign: 'right' }}>Faturamento</th>
                </tr>
              </thead>
              <tbody>
                {itemsByRevenue.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <div className="ui-empty-state" style={{ padding: '30px' }}>
                        <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>💰</div>
                        <h4>Sem dados de faturamento</h4>
                      </div>
                    </td>
                  </tr>
                ) : (
                  itemsByRevenue.map((item, index) => (
                    <tr key={`${item.product_name}-revenue-${index}`}>
                      <td>{item.product_name}</td>
                      <td>{item.total_quantity}</td>
                      <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatCurrency(item.total_revenue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3>Clientes recorrentes</h3>

          <div className="app-scroll-area" style={{ maxHeight: '360px' }}>
            <table>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Pedidos</th>
                  <th>Última compra</th>
                </tr>
              </thead>
              <tbody>
                {reportData.recurringCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <div className="ui-empty-state" style={{ padding: '30px' }}>
                        <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>👤</div>
                        <h4>Nenhum cliente recorrente</h4>
                      </div>
                    </td>
                  </tr>
                ) : (
                  reportData.recurringCustomers.map((customer, index) => {
                    const daysSince = getDaysSince(customer.last_order_date);
                    return (
                      <tr key={`${customer.customer_name}-${customer.customer_phone}-${index}`}>
                        <td>
                          <strong>{customer.customer_name || 'Cliente sem nome'}</strong>
                          <div className="field-helper" style={{ marginTop: '4px' }}>
                            {formatPhone(customer.customer_phone)} • {formatCurrency(customer.total_spent_period)} no período
                          </div>
                        </td>
                        <td>{customer.total_orders_period}</td>
                        <td>
                          {customer.last_order_date ? formatLocalDate(customer.last_order_date) : '-'}
                          <div className="field-helper" style={{ marginTop: '4px' }}>
                            {daysSince === null ? 'Sem histórico' : daysSince === 0 ? 'Comprou hoje' : `${daysSince} dia(s) sem comprar`}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', marginBottom: '24px' }}>
        <h3>Meios de pagamento</h3>

        <div className="app-scroll-area" style={{ maxHeight: '320px' }}>
          <table>
            <thead>
              <tr>
                <th>Método</th>
                <th>Pedidos</th>
                <th style={{ textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {reportData.payments.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <div className="ui-empty-state" style={{ padding: '30px' }}>
                      <div className="ui-empty-state-icon" style={{ fontSize: '32px' }}>💳</div>
                      <h4>Nenhum pagamento</h4>
                    </div>
                  </td>
                </tr>
              ) : (
                reportData.payments.map((payment, index) => (
                  <tr key={`${payment.payment_method}-${index}`}>
                    <td>{paymentLabels[payment.payment_method] || payment.payment_method}</td>
                    <td>{payment.total_orders}</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatCurrency(payment.total_sales)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showMotoboy ? (
        <div className="modal-overlay" onClick={() => setShowMotoboy(false)}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '780px' }}>
            <div className="modal-header">
              <h2>Fechamento Semanal do Motoboy</h2>
              <button className="close-btn" onClick={() => setShowMotoboy(false)}>×</button>
            </div>

            <div className="flex-between mb-20">
              <button className="btn btn-secondary" onClick={() => navigateMotoboyWeek(-1)}>
                ← Anterior
              </button>
              <div style={{ textAlign: 'center' }}>
                <strong>{formatLocalDate(motoboyWeek.start)} — {formatLocalDate(motoboyWeek.end)}</strong>
                <div className="field-helper" style={{ marginTop: '4px' }}>Quarta a Domingo</div>
              </div>
              <button className="btn btn-secondary" onClick={() => navigateMotoboyWeek(1)}>
                Próxima →
              </button>
            </div>

            <div className="motoboy-tracking-card">
              <div className="motoboy-tracking-info">
                <div className="flex-between" style={{ alignItems: 'flex-start', gap: '12px' }}>
                  <div>
                    <h3>
                      <LocateFixed size={18} /> Rastreamento em tempo real
                    </h3>
                    <p>
                      A posição aparece aqui quando o app do motoboy sincroniza a localização.
                    </p>
                  </div>
                  <button className="btn btn-secondary" onClick={loadMotoboyLocation} disabled={isLoadingMotoboyLocation}>
                    <RefreshCcw size={16} />
                    {isLoadingMotoboyLocation ? 'Atualizando...' : 'Atualizar'}
                  </button>
                </div>

                {motoboyLocation ? (
                  <div className="motoboy-tracking-grid">
                    <div>
                      <span>Status</span>
                      <strong className={motoboyLocationFresh ? 'tracking-online' : 'tracking-waiting'}>
                        {motoboyLocationFresh ? 'Online agora' : 'Última posição'}
                      </strong>
                    </div>
                    <div>
                      <span>Aparelho</span>
                      <strong>{motoboyLocation.deviceName || 'Celular do motoboy'}</strong>
                    </div>
                    <div>
                      <span>Atualizado</span>
                      <strong>
                        {new Date(motoboyLocation.receivedAt || motoboyLocation.sentAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </strong>
                    </div>
                    <div>
                      <span>Precisão</span>
                      <strong>{motoboyLocation.accuracy ? `${Math.round(motoboyLocation.accuracy)}m` : '-'}</strong>
                    </div>
                  </div>
                ) : (
                  <div className="motoboy-tracking-empty">
                    Nenhuma localização recebida ainda. Peça para o motoboy tocar em “Sincronizar agora” no app.
                  </div>
                )}

                {motoboyLocationError ? <div className="message error">{motoboyLocationError}</div> : null}
              </div>

              <div className="motoboy-map-frame">
                {hasMotoboyCoordinates ? (
                  <div className="motoboy-live-map" role="img" aria-label="Mapa visual da posição atual do motoboy">
                    <div className="map-grid-lines" />
                    <div className="map-road map-road-a" />
                    <div className="map-road map-road-b" />
                    <div className="map-road map-road-c" />
                    <div className="motoboy-map-marker">
                      <span />
                      <MapPin size={34} />
                    </div>
                    <div className="motoboy-map-card">
                      <strong>Posição recebida</strong>
                      <span>{motoboyLat.toFixed(6)}, {motoboyLng.toFixed(6)}</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => window.open(motoboyGoogleMapsUrl, '_blank', 'noopener,noreferrer')}
                      >
                        Abrir no Google Maps
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="motoboy-map-placeholder">
                    <MapPin size={34} />
                    Aguardando primeira localização
                  </div>
                )}
              </div>
            </div>

            {isLoadingMotoboy ? (
              <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '24px 0' }}>Carregando...</p>
            ) : (
              <>
                <div className="app-scroll-area">
                  <table>
                    <thead>
                      <tr>
                        <th>Dia</th>
                        <th>Data</th>
                        <th>Entregas</th>
                        <th>Taxas</th>
                        <th>Regra</th>
                        <th style={{ textAlign: 'right' }}>Pagar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {motoboyDays.map((day) => (
                        <tr key={day.date} style={{ opacity: day.deliveries > 0 ? 1 : 0.4 }}>
                          <td><strong>{DAY_LABELS[day.dayOfWeek]}</strong></td>
                          <td>{formatLocalDate(day.date)}</td>
                          <td>{day.deliveries}</td>
                          <td>{formatCurrency(day.fees)}</td>
                          <td style={{ fontSize: '12px', color: 'var(--muted)' }}>{day.ruleLabel}</td>
                          <td style={{ textAlign: 'right' }}><strong>{formatCurrency(day.pay)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="card mt-20" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '6px' }}>
                    {motoboyTotalDeliveries} entregas &middot; {formatCurrency(motoboyTotalFees)} em taxas de entrega
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 900, color: 'var(--success)' }}>
                    Total: {formatCurrency(motoboyTotal)}
                  </div>
                  <div className="field-helper" style={{ marginTop: '4px' }}>
                    Valor a pagar na semana {formatLocalDate(motoboyWeek.start)} — {formatLocalDate(motoboyWeek.end)}
                  </div>
                </div>

                <div className="card mt-20">
                  <div className="flex-between mb-20">
                    <div>
                      <h3>Relatório diário de entregas</h3>
                      <div className="field-helper">
                        Endereços entregues e taxa cobrada em cada rota.
                      </div>
                    </div>
                    <div className="flex" style={{ justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary" onClick={() => openMotoboyManualModal('tip')}>
                        <Gift size={16} /> Caixinha
                      </button>
                      <button className="btn btn-primary" onClick={() => openMotoboyManualModal('external_route')}>
                        <PlusCircle size={16} /> Rota por fora
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-4 mb-20">
                    <div className="card" style={{ padding: '12px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
                      <div className="field-helper">Data</div>
                      <input
                        type="date"
                        value={selectedMotoboyDate}
                        onChange={(event) => selectMotoboyDay(event.target.value)}
                      />
                    </div>
                    <div className="card" style={{ padding: '12px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
                      <div className="field-helper">Entregas</div>
                      <strong style={{ fontSize: '22px' }}>{selectedDayRouteCount}</strong>
                    </div>
                    <div className="card" style={{ padding: '12px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
                      <div className="field-helper">Taxas</div>
                      <strong style={{ fontSize: '22px' }}>{formatCurrency(selectedDayDeliveryTotal)}</strong>
                    </div>
                    <div className="card" style={{ padding: '12px', background: 'var(--bg)', borderColor: 'var(--line)' }}>
                      <div className="field-helper">Caixinhas</div>
                      <strong style={{ fontSize: '22px' }}>{formatCurrency(selectedDayTipTotal)}</strong>
                    </div>
                  </div>

                  <div className="tabs mb-20" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '8px' }}>
                    {motoboyDays.map((day) => (
                      <button
                        key={day.date}
                        type="button"
                        className={`tab ${selectedMotoboyDate === day.date ? 'active' : ''}`}
                        onClick={() => selectMotoboyDay(day.date)}
                        style={{ fontSize: '12px' }}
                      >
                        {DAY_LABELS[day.dayOfWeek]}<br />
                        {formatLocalDate(day.date)}
                      </button>
                    ))}
                  </div>

                  <div className="app-scroll-area" style={{ maxHeight: '260px' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Origem</th>
                          <th>Endereço</th>
                          <th>Taxa</th>
                          <th>Caixinha</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {motoboyDayDetails.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ color: 'var(--muted)' }}>
                              Nenhuma entrega registrada neste dia.
                            </td>
                          </tr>
                        ) : (
                          motoboyDayDetails.map((entry, index) => (
                            <tr key={`${entry.source_type}-${entry.order_id || index}`}>
                              <td>
                                <strong>
                                  {entry.source_type === 'order'
                                    ? `Pedido #${entry.order_id}`
                                    : entry.source_type === 'tip'
                                      ? 'Caixinha'
                                      : `Rota ${entry.source || 'externa'}`}
                                </strong>
                                {entry.customer_name ? <div className="field-helper">{entry.customer_name}</div> : null}
                              </td>
                              <td>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  <MapPin size={14} /> {entry.address || entry.notes || '-'}
                                </span>
                              </td>
                              <td>{formatCurrency(entry.delivery_fee)}</td>
                              <td>{formatCurrency(entry.tip_amount)}</td>
                              <td><strong>{formatCurrency(Number(entry.delivery_fee || 0) + Number(entry.tip_amount || 0))}</strong></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {motoboyDayDetails.length > 0 ? (
                        <tfoot>
                          <tr>
                            <td colSpan={2}><strong>Total do dia</strong></td>
                            <td><strong>{formatCurrency(selectedDayDeliveryTotal)}</strong></td>
                            <td><strong>{formatCurrency(selectedDayTipTotal)}</strong></td>
                            <td><strong>{formatCurrency(selectedDayDeliveryTotal + selectedDayTipTotal)}</strong></td>
                          </tr>
                        </tfoot>
                      ) : null}
                    </table>
                  </div>
                </div>
              </>
            )}

            <div className="mt-20">
              <button
                className="btn btn-secondary"
                style={{ width: '100%' }}
                onClick={() => setShowMotoboyConfig(!showMotoboyConfig)}
              >
                {showMotoboyConfig ? 'Fechar configuração' : 'Configurar cálculo do motoboy'}
              </button>

              {showMotoboyConfig ? (
                <div className="card mt-20">
                  <h3>Configuração</h3>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
                    Escolha a regra desse cliente. Você pode manter a diária fixa com taxas ou usar apenas as taxas de entrega.
                  </div>

                  <div className="mb-20">
                    <label>Modo de cálculo</label>
                    <select
                      value={editingConfig.calculationMode}
                      onChange={(event) => setEditingConfig({ ...editingConfig, calculationMode: event.target.value })}
                      disabled={clientProfile.lockMotoboyCalculationMode}
                    >
                      {!clientProfile.lockMotoboyCalculationMode ? (
                        <option value="fixed_plus_fees">Diária fixa + taxas</option>
                      ) : null}
                      <option value="fees_only">Somente taxas de entrega</option>
                    </select>
                  </div>

                  {clientProfile.lockMotoboyCalculationMode ? (
                    <div className="card" style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
                      Esta versão do sistema foi travada para calcular o motoboy somente pelas taxas de entrega.
                    </div>
                  ) : null}

                  {editingConfig.calculationMode === 'fixed_plus_fees' ? (
                    <>
                      <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
                        Qua/Qui: se a diária mais as taxas do dia não atingir o mínimo, paga o mínimo. Se atingir ou passar, paga diária + taxas. Sex/Sáb/Dom continuam com diária + taxas.
                      </div>

                      <div className="mb-20">
                        <label>Valor mínimo garantido — Qua/Qui (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingConfig.minimumFixedPay}
                          onChange={(event) => setEditingConfig({ ...editingConfig, minimumFixedPay: event.target.value })}
                        />
                      </div>

                      <div className="mb-20">
                        <label>Diária fixa que soma com as taxas (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingConfig.dailyFixedRate}
                          onChange={(event) => setEditingConfig({ ...editingConfig, dailyFixedRate: event.target.value })}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="card" style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
                      Nesse modo, o sistema ignora diária fixa e garantia mínima. O total pago ao motoboy será apenas a soma das taxas de entrega do período.
                    </div>
                  )}

                  <button className="btn btn-success" style={{ width: '100%' }} onClick={saveMotoboyConfig}>
                    Salvar configuração
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {showMotoboyManualModal ? (
        <div className="modal-overlay" onClick={closeMotoboyManualModal}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <h2>Lançamento manual</h2>
              <button className="close-btn" onClick={closeMotoboyManualModal}>×</button>
            </div>

            <form onSubmit={saveMotoboyManualEntry} className="grid">
              <div className="grid grid-2">
                <div>
                  <label>Tipo</label>
                  <select
                    value={manualMotoboyEntry.kind}
                    onChange={(event) => setManualMotoboyEntry({
                      ...manualMotoboyEntry,
                      kind: event.target.value,
                      source: event.target.value === 'external_route' ? manualMotoboyEntry.source || '99' : '',
                    })}
                  >
                    <option value="external_route">Rota por fora</option>
                    <option value="tip">Caixinha</option>
                  </select>
                </div>

                <div>
                  <label>Data</label>
                  <input
                    type="date"
                    value={manualMotoboyEntry.entry_date}
                    onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, entry_date: event.target.value })}
                    required
                  />
                </div>
              </div>

              {manualMotoboyEntry.kind === 'external_route' ? (
                <>
                  <div>
                    <label>Origem</label>
                    <input
                      type="text"
                      value={manualMotoboyEntry.source}
                      onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, source: event.target.value })}
                      placeholder="Ex: 99, iFood, entrega avulsa"
                    />
                  </div>

                  <div>
                    <label>Endereço entregue</label>
                    <input
                      type="text"
                      value={manualMotoboyEntry.address}
                      onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, address: event.target.value })}
                      placeholder="Rua, número, bairro"
                      required
                    />
                  </div>

                  <div className="grid grid-2">
                    <div>
                      <label>Taxa da entrega (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={manualMotoboyEntry.delivery_fee}
                        onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, delivery_fee: event.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label>Caixinha (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={manualMotoboyEntry.tip_amount}
                        onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, tip_amount: event.target.value })}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label>Valor da caixinha (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={manualMotoboyEntry.tip_amount}
                    onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, tip_amount: event.target.value })}
                    required
                  />
                </div>
              )}

              <div>
                <label>Observação</label>
                <textarea
                  rows={3}
                  value={manualMotoboyEntry.notes}
                  onChange={(event) => setManualMotoboyEntry({ ...manualMotoboyEntry, notes: event.target.value })}
                  placeholder="Opcional"
                />
              </div>

              <div className="flex" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={closeMotoboyManualModal}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Salvar lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Relatorios;
