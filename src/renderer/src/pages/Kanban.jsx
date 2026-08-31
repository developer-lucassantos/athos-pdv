import React, { useEffect, useState } from 'react';

import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Printer,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { notify, notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function formatCep(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);

  if (digits.length <= 5) {
    return digits;
  }

  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function formatDistance(value) {
  return `${Number(value || 0).toFixed(2).replace('.', ',')} km`;
}

function formatPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return 'Não informado';
  if (digits.length <= 10) {
    return digits.replace(/(\d{2})(\d{4})(\d+)/, '($1) $2-$3');
  }
  return digits.replace(/(\d{2})(\d{5})(\d+)/, '($1) $2-$3');
}

function formatOrderTime(value) {
  if (!value) return '--:--';
  return new Date(`${value}Z`).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPrintableText(value) {
  return escapeHtml(value).replace(/\r?\n/g, '<br/>');
}

function buildKitchenOrderHtml(order) {
  const paymentLabels = {
    dinheiro: 'Dinheiro',
    cartao_credito: 'Cartao de credito',
    cartao_debito: 'Cartao de debito',
    pix: 'PIX',
  };

  const numericTotal = Number(order.total || 0);
  const numericChangeFor = Number(order.change_for || 0);
  const calculatedChange = numericChangeFor > numericTotal ? (numericChangeFor - numericTotal) : 0;
  const paymentLabel = escapeHtml(paymentLabels[order.payment_method] || order.payment_method || '-');
  const hasItems = Array.isArray(order.items) && order.items.length > 0;
  const itemsList = (order.items || [])
    .map(
      (item) => `
        <div class="item-row">
          <div class="item-main">
            <div class="item-head">
              <span class="item-qty">${item.quantity}x</span>
              <span class="item-name">${escapeHtml(item.product_name)}</span>
            </div>
            <strong class="item-total">${formatCurrency(item.total)}</strong>
          </div>
          ${item.border_name ? `<div class="item-highlight">Borda recheada: ${escapeHtml(item.border_name)}</div>` : ''}
          ${item.product_description ? `<div class="item-sub">${formatPrintableText(item.product_description)}</div>` : ''}
          ${item.observations ? `<div class="item-sub">Obs: ${formatPrintableText(item.observations)}</div>` : ''}
        </div>
      `
    )
    .join('');

  return `
    <html>
      <head>
        <title>Comanda Cozinha - Pedido #${order.id}</title>
        <style>
          * { box-sizing: border-box; }
          @page { margin: 0; }
          html, body { width: 100%; margin: 0; padding: 0; }
          body { font-family: Arial, Helvetica, sans-serif; padding: 0; font-size: 11.2px; line-height: 1.24; color: #000; overflow-wrap: anywhere; word-break: break-word; }
          .ticket { width: calc(100% - 3.2mm); max-width: calc(100% - 3.2mm); margin: 0 auto; padding: 0.9mm 0; }
          .header { border: 1px solid #000; padding: 3px 3px 4px; text-align: center; margin-bottom: 4px; }
          .brand-row { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
          .title { font-size: 12px; font-weight: 800; text-transform: uppercase; text-align: left; }
          .model-tag { font-size: 9px; font-weight: 800; border: 1px solid #000; padding: 1px 3px; white-space: nowrap; }
          .order-id { border: 1px solid #000; display: inline-block; padding: 2px 6px; font-size: 16px; font-weight: 900; margin: 4px 0 3px; }
          .meta { font-size: 10px; }
          .section { border: 1px solid #000; margin-bottom: 4px; }
          .section-title { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 2px 3px; border-bottom: 1px solid #000; text-align: center; }
          .section-body { padding: 3px; }
          .item-row { border: 1px solid #000; padding: 3px; margin-bottom: 3px; }
          .item-main { display: grid; grid-template-columns: 1fr auto; column-gap: 4px; align-items: start; }
          .item-head { display: flex; align-items: baseline; gap: 4px; }
          .item-name { display: block; font-size: 12.8px; line-height: 1.17; font-weight: 800; text-align: left; }
          .item-qty { font-size: 15px; font-weight: 900; }
          .item-total { display: block; font-size: 11.8px; text-align: right; margin-top: 0; white-space: nowrap; }
          .item-highlight { margin-top: 3px; border: 1px solid #000; padding: 2px 3px; font-size: 12.4px; line-height: 1.17; font-weight: 900; text-align: left; }
          .item-sub { font-size: 9.8px; margin-top: 2px; }
          .kitchen-note { margin-top: 4px; border: 1px solid #000; padding: 3px; }
          .kitchen-note-title { font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; text-align: center; }
          .kitchen-note-value { font-size: 13.4px; font-weight: 900; line-height: 1.2; text-align: left; }
          .empty { border: 1px dashed #000; padding: 6px 3px; text-align: center; font-size: 10px; }
          .info-line { margin: 2px 0; font-size: 10.8px; }
          .address-box { border: 1px solid #000; padding: 4px; margin: 4px 0 2px; }
          .address-title { font-size: 9.8px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; text-align: center; }
          .address-line { font-size: 14px; font-weight: 900; line-height: 1.2; text-align: center; }
          .money-row { border: 1px solid #000; padding: 2px 3px; margin-bottom: 3px; }
          .money-label { font-size: 10px; font-weight: 700; text-align: left; }
          .money-value { display: block; width: 100%; text-align: center; font-size: 12px; font-weight: 800; margin-top: 1px; }
          .money-total .money-label { font-size: 10.6px; }
          .money-total .money-value { font-size: 15px; font-weight: 900; }
          .money-instruction { border: 2px solid #000; padding: 3px; text-align: center; margin-top: 4px; }
          .money-instruction-label { font-size: 9.8px; font-weight: 700; text-transform: uppercase; }
          .money-instruction-value { font-size: 13.2px; font-weight: 900; margin-top: 1px; }
        </style>
      </head>
      <body>
        <div class="ticket">
          <div class="header">
            <div class="brand-row">
              <div class="title">Athos • Producao</div>
              <div class="model-tag">MODELO 2</div>
            </div>
            <div class="order-id">Pedido #${order.id}</div>
            <div class="meta">${new Date(`${order.created_at}Z`).toLocaleString('pt-BR')}</div>
            <div class="meta">${order.order_type === 'delivery' ? 'Delivery' : 'Balcao'}</div>
          </div>

          <div class="section">
            <div class="section-title">Cozinha • Pedido a Preparar</div>
            <div class="section-body">
              ${hasItems ? itemsList : '<div class="empty">Sem itens para producao</div>'}
              ${order.notes
                ? `
                  <div class="kitchen-note">
                    <div class="kitchen-note-title">Obs gerais da cozinha</div>
                    <div class="kitchen-note-value">${formatPrintableText(order.notes)}</div>
                  </div>
                `
                : ''}
            </div>
          </div>

          <div class="section">
            <div class="section-title">${order.order_type === 'delivery' ? 'Motoboy • Entrega' : 'Cliente • Balcao'}</div>
            <div class="section-body">
              <div class="info-line">Nome: ${escapeHtml(order.customer_name || 'Nao informado')}</div>
              <div class="info-line">Telefone: ${escapeHtml(order.customer_phone || 'Nao informado')}</div>
              ${order.customer_cep ? `<div class="info-line">CEP: ${formatCep(order.customer_cep)}</div>` : ''}
              ${order.order_type === 'delivery'
                ? `
                  <div class="address-box">
                    <div class="address-title">Endereco para entrega</div>
                    <div class="address-line">${escapeHtml(order.address || 'Nao informado')}</div>
                  </div>
                `
                : '<div class="info-line"><strong>Retirada no balcao</strong></div>'}
            </div>
          </div>

          <div class="section">
            <div class="section-title">Resumo Financeiro</div>
            <div class="section-body">
              <div class="money-row">
                <div class="money-label">Pagamento</div>
                <div class="money-value">${paymentLabel}</div>
              </div>
              ${order.order_type === 'delivery'
                ? `
                  <div class="money-row">
                    <div class="money-label">Taxa de entrega</div>
                    <div class="money-value">${formatCurrency(order.delivery_fee || 0)}</div>
                  </div>
                `
                : ''}
              <div class="money-row money-total">
                <div class="money-label">Total</div>
                <div class="money-value">${formatCurrency(order.total)}</div>
              </div>
              ${order.change_for
                ? `
                  <div class="money-row">
                    <div class="money-label">Troco para</div>
                    <div class="money-value">${formatCurrency(order.change_for)}</div>
                  </div>
                `
                : ''}
              <div class="money-instruction">
                <div class="money-instruction-label">Cobrar do cliente</div>
                <div class="money-instruction-value">${formatCurrency(order.total)} • ${paymentLabel}</div>
              </div>
              ${calculatedChange > 0
                ? `
                  <div class="money-instruction">
                    <div class="money-instruction-label">Entregar de troco</div>
                    <div class="money-instruction-value">${formatCurrency(calculatedChange)}</div>
                  </div>
                `
                : ''}
            </div>
          </div>
        </div>
      </body>
    </html>
  `;
}

const STATUS_META = {
  preparing: {
    label: 'Em produção',
    icon: ChefHat,
    columnLabel: 'Receba pedidos e acompanhe o preparo em tempo real.',
    emptyLabel: 'Nenhum pedido em produção',
    nextActionLabel: 'Avançar pedido',
    nextActionStatus: 'ready',
  },
  ready: {
    label: 'Prontos para entrega',
    icon: CheckCircle2,
    columnLabel: 'Separe os pedidos concluídos para retirada ou saída.',
    emptyLabel: 'Nenhum pedido pronto',
    nextActionLabel: 'Saiu para entrega',
    nextActionStatus: 'delivering',
  },
  delivering: {
    label: 'Em rota',
    icon: Bike,
    columnLabel: 'Finalize aqui o que já saiu com motoboy ou retirada.',
    emptyLabel: 'Nenhum pedido em rota',
    nextActionLabel: 'Finalizar pedido',
    nextActionStatus: 'completed',
  },
};

const BOARD_STATUSES = ['preparing', 'ready', 'delivering'];

const PAYMENT_LABELS = {
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  pix: 'PIX',
};

function KanbanCard({ order, onStatusChange, onCancel, onPrint, onEdit, onDragStart, onDragEnd, isDragging }) {
  const [elapsedMinutes, setElapsedMinutes] = useState(0);
  const statusMeta = STATUS_META[order.status] || STATUS_META.preparing;
  const StatusIcon = statusMeta.icon;

  useEffect(() => {
    const updateTimer = () => {
      const createdTime = new Date(`${order.created_at}Z`).getTime();
      const now = Date.now();
      const diffMins = Math.floor((now - createdTime) / 60000);
      setElapsedMinutes(Math.max(0, diffMins));
    };

    updateTimer();
    const interval = setInterval(updateTimer, 10000);
    return () => clearInterval(interval);
  }, [order.created_at]);

  const handleShareWhatsApp = () => {
    let phone = String(order.customer_phone || '').replace(/\D/g, '');
    if (!phone) {
      notifyError('Telefone do cliente não informado.');
      return;
    }

    if (phone.length <= 11) {
      phone = `55${phone}`;
    } else if (phone.startsWith('0')) {
      phone = `55${phone.substring(1)}`;
    }

    const itemsText = (order.items || [])
      .map((item) => `- ${item.quantity}x ${item.product_name}${item.border_name ? ` (${item.border_name})` : ''}`)
      .join('\n');

    const message = `*Athos - Resumo do Pedido #${order.id}*\n\n`
      + `*Itens:*\n${itemsText}\n\n`
      + `*Total:* ${formatCurrency(order.total)}\n`
      + `*Pagamento:* ${PAYMENT_LABELS[order.payment_method] || order.payment_method || 'Não informado'}\n`
      + (order.order_type === 'delivery' ? `*Endereço:* ${order.address}\n` : '*Tipo:* Balcão\n')
      + `*Status:* ${statusMeta.label}\n\n`
      + 'Obrigado pela preferência!';

    const encodedMessage = encodeURIComponent(message);
    window.location.assign(`whatsapp://send?phone=${phone}&text=${encodedMessage}`);
  };

  const itemCount = Array.isArray(order.items) ? order.items.length : 0;
  const firstItem = order.items?.[0];

  return (
    <article
      className={`ops-card ${isDragging ? 'is-dragging' : ''}`}
      draggable
      title="Arraste para mudar o pedido de coluna"
      onDragStart={(event) => {
        if (event.target.closest('button, a, input, select, textarea')) {
          event.preventDefault();
          return;
        }

        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(order.id));
        onDragStart(order.id);
      }}
      onDragEnd={onDragEnd}
    >
      <div className="ops-card-top">
        <div className="ops-card-identity">
          <div className="ops-card-order-icon">
            <StatusIcon size={16} />
          </div>
          <div>
            <div className="ops-card-order-number">Pedido #{order.id}</div>
            <div className="ops-card-order-time">{formatOrderTime(order.created_at)}</div>
          </div>
        </div>

        <div className={`ops-card-timer ${elapsedMinutes >= 40 ? 'is-danger' : elapsedMinutes >= 25 ? 'is-warning' : 'is-normal'}`}>
          <Clock size={13} />
          {elapsedMinutes} min
        </div>
      </div>

      <div className="ops-card-client">
        <strong>{order.customer_name || 'Cliente sem nome'}</strong>
        <span>{order.order_type === 'delivery' ? 'Delivery' : 'Retirada no local'}</span>
      </div>

      <div className="ops-card-tags">
        <span className="ops-tag">{order.order_type === 'delivery' ? 'Entrega' : 'Balcão'}</span>
        <span className="ops-tag">{PAYMENT_LABELS[order.payment_method] || 'Pagamento pendente'}</span>
        {order.customer_phone ? <span className="ops-tag">{formatPhone(order.customer_phone)}</span> : null}
      </div>

      <div className="ops-card-summary">
        <div className="ops-card-summary-row">
          <span>{itemCount} item(ns)</span>
          <strong>{formatCurrency(order.total)}</strong>
        </div>
        {firstItem ? (
          <div className="ops-card-item-preview">
            {firstItem.quantity}x {firstItem.product_name}
            {itemCount > 1 ? ` +${itemCount - 1} item(ns)` : ''}
          </div>
        ) : (
          <div className="ops-card-item-preview">Sem itens cadastrados</div>
        )}
        {order.address ? <div className="ops-card-address">{order.address}</div> : null}
      </div>

      <div className="ops-card-mini-actions">
        <button type="button" className="ops-icon-button" title="Imprimir" onClick={() => onPrint(order)}>
          <Printer size={16} />
        </button>
        <button type="button" className="ops-icon-button" title="WhatsApp" onClick={handleShareWhatsApp}>
          <MessageSquare size={16} />
        </button>
        {order.status === 'preparing' ? (
          <button type="button" className="ops-icon-button" title="Editar" onClick={() => onEdit(order)}>
            <Pencil size={16} />
          </button>
        ) : null}
        <button type="button" className="ops-icon-button is-danger" title="Cancelar" onClick={() => onCancel(order.id)}>
          <Trash2 size={16} />
        </button>
      </div>

      <div className="ops-card-footer">
        <button type="button" className="ops-outline-button" onClick={() => onEdit(order)}>
          Ver pedido
        </button>
        <button
          type="button"
          className="ops-primary-button"
          onClick={() => onStatusChange(order.id, statusMeta.nextActionStatus)}
        >
          {statusMeta.nextActionLabel}
          <ArrowRight size={16} />
        </button>
      </div>
    </article>
  );
}

function KanbanColumn({
  status,
  orders,
  onStatusChange,
  onCancel,
  onPrint,
  onEdit,
  onDropOrder,
  onDragStart,
  onDragEnd,
  dragOverStatus,
  setDragOverStatus,
  draggingOrderId,
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const isDragOver = dragOverStatus === status;

  return (
    <section
      className={`ops-column ${isDragOver ? 'is-drag-over' : ''}`}
      data-status={status}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragOverStatus(status);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setDragOverStatus(null);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragOverStatus(null);
        const draggedOrderId = Number(event.dataTransfer.getData('text/plain'));
        if (Number.isFinite(draggedOrderId)) {
          onDropOrder(draggedOrderId, status);
        }
      }}
    >
      <header className="ops-column-header">
        <div>
          <div className="ops-column-title">
            <Icon size={18} />
            <span>{meta.label}</span>
          </div>
          <p>{meta.columnLabel}</p>
        </div>
        <div className="ops-column-count">{orders.length}</div>
      </header>

      <div className="ops-column-body">
        {orders.length === 0 ? (
          <div className="ops-empty-state">
            <Icon size={28} />
            <strong>{meta.emptyLabel}</strong>
            <span>Aguardando novos movimentos nesta etapa.</span>
          </div>
        ) : (
          orders.map((order) => (
            <KanbanCard
              key={order.id}
              order={order}
              onStatusChange={onStatusChange}
              onCancel={onCancel}
              onPrint={onPrint}
              onEdit={onEdit}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              isDragging={draggingOrderId === order.id}
            />
          ))
        )}
      </div>
    </section>
  );
}

function Kanban() {
  const [orders, setOrders] = useState({
    preparing: [],
    ready: [],
    delivering: [],
  });
  const [editingOrder, setEditingOrder] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [draggingOrderId, setDraggingOrderId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);
  const EditingStatusIcon = STATUS_META[editingOrder?.status]?.icon || ChefHat;

  const paymentOptions = [
    { value: 'dinheiro', label: 'Dinheiro' },
    { value: 'cartao_credito', label: 'Cartão de crédito' },
    { value: 'cartao_debito', label: 'Cartão de débito' },
    { value: 'pix', label: 'PIX' },
  ];

  useEffect(() => {
    loadOrders();
    const interval = setInterval(loadOrders, 15000);
    return () => clearInterval(interval);
  }, []);

  const loadOrders = async () => {
    setIsLoading(true);
    try {
      const allOrders = await api.orders.list();
      const normalized = Array.isArray(allOrders) ? allOrders : [];

      setOrders({
        preparing: normalized.filter((order) => order.status === 'preparing'),
        ready: normalized.filter((order) => order.status === 'ready'),
        delivering: normalized.filter((order) => order.status === 'delivering'),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getOrderById = (orderId) => {
    const allOrders = [...orders.preparing, ...orders.ready, ...orders.delivering];
    return allOrders.find((item) => item.id === orderId) || null;
  };

  const totalInProduction = orders.preparing.length;

  const updateStatus = async (orderId, newStatus, options = {}) => {
    const { silent = true } = options;

    const result = await api.orders.updateStatus(orderId, newStatus);
    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível atualizar o status.');
      return;
    }

    await loadOrders();

    if (!silent) {
      notifySuccess(`Pedido #${orderId} atualizado para ${STATUS_META[newStatus]?.label || newStatus}.`);
    }
  };

  const moveOrderToColumn = async (orderId, targetStatus) => {
    if (!BOARD_STATUSES.includes(targetStatus)) {
      return;
    }

    const currentOrder = getOrderById(orderId);
    if (!currentOrder || currentOrder.status === targetStatus) {
      return;
    }

    await updateStatus(orderId, targetStatus, { silent: true });
  };

  const cancelOrder = async (orderId) => {
    const previous = getOrderById(orderId)?.status || 'preparing';

    if (!window.confirm(`Deseja cancelar o pedido #${orderId}?`)) {
      return;
    }

    const result = await api.orders.updateStatus(orderId, 'cancelled');
    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível cancelar o pedido.');
      return;
    }

    await loadOrders();
    notify({
      type: 'info',
      title: 'Pedido cancelado',
      message: `Pedido #${orderId} foi cancelado.`,
      duration: 7000,
      actionLabel: 'Desfazer',
      onAction: async () => {
        await updateStatus(orderId, previous, {
          allowUndo: false,
          previousStatus: 'cancelled',
          silent: true,
        });
        notifySuccess(`Pedido #${orderId} restaurado com sucesso.`);
      },
    });
  };

  const printKitchenOrder = async (order) => {
    const result = await api.orders.print(buildKitchenOrderHtml(order));
    if (!result?.success) {
      notifyError(`Não foi possível imprimir a comanda do pedido #${order.id}: ${result?.error || 'erro desconhecido'}`);
      return;
    }
    notifySuccess(`Comanda do pedido #${order.id} enviada para impressão.`);
  };

  const closeEditModal = (force = false) => {
    if (isSavingEdit && !force) {
      return;
    }

    setEditingOrder(null);
    setEditDraft(null);
    setEditError('');
  };

  const openEditOrder = (order) => {
    if (!order) {
      return;
    }

    const items = Array.isArray(order.items)
      ? order.items.map((item, index) => ({
          ...item,
          _draft_id: `${item.id || 'novo'}-${index}`,
          quantity: String(Math.max(1, Number(item.quantity || 1))),
          unit_price: String(Number(item.unit_price || 0)),
          product_name: item.product_name || '',
          border_name: item.border_name || '',
          observations: item.observations || '',
        }))
      : [];

    setEditingOrder(order);
    setEditError('');
    setEditDraft({
      customer_name: order.customer_name || '',
      customer_phone: order.customer_phone || '',
      customer_cep: order.customer_cep || '',
      address: order.address || '',
      notes: order.notes || '',
      payment_method: order.payment_method || '',
      change_for: order.change_for === null || order.change_for === undefined ? '' : String(order.change_for),
      delivery_fee: String(Number(order.delivery_fee || 0)),
      delivery_distance_km: order.delivery_distance_km ?? null,
      order_type: order.order_type || 'delivery',
      items,
    });
  };

  const updateEditField = (field, value) => {
    setEditDraft((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        [field]: value,
      };
    });
  };

  const updateEditItem = (index, patch) => {
    setEditDraft((current) => {
      if (!current) {
        return current;
      }

      const nextItems = [...current.items];
      const nextItem = { ...nextItems[index], ...patch };
      const quantity = Math.max(1, Number(String(nextItem.quantity || '').replace(',', '.')) || 1);
      const unitPrice = Math.max(0, Number(String(nextItem.unit_price || '').replace(',', '.')) || 0);
      nextItem.quantity = String(quantity);
      nextItem.unit_price = String(unitPrice);
      nextItems[index] = nextItem;

      return {
        ...current,
        items: nextItems,
      };
    });
  };

  const removeEditItem = (index) => {
    setEditDraft((current) => {
      if (!current) {
        return current;
      }

      if ((current.items || []).length <= 1) {
        setEditError('A comanda precisa ter ao menos um item.');
        notifyError('A comanda precisa ter ao menos um item.');
        return current;
      }

      return {
        ...current,
        items: current.items.filter((_, currentIndex) => currentIndex !== index),
      };
    });
  };

  const getDraftItemTotal = (item) => {
    const quantity = Math.max(1, Number(String(item?.quantity || '').replace(',', '.')) || 1);
    const unitPrice = Math.max(0, Number(String(item?.unit_price || '').replace(',', '.')) || 0);
    return quantity * unitPrice;
  };

  const draftItemsSubtotal = (editDraft?.items || []).reduce((sum, item) => sum + getDraftItemTotal(item), 0);
  const draftDeliveryFee =
    editDraft?.order_type === 'delivery'
      ? Math.max(0, Number(String(editDraft?.delivery_fee || '').replace(',', '.')) || 0)
      : 0;
  const draftTotal = Number((draftItemsSubtotal + draftDeliveryFee).toFixed(2));
  const draftChangeFor =
    editDraft?.change_for === '' || editDraft?.change_for === null || editDraft?.change_for === undefined
      ? null
      : Number(String(editDraft.change_for).replace(',', '.'));
  const draftChangeBack =
    draftChangeFor !== null && Number.isFinite(draftChangeFor) && draftChangeFor > draftTotal
      ? Number((draftChangeFor - draftTotal).toFixed(2))
      : 0;

  const saveEditedOrder = async () => {
    if (!editingOrder || !editDraft) {
      return;
    }

    setEditError('');

    const normalizedItems = (editDraft.items || []).map((item) => {
      const quantity = Math.max(1, Number(String(item.quantity || '').replace(',', '.')) || 1);
      const unitPrice = Math.max(0, Number(String(item.unit_price || '').replace(',', '.')) || 0);

      return {
        product_id: item.product_id,
        product_name: String(item.product_name || '').trim(),
        product_description: item.product_description || null,
        secondary_product_id: item.secondary_product_id ?? null,
        secondary_product_name: item.secondary_product_name || null,
        border_name: String(item.border_name || '').trim() || null,
        quantity,
        unit_price: unitPrice,
        total: Number((quantity * unitPrice).toFixed(2)),
        observations: String(item.observations || '').trim() || null,
      };
    });

    if (!normalizedItems.length) {
      setEditError('A comanda precisa ter ao menos um item.');
      notifyError('A comanda precisa ter ao menos um item.');
      return;
    }

    const invalidItem = normalizedItems.find(
      (item) =>
        !item.product_id ||
        !item.product_name ||
        !Number.isFinite(item.unit_price) ||
        item.unit_price <= 0 ||
        !Number.isFinite(item.total) ||
        item.total <= 0
    );

    if (invalidItem) {
      setEditError('Revise os itens da comanda. Nome, quantidade e valor unitário são obrigatórios.');
      notifyError('Revise os itens da comanda. Nome, quantidade e valor unitário são obrigatórios.');
      return;
    }

    if (!editDraft.payment_method) {
      setEditError('Selecione a forma de pagamento.');
      notifyError('Selecione a forma de pagamento.');
      return;
    }

    const payload = {
      customer_name: String(editDraft.customer_name || '').trim(),
      customer_phone: String(editDraft.customer_phone || '').trim(),
      customer_cep: String(editDraft.customer_cep || '').trim(),
      order_type: editDraft.order_type,
      status: editingOrder.status,
      total: draftTotal,
      delivery_fee: draftDeliveryFee,
      delivery_distance_km: editDraft.order_type === 'delivery' ? editDraft.delivery_distance_km : null,
      payment_method: editDraft.payment_method,
      address: editDraft.order_type === 'delivery' ? String(editDraft.address || '').trim() : '',
      notes: String(editDraft.notes || '').trim(),
      change_for: editDraft.change_for === '' ? null : Number(String(editDraft.change_for).replace(',', '.')),
      items: normalizedItems,
    };

    setIsSavingEdit(true);

    try {
      const result = await api.orders.update(editingOrder.id, payload);

      if (!result?.success) {
        setEditError(result?.error || 'Não foi possível editar a comanda.');
        notifyError(result?.error || 'Não foi possível editar a comanda.');
        return;
      }

      await loadOrders();

      const updatedOrderForPrint = {
        ...editingOrder,
        ...payload,
        id: editingOrder.id,
        items: normalizedItems,
      };

      closeEditModal(true);
      notifySuccess(`Pedido #${editingOrder.id} atualizado com sucesso.`);

      if (window.confirm('Comanda editada com sucesso. Deseja imprimir novamente?')) {
        await printKitchenOrder(updatedOrderForPrint);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="page page-lowres-aware ops-page">
      <div className="ops-topbar">
        <div>
          <h2>Central de pedidos</h2>
          <p className="page-subtitle">Visão direta da operação em tempo real.</p>
        </div>

        <div className="ops-production-pill">
          <span>Total em produção</span>
          <strong>{isLoading ? '...' : totalInProduction}</strong>
        </div>
      </div>

      <div className="section-fill">
        <div className="ops-board">
          <KanbanColumn
            status="preparing"
            orders={orders.preparing}
            onStatusChange={updateStatus}
            onCancel={cancelOrder}
            onPrint={printKitchenOrder}
            onEdit={openEditOrder}
            onDropOrder={moveOrderToColumn}
            onDragStart={setDraggingOrderId}
            onDragEnd={() => {
              setDraggingOrderId(null);
              setDragOverStatus(null);
            }}
            dragOverStatus={dragOverStatus}
            setDragOverStatus={setDragOverStatus}
            draggingOrderId={draggingOrderId}
          />
          <KanbanColumn
            status="ready"
            orders={orders.ready}
            onStatusChange={updateStatus}
            onCancel={cancelOrder}
            onPrint={printKitchenOrder}
            onEdit={openEditOrder}
            onDropOrder={moveOrderToColumn}
            onDragStart={setDraggingOrderId}
            onDragEnd={() => {
              setDraggingOrderId(null);
              setDragOverStatus(null);
            }}
            dragOverStatus={dragOverStatus}
            setDragOverStatus={setDragOverStatus}
            draggingOrderId={draggingOrderId}
          />
          <KanbanColumn
            status="delivering"
            orders={orders.delivering}
            onStatusChange={updateStatus}
            onCancel={cancelOrder}
            onPrint={printKitchenOrder}
            onEdit={openEditOrder}
            onDropOrder={moveOrderToColumn}
            onDragStart={setDraggingOrderId}
            onDragEnd={() => {
              setDraggingOrderId(null);
              setDragOverStatus(null);
            }}
            dragOverStatus={dragOverStatus}
            setDragOverStatus={setDragOverStatus}
            draggingOrderId={draggingOrderId}
          />
        </div>
      </div>

      {editingOrder && editDraft ? (
        <div className="modal-overlay" onClick={closeEditModal}>
          <div className="modal-content ops-order-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header ops-order-modal-header">
              <div className="ops-order-modal-title">
                <div className="ops-card-order-icon">
                  <EditingStatusIcon size={18} />
                </div>
                <div>
                  <h2>Pedido #{editingOrder.id}</h2>
                  <div className="ops-order-modal-meta">
                    <span className={`ops-status-pill status-${editingOrder.status}`}>{STATUS_META[editingOrder.status]?.label || 'Pedido'}</span>
                    <span><Clock size={13} /> {formatOrderTime(editingOrder.created_at)}</span>
                  </div>
                </div>
              </div>

              <div className="ops-order-modal-actions">
                <button type="button" className="ops-icon-button" title="Imprimir" onClick={() => printKitchenOrder(editingOrder)}>
                  <Printer size={16} />
                </button>
                <button type="button" className="ops-icon-button is-danger" title="Cancelar pedido" onClick={() => cancelOrder(editingOrder.id)}>
                  <Trash2 size={16} />
                </button>
                <button type="button" className="close-btn" onClick={closeEditModal}>×</button>
              </div>
            </div>

            <div className="ops-order-modal-banner">
              <Clock size={15} />
              <span>Pedido em {STATUS_META[editingOrder.status]?.label?.toLowerCase() || 'andamento'} desde {formatOrderTime(editingOrder.created_at)}</span>
            </div>

            {editError ? <div className="form-alert-inline">{editError}</div> : null}

            <div className="ops-order-modal-grid">
              <div className="ops-order-modal-left">
                <section className="ops-info-card">
                  <div className="ops-info-card-title"><User size={16} /> Cliente</div>
                  <div className="grid grid-2">
                    <label>
                      <span>Nome do cliente</span>
                      <input value={editDraft.customer_name} onChange={(event) => updateEditField('customer_name', event.target.value)} />
                    </label>
                    <label>
                      <span>Telefone</span>
                      <input value={editDraft.customer_phone} onChange={(event) => updateEditField('customer_phone', event.target.value)} />
                    </label>
                  </div>
                </section>

                <section className="ops-info-card">
                  <div className="ops-info-card-title">
                    {editDraft.order_type === 'delivery' ? <MapPin size={16} /> : <Store size={16} />}
                    {editDraft.order_type === 'delivery' ? 'Entrega' : 'Retirada'}
                  </div>
                  <div className="grid grid-2">
                    <label>
                      <span>Tipo de pedido</span>
                      <select value={editDraft.order_type} onChange={(event) => updateEditField('order_type', event.target.value)}>
                        <option value="delivery">Delivery</option>
                        <option value="balcao">Balcão</option>
                      </select>
                    </label>
                    {editDraft.order_type === 'delivery' ? (
                      <label>
                        <span>CEP</span>
                        <input value={editDraft.customer_cep} onChange={(event) => updateEditField('customer_cep', event.target.value)} />
                      </label>
                    ) : (
                      <label>
                        <span>Resumo</span>
                        <input value="Retirada no local" readOnly />
                      </label>
                    )}
                  </div>

                  {editDraft.order_type === 'delivery' ? (
                    <label>
                      <span>Endereço</span>
                      <input value={editDraft.address} onChange={(event) => updateEditField('address', event.target.value)} />
                    </label>
                  ) : null}
                </section>

                <section className="ops-info-card">
                  <div className="ops-info-card-title"><CreditCard size={16} /> Pagamento</div>
                  <div className="grid grid-2">
                    <label>
                      <span>Forma de pagamento</span>
                      <select value={editDraft.payment_method} onChange={(event) => updateEditField('payment_method', event.target.value)}>
                        <option value="">Selecione...</option>
                        {paymentOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {editDraft.order_type === 'delivery' ? (
                      <label>
                        <span>Taxa de entrega</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={editDraft.delivery_fee}
                          onChange={(event) => updateEditField('delivery_fee', event.target.value)}
                        />
                      </label>
                    ) : (
                      <label>
                        <span>Taxa de entrega</span>
                        <input value={formatCurrency(0)} readOnly />
                      </label>
                    )}
                  </div>

                  {editDraft.payment_method === 'dinheiro' ? (
                    <label>
                      <span>Troco para</span>
                      <input
                        type="number"
                        min={draftTotal}
                        step="0.01"
                        value={editDraft.change_for}
                        onChange={(event) => updateEditField('change_for', event.target.value)}
                        placeholder="Ex: 100,00"
                      />
                    </label>
                  ) : null}
                </section>

                <section className="ops-info-card">
                  <div className="ops-info-card-title"><Phone size={16} /> Observações</div>
                  <label>
                    <span>Observações gerais da cozinha</span>
                    <textarea rows={4} value={editDraft.notes} onChange={(event) => updateEditField('notes', event.target.value)} />
                  </label>
                </section>
              </div>

              <div className="ops-order-modal-right">
                <section className="ops-info-card">
                  <div className="ops-info-card-title"><Package size={16} /> Itens do pedido</div>
                  <div className="ops-item-list">
                    {editDraft.items.map((item, index) => (
                      <div key={item._draft_id || index} className="ops-item-card">
                        <div className="ops-item-card-top">
                          <strong>Item {index + 1}</strong>
                          {(editDraft.items || []).length > 1 ? (
                            <button className="ops-text-danger" type="button" onClick={() => removeEditItem(index)}>
                              Remover
                            </button>
                          ) : null}
                        </div>

                        <label>
                          <span>Pizza / item</span>
                          <input value={item.product_name} onChange={(event) => updateEditItem(index, { product_name: event.target.value })} />
                        </label>

                        <div className="grid grid-2">
                          <label>
                            <span>Quantidade</span>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(event) => updateEditItem(index, { quantity: event.target.value })}
                            />
                          </label>
                          <label>
                            <span>Valor unitário</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unit_price}
                              onChange={(event) => updateEditItem(index, { unit_price: event.target.value })}
                            />
                          </label>
                        </div>

                        <div className="grid grid-2">
                          <label>
                            <span>Borda recheada</span>
                            <input
                              value={item.border_name || ''}
                              onChange={(event) => updateEditItem(index, { border_name: event.target.value })}
                              placeholder="Opcional"
                            />
                          </label>
                          <label>
                            <span>Total do item</span>
                            <input value={formatCurrency(getDraftItemTotal(item))} readOnly />
                          </label>
                        </div>

                        <label>
                          <span>Observações do item</span>
                          <textarea
                            rows={2}
                            value={item.observations || ''}
                            onChange={(event) => updateEditItem(index, { observations: event.target.value })}
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="ops-financial-summary">
                  <div className="ops-financial-warning">
                    {editDraft.payment_method ? `Pagamento: ${PAYMENT_LABELS[editDraft.payment_method] || editDraft.payment_method}` : 'Pagamento não registrado'}
                  </div>

                  <div className="cart-total-row">
                    <span>Subtotal</span>
                    <span>{formatCurrency(draftItemsSubtotal)}</span>
                  </div>
                  {editDraft.order_type === 'delivery' ? (
                    <div className="cart-total-row">
                      <span>Entrega</span>
                      <span>{formatCurrency(draftDeliveryFee)}</span>
                    </div>
                  ) : null}
                  <div className="cart-total-row cart-total-final">
                    <span>Total</span>
                    <span>{formatCurrency(draftTotal)}</span>
                  </div>
                  {draftChangeBack > 0 ? (
                    <div className="ops-change-row">
                      <span>Troco</span>
                      <strong>{formatCurrency(draftChangeBack)}</strong>
                    </div>
                  ) : null}
                </section>
              </div>
            </div>

            <div className="ops-order-modal-footer">
              <button className="btn btn-secondary" onClick={closeEditModal} disabled={isSavingEdit}>
                Fechar
              </button>
              <button className="btn btn-success" onClick={saveEditedOrder} disabled={isSavingEdit}>
                {isSavingEdit ? 'Salvando...' : 'Salvar comanda'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Kanban;
