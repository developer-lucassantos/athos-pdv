const API_BASE_URL = 'https://athos-orders-api.athos-pdv-api.workers.dev';
const STORE_ID = 'ATHOS-TU8TZ';
const CLIENT_SESSION_KEY = 'athos-online-client-session:v5';
const STORE_WHATSAPP = '5511990153022';
const STORE_WHATSAPP_MESSAGE = 'Olá, fiz um pedido online e gostaria de saber o tempo de entrega';

const CATEGORY_LABELS = { all: 'Tudo', pizza: 'Pizzas', bebida: 'Bebidas' };

const PIZZA_FLAVORS_BASE = [
  { name: 'Alho frito', price: 44.99, description: 'Algo frito e mussarela.' },
  { name: 'Americana', price: 49.99, description: 'Presunto, ovo, milho, mussarela e tomate.' },
  { name: 'Atum I', price: 59.99, description: 'Atum, Cebola e Mussarela.' },
  { name: 'Atum II', price: 54.99, description: 'Atum e Cebola.' },
  { name: 'Baiana', price: 47.99, description: 'Calabresa Ralada, Ovos Cozidos, Cebola, Pimenta Calabresa e Molho Tabasco.' },
  { name: 'Bauru', price: 45.99, description: 'Presunto, tomate, oregano e mussarela.' },
  { name: 'Brócolis', price: 49.99, description: 'Mussarela, Brócolis, Bacon em Cubos, Catupiry Original e Alho Frito.' },
  { name: 'Caipira', price: 47.99, description: 'Frango Desfiado, Milho, Bacon em Cubos e Mussarela.' },
  { name: 'Calabresa', price: 45.00, description: 'Calabresa Fatiada e Cebola.', featured: true },
  { name: 'Calabresa com Catupiry', price: 47.99, description: 'Calabresa Fatiada, Catupiry Original e Cebola.' },
  { name: 'Carijó', price: 49.99, description: 'Frango desfiado, milho e catupiry.' },
  { name: 'Dois Queijos', price: 48.99, description: 'Mussarela e catupiry.' },
  { name: 'Doritos', price: 49.99, description: 'Molho de tomate temperado, Mussarela, e MUITOO Doritos!!' },
  { name: 'Doritos com cheedar', price: 59.99, description: 'Mussarela, cheeadar e doritos.' },
  { name: 'Frango com Milho', price: 44.99, description: 'Frango e milho.' },
  { name: 'Frango com Catupiry', price: 47.99, description: 'Frango desfiado e Catupiry.' },
  { name: 'Frango com Cheddar', price: 47.99, description: 'Frango desfiado e cheddar cremoso.' },
  { name: 'Frango com queijo', price: 49.99, description: 'Frango desfiado e mussarela.' },
  { name: 'Jardineira', price: 50.00, description: 'Frango desfiado, milho, ervilha e mussarela.' },
  { name: 'Magnifica', price: 55.00, description: 'Presunto, mussarela, calabresa, ervilha e cebola.' },
  { name: 'Marguerita', price: 46.99, description: 'Mussarela, Tomate, Parmesão e Manjericão.' },
  { name: 'Mata Fome', price: 54.99, description: 'Calabresa, Presunto, Ovo, Bacon e Mussarela.' },
  { name: 'Milho com catupiry Especial', price: 47.99, description: 'Milho, catupiry e mussarela.' },
  { name: 'Mineira', price: 55.00, description: 'Mussarela, bacon, ovos e cebola.' },
  { name: 'Mista', price: 50.00, description: 'Calabresa, cebola e mussarela.' },
  { name: 'Mussarela', price: 45.00, description: 'Mussarela e Tomate.' },
  { name: 'Pepperoni', price: 47.99, description: 'Mussarela, Pepperoni.' },
  { name: 'Pepperoni Cheese', price: 49.99, description: 'Mussarela, Pepperoni, Cream Cheese e Parmesão.' },
  { name: 'Portuguesa', price: 46.99, description: 'Presunto, Ervilha, Ovos Cozidos, Cebola e Mussarela.' },
  { name: 'Quatro Queijos', price: 51.99, description: 'Mussarela, Catupiry, Provolone e Parmesão.' },
  { name: 'Raladinha com Cream Cheese', price: 46.99, description: 'Mussarela, Calabresa Ralada e Cream Cheese.' },
  { name: 'Toscana', price: 47.99, description: 'Calabresa Fatiada, Cebola e Mussarela.' },
  { name: 'Toscana 2', price: 48.99, description: 'Calabresa, mussrela e bacon.' },
  { name: 'X- Tudo', price: 65.00, description: 'Presunto, calabresa, frango, ovo, ervilha, cebola, bacon, tomate e mussarela.' },
  { name: 'Milho', price: 48.00, description: 'Milho e mussarela.' },
  { name: 'Francesa', price: 55.00, description: 'Palmito c/bancon, presunto e mussarela.' },
  { name: 'Do chefe', price: 49.99, description: 'Calabresa, bacon, mussarela, catupiry.' },
  { name: 'Atum com catupiry', price: 63.00, description: 'Atum e catupiry.' },
  { name: 'Gaúcha', price: 60.00, description: 'Calabresa fatiada, rodelas de cebola, Nosso exclusivo molho de churrasco e mussarela.' },
  { name: 'Frango com queijo e cheddar', price: 53.99, description: 'Frango, mussrela e cheddar.' },
  { name: 'Frango com cream chesse', price: 47.99, description: 'Frango com cream chesse.' },
];

const PIZZA_BORDERS = [
  { key: 'borda_cheddar', name: 'BORDA CHEDDAR', price: 12 },
  { key: 'borda_catupiry', name: 'BORDA CATUPIRY', price: 12 },
  { key: 'borda_tradicional', name: 'BORDA TRADICIONAL (SEM RECHEIO)', price: 0 },
  { key: 'borda_cream', name: 'BORDA CREEAM CHESSE', price: 12 },
];

const PIZZA_EXTRAS = [
  { key: 'extra_catupiry', name: 'EXTRA CATUPIRY', price: 10 },
  { key: 'extra_bacon', name: 'EXTRA BACON', price: 10 },
  { key: 'extra_palmito', name: 'EXTRA PALMITO', price: 10 },
  { key: 'extra_queijo', name: 'EXTRA QUEIJO', price: 10 },
  { key: 'extra_milho', name: 'EXTRA MILHO', price: 10 },
  { key: 'extra_ovo', name: 'EXTRA OVO', price: 10 },
];

const state = {
  catalog: [],
  beverages: [],
  pizzaFlavors: [],
  filteredBeverages: [],
  cart: [],
  customer: null,
  category: 'all',
  search: '',
  deliveryFee: 0,
  addressBase: '',
  addressCityUf: '',
  builder: {
    open: false,
    flavorSearch: '',
    selectedFlavorKeys: [],
    selectedBorderKey: 'borda_tradicional',
    selectedExtras: [],
  },
};

const el = {
  loginCard: document.getElementById('loginCard'),
  orderCard: document.getElementById('orderCard'),
  loginName: document.getElementById('loginName'),
  loginPhone: document.getElementById('loginPhone'),
  loginButton: document.getElementById('loginButton'),
  logoutButton: document.getElementById('logoutButton'),
  storeLabel: document.getElementById('storeLabel'),
  orderType: document.getElementById('orderType'),
  paymentMethod: document.getElementById('paymentMethod'),
  deliveryFields: document.getElementById('deliveryFields'),
  customerCep: document.getElementById('customerCep'),
  customerNumber: document.getElementById('customerNumber'),
  address: document.getElementById('address'),
  addressComplement: document.getElementById('addressComplement'),
  deliveryQuote: document.getElementById('deliveryQuote'),
  searchInput: document.getElementById('searchInput'),
  categoryFilters: document.getElementById('categoryFilters'),
  catalog: document.getElementById('catalog'),
  cartModal: document.getElementById('cartModal'),
  closeCartButton: document.getElementById('closeCartButton'),
  cartFab: document.getElementById('cartFab'),
  cartFabCount: document.getElementById('cartFabCount'),
  cartItems: document.getElementById('cartItems'),
  notes: document.getElementById('notes'),
  changeFor: document.getElementById('changeFor'),
  subtotalValue: document.getElementById('subtotalValue'),
  deliveryFeeValue: document.getElementById('deliveryFeeValue'),
  orderTotal: document.getElementById('orderTotal'),
  submitOrderButton: document.getElementById('submitOrderButton'),
  feedback: document.getElementById('feedback'),
  successModal: document.getElementById('successModal'),
  closeSuccessModal: document.getElementById('closeSuccessModal'),
  whatsappStatusButton: document.getElementById('whatsappStatusButton'),
  pizzaBuilderModal: document.getElementById('pizzaBuilderModal'),
  closePizzaBuilder: document.getElementById('closePizzaBuilder'),
  builderFlavorSearch: document.getElementById('builderFlavorSearch'),
  builderFlavorList: document.getElementById('builderFlavorList'),
  builderBorderList: document.getElementById('builderBorderList'),
  builderExtraList: document.getElementById('builderExtraList'),
  builderSummary: document.getElementById('builderSummary'),
  addBuiltPizzaButton: document.getElementById('addBuiltPizzaButton'),
};

const digits = (v) => String(v || '').replace(/\D/g, '');
const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatCep = (v) => {
  const n = digits(v).slice(0, 8);
  if (n.length <= 5) return n;
  return `${n.slice(0, 5)}-${n.slice(5)}`;
};
const formatPhone = (v) => {
  const n = digits(v).slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
};
const normalizeText = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

function setFeedback(text, kind = '') {
  el.feedback.textContent = text || '';
  el.feedback.className = 'feedback';
  if (kind) el.feedback.classList.add(kind);
}

function calcTotals() {
  const subtotal = state.cart.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const fee = el.orderType.value === 'delivery' ? Number(state.deliveryFee || 0) : 0;
  return { subtotal, fee, total: subtotal + fee };
}

function renderAuth() {
  const loggedIn = Boolean(state.customer);
  el.loginCard.classList.toggle('hidden', loggedIn);
  el.orderCard.classList.toggle('hidden', !loggedIn);
  if (loggedIn) {
    el.storeLabel.textContent = `${state.customer.name} • ${state.customer.phone}`;
  }
  renderCartFab();
}

function saveSession() {
  if (state.customer) {
    localStorage.setItem(CLIENT_SESSION_KEY, JSON.stringify(state.customer));
  }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(CLIENT_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getFlavorByKey(key) {
  return state.pizzaFlavors.find((flavor) => flavor.key === key) || null;
}

function getBorderByKey(key) {
  return PIZZA_BORDERS.find((border) => border.key === key) || PIZZA_BORDERS[2];
}

function getSelectedFlavors() {
  return state.builder.selectedFlavorKeys.map(getFlavorByKey).filter(Boolean);
}

function getSelectedExtras() {
  return state.builder.selectedExtras
    .map((extraKey) => PIZZA_EXTRAS.find((extra) => extra.key === extraKey))
    .filter(Boolean);
}

function calcBuiltPizzaUnitPrice() {
  const flavors = getSelectedFlavors();
  if (!flavors.length) return 0;
  const base = Math.max(...flavors.map((flavor) => Number(flavor.price || 0)));
  const border = getBorderByKey(state.builder.selectedBorderKey);
  const extrasTotal = getSelectedExtras().reduce((sum, extra) => sum + Number(extra.price || 0), 0);
  return Number((base + Number(border.price || 0) + extrasTotal).toFixed(2));
}

function openPizzaBuilder() {
  state.builder.open = true;
  el.pizzaBuilderModal.classList.remove('hidden');
  renderPizzaBuilder();
}

function closePizzaBuilder() {
  state.builder.open = false;
  el.pizzaBuilderModal.classList.add('hidden');
}

function resetPizzaBuilder() {
  state.builder.flavorSearch = '';
  state.builder.selectedFlavorKeys = [];
  state.builder.selectedBorderKey = 'borda_tradicional';
  state.builder.selectedExtras = [];
}

function renderPizzaBuilder() {
  if (!state.builder.open) return;

  const query = normalizeText(state.builder.flavorSearch);
  const filteredFlavors = state.pizzaFlavors.filter((flavor) => {
    if (!query) return true;
    return normalizeText(`${flavor.name} ${flavor.description}`).includes(query);
  });

  el.builderFlavorList.innerHTML = filteredFlavors
    .map((flavor) => {
      const checked = state.builder.selectedFlavorKeys.includes(flavor.key);
      const disabled = !checked && state.builder.selectedFlavorKeys.length >= 2;
      return `
        <label class="builder-option ${checked ? 'selected' : ''} ${disabled ? 'disabled' : ''}">
          <input type="checkbox" data-builder-flavor="${flavor.key}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
          <div>
            <strong>${flavor.name}</strong>
            ${flavor.featured ? '<span class="option-badge">Mais pedido</span>' : ''}
            <small>${flavor.description}</small>
          </div>
          <strong>${money(flavor.price)}</strong>
        </label>
      `;
    })
    .join('');

  el.builderBorderList.innerHTML = PIZZA_BORDERS.map((border) => `
    <label class="builder-option ${state.builder.selectedBorderKey === border.key ? 'selected' : ''}">
      <input type="radio" name="builderBorder" data-builder-border="${border.key}" ${state.builder.selectedBorderKey === border.key ? 'checked' : ''} />
      <div>
        <strong>${border.name}</strong>
      </div>
      <strong>${border.price > 0 ? money(border.price) : 'Grátis'}</strong>
    </label>
  `).join('');

  el.builderExtraList.innerHTML = PIZZA_EXTRAS.map((extra) => {
    const checked = state.builder.selectedExtras.includes(extra.key);
    const disabled = !checked && state.builder.selectedExtras.length >= 2;
    return `
      <label class="builder-option ${checked ? 'selected' : ''} ${disabled ? 'disabled' : ''}">
        <input type="checkbox" data-builder-extra="${extra.key}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
        <div>
          <strong>${extra.name}</strong>
        </div>
        <strong>${money(extra.price)}</strong>
      </label>
    `;
  }).join('');

  const flavors = getSelectedFlavors();
  const border = getBorderByKey(state.builder.selectedBorderKey);
  const extras = getSelectedExtras();
  const total = calcBuiltPizzaUnitPrice();
  el.builderSummary.innerHTML = `
    <strong>Resumo da pizza</strong>
    <div>Sabor(es): ${flavors.length ? flavors.map((f) => f.name).join(' / ') : 'Selecione ao menos 1 sabor'}</div>
    <div>Borda: ${border.name}</div>
    <div>Adicionais: ${extras.length ? extras.map((e) => e.name).join(', ') : 'Nenhum'}</div>
    <div class="builder-total">Total unitário: ${money(total)}</div>
  `;
  el.addBuiltPizzaButton.disabled = flavors.length < 1;
}

function buildPizzaCartSignature(payload) {
  return [
    payload.product_id,
    payload.secondary_product_id || 0,
    payload.border_name || '',
    payload.observations || '',
  ].join('|');
}

function addBuiltPizzaToCart() {
  const selectedFlavors = getSelectedFlavors();
  if (selectedFlavors.length < 1) {
    setFeedback('Selecione pelo menos 1 sabor da pizza.', 'error');
    return;
  }

  const primary = selectedFlavors[0];
  if (!primary.productId) {
    setFeedback('Esse sabor ainda não está vinculado no sistema da loja. Atualize o cardápio no ATHOS.', 'error');
    return;
  }

  const secondary = selectedFlavors[1] || null;
  const border = getBorderByKey(state.builder.selectedBorderKey);
  const extras = getSelectedExtras();
  const unitPrice = calcBuiltPizzaUnitPrice();
  const extrasLabel = extras.length ? `Adicionais: ${extras.map((extra) => extra.name).join(', ')}` : '';
  const cartPayload = {
    cart_id: `c_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    product_id: Number(primary.productId),
    product_name: `Pizza Grande - ${primary.name}${secondary ? ` / ${secondary.name}` : ''}`,
    product_description: primary.description || null,
    secondary_product_id: secondary?.productId ? Number(secondary.productId) : null,
    secondary_product_name: secondary?.name || null,
    border_name: border?.name || null,
    observations: extrasLabel || null,
    product_type: 'pizza',
    quantity: 1,
    unit_price: unitPrice,
    total: unitPrice,
  };

  const signature = buildPizzaCartSignature(cartPayload);
  const existing = state.cart.find((item) => item.signature === signature);
  if (existing) {
    existing.quantity += 1;
    existing.total = Number((existing.quantity * existing.unit_price).toFixed(2));
  } else {
    state.cart.push({ ...cartPayload, signature });
  }

  closePizzaBuilder();
  renderCart();
  setFeedback(`Pizza adicionada: ${cartPayload.product_name}`, 'success');
}

function addBeverageToCart(beverage) {
  const name = `${beverage.name}${beverage.description ? ` (${beverage.description})` : ''}`;
  const existing = state.cart.find((item) => item.product_id === beverage.id && item.product_type === 'bebida');
  if (existing) {
    existing.quantity += 1;
    existing.total = Number((existing.quantity * existing.unit_price).toFixed(2));
  } else {
    state.cart.push({
      cart_id: `c_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
      signature: `bebida|${beverage.id}`,
      product_id: Number(beverage.id),
      product_name: beverage.name,
      product_description: beverage.description || null,
      secondary_product_id: null,
      secondary_product_name: null,
      border_name: null,
      observations: null,
      product_type: 'bebida',
      quantity: 1,
      unit_price: Number(beverage.price),
      total: Number(beverage.price),
    });
  }
  renderCart();
  setFeedback(`${name} adicionado ao carrinho.`, 'success');
}

function renderCatalog() {
  const showPizzaBuilder = state.category === 'all' || state.category === 'pizza';
  const showBeverages = state.category === 'all' || state.category === 'bebida';
  const query = normalizeText(state.search);

  const beverageFiltered = state.beverages.filter((beverage) => {
    if (!query) return true;
    return normalizeText(`${beverage.name} ${beverage.description}`).includes(query);
  });
  state.filteredBeverages = beverageFiltered;

  const sections = [];
  if (showPizzaBuilder) {
    sections.push(`
      <article class="product-card spotlight-card">
        <span class="product-badge">Pizza Grande</span>
        <div class="product-title">Monte sua pizza do seu jeito</div>
        <div class="product-desc">Escolha de 1 a 2 sabores, borda e até 2 adicionais.</div>
        <div class="product-price">a partir de ${money(Math.min(...state.pizzaFlavors.map((flavor) => flavor.price || 0)))}</div>
        <button class="btn primary" id="openPizzaBuilderButton">Montar Pizza Grande</button>
      </article>
    `);
  }

  if (showBeverages) {
    if (beverageFiltered.length) {
      sections.push(
        ...beverageFiltered.map((beverage) => `
          <article class="product-card">
            <span class="product-badge">Bebida</span>
            <div class="product-title">${beverage.name}</div>
            <div class="product-desc">${beverage.description || 'Sem descrição.'}</div>
            <div class="product-price">${money(beverage.price)}</div>
            <button class="btn primary" data-beverage-id="${beverage.id}">Adicionar</button>
          </article>
        `)
      );
    } else {
      sections.push('<p class="muted">Nenhuma bebida encontrada nesse filtro.</p>');
    }
  }

  el.catalog.innerHTML = sections.join('');
  document.getElementById('openPizzaBuilderButton')?.addEventListener('click', () => {
    resetPizzaBuilder();
    openPizzaBuilder();
  });

  el.catalog.querySelectorAll('[data-beverage-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const beverageId = Number(button.getAttribute('data-beverage-id'));
      const beverage = state.beverages.find((item) => Number(item.id) === beverageId);
      if (beverage) addBeverageToCart(beverage);
    });
  });
}

function renderCategoryFilters() {
  const categories = ['all', 'pizza', 'bebida'];
  el.categoryFilters.innerHTML = categories
    .map((category) => `<button class="chip ${state.category === category ? 'active' : ''}" data-category="${category}">${CATEGORY_LABELS[category]}</button>`)
    .join('');

  el.categoryFilters.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => {
      state.category = button.getAttribute('data-category');
      renderCategoryFilters();
      renderCatalog();
    });
  });
}

function renderCartFab() {
  const count = state.cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  el.cartFabCount.textContent = String(count);
  const isCartOpen = !el.cartModal.classList.contains('hidden');
  el.cartFab.classList.toggle('hidden', !state.customer || count === 0 || isCartOpen);
}

function openCart() {
  el.cartModal.classList.remove('hidden');
  renderCartFab();
}

function closeCart() {
  el.cartModal.classList.add('hidden');
  renderCartFab();
}

function openSuccessModal() {
  const url = `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(STORE_WHATSAPP_MESSAGE)}`;
  el.whatsappStatusButton.setAttribute('href', url);
  el.successModal.classList.remove('hidden');
}

function closeSuccessModal() {
  el.successModal.classList.add('hidden');
}

function renderCart() {
  if (!state.cart.length) {
    el.cartItems.innerHTML = '<p class="muted">Seu carrinho está vazio.</p>';
  } else {
    el.cartItems.innerHTML = state.cart
      .map((item) => `
        <article class="cart-row" data-id="${item.cart_id}">
          <div class="cart-main">
            <div>
              <strong>${item.product_name}</strong>
              <small>${money(item.unit_price)} cada</small>
              ${item.secondary_product_name ? `<small>2º sabor: ${item.secondary_product_name}</small>` : ''}
              ${item.border_name ? `<small>${item.border_name}</small>` : ''}
              ${item.observations ? `<small>${item.observations}</small>` : ''}
            </div>
            <strong>${money(item.total)}</strong>
          </div>
          <div class="qty-controls">
            <button class="qty-btn" data-action="decrease">-</button>
            <span class="qty-value">${item.quantity}</span>
            <button class="qty-btn" data-action="increase">+</button>
          </div>
        </article>
      `)
      .join('');

    el.cartItems.querySelectorAll('.cart-row').forEach((row) => {
      const cartId = row.getAttribute('data-id');
      row.querySelector('[data-action="decrease"]').addEventListener('click', () => updateCartQty(cartId, -1));
      row.querySelector('[data-action="increase"]').addEventListener('click', () => updateCartQty(cartId, 1));
    });
  }

  const totals = calcTotals();
  el.subtotalValue.textContent = money(totals.subtotal);
  el.deliveryFeeValue.textContent = money(totals.fee);
  el.orderTotal.textContent = money(totals.total);
  renderCartFab();
}

function updateCartQty(cartId, delta) {
  const item = state.cart.find((cartItem) => cartItem.cart_id === cartId);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter((cartItem) => cartItem.cart_id !== cartId);
  } else {
    item.total = Number((item.quantity * item.unit_price).toFixed(2));
  }
  renderCart();
}

function normalizeCatalogType(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'pizza') return 'pizza';
  if (normalized === 'bebida') return 'bebida';
  return 'outro';
}

function chooseFallbackPizzaId(allTraditionalPizzas) {
  const atum = allTraditionalPizzas.find((pizza) => normalizeText(pizza.name).includes('atum'));
  if (atum) return Number(atum.id);
  return Number(allTraditionalPizzas[0]?.id || 0);
}

function resolvePizzaFlavorCatalog(baseFlavors, allTraditionalPizzas) {
  const normalizedMap = new Map(
    allTraditionalPizzas.map((pizza) => [normalizeText(pizza.name), pizza])
  );

  const aliases = {
    'atum i': 'atum 1',
    'x- tudo': 'x-tudo',
  };

  const fallbackPizzaId = chooseFallbackPizzaId(allTraditionalPizzas);
  return baseFlavors.map((flavor) => {
    const normalizedName = normalizeText(flavor.name);
    const direct = normalizedMap.get(normalizedName);
    const alias = normalizedMap.get(aliases[normalizedName] || '');
    const found = direct || alias || null;

    return {
      key: normalizedName,
      name: flavor.name,
      description: flavor.description,
      price: Number(flavor.price),
      productId: Number(found?.id || fallbackPizzaId || 0),
      featured: Boolean(flavor.featured),
    };
  });
}

async function loadCatalog() {
  const response = await fetch('./catalog.json', { cache: 'no-store' });
  const payload = await response.json();
  state.catalog = (payload.catalog || []).map((product) => ({
    id: Number(product.id),
    name: String(product.name || '').trim(),
    description: String(product.description || '').trim(),
    price: Number(product.price || 0),
    type: normalizeCatalogType(product.type),
    size: String(product.size || '').toLowerCase(),
  }));

  const traditionalPizzas = state.catalog.filter((product) => product.type === 'pizza' && product.size === 'tradicional');
  state.pizzaFlavors = resolvePizzaFlavorCatalog(PIZZA_FLAVORS_BASE, traditionalPizzas);
  state.beverages = state.catalog.filter((product) => product.type === 'bebida' && product.price > 0);

  renderCategoryFilters();
  renderCatalog();
}

async function fillAddressFromCep() {
  const cep = digits(el.customerCep.value);
  if (cep.length !== 8) {
    state.addressBase = '';
    state.addressCityUf = '';
    el.address.value = '';
    return;
  }

  const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { cache: 'no-store' });
  const data = await response.json();
  if (data.erro) {
    state.addressBase = '';
    state.addressCityUf = '';
    el.address.value = '';
    throw new Error('CEP não encontrado.');
  }

  const street = String(data.logradouro || '').trim();
  const district = String(data.bairro || '').trim();
  const city = String(data.localidade || '').trim();
  const uf = String(data.uf || '').trim();
  const line = [street, district].filter(Boolean).join(' - ');

  state.addressBase = line;
  state.addressCityUf = [city, uf].filter(Boolean).join('/');
  el.address.value = [line, state.addressCityUf].filter(Boolean).join(' • ');
}

async function calcDelivery() {
  if (el.orderType.value !== 'delivery') {
    state.deliveryFee = 0;
    el.deliveryQuote.textContent = 'Retirada no balcão.';
    renderCart();
    return;
  }

  const cep = digits(el.customerCep.value);
  if (cep.length !== 8) {
    state.deliveryFee = 0;
    el.deliveryQuote.textContent = 'Informe o CEP para calcular a taxa.';
    renderCart();
    return;
  }

  await fillAddressFromCep();
  const quoteResponse = await fetch(`${API_BASE_URL}/public/delivery-quote?storeId=${encodeURIComponent(STORE_ID)}&cep=${encodeURIComponent(cep)}`);
  const quotePayload = await quoteResponse.json();
  if (!quoteResponse.ok || !quotePayload.ok) {
    throw new Error(quotePayload.error || 'Falha ao calcular taxa de entrega.');
  }

  state.deliveryFee = Number(quotePayload.fee || 0);
  el.deliveryQuote.textContent = `${quotePayload.message} • ${money(state.deliveryFee)}`;
  renderCart();
}

function buildOrderPayload() {
  const totals = calcTotals();
  if (!state.cart.length) throw new Error('Adicione itens no carrinho.');
  if (!el.paymentMethod.value) throw new Error('Selecione a forma de pagamento.');

  const isDelivery = el.orderType.value === 'delivery';
  const cep = digits(el.customerCep.value);
  const number = String(el.customerNumber.value || '').trim();
  if (isDelivery && cep.length !== 8) throw new Error('Informe CEP válido.');
  if (isDelivery && !state.addressBase) throw new Error('CEP sem endereço válido. Confira o CEP.');
  if (isDelivery && !number) throw new Error('Informe somente o número do endereço.');

  const changeForRaw = el.changeFor.value ? Number(el.changeFor.value) : null;
  if (Number.isFinite(changeForRaw) && changeForRaw < totals.total) {
    throw new Error('Troco deve ser maior ou igual ao total.');
  }

  const complement = String(el.addressComplement.value || '').trim();
  const fullAddress = isDelivery
    ? `${state.addressBase}, nº ${number}${complement ? `, ${complement}` : ''}${state.addressCityUf ? ` - ${state.addressCityUf}` : ''}`
    : '';

  return {
    storeId: STORE_ID,
    customer_name: state.customer.name,
    customer_phone: digits(state.customer.phone),
    customer_cep: isDelivery ? cep : '',
    order_type: el.orderType.value,
    payment_method: el.paymentMethod.value,
    address: fullAddress,
    notes: String(el.notes.value || '').trim(),
    total: Number(totals.total.toFixed(2)),
    delivery_fee: Number(totals.fee.toFixed(2)),
    change_for: Number.isFinite(changeForRaw) ? Number(changeForRaw.toFixed(2)) : null,
    items: state.cart.map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      product_description: item.product_description || null,
      secondary_product_id: item.secondary_product_id || null,
      secondary_product_name: item.secondary_product_name || null,
      border_name: item.border_name || null,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total: item.total,
      observations: item.observations || null,
    })),
  };
}

async function submitOrder() {
  const response = await fetch(`${API_BASE_URL}/public/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildOrderPayload()),
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || 'Falha ao enviar pedido.');
  }

  state.cart = [];
  el.notes.value = '';
  el.changeFor.value = '';
  closeCart();
  renderCart();
  setFeedback(`Pedido enviado com sucesso! Código: ${payload.orderId}`, 'success');
  openSuccessModal();
}

function bindEvents() {
  el.loginPhone.addEventListener('input', () => { el.loginPhone.value = formatPhone(el.loginPhone.value); });
  el.customerCep.addEventListener('input', () => { el.customerCep.value = formatCep(el.customerCep.value); });

  el.loginButton.addEventListener('click', () => {
    const name = String(el.loginName.value || '').trim();
    const phone = formatPhone(el.loginPhone.value);
    if (!name) return setFeedback('Informe seu nome.', 'error');
    if (digits(phone).length < 10) return setFeedback('Informe celular válido.', 'error');
    state.customer = { name, phone };
    saveSession();
    renderAuth();
    setFeedback('');
  });

  el.logoutButton.addEventListener('click', () => {
    state.customer = null;
    localStorage.removeItem(CLIENT_SESSION_KEY);
    closeCart();
    renderAuth();
  });

  el.orderType.addEventListener('change', async () => {
    el.deliveryFields.classList.toggle('hidden', el.orderType.value !== 'delivery');
    try {
      await calcDelivery();
    } catch (error) {
      setFeedback(error.message || 'Falha ao calcular taxa.', 'error');
    }
  });

  el.customerCep.addEventListener('blur', async () => {
    try {
      await calcDelivery();
    } catch (error) {
      setFeedback(error.message || 'Falha ao carregar CEP.', 'error');
    }
  });

  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value || '';
    renderCatalog();
  });

  el.cartFab.addEventListener('click', () => openCart());
  el.closeCartButton.addEventListener('click', closeCart);
  el.closeSuccessModal.addEventListener('click', closeSuccessModal);
  el.closePizzaBuilder.addEventListener('click', closePizzaBuilder);

  el.builderFlavorSearch.addEventListener('input', () => {
    state.builder.flavorSearch = el.builderFlavorSearch.value || '';
    renderPizzaBuilder();
  });

  el.builderFlavorList.addEventListener('change', (event) => {
    const target = event.target;
    const key = target?.getAttribute?.('data-builder-flavor');
    if (!key) return;

    const selected = state.builder.selectedFlavorKeys.includes(key);
    if (selected) {
      state.builder.selectedFlavorKeys = state.builder.selectedFlavorKeys.filter((item) => item !== key);
    } else if (state.builder.selectedFlavorKeys.length < 2) {
      state.builder.selectedFlavorKeys.push(key);
    }
    renderPizzaBuilder();
  });

  el.builderBorderList.addEventListener('change', (event) => {
    const target = event.target;
    const key = target?.getAttribute?.('data-builder-border');
    if (!key) return;
    state.builder.selectedBorderKey = key;
    renderPizzaBuilder();
  });

  el.builderExtraList.addEventListener('change', (event) => {
    const target = event.target;
    const key = target?.getAttribute?.('data-builder-extra');
    if (!key) return;

    const selected = state.builder.selectedExtras.includes(key);
    if (selected) {
      state.builder.selectedExtras = state.builder.selectedExtras.filter((item) => item !== key);
    } else if (state.builder.selectedExtras.length < 2) {
      state.builder.selectedExtras.push(key);
    }
    renderPizzaBuilder();
  });

  el.addBuiltPizzaButton.addEventListener('click', addBuiltPizzaToCart);

  document.addEventListener('click', (event) => {
    if (event.target?.getAttribute?.('data-close-success-modal')) closeSuccessModal();
    if (event.target?.getAttribute?.('data-close-cart-modal')) closeCart();
    if (event.target?.getAttribute?.('data-close-pizza-builder')) closePizzaBuilder();
  });

  el.submitOrderButton.addEventListener('click', async () => {
    try {
      setFeedback('Enviando pedido...');
      await submitOrder();
    } catch (error) {
      setFeedback(error.message || 'Falha ao enviar pedido.', 'error');
      openCart();
    }
  });
}

async function init() {
  bindEvents();
  state.customer = loadSession();
  renderAuth();
  await loadCatalog();
  await calcDelivery().catch(() => {});
  renderCart();
}

init().catch((error) => {
  setFeedback(error.message || 'Falha ao iniciar site de pedidos.', 'error');
});
