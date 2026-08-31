import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { 
  ShoppingCart, 
  Pizza, 
  Beer, 
  Search, 
  Trash2, 
  Plus, 
  Minus, 
  Bike, 
  User, 
  Phone, 
  MapPin, 
  Printer, 
  CheckCircle2,
  X,
  Utensils,
  Flame,
  Soup,
  Salad,
  Layers,
  Beef,
  Coffee,
  Package
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { notifyError, notifyInfo, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const PDV_DRAFT_KEY = 'athos-pdv:draft:v1';
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const paymentLabels = {
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartao de credito',
  cartao_debito: 'Cartao de debito',
  pix: 'PIX',
};

const sizeLabels = {
  tradicional: 'Pizza',
  broto: 'Broto',
  P: 'Pequeno (P)',
  M: 'Médio (M)',
  G: 'Grande (G)',
  unico: 'Preço Único'
};

const categoryIcons = {
  pizza: Pizza,
  lanche: Utensils,
  espetinho: Flame,
  porcao: Salad,
  feijoada: Soup,
  bebida: Beer,
  adicional: Layers,
  default: Package
};

const categoryLabels = {
  pizza: 'Pizzas',
  lanche: 'Lanches',
  espetinho: 'Espetinhos',
  porcao: 'Porções',
  feijoada: 'Feijoadas',
  bebida: 'Bebidas',
  adicional: 'Extras',
  default: 'Outros'
};

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function formatCep(value) {
  const digits = normalizeDigits(value).slice(0, 8);

  if (digits.length <= 5) {
    return digits;
  }

  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function formatDistance(value) {
  return `${Number(value || 0).toFixed(2).replace('.', ',')} km`;
}

function composeAddressFromCep(baseAddress, houseNumber) {
  const normalizedBase = String(baseAddress || '').trim();
  const normalizedNumber = String(houseNumber || '').trim();

  if (!normalizedBase) {
    return '';
  }

  return normalizedNumber ? `${normalizedBase}, ${normalizedNumber}` : normalizedBase;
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

function groupProductByFlavor(products, type) {
  const grouped = new Map();

  products
    .filter((product) => product.type === type)
    .forEach((product) => {
      const existing = grouped.get(product.name) || {
        name: product.name,
        description: product.description || '',
        codes: [],
        sizes: {},
      };

      existing.description = existing.description || product.description || '';
      if (product.code && !existing.codes.includes(product.code)) {
        existing.codes.push(product.code);
      }
      existing.sizes[product.size || 'unico'] = product;
      grouped.set(product.name, existing);
    });

  return Array.from(grouped.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function groupBorders(products) {
  const grouped = new Map();

  products
    .filter((product) => product.type === 'adicional')
    .forEach((product) => {
      const existing = grouped.get(product.name) || {
        name: product.name,
        description: product.description || '',
        codes: [],
        sizes: {},
      };

      existing.description = existing.description || product.description || '';
      if (product.code && !existing.codes.includes(product.code)) {
        existing.codes.push(product.code);
      }
      existing.sizes[product.size || 'tradicional'] = product;
      grouped.set(product.name, existing);
    });

  return Array.from(grouped.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function buildReceiptHtml(order, orderId) {
  const numericTotal = Number(order.total || 0);
  const numericChangeFor = Number(order.change_for || 0);
  const calculatedChange = numericChangeFor > numericTotal ? (numericChangeFor - numericTotal) : 0;
  const paymentLabel = escapeHtml(paymentLabels[order.payment_method] || order.payment_method || '-');
  const hasItems = Array.isArray(order.items) && order.items.length > 0;
  const itemsLines = order.items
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
          <div class="item-sub">Unitario: ${formatCurrency(item.unit_price)}</div>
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
        <title>Pedido #${orderId}</title>
        <style>
          * { box-sizing: border-box; }
          @page { margin: 0; }
          html, body { width: 100%; margin: 0; padding: 0; }
          body { font-family: Arial, Helvetica, sans-serif; padding: 0; font-size: 11.2px; line-height: 1.24; color: #000; overflow-wrap: anywhere; word-break: break-word; }
          .ticket { width: calc(100% - 3.2mm); max-width: calc(100% - 3.2mm); margin: 0 auto; padding: 0.9mm 0; }
          .header { border: 1px solid #000; padding: 3px 3px 4px; text-align: center; margin-bottom: 4px; }
          .brand-row { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
          .brand { font-size: 12px; font-weight: 800; text-transform: uppercase; text-align: left; }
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
              <div class="brand">Athos • Pedido</div>
              <div class="model-tag">MODELO 2</div>
            </div>
            <div class="order-id">PEDIDO #${orderId}</div>
            <div class="meta">${new Date().toLocaleString('pt-BR')}</div>
          </div>

          <div class="section">
            <div class="section-title">Cozinha • Pedido a Preparar</div>
            <div class="section-body">
              ${hasItems ? itemsLines : '<div class="empty">Sem itens para producao</div>'}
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
              <div class="info-line">Tipo: ${order.order_type === 'delivery' ? 'Delivery' : 'Balcao'}</div>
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
                <div class="money-label">Subtotal</div>
                <div class="money-value">${formatCurrency(order.items_total ?? order.total)}</div>
              </div>
              ${order.order_type === 'delivery'
                ? `
                  <div class="money-row">
                    <div class="money-label">Taxa de entrega</div>
                    <div class="money-value">${formatCurrency(order.delivery_fee || 0)}</div>
                  </div>
                `
                : ''}
              <div class="money-row">
                <div class="money-label">Pagamento</div>
                <div class="money-value">${paymentLabel}</div>
              </div>
              ${order.change_for
              ? `
                <div class="money-row">
                  <div class="money-label">Troco para</div>
                  <div class="money-value">${formatCurrency(order.change_for)}</div>
                </div>
              `
              : ''}
              <div class="money-row money-total">
                <div class="money-label">Total</div>
                <div class="money-value">${formatCurrency(order.total)}</div>
              </div>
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

function PDV() {
  const [categoryAliases, setCategoryAliases] = useState({});
  const [productCategories, setProductCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [orderType, setOrderType] = useState('delivery');
  const [customerCep, setCustomerCep] = useState('');
  const [customerAddressNumber, setCustomerAddressNumber] = useState('');
  const [deliveryBaseAddress, setDeliveryBaseAddress] = useState('');
  const [address, setAddress] = useState('');
  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [deliveryError, setDeliveryError] = useState('');
  const [isCalculatingDelivery, setIsCalculatingDelivery] = useState(false);
  const [manualDeliveryFee, setManualDeliveryFee] = useState('');
  const [notes, setNotes] = useState('');
  const [showCheckout, setShowCheckout] = useState(false);
  const [showAdjustmentPanel, setShowAdjustmentPanel] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [activeTab, setActiveTab] = useState('lanche');
  const [searchTerm, setSearchTerm] = useState('');
  const [changeFor, setChangeFor] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOpeningDrawer, setIsOpeningDrawer] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [pricingAdjustment, setPricingAdjustment] = useState({
    type: 'desconto',
    mode: 'fixo',
    value: '',
    coupon: '',
  });
  const customerPhoneInputRef = useRef(null);
  const customerNameInputRef = useRef(null);
  const cepInputRef = useRef(null);
  const deliveryFeeInputRef = useRef(null);
  const addressInputRef = useRef(null);
  const [flavorModePrompt, setFlavorModePrompt] = useState({
    open: false,
    primaryName: '',
  });
  const [awaitingSecondFlavor, setAwaitingSecondFlavor] = useState('');
  const [pizzaBuilder, setPizzaBuilder] = useState({
    open: false,
    sourceType: 'pizza',
    primaryName: '',
    size: 'tradicional',
    secondaryName: '',
    wantsBorder: null,
    borderName: '',
  });

  const showValidation = (message, focusTarget) => {
    setValidationError(message);
    notifyError(message);
    if (typeof focusTarget === 'function') {
      window.setTimeout(() => {
        try {
          focusTarget();
        } catch {
          // ignora erro de foco para não quebrar o fluxo.
        }
      }, 40);
    }
  };

  const loadProducts = async () => {
    const [productsResult, categoriesResult] = await Promise.all([
      api.products.list(),
      api.products.categories?.(),
    ]);
    setProducts(Array.isArray(productsResult) ? productsResult : []);
    setProductCategories(Array.isArray(categoriesResult) ? categoriesResult : []);
  };

  useEffect(() => {
    loadProducts();

    const reloadOnFocus = () => {
      loadProducts();
    };

    window.addEventListener('focus', reloadOnFocus);

    return () => {
      window.removeEventListener('focus', reloadOnFocus);
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.system?.getClientProfile?.()
      .then((profile) => {
        if (!active) return;
        const aliases = profile?.categoryAliases && typeof profile.categoryAliases === 'object'
          ? profile.categoryAliases
          : {};
        setCategoryAliases(aliases);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PDV_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return;

      setCart(Array.isArray(draft.cart) ? draft.cart : []);
      setCustomerName(String(draft.customerName || ''));
      setCustomerPhone(String(draft.customerPhone || ''));
      setOrderType(draft.orderType === 'balcao' ? 'balcao' : 'delivery');
      setCustomerCep(String(draft.customerCep || ''));
      setCustomerAddressNumber(String(draft.customerAddressNumber || ''));
      setDeliveryBaseAddress(String(draft.deliveryBaseAddress || ''));
      setAddress(String(draft.address || ''));
      setManualDeliveryFee(String(draft.manualDeliveryFee || ''));
      setNotes(String(draft.notes || ''));
      setPaymentMethod(String(draft.paymentMethod || ''));
      setChangeFor(String(draft.changeFor || ''));
      setPricingAdjustment({
        type: draft?.pricingAdjustment?.type === 'acrescimo' ? 'acrescimo' : 'desconto',
        mode: draft?.pricingAdjustment?.mode === 'percentual' ? 'percentual' : 'fixo',
        value: String(draft?.pricingAdjustment?.value || ''),
        coupon: String(draft?.pricingAdjustment?.coupon || ''),
      });

      if ((Array.isArray(draft.cart) ? draft.cart.length : 0) > 0) {
        notifyInfo('Rascunho do pedido recuperado automaticamente.');
      }
    } catch {
      // ignora rascunho inválido
    }
  }, []);

  useEffect(() => {
    const snapshot = {
      cart,
      customerName,
      customerPhone,
      orderType,
      customerCep,
      customerAddressNumber,
      deliveryBaseAddress,
      address,
      manualDeliveryFee,
      notes,
      paymentMethod,
      changeFor,
      pricingAdjustment,
    };
    localStorage.setItem(PDV_DRAFT_KEY, JSON.stringify(snapshot));
  }, [
    cart,
    customerName,
    customerPhone,
    orderType,
    customerCep,
    customerAddressNumber,
    deliveryBaseAddress,
    address,
    manualDeliveryFee,
    notes,
    paymentMethod,
    changeFor,
    pricingAdjustment,
  ]);

  useEffect(() => {
    const phoneDigits = normalizeDigits(customerPhone);

    if (phoneDigits.length < 4) {
      setCustomerSuggestions([]);
      setShowCustomerSuggestions(false);
      return;
    }

    let isActive = true;
    const timeoutId = window.setTimeout(async () => {
      const matches = await api.customers.searchByPhone(phoneDigits);

      if (!isActive) {
        return;
      }

      const normalizedMatches = Array.isArray(matches) ? matches : [];
      setCustomerSuggestions(normalizedMatches);
      setShowCustomerSuggestions(normalizedMatches.length > 0);
    }, 180);

    return () => {
      isActive = false;
      window.clearTimeout(timeoutId);
    };
  }, [customerPhone]);

  useEffect(() => {
    if (orderType !== 'delivery') {
      setDeliveryQuote(null);
      setDeliveryError('');
      setDeliveryBaseAddress('');
      return;
    }

    if (normalizeDigits(customerCep).length === 8) {
      calculateDelivery(customerCep);
    }
  }, [orderType]);

  useEffect(() => {
    if (!deliveryBaseAddress) {
      return;
    }

    setAddress(composeAddressFromCep(deliveryBaseAddress, customerAddressNumber));
  }, [customerAddressNumber, deliveryBaseAddress]);

  const getCategoryLabel = (type) => {
    const category = productCategories.find((item) => item.value === type);
    return categoryAliases[type] || category?.label || categoryLabels[type] || type;
  };

  const availableCategories = useMemo(() => {
    const types = new Set(products.map((product) => product.type).filter(Boolean));
    const preferredOrder = ['lanche', 'pizza', 'espetinho', 'porcao', 'feijoada', 'bebida', 'adicional'];
    const ordered = [];

    for (const type of preferredOrder) {
      if (types.has(type)) {
        ordered.push(type);
        types.delete(type);
      }
    }

    for (const category of productCategories) {
      if (types.has(category.value)) {
        ordered.push(category.value);
        types.delete(category.value);
      }
    }

    return [...ordered, ...Array.from(types).sort((a, b) => getCategoryLabel(a).localeCompare(getCategoryLabel(b), 'pt-BR'))];
  }, [products, productCategories, categoryAliases]);

  useEffect(() => {
    if (!availableCategories.includes(activeTab) && availableCategories.length > 0) {
      setActiveTab(availableCategories[0]);
    }
  }, [availableCategories]);

  const deferredSearch = useDeferredValue(searchTerm.trim().toLowerCase());
  const currentCategoryProducts = useMemo(() => {
    if (activeTab === 'pizza') {
      return groupProductByFlavor(products, 'pizza');
    }
    // Group others by flavor too to handle sizes (P, M, G)
    return groupProductByFlavor(products, activeTab);
  }, [products, activeTab]);

  const borderOptions = useMemo(() => groupBorders(products), [products]);

  const visibleProducts = useMemo(() => {
    return currentCategoryProducts.filter((flavor) => {
      if (!deferredSearch) return true;
      const text = `${flavor.codes?.join(' ') || ''} ${flavor.name} ${flavor.description}`.toLowerCase();
      return text.includes(deferredSearch);
    });
  }, [deferredSearch, currentCategoryProducts]);

  const selectedPrimaryFlavor = currentCategoryProducts.find((flavor) => flavor.name === pizzaBuilder.primaryName) || null;
  const selectedSecondaryFlavor = currentCategoryProducts.find((flavor) => flavor.name === pizzaBuilder.secondaryName) || null;
  const availableSizes = selectedPrimaryFlavor
    ? Object.keys(selectedPrimaryFlavor.sizes)
    : [];
  const secondFlavorOptions = currentCategoryProducts.filter(
    (flavor) => flavor.name !== pizzaBuilder.primaryName && flavor.sizes[pizzaBuilder.size]
  );
  const selectedBorder = borderOptions.find((border) => border.name === pizzaBuilder.borderName)?.sizes[pizzaBuilder.size] || null;
  const visibleBorderOptions = borderOptions.filter((border) => border.sizes[pizzaBuilder.size]);
  const itemsTotal = cart.reduce((sum, item) => sum + item.total, 0);
  const deliveryFee = orderType === 'delivery' 
    ? (deliveryQuote ? Number(deliveryQuote.fee || 0) : Number(String(manualDeliveryFee).replace(',', '.') || 0)) 
    : 0;
  const adjustmentBase = itemsTotal + deliveryFee;
  const adjustmentValue = Number(String(pricingAdjustment.value || '').replace(',', '.')) || 0;
  const computedAdjustmentAmount = pricingAdjustment.mode === 'percentual'
    ? adjustmentBase * (adjustmentValue / 100)
    : adjustmentValue;
  const normalizedAdjustmentAmount = Number.isFinite(computedAdjustmentAmount)
    ? Math.max(0, computedAdjustmentAmount)
    : 0;
  const adjustmentDelta = pricingAdjustment.type === 'acrescimo'
    ? normalizedAdjustmentAmount
    : -normalizedAdjustmentAmount;
  const cartTotal = Math.max(0, adjustmentBase + adjustmentDelta);
  const adjustmentLabel = pricingAdjustment.type === 'acrescimo' ? 'Acréscimo' : 'Desconto';

  const getPreferredSize = (flavor, candidateSizes = null) => {
    const sizes = Array.isArray(candidateSizes) && candidateSizes.length > 0
      ? candidateSizes
      : Object.keys(flavor?.sizes || {});

    if (!sizes.length) {
      return 'unico';
    }

    const preferredOrder = ['tradicional', 'broto', 'G', 'M', 'P', 'unico'];
    return preferredOrder.find((size) => sizes.includes(size)) || sizes[0];
  };

  const openPizzaBuilder = (flavor, sourceType = activeTab) => {
    const preferredSize = getPreferredSize(flavor);

    setPizzaBuilder({
      open: true,
      sourceType,
      primaryName: flavor.name,
      size: preferredSize,
      secondaryName: '',
      wantsBorder: null,
      borderName: '',
    });
  };

  const openHalfAndHalfBuilder = (primaryFlavor, secondaryFlavor) => {
    const commonSizes = Object.keys(primaryFlavor.sizes).filter((size) => secondaryFlavor.sizes[size]);
    const preferredSize = getPreferredSize(primaryFlavor, commonSizes);

    setPizzaBuilder({
      open: true,
      sourceType: 'pizza',
      primaryName: primaryFlavor.name,
      size: preferredSize,
      secondaryName: secondaryFlavor.name,
      wantsBorder: null,
      borderName: '',
    });
  };

  const closePizzaBuilder = () => {
    setPizzaBuilder({
      open: false,
      sourceType: 'pizza',
      primaryName: '',
      size: 'tradicional',
      secondaryName: '',
      wantsBorder: null,
      borderName: '',
    });
  };

  const updatePizzaBuilder = (updates) => {
    setPizzaBuilder((current) => ({ ...current, ...updates }));
  };

  const getPizzaUnitPrice = () => {
    if (!selectedPrimaryFlavor) return 0;

    const primaryProduct = selectedPrimaryFlavor.sizes[pizzaBuilder.size];
    if (!primaryProduct) return 0;

    const secondaryProduct = selectedSecondaryFlavor?.sizes[pizzaBuilder.size];
    const pizzaPrice = secondaryProduct
      ? Math.max(primaryProduct.price, secondaryProduct.price)
      : primaryProduct.price;

    return pizzaPrice + (selectedBorder?.price || 0);
  };

  const buildPizzaCartItem = () => {
    const isPizzaItem = pizzaBuilder.sourceType === 'pizza';
    const primaryProduct = selectedPrimaryFlavor?.sizes[pizzaBuilder.size];
    const secondaryProduct = isPizzaItem ? (selectedSecondaryFlavor?.sizes[pizzaBuilder.size] || null) : null;
    const borderProduct = isPizzaItem && pizzaBuilder.wantsBorder ? selectedBorder : null;

    if (!primaryProduct) {
      return null;
    }

    const sortedFlavorNames = [selectedPrimaryFlavor.name, secondaryProduct?.name].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const sizeLabel = sizeLabels[pizzaBuilder.size] || pizzaBuilder.size;
    const displayFlavorName = secondaryProduct
      ? `1/2 ${selectedPrimaryFlavor.name} + 1/2 ${secondaryProduct.name}`
      : selectedPrimaryFlavor.name;
    const price = getPizzaUnitPrice();
    const detailLines = secondaryProduct
      ? [
          `1/2 ${selectedPrimaryFlavor.name}: ${primaryProduct.description || '-'}`,
          `1/2 ${secondaryProduct.name}: ${secondaryProduct.description || '-'}`,
        ]
      : [primaryProduct.description || ''];

    return {
      cart_key: `${pizzaBuilder.sourceType}:${pizzaBuilder.size}:${sortedFlavorNames.join('|')}:${borderProduct?.name || 'sem-borda'}`,
      product_id: primaryProduct.id,
      product_name: isPizzaItem
        ? `${sizeLabel} - ${displayFlavorName}`
        : `${displayFlavorName} (${sizeLabel})`,
      product_description: isPizzaItem
        ? detailLines.filter(Boolean).join(' | ')
        : (primaryProduct.description || ''),
      secondary_product_id: secondaryProduct?.id ?? null,
      secondary_product_name: secondaryProduct?.name ?? null,
      border_name: borderProduct?.name || '',
      quantity: 1,
      unit_price: price,
      total: price,
      observations: isPizzaItem
        ? (secondaryProduct
            ? `Tamanho: ${sizeLabel} | Pizza meia a meia`
            : `Tamanho: ${sizeLabel} | Pizza inteira`)
        : `Tamanho: ${sizeLabel}`,
      display_name: isPizzaItem
        ? `${sizeLabel} - ${displayFlavorName}`
        : `${displayFlavorName} (${sizeLabel})`,
    };
  };

  const buildSimpleCartItem = (product) => ({
    cart_key: `produto:${product.id}`,
    product_id: product.id,
    product_name: product.name,
    product_description: product.description || '',
    border_name: '',
    quantity: 1,
    unit_price: product.price,
    total: product.price,
    observations: '',
    display_name: product.name,
  });

  const addProductByExactCode = (code) => {
    const normalizedCode = String(code || '').trim().toLowerCase();
    if (!normalizedCode) {
      return false;
    }

    const product = products.find((item) => String(item.code || '').trim().toLowerCase() === normalizedCode);
    if (!product) {
      return false;
    }

    addPreparedItemToCart(buildSimpleCartItem(product));
    setSearchTerm('');
    return true;
  };

  const addPreparedItemToCart = (newItem) => {
    if (!newItem) return;

    setCart((currentCart) => {
      const existingItem = currentCart.find((item) => item.cart_key === newItem.cart_key);

      if (existingItem) {
        return currentCart.map((item) =>
          item.cart_key === newItem.cart_key
            ? {
                ...item,
                quantity: item.quantity + 1,
                total: (item.quantity + 1) * item.unit_price,
              }
            : item
        );
      }

      return [...currentCart, newItem];
    });
  };

  const confirmPizzaSelection = () => {
    const isPizzaItem = pizzaBuilder.sourceType === 'pizza';

    if (!selectedPrimaryFlavor?.sizes[pizzaBuilder.size]) {
      showValidation('Este sabor não está disponível no tamanho selecionado.');
      return;
    }

    if (isPizzaItem && selectedSecondaryFlavor && !selectedSecondaryFlavor.sizes[pizzaBuilder.size]) {
      showValidation('O segundo sabor não está disponível no tamanho selecionado.');
      return;
    }

    if (isPizzaItem && pizzaBuilder.wantsBorder === null) {
      showValidation('Informe se a pizza vai com borda.');
      return;
    }

    if (isPizzaItem && pizzaBuilder.wantsBorder && !selectedBorder) {
      showValidation('Selecione uma borda para continuar.');
      return;
    }

    setValidationError('');
    addPreparedItemToCart(buildPizzaCartItem());
    closePizzaBuilder();
  };

  const handleFlavorClick = (flavor) => {
    if (activeTab === 'pizza') {
      if (awaitingSecondFlavor) {
        if (awaitingSecondFlavor === flavor.name) {
          showValidation('Escolha um segundo sabor diferente do primeiro.');
          return;
        }

        const firstFlavor = currentCategoryProducts.find((item) => item.name === awaitingSecondFlavor);

        if (!firstFlavor) {
          setAwaitingSecondFlavor('');
          return;
        }

        setAwaitingSecondFlavor('');
        openHalfAndHalfBuilder(firstFlavor, flavor);
        return;
      }

      setFlavorModePrompt({
        open: true,
        primaryName: flavor.name,
      });
    } else {
      // For non-pizza, if only one size exists, add directly. Otherwise open builder.
      const sizes = Object.keys(flavor.sizes);
      if (sizes.length === 1) {
        addPreparedItemToCart(buildSimpleCartItem(flavor.sizes[sizes[0]]));
      } else {
        openPizzaBuilder(flavor, activeTab); // Reusing pizza builder as a generic size selector
      }
    }
  };

  const closeFlavorModePrompt = () => {
    setFlavorModePrompt({
      open: false,
      primaryName: '',
    });
  };

  const chooseSingleFlavor = () => {
    const primaryFlavor = currentCategoryProducts.find((item) => item.name === flavorModePrompt.primaryName);

    if (!primaryFlavor) {
      closeFlavorModePrompt();
      return;
    }

    closeFlavorModePrompt();
    openPizzaBuilder(primaryFlavor, 'pizza');
  };

  const chooseTwoFlavors = () => {
    setAwaitingSecondFlavor(flavorModePrompt.primaryName);
    closeFlavorModePrompt();
  };

  const updateQuantity = (cartKey, delta) => {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.cart_key === cartKey
            ? {
                ...item,
                quantity: Math.max(0, item.quantity + delta),
                total: Math.max(0, item.quantity + delta) * item.unit_price,
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (cartKey) => {
    setCart((currentCart) => currentCart.filter((item) => item.cart_key !== cartKey));
  };

  const clearCart = () => {
    setCart([]);
    setValidationError('');
  };

  const applyCustomerSuggestion = async (customer) => {
    setCustomerName(customer.customer_name || '');
    setCustomerPhone(customer.phone || '');
    setCustomerCep(formatCep(customer.cep || ''));
    setCustomerAddressNumber('');
    setDeliveryBaseAddress('');
    setAddress(customer.address || '');
    setDeliveryQuote(null);
    setDeliveryError('');
    setManualDeliveryFee('');
    setCustomerSuggestions([]);
    setShowCustomerSuggestions(false);

    if (orderType === 'delivery' && normalizeDigits(customer.cep).length === 8) {
      await calculateDelivery(customer.cep);
    }
  };

  const calculateDelivery = async (rawCep) => {
    const cepDigits = normalizeDigits(rawCep);

    if (orderType !== 'delivery') {
      return { success: true };
    }

    if (!cepDigits) {
      setDeliveryQuote(null);
      setDeliveryError('');
      setDeliveryBaseAddress('');
      return { success: true };
    }

    if (cepDigits.length !== 8) {
      setDeliveryQuote(null);
      setDeliveryBaseAddress('');
      setAddress('');
      setDeliveryError(cepDigits ? 'Informe um CEP com 8 números.' : '');
      return { success: false, error: 'CEP inválido.' };
    }

    setIsCalculatingDelivery(true);
    setDeliveryError('');

    try {
      const result = await api.delivery.calculateByCep(cepDigits);
      const addressBase = String(result?.address_base || '').trim();

      if (addressBase) {
        setDeliveryBaseAddress(addressBase);
        setAddress(composeAddressFromCep(addressBase, customerAddressNumber));
      }

      if (!result?.success) {
        setDeliveryQuote(null);
        setDeliveryBaseAddress('');
        setAddress('');
        setDeliveryError(result?.error || 'Nao foi possivel calcular a entrega.');
        return { success: false, error: result?.error || 'Nao foi possivel calcular a entrega.' };
      }

      setDeliveryQuote(result);

      return result;
    } catch (error) {
      setDeliveryQuote(null);
      setDeliveryBaseAddress('');
      setAddress('');
      setDeliveryError('Nao foi possivel calcular a entrega.');
      return { success: false, error: error?.message || 'Nao foi possivel calcular a entrega.' };
    } finally {
      setIsCalculatingDelivery(false);
    }
  };

  const playOrderAlert = () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      const audioContext = new AudioContextClass();
      const audioNotes = [
        { frequency: 1046, duration: 0.12 },
        { frequency: 1318, duration: 0.12 },
        { frequency: 1567, duration: 0.18 },
      ];

      let currentTime = audioContext.currentTime;

      audioNotes.forEach(({ frequency, duration }) => {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, currentTime);
        gainNode.gain.setValueAtTime(0.001, currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.18, currentTime + 0.02);
        gainNode.gain.exponentialRampToValueAtTime(0.001, currentTime + duration);

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        oscillator.start(currentTime);
        oscillator.stop(currentTime + duration);
        currentTime += duration + 0.03;
      });

      window.setTimeout(() => audioContext.close().catch(() => {}), 1000);
    } catch (error) {
      // Ignora falhas no alerta sonoro para não interromper o fluxo do pedido.
    }
  };

  const handleOpenCashDrawer = async ({ silent = false } = {}) => {
    if (isOpeningDrawer) {
      return { success: false, error: 'A gaveta ja esta recebendo comando.' };
    }

    setIsOpeningDrawer(true);

    try {
      if (!api.orders.openCashDrawer) {
        throw new Error('Recurso de gaveta indisponivel nesta versao.');
      }

      const result = await api.orders.openCashDrawer();

      if (!result?.success) {
        if (!silent) {
          notifyError(result?.error || 'Nao foi possivel abrir a gaveta.');
        }
        return result;
      }

      if (!silent) {
        notifySuccess('Gaveta aberta.');
      }

      return result;
    } catch (error) {
      const message = error?.message || 'Nao foi possivel abrir a gaveta.';
      if (!silent) {
        notifyError(message);
      }
      return { success: false, error: message };
    } finally {
      setIsOpeningDrawer(false);
    }
  };

  const handleSubmitOrder = async () => {
    setValidationError('');

    if (!cart.length) {
      showValidation('Adicione itens ao pedido antes de finalizar.');
      return;
    }

    if (orderType === 'delivery' && !address.trim()) {
      showValidation('Informe o endereço de entrega.', () => addressInputRef.current?.focus());
      return;
    }

    let currentDeliveryQuote = deliveryQuote;
    const cepDigits = normalizeDigits(customerCep);
    const manualFeeValue = Number(String(manualDeliveryFee).replace(',', '.') || 0);

    if (orderType === 'delivery' && cepDigits) {
      if (cepDigits.length !== 8) {
        showValidation('Informe um CEP válido com 8 números ou deixe o campo em branco.', () => cepInputRef.current?.focus());
        return;
      }

      if (!customerAddressNumber.trim()) {
        showValidation('Informe o número do endereço para completar o delivery pelo CEP.');
        return;
      }

      const result = await calculateDelivery(customerCep);

      if (!result?.success) {
        showValidation(result?.error || 'Não foi possível calcular a taxa de entrega.');
        return;
      }

      currentDeliveryQuote = result;
    }

    if (orderType === 'delivery' && !cepDigits && (!Number.isFinite(manualFeeValue) || manualFeeValue < 0)) {
      showValidation('Informe uma taxa de entrega manual válida (maior ou igual a zero).', () => deliveryFeeInputRef.current?.focus());
      return;
    }

    if (!paymentMethod) {
      showValidation('Selecione uma forma de pagamento.');
      return;
    }

    const normalizedChangeFor = paymentMethod === 'dinheiro' && changeFor ? Number(changeFor) : null;
    const couponCode = String(pricingAdjustment.coupon || '').trim();
    const adjustmentSummary = normalizedAdjustmentAmount > 0
      ? `${adjustmentLabel} ${pricingAdjustment.mode === 'percentual' ? `${adjustmentValue}%` : formatCurrency(normalizedAdjustmentAmount)}`
      : '';
    const notesWithAdjustment = [
      notes.trim(),
      couponCode ? `Cupom: ${couponCode}` : '',
      adjustmentSummary ? `Ajuste aplicado: ${adjustmentSummary}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    if (paymentMethod === 'dinheiro' && changeFor && (!Number.isFinite(normalizedChangeFor) || normalizedChangeFor < cartTotal)) {
      showValidation('O valor para troco precisa ser maior ou igual ao total do pedido.');
      return;
    }

    const order = {
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      customer_cep: orderType === 'delivery' ? cepDigits : '',
      order_type: orderType,
      total: cartTotal,
      items_total: itemsTotal,
      delivery_fee: orderType === 'delivery' ? (cepDigits ? Number(currentDeliveryQuote?.fee || 0) : manualFeeValue) : 0,
      delivery_distance_km: orderType === 'delivery' && cepDigits ? Number(currentDeliveryQuote?.distance_km || 0) : null,
      payment_method: paymentMethod,
      address: orderType === 'delivery' ? address.trim() : '',
      notes: notesWithAdjustment,
      change_for: normalizedChangeFor,
      pricing_adjustment_type: pricingAdjustment.type,
      pricing_adjustment_mode: pricingAdjustment.mode,
      pricing_adjustment_value: normalizedAdjustmentAmount,
      pricing_adjustment_coupon: couponCode,
      items: cart,
    };

    setIsSubmitting(true);

    try {
      const result = await api.orders.save(order);

      if (!result?.success || !result?.id) {
        showValidation(result?.error || 'Não foi possível salvar o pedido.');
        return;
      }

      const phoneStr = String(order.customer_phone || '').replace(/\D/g, '');
      if (phoneStr.length >= 10) {
        const itemsText = order.items.map(item => {
          let row = `➡ ${item.quantity}x ${item.display_name}`;
          if (item.border_name || item.product_description || item.observations) {
            row += `\n      Detalhes:\n`;
            if (item.product_description) row += `          ${item.product_description}\n`;
            if (item.border_name) row += `          Borda: ${item.border_name}\n`;
            if (item.observations) row += `          Obs: ${item.observations}\n`;
          }
          return row;
        }).join('\n\n');

        const paymentMethodText = paymentLabels[order.payment_method] || order.payment_method;
        let message = `${order.customer_name ? `${order.customer_name}, o` : 'O'} pedido Nº ${result.id} está em produção.\n\n`;
        message += `Pedido nº ${result.id}\n\n`;
        message += `Itens:\n${itemsText}\n\n`;
        message += `💳 ${paymentMethodText}\n\n`;

        if (order.order_type === 'delivery') {
          message += `🛵 Delivery (taxa de: ${formatCurrency(order.delivery_fee)})\n`;
          message += `🏠 ${order.address}\n`;
          message += `(Estimativa: entre 30~60 minutos)\n\n`;
        } else {
          message += `🛍 Retirada no Balcão\n\n`;
        }

        message += `Total: ${formatCurrency(order.total)}\n\n`;
        message += `Obrigado pela preferência, se precisar de algo é só chamar!`;

        api.whatsapp.sendMessage(phoneStr, message).catch(() => {});
      }

      const printResult = await api.orders.print(buildReceiptHtml(order, result.id));
      playOrderAlert();

      if (!printResult?.success) {
        notifyError(`Pedido #${result.id} salvo, mas houve falha na impressão: ${printResult?.error || 'erro desconhecido'}`);
        return;
      }

      await handleOpenCashDrawer({ silent: true });
      notifySuccess(`Pedido #${result.id} registrado com sucesso.`);
      if (Array.isArray(result.stockAlerts) && result.stockAlerts.length) {
        const alertNames = result.stockAlerts
          .slice(0, 3)
          .map((item) => item.name)
          .filter(Boolean)
          .join(', ');
        notifyInfo(`Estoque baixo: ${alertNames}${result.stockAlerts.length > 3 ? '...' : ''}`);
      }
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerCep('');
      setCustomerAddressNumber('');
      setDeliveryBaseAddress('');
      setAddress('');
      setDeliveryQuote(null);
      setDeliveryError('');
      setManualDeliveryFee('');
      setNotes('');
      setPricingAdjustment({
        type: 'desconto',
        mode: 'fixo',
        value: '',
        coupon: '',
      });
      setPaymentMethod('');
      setChangeFor('');
      setShowCheckout(false);
      setShowAdjustmentPanel(false);
      setValidationError('');
      localStorage.removeItem(PDV_DRAFT_KEY);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPaymentPanel = () => {
    setShowCheckout(true);
  };

  const focusDeliveryFlow = () => {
    if (orderType !== 'delivery') {
      setOrderType('delivery');
    }

    window.setTimeout(() => {
      if (normalizeDigits(customerCep).length > 0) {
        addressInputRef.current?.focus();
      } else {
        cepInputRef.current?.focus();
      }
    }, 40);
  };

  return (
    <div className="page page-lowres-aware page-pdv-compact">
      <div className="page-header page-header-pdv">
        <div>
          <h2>PDV</h2>
        </div>
        <button
          type="button"
          className="cash-drawer-button"
          onClick={() => handleOpenCashDrawer()}
          disabled={isOpeningDrawer}
          title="Abrir gaveta"
        >
          <Package size={18} />
          {isOpeningDrawer ? 'Abrindo...' : 'Abrir gaveta'}
        </button>
      </div>

      <div className="pdv-container">
        <div className="products-section">
          <div className="products-toolbar">
            <div className="tabs pdv-categories-tabs">
              {availableCategories.map(cat => {
                const Icon = categoryIcons[cat] || categoryIcons.default;
                return (
                  <button 
                    key={cat}
                    className={`tab pdv-category-tab ${activeTab === cat ? 'active' : ''}`} 
                    onClick={() => setActiveTab(cat)} 
                  >
                    <Icon size={16} /> {getCategoryLabel(cat)}
                  </button>
                );
              })}
            </div>

            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && addProductByExactCode(searchTerm)) {
                  event.preventDefault();
                }
              }}
              placeholder={`Buscar nome ou código em ${getCategoryLabel(activeTab) || 'produtos'}...`}
            />
          </div>

          {activeTab === 'pizza' && awaitingSecondFlavor ? (
            <div className="card mb-20">
              <div className="flex-between">
                <div>
                  <h3>Segundo sabor</h3>
                  <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
                    Primeiro sabor selecionado: {awaitingSecondFlavor}
                  </p>
                </div>
                <button className="btn btn-secondary" onClick={() => setAwaitingSecondFlavor('')}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : null}

          <div key={activeTab} className="section-fill category-stage">
            <div className="products-grid">
                <div className="flavors-grid">
                  {visibleProducts.map((flavor) => (
                    <motion.div
                      key={flavor.name}
                      className="flavor-card"
                      whileHover={{ scale: 1.02, y: -4, boxShadow: '0 10px 20px rgba(0,0,0,0.1)' }}
                      whileTap={{ scale: 0.98 }}
                      layout
                      onClick={() => handleFlavorClick(flavor)}
                    >
                      <div className="flavor-card-name">{flavor.name}</div>
                      {flavor.codes?.length ? (
                        <div className="flavor-card-code">Código: {flavor.codes.join(' / ')}</div>
                      ) : null}
                      <div className="flavor-card-desc">{flavor.description}</div>
                      <div className="flavor-card-price">
                        {Object.entries(flavor.sizes).map(([size, prod], idx) => (
                          <span key={size}>
                            {idx > 0 ? ' | ' : ''}
                            {sizeLabels[size] || size}: {formatCurrency(prod.price)}
                          </span>
                        ))}
                      </div>
                    </motion.div>
                  ))}
                </div>
            </div>
          </div>
        </div>

        <div className="cart-panel">
          <div className="cart-launch-shell">
            <div className="cart-launch-header">
              <div className="cart-launch-title-row">
                <span>Itens do pedido</span>
                <span>Subtotal</span>
              </div>
              <button
                type="button"
                className="cart-launch-settings"
                onClick={clearCart}
                disabled={!cart.length}
                title="Limpar pedido"
              >
                <Trash2 size={16} />
              </button>
            </div>

            {validationError ? (
              <div className="form-alert-inline" role="alert">
                {validationError}
              </div>
            ) : null}

            <div className="cart-items cart-items-launch">
            {cart.length === 0 ? (
              <div className="cart-launch-empty">
                Finalize o item ao lado, ele vai aparecer aqui
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {cart.map((item) => (
                  <motion.div
                    key={item.cart_key}
                    layout
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="cart-item cart-item-launch"
                  >
                    <div className="cart-item-info">
                      <div className="cart-item-name">{item.display_name}</div>
                      <div className="cart-item-price">{formatCurrency(item.unit_price)} por unidade</div>
                      {item.border_name ? (
                        <div className="cart-item-meta-text">
                          Borda: {item.border_name}
                        </div>
                      ) : null}
                      {item.product_description ? (
                        <div className="cart-item-meta-text">
                          {item.product_description}
                        </div>
                      ) : null}
                      {item.observations ? (
                        <div className="cart-item-meta-text">
                          Obs: {item.observations}
                        </div>
                      ) : null}
                    </div>

                    <div className="cart-item-actions">
                      <div className="cart-item-qty">
                        <button onClick={() => updateQuantity(item.cart_key, -1)}>-</button>
                        <span>{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.cart_key, 1)}>+</button>
                      </div>

                      <button className="btn btn-secondary" style={{ padding: '5px 10px' }} onClick={() => removeFromCart(item.cart_key)}>
                        X
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            </div>

            <button type="button" className="cart-order-note-link" onClick={openPaymentPanel}>
              Observação do pedido
            </button>

            <div className="cart-launch-financial">
              <div className="cart-total-row">
                <span>Subtotal</span>
                <span>{formatCurrency(itemsTotal)}</span>
              </div>
              <div className="cart-total-row">
                <span>Entrega</span>
                <span>{orderType === 'delivery' ? formatCurrency(deliveryFee) : 'Grátis'}</span>
              </div>
              {normalizedAdjustmentAmount > 0 ? (
                <div className="cart-total-row">
                  <span>{adjustmentLabel}</span>
                  <span>{pricingAdjustment.type === 'acrescimo' ? '+' : '-'}{formatCurrency(normalizedAdjustmentAmount)}</span>
                </div>
              ) : null}
              <div className="cart-total-row cart-total-final cart-total-final-launch">
                <span>Total</span>
                <span>{formatCurrency(cartTotal)}</span>
              </div>
            </div>

            <div className="cart-launch-customer-row">
              <div className="customer-phone-field">
                <input
                  ref={customerPhoneInputRef}
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  onFocus={() => setShowCustomerSuggestions(customerSuggestions.length > 0)}
                  onBlur={() => {
                    window.setTimeout(() => setShowCustomerSuggestions(false), 150);
                  }}
                  placeholder="(XX) X XXXX-XXXX"
                />

                {showCustomerSuggestions ? (
                  <div className="customer-suggestions">
                    {customerSuggestions.map((customer) => (
                      <button
                        key={customer.id}
                        type="button"
                        className="customer-suggestion-item"
                        onClick={() => applyCustomerSuggestion(customer)}
                      >
                        <span className="customer-suggestion-name">{customer.customer_name || 'Cliente sem nome'}</span>
                        <span className="customer-suggestion-phone">{customer.phone}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <input
                ref={customerNameInputRef}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder="Nome do cliente"
              />
            </div>

            {normalizeDigits(customerPhone).length >= 4 && customerSuggestions.length === 0 ? (
              <div className="field-helper">Nenhum cliente encontrado para esse filtro.</div>
            ) : null}

            <div className="cart-launch-actions-grid">
              <button
                type="button"
                className={`cart-launch-action ${orderType === 'delivery' ? 'active' : ''}`}
                onClick={focusDeliveryFlow}
              >
                Entrega
              </button>
                  <button type="button" className="cart-launch-action" onClick={openPaymentPanel}>
                    Pagamentos
                  </button>
                  <button
                    type="button"
                    className="cart-launch-action"
                    onClick={() => {
                      setOrderType('balcao');
                      window.setTimeout(() => {
                        customerPhoneInputRef.current?.focus();
                      }, 40);
                    }}
                  >
                    Balcão
                  </button>
              <button type="button" className="cart-launch-action" onClick={() => setShowAdjustmentPanel(true)}>
                Ajustar valor
              </button>
            </div>
              <div className="cart-launch-delivery-panel">
                {orderType === 'delivery' ? (
                  <>
                  <div className="delivery-cep-row cart-launch-inline-row">
                    <input
                      ref={cepInputRef}
                      value={customerCep}
                      onChange={(event) => {
                        setCustomerCep(formatCep(event.target.value));
                        setCustomerAddressNumber('');
                        setDeliveryBaseAddress('');
                        setAddress('');
                        setDeliveryQuote(null);
                        setDeliveryError('');
                      }}
                      onBlur={() => {
                        if (normalizeDigits(customerCep).length === 8) {
                          calculateDelivery(customerCep);
                        }
                      }}
                      placeholder="00000-000"
                      maxLength={9}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => calculateDelivery(customerCep)}
                      disabled={isCalculatingDelivery}
                    >
                      {isCalculatingDelivery ? 'Calculando...' : 'Calcular'}
                    </button>
                  </div>

                  {deliveryQuote ? (
                    <div className="delivery-info-box">
                      <span>Entrega: {formatDistance(deliveryQuote.distance_km)}</span>
                      <strong>{formatCurrency(deliveryQuote.fee)}</strong>
                    </div>
                  ) : null}
                  {deliveryError ? <div className="field-helper field-error">{deliveryError}</div> : null}
                  {normalizeDigits(customerCep).length > 0 && normalizeDigits(customerCep).length < 8 ? (
                    <div className="field-helper">
                      Complete o CEP com 8 números ou apague para preencher a taxa manualmente.
                    </div>
                  ) : null}

                  {normalizeDigits(customerCep).length === 8 ? (
                    <input
                      value={customerAddressNumber}
                      onChange={(event) => setCustomerAddressNumber(event.target.value)}
                      placeholder="Número"
                    />
                  ) : (
                    <input
                      ref={deliveryFeeInputRef}
                      type="number"
                      step="0.01"
                      min="0"
                      value={manualDeliveryFee}
                      onChange={(event) => setManualDeliveryFee(event.target.value)}
                      placeholder="Taxa de entrega (R$)"
                    />
                  )}

                  <textarea
                    ref={addressInputRef}
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    rows={3}
                    placeholder="Rua, numero, complemento..."
                  />
                  </>
                ) : (
                  <div className="field-helper" style={{ marginTop: 0 }}>
                    Pedido em balcão. Use telefone, nome e pagamentos para concluir rapidamente.
                  </div>
                )}
            </div>

            <div className="cart-launch-submit-row">
              <button
                className="cart-launch-submit"
                onClick={() => setShowCheckout(true)}
                disabled={!cart.length}
              >
                [ ENTER ] Gerar pedido
              </button>
              <button
                type="button"
                className="cart-launch-print-shortcut"
                onClick={openPaymentPanel}
                disabled={!cart.length}
                title="Finalizar e imprimir"
              >
                <Printer size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {pizzaBuilder.open && selectedPrimaryFlavor ? (
        <div className="modal-overlay" onClick={closePizzaBuilder}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>{pizzaBuilder.sourceType === 'pizza' ? 'Montar pizza' : 'Selecionar tamanho'}</h2>
              <button className="close-btn" onClick={closePizzaBuilder}>×</button>
            </div>

            <div className="mb-20">
              <label>Item selecionado</label>
              <input type="text" value={selectedPrimaryFlavor.name} readOnly />
            </div>

            <div className="mb-20">
              <label>Tamanho</label>
              <div className="flex" style={{ flexWrap: 'wrap', gap: '8px' }}>
                {Object.keys(selectedPrimaryFlavor.sizes).map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`btn ${pizzaBuilder.size === size ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: '1 0 40%' }}
                    onClick={() =>
                      updatePizzaBuilder({
                        size: size,
                        secondaryName: (pizzaBuilder.sourceType === 'pizza' && selectedSecondaryFlavor?.sizes[size]) ? pizzaBuilder.secondaryName : '',
                        borderName: '',
                      })
                    }
                  >
                    {sizeLabels[size] || size}
                  </button>
                ))}
              </div>
            </div>

            {pizzaBuilder.sourceType === 'pizza' ? (
              <div className="mb-20">
                <label>Segundo sabor</label>
                <select
                  value={pizzaBuilder.secondaryName}
                  onChange={(event) => updatePizzaBuilder({ secondaryName: event.target.value })}
                >
                  <option value="">Pizza inteira</option>
                  {secondFlavorOptions.map((flavor) => (
                    <option key={flavor.name} value={flavor.name}>
                      {flavor.name} ({formatCurrency(flavor.sizes[pizzaBuilder.size].price)})
                    </option>
                  ))}
                </select>
                <div style={{ color: 'var(--muted)', fontSize: '12px', marginTop: '6px' }}>
                  Se escolher dois sabores, sera cobrado o maior valor do tamanho selecionado.
                </div>
              </div>
            ) : null}

            {pizzaBuilder.sourceType === 'pizza' ? (
              <div className="mb-20">
                <label>Vai com borda?</label>
                <div className="flex">
                  <button
                    type="button"
                    className={`btn ${pizzaBuilder.wantsBorder === true ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1 }}
                    onClick={() => updatePizzaBuilder({ wantsBorder: true })}
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    className={`btn ${pizzaBuilder.wantsBorder === false ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1 }}
                    onClick={() => updatePizzaBuilder({ wantsBorder: false, borderName: '' })}
                  >
                    Nao
                  </button>
                </div>
              </div>
            ) : null}

            {pizzaBuilder.sourceType === 'pizza' && pizzaBuilder.wantsBorder ? (
              <div className="mb-20">
                <label>Borda</label>
                <div style={{ display: 'grid', gap: '10px' }}>
                  {visibleBorderOptions.map((border) => {
                    const borderProduct = border.sizes[pizzaBuilder.size];
                    const isSelected = pizzaBuilder.borderName === border.name;

                    if (!borderProduct) return null;

                    return (
                      <button
                        key={`${border.name}:${pizzaBuilder.size}`}
                        type="button"
                        className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ textAlign: 'left' }}
                        onClick={() => updatePizzaBuilder({ borderName: border.name })}
                      >
                        {border.name} - {formatCurrency(borderProduct.price)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="card">
              <h3>Resumo do item</h3>
              <div className="flex-between mb-10">
                <span>Tamanho</span>
                <span>{sizeLabels[pizzaBuilder.size] || pizzaBuilder.size}</span>
              </div>
              {pizzaBuilder.sourceType === 'pizza' && (
                <div className="flex-between mb-10">
                  <span>Sabores</span>
                  <span>
                    {pizzaBuilder.secondaryName
                      ? `1/2 ${pizzaBuilder.primaryName} + 1/2 ${pizzaBuilder.secondaryName}`
                      : pizzaBuilder.primaryName}
                  </span>
                </div>
              )}
              <div className="flex-between">
                <span>Total</span>
                <span>{formatCurrency(getPizzaUnitPrice())}</span>
              </div>
            </div>

            <div className="flex mt-20">
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={closePizzaBuilder}>
                Cancelar
              </button>
              <button className="btn btn-success" style={{ flex: 1 }} onClick={confirmPizzaSelection}>
                Adicionar ao pedido
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {flavorModePrompt.open ? (
        <div className="modal-overlay" onClick={closeFlavorModePrompt}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Quantidade de sabores</h2>
              <button className="close-btn" onClick={closeFlavorModePrompt}>×</button>
            </div>

            <div className="mb-20">
              <label>Sabor selecionado</label>
              <input type="text" value={flavorModePrompt.primaryName} readOnly />
            </div>

            <div className="flex">
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={chooseSingleFlavor}>
                1 sabor
              </button>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={chooseTwoFlavors}>
                2 sabores
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showAdjustmentPanel ? (
        <div className="modal-overlay" onClick={() => setShowAdjustmentPanel(false)}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Ajustar valor do pedido</h2>
              <button className="close-btn" onClick={() => setShowAdjustmentPanel(false)}>×</button>
            </div>

            <div className="grid grid-2 mb-20">
              <label>
                <span>Tipo de ajuste</span>
                <select
                  value={pricingAdjustment.type}
                  onChange={(event) => setPricingAdjustment((current) => ({ ...current, type: event.target.value }))}
                >
                  <option value="desconto">Desconto</option>
                  <option value="acrescimo">Acréscimo</option>
                </select>
              </label>

              <label>
                <span>Modo</span>
                <select
                  value={pricingAdjustment.mode}
                  onChange={(event) => setPricingAdjustment((current) => ({ ...current, mode: event.target.value }))}
                >
                  <option value="fixo">Valor fixo</option>
                  <option value="percentual">Porcentagem</option>
                </select>
              </label>
            </div>

            <div className="grid grid-2 mb-20">
              <label>
                <span>{pricingAdjustment.mode === 'percentual' ? 'Porcentagem (%)' : 'Valor do ajuste (R$)'}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pricingAdjustment.value}
                  onChange={(event) => setPricingAdjustment((current) => ({ ...current, value: event.target.value }))}
                  placeholder={pricingAdjustment.mode === 'percentual' ? 'Ex: 10' : 'Ex: 5,00'}
                />
              </label>

              <label>
                <span>Cupom</span>
                <input
                  value={pricingAdjustment.coupon}
                  onChange={(event) => setPricingAdjustment((current) => ({ ...current, coupon: event.target.value.toUpperCase() }))}
                  placeholder="Opcional"
                />
              </label>
            </div>

            <div className="card">
              <h3>Resumo do ajuste</h3>
              <div className="cart-total-row">
                <span>Base do pedido</span>
                <span>{formatCurrency(adjustmentBase)}</span>
              </div>
              <div className="cart-total-row">
                <span>{adjustmentLabel}</span>
                <span>{pricingAdjustment.type === 'acrescimo' ? '+' : '-'}{formatCurrency(normalizedAdjustmentAmount)}</span>
              </div>
              <div className="cart-total-row cart-total-final mt-20">
                <span>Total atualizado</span>
                <span>{formatCurrency(cartTotal)}</span>
              </div>
            </div>

            <div className="flex mt-20">
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowAdjustmentPanel(false)}>
                Fechar
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setShowAdjustmentPanel(false)}>
                Aplicar ajuste
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showCheckout ? (
        <div className="modal-overlay" onClick={() => setShowCheckout(false)}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Finalizar pedido</h2>
              <button className="close-btn" onClick={() => setShowCheckout(false)}>×</button>
            </div>

            <div className="mb-20">
              <label>Forma de pagamento</label>
              <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                <option value="">Selecione...</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="cartao_credito">Cartao de credito</option>
                <option value="cartao_debito">Cartao de debito</option>
                <option value="pix">PIX</option>
              </select>
            </div>

            {paymentMethod === 'dinheiro' ? (
              <div className="mb-20">
                <label>Troco para quanto?</label>
                <input type="number" step="0.01" value={changeFor} onChange={(event) => setChangeFor(event.target.value)} placeholder="Ex: 100.00" />
              </div>
            ) : null}

            <div className="mb-20">
              <label>Observacoes</label>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Ex: sem cebola, tocar campainha..." />
            </div>

            <div className="card">
              <h3>Resumo do pedido</h3>
              {cart.map((item) => (
                <div key={item.cart_key} className="flex-between mb-10">
                  <span>{item.quantity}x {item.display_name}</span>
                  <span>{formatCurrency(item.total)}</span>
                </div>
              ))}
              {orderType === 'delivery' ? (
                <>
                  <div className="flex-between mb-10">
                    <span>Subtotal dos itens</span>
                    <span>{formatCurrency(itemsTotal)}</span>
                  </div>
                  <div className="flex-between mb-10">
                    <span>Taxa de entrega</span>
                    <span>{formatCurrency(deliveryFee)}</span>
                  </div>
                  {deliveryQuote ? (
                    <div className="field-helper" style={{ marginTop: 0 }}>
                      Distancia calculada: {formatDistance(deliveryQuote.distance_km)}
                    </div>
                  ) : null}
                </>
              ) : null}
              {normalizedAdjustmentAmount > 0 ? (
                <div className="flex-between mb-10">
                  <span>{adjustmentLabel}</span>
                  <span>{pricingAdjustment.type === 'acrescimo' ? '+' : '-'}{formatCurrency(normalizedAdjustmentAmount)}</span>
                </div>
              ) : null}
              {pricingAdjustment.coupon ? (
                <div className="field-helper" style={{ marginTop: 0 }}>
                  Cupom aplicado: {pricingAdjustment.coupon}
                </div>
              ) : null}
              <div className="cart-total-row cart-total-final mt-20">
                <span>Total</span>
                <span>{formatCurrency(cartTotal)}</span>
              </div>
              {paymentMethod === 'dinheiro' && changeFor && Number(changeFor) > cartTotal ? (
                <div className="cart-total-row" style={{ marginTop: '10px', color: 'var(--success)', fontWeight: 'bold' }}>
                  <span>Troco a devolver</span>
                  <span>{formatCurrency(Number(changeFor) - cartTotal)}</span>
                </div>
              ) : null}
            </div>

            <div className="flex mt-20">
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowCheckout(false)}>
                Voltar
              </button>
              <button className="btn btn-success" style={{ flex: 1 }} onClick={handleSubmitOrder} disabled={isSubmitting}>
                {isSubmitting ? 'Salvando...' : 'Confirmar pedido'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default PDV;
