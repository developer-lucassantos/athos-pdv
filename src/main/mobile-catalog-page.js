export function buildMobileCatalogHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <title>Athos | Cadastro por codigo</title>
  <style>
    :root {
      --bg: #eef5ff;
      --card: #ffffff;
      --primary: #0f7fe5;
      --primary-dark: #075484;
      --purple: #7d4df4;
      --text: #161b2d;
      --muted: #60708f;
      --line: #dce6f5;
      --success: #147a31;
      --danger: #a32121;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      padding: 14px;
      background:
        radial-gradient(circle at top left, rgba(125, 77, 244, 0.22), transparent 32%),
        radial-gradient(circle at bottom right, rgba(15, 127, 229, 0.18), transparent 36%),
        linear-gradient(145deg, #f8fbff, var(--bg));
      color: var(--text);
    }

    .shell {
      max-width: 560px;
      margin: 0 auto;
      display: grid;
      gap: 12px;
    }

    .hero {
      border-radius: 24px;
      padding: 20px;
      background: linear-gradient(135deg, #073b5d, #0f7fe5);
      color: #fff;
      box-shadow: 0 18px 36px rgba(15, 127, 229, 0.22);
    }

    .eyebrow {
      display: inline-flex;
      border-radius: 999px;
      padding: 6px 10px;
      background: rgba(255, 255, 255, 0.16);
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }

    h1 {
      margin: 0;
      font-size: 28px;
      line-height: 1.05;
    }

    .hero p {
      margin: 8px 0 0;
      color: rgba(255, 255, 255, 0.86);
      font-size: 14px;
      line-height: 1.4;
    }

    .card {
      border: 1px solid var(--line);
      border-radius: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.96);
      box-shadow: 0 14px 32px rgba(36, 50, 88, 0.1);
    }

    button {
      border: 0;
      border-radius: 16px;
      min-height: 52px;
      padding: 13px 14px;
      font-size: 15px;
      font-weight: 900;
      cursor: pointer;
    }

    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .btn-primary {
      background: linear-gradient(135deg, var(--primary), var(--purple));
      color: #fff;
    }

    .btn-secondary {
      background: #eaf4ff;
      color: #0b67be;
      border: 1px solid #b8dfff;
    }

    .btn-ghost {
      background: #f3f6fb;
      color: #41506c;
    }

    .btn-success {
      background: #176f2a;
      color: #fff;
    }

    label {
      display: block;
      margin: 13px 0 6px;
      color: #34405a;
      font-size: 13px;
      font-weight: 850;
    }

    input, select, textarea {
      width: 100%;
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 13px;
      min-height: 50px;
      background: #fff;
      color: var(--text);
      font-size: 16px;
      outline: none;
    }

    input:focus, select:focus, textarea:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(15, 127, 229, 0.12);
    }

    textarea {
      min-height: 76px;
      resize: vertical;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .grid-3 {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 10px;
    }

    .hint {
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.35;
      margin-top: 7px;
    }

    .status {
      display: none;
      border-radius: 16px;
      padding: 12px 13px;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.35;
      border: 1px solid transparent;
    }

    .status.show { display: block; }
    .status.info { color: #31527d; background: #eef6ff; border-color: #cbe4ff; }
    .status.success { color: var(--success); background: #ecfff1; border-color: #b9edc7; }
    .status.error { color: var(--danger); background: #fff0f0; border-color: #ffc4c4; }

    .product-state {
      display: none;
      border-radius: 16px;
      padding: 10px 12px;
      background: #f6f9ff;
      border: 1px solid var(--line);
      color: #33405c;
      font-size: 13px;
      font-weight: 800;
    }

    .product-state.show { display: block; }

    .existing-product-prompt {
      display: none;
      border-radius: 18px;
      padding: 14px;
      margin-bottom: 12px;
      background: #fff8e8;
      border: 1px solid #f4d083;
      color: #4c3210;
      box-shadow: 0 10px 24px rgba(130, 90, 15, 0.08);
    }

    .existing-product-prompt.show {
      display: grid;
      gap: 10px;
    }

    .existing-product-prompt strong {
      display: block;
      font-size: 16px;
      line-height: 1.25;
    }

    .existing-product-prompt span {
      display: block;
      color: #6c5122;
      font-size: 13px;
      font-weight: 750;
      line-height: 1.35;
    }

    .existing-product-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .new-category-field {
      display: none;
    }

    .new-category-field.show {
      display: block;
    }

    .checkbox-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      min-height: 50px;
      margin: 13px 0 0;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: #f8fbff;
      color: #34405a;
      font-size: 13px;
      font-weight: 850;
      line-height: 1.3;
    }

    .checkbox-row input {
      width: 18px;
      min-height: 18px;
      margin-top: 1px;
      flex: 0 0 auto;
    }

    .direct-stock-field {
      display: grid;
    }

    .direct-stock-field.hidden {
      display: none;
    }

    .form-actions {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin-top: 16px;
    }

    .footer {
      text-align: center;
      color: var(--muted);
      font-size: 12px;
      padding: 4px 8px 10px;
    }

    @media (max-width: 430px) {
      body { padding: 10px; }
      h1 { font-size: 25px; }
      .grid-2, .grid-3, .existing-product-actions { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <section class="hero">
      <div class="eyebrow" id="heroEyebrow">Athos Adega</div>
      <h1 id="heroTitle">Cadastro do produto</h1>
      <p id="heroDescription">Confira o codigo bipado, informe nome, quantidade e valor de venda.</p>
    </section>

    <section class="card">
      <div id="productState" class="product-state"></div>
      <div id="existingProductPrompt" class="existing-product-prompt">
        <strong>Esse produto ja foi cadastrado. Deseja editar ele?</strong>
        <span id="existingProductSummary"></span>
        <div class="existing-product-actions">
          <button type="button" class="btn-primary" id="editExistingButton">Editar produto</button>
          <button type="button" class="btn-secondary" id="scanAnotherButton">Bipar outro</button>
        </div>
      </div>
      <form id="productForm">
        <input type="hidden" id="productId" />

        <label for="code">Codigo de barras / SKU</label>
        <input id="code" name="code" inputmode="numeric" autocomplete="off" placeholder="Ex: 7891234567890" required />

        <label for="name">Nome do produto</label>
        <input id="name" name="name" autocomplete="off" placeholder="Ex: Heineken long neck" required />

        <div>
          <label for="price">Valor de venda</label>
          <input id="price" name="price" inputmode="decimal" autocomplete="off" placeholder="Ex: 12,90" required />
        </div>

        <div class="grid-2">
          <div>
            <label for="type">Categoria</label>
            <select id="type" name="type" required></select>
          </div>
          <div>
            <label for="size">Tamanho</label>
            <select id="size" name="size"></select>
          </div>
        </div>

        <div id="newCategoryField" class="new-category-field">
          <label for="newCategoryName">Nome da nova categoria</label>
          <input id="newCategoryName" name="newCategoryName" autocomplete="off" placeholder="Ex: Cervejas, Destilados, Energéticos" />
          <p class="hint">Essa categoria será criada somente neste PDV e já ficará disponível no cadastro de produtos.</p>
        </div>

        <label class="checkbox-row" for="directStockToggle">
          <input id="directStockToggle" type="checkbox" />
          <span>Produto pronto com estoque direto. Use para bebidas, latas, garrafas e mercadorias vendidas por unidade.</span>
        </label>

        <div id="directStockFields" class="direct-stock-field hidden">
          <div class="grid-3">
            <div>
              <label for="stockQuantity" id="quantityLabel">Quantidade atual</label>
              <input id="stockQuantity" name="stockQuantity" inputmode="numeric" autocomplete="off" placeholder="Ex: 24" value="0" />
            </div>
            <div>
              <label for="minStock">Estoque minimo</label>
              <input id="minStock" name="minStock" inputmode="decimal" autocomplete="off" placeholder="Ex: 2" value="2" />
            </div>
            <div>
              <label for="costPrice">Custo unitario</label>
              <input id="costPrice" name="costPrice" inputmode="decimal" autocomplete="off" placeholder="Ex: 4,50" />
            </div>
          </div>
          <p class="hint">Para pizzas, lanches e pratos feitos, deixe desligado e configure o consumo pela ficha tecnica na aba Estoque.</p>
        </div>

        <label for="description">Descricao opcional</label>
        <textarea id="description" name="description" placeholder="Ex: lata 350ml, long neck, sem alcool..."></textarea>

        <div class="form-actions">
          <button type="submit" class="btn-success" id="saveButton">Salvar produto</button>
          <button type="button" class="btn-ghost" id="clearButton">Limpar e bipar outro</button>
        </div>
      </form>
      <div id="formStatus" class="status"></div>
    </section>

    <div class="footer">Este QR Code salva somente no banco deste PDV.</div>
  </div>

  <script>
    const pageParams = new URLSearchParams(window.location.search);
    const token = pageParams.get('token') || '';
    const initialCode = pageParams.get('code') || '';
    const scannerUrl = pageParams.get('scannerUrl') || '';
    const mode = pageParams.get('mode') === 'stock' ? 'stock' : 'catalog';
    const isStockMode = mode === 'stock';
    const heroEyebrow = document.getElementById('heroEyebrow');
    const heroTitle = document.getElementById('heroTitle');
    const heroDescription = document.getElementById('heroDescription');
    const formStatus = document.getElementById('formStatus');
    const productState = document.getElementById('productState');
    const existingProductPrompt = document.getElementById('existingProductPrompt');
    const existingProductSummary = document.getElementById('existingProductSummary');
    const editExistingButton = document.getElementById('editExistingButton');
    const scanAnotherButton = document.getElementById('scanAnotherButton');
    const productForm = document.getElementById('productForm');
    const saveButton = document.getElementById('saveButton');
    const clearButton = document.getElementById('clearButton');
    const productIdInput = document.getElementById('productId');
    const codeInput = document.getElementById('code');
    const nameInput = document.getElementById('name');
    const quantityInput = document.getElementById('stockQuantity');
    const quantityLabel = document.getElementById('quantityLabel');
    const priceInput = document.getElementById('price');
    const typeSelect = document.getElementById('type');
    const sizeSelect = document.getElementById('size');
    const newCategoryField = document.getElementById('newCategoryField');
    const newCategoryNameInput = document.getElementById('newCategoryName');
    const directStockToggle = document.getElementById('directStockToggle');
    const directStockFields = document.getElementById('directStockFields');
    const minStockInput = document.getElementById('minStock');
    const costPriceInput = document.getElementById('costPrice');
    const descriptionInput = document.getElementById('description');

    let existingProductRequiresConfirmation = false;
    let categoriesCache = [];

    function setupModeLabels() {
      if (!isStockMode) {
        saveButton.textContent = 'Salvar produto';
        return;
      }

      heroEyebrow.textContent = 'Athos Estoque';
      heroTitle.textContent = 'Adicionar estoque';
      heroDescription.textContent = 'Bipe o codigo, confira o produto e informe a quantidade que chegou.';
      quantityLabel.textContent = 'Quantidade a adicionar';
      saveButton.textContent = 'Adicionar ao estoque';
      clearButton.textContent = 'Limpar e bipar outro';
    }

    function isDirectStockCategory(type) {
      const category = categoriesCache.find(function(item) { return item.value === type; });
      const label = String((category && category.label) || type || '').toLowerCase();
      return ['bebida', 'bebidas', 'mercadoria', 'mercadorias'].includes(String(type || '').toLowerCase())
        || /bebida|refrigerante|cerveja|adega|drink|mercadoria|garrafa|lata/.test(label);
    }

    function toggleDirectStockFields() {
      const enabled = isStockMode || directStockToggle.checked;
      directStockFields.classList.toggle('hidden', !enabled);
      quantityInput.required = enabled;
      minStockInput.required = false;
      costPriceInput.required = false;
      if (!enabled) {
        quantityInput.value = '0';
        minStockInput.value = '0';
        costPriceInput.value = '';
      } else if (!quantityInput.value || quantityInput.value === '0') {
        quantityInput.value = '1';
      }
    }

    function applyDirectStockSuggestion() {
      if (isStockMode) {
        directStockToggle.checked = true;
        directStockToggle.disabled = true;
        toggleDirectStockFields();
        return;
      }

      directStockToggle.checked = isDirectStockCategory(typeSelect.value);
      toggleDirectStockFields();
    }

    function buildScannerReturnUrl() {
      if (!scannerUrl || !token) return '';

      try {
        const scannerTarget = new URL(scannerUrl);
        const localTarget = new URL(window.location.origin + window.location.pathname);
        localTarget.searchParams.set('token', token);
        localTarget.searchParams.set('mode', mode);
        scannerTarget.searchParams.set('returnUrl', localTarget.toString());
        return scannerTarget.toString();
      } catch (error) {
        return '';
      }
    }

    function returnToScannerAfterSave() {
      const nextScannerUrl = buildScannerReturnUrl();
      if (!nextScannerUrl) return false;

      setTimeout(function() {
        window.location.replace(nextScannerUrl);
      }, 650);
      return true;
    }

    function returnToScannerNow() {
      const nextScannerUrl = buildScannerReturnUrl();
      if (!nextScannerUrl) return false;

      window.location.replace(nextScannerUrl);
      return true;
    }

    function setExistingProductPrompt(product) {
      if (!product) {
        existingProductRequiresConfirmation = false;
        existingProductPrompt.classList.remove('show');
        existingProductSummary.textContent = '';
        saveButton.disabled = false;
        return;
      }

      if (isStockMode) {
        existingProductRequiresConfirmation = false;
        existingProductPrompt.classList.remove('show');
        existingProductSummary.textContent = '';
        saveButton.disabled = false;
        return;
      }

      existingProductRequiresConfirmation = true;
      existingProductSummary.textContent = [
        product.name || 'Produto sem nome',
        product.code ? 'Codigo ' + product.code : '',
        'Valor R$ ' + formatPrice(product.price),
        product.stock_quantity === undefined || product.stock_quantity === null ? '' : 'Qtd. ' + String(product.stock_quantity).replace('.', ',')
      ].filter(Boolean).join(' • ');
      existingProductPrompt.classList.add('show');
      saveButton.disabled = true;
    }

    function setBox(element, type, message) {
      element.className = 'status show ' + type;
      element.textContent = message;
    }

    function setProductState(message) {
      productState.className = message ? 'product-state show' : 'product-state';
      productState.textContent = message || '';
    }

    function normalizeNumber(value) {
      let text = String(value || '').trim().replace(/[^0-9,.-]/g, '');
      if (text.includes(',') && text.includes('.')) {
        text = text.replace(/\\./g, '').replace(',', '.');
      } else if (text.includes(',')) {
        text = text.replace(',', '.');
      }
      return Number(text);
    }

    function formatPrice(value) {
      const number = Number(value || 0);
      return Number.isFinite(number) ? number.toFixed(2).replace('.', ',') : '';
    }

    function fillSizeOptions(type, preferredValue) {
      const options = type === 'pizza'
        ? [['tradicional', 'Tradicional'], ['broto', 'Broto']]
        : [['unico', 'Preco unico'], ['P', 'Pequeno (P)'], ['M', 'Medio (M)'], ['G', 'Grande (G)']];

      sizeSelect.innerHTML = options.map(function(option) {
        return '<option value="' + option[0] + '">' + option[1] + '</option>';
      }).join('');
      sizeSelect.disabled = type === 'bebida' || type === 'adicional';
      sizeSelect.value = preferredValue || (type === 'pizza' ? 'tradicional' : 'unico');
    }

    function toggleNewCategoryField() {
      const isCreating = typeSelect.value === '__new__';
      newCategoryField.classList.toggle('show', isCreating);
      newCategoryNameInput.required = isCreating;
      if (isCreating) {
        fillSizeOptions('produto');
        newCategoryNameInput.focus();
      }
    }

    async function createCategoryIfNeeded() {
      if (typeSelect.value !== '__new__') {
        return typeSelect.value;
      }

      const label = newCategoryNameInput.value.trim();
      if (!label) {
        throw new Error('Informe o nome da nova categoria.');
      }

      const response = await fetch('/api/mobile-catalog/categories?token=' + encodeURIComponent(token), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.category?.value) {
        throw new Error(result.error || 'Nao foi possivel criar a categoria.');
      }

      const option = document.createElement('option');
      option.value = result.category.value;
      option.textContent = result.category.label;
      typeSelect.insertBefore(option, typeSelect.querySelector('option[value="__new__"]'));
      typeSelect.value = result.category.value;
      toggleNewCategoryField();
      return result.category.value;
    }

    async function loadCategories() {
      try {
        const response = await fetch('/api/mobile-catalog/categories?token=' + encodeURIComponent(token));
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Nao foi possivel carregar categorias.');
        }

        const categories = Array.isArray(result.categories) ? result.categories : [];
        categoriesCache = categories;
        if (!categories.length) {
          typeSelect.innerHTML = '<option value="__new__">+ Criar nova categoria</option>';
          typeSelect.value = '__new__';
          typeSelect.disabled = false;
          saveButton.disabled = false;
          toggleNewCategoryField();
          applyDirectStockSuggestion();
          setBox(formStatus, 'info', 'Crie a primeira categoria desta loja e salve o produto.');
          return;
        }

        typeSelect.disabled = false;
        saveButton.disabled = false;
        typeSelect.innerHTML = categories.map(function(category) {
          return '<option value="' + category.value + '">' + category.label + '</option>';
        }).join('') + '<option value="__new__">+ Criar nova categoria</option>';
        typeSelect.value = categories.some(function(category) { return category.value === 'bebida'; }) ? 'bebida' : categories[0]?.value;
        fillSizeOptions(typeSelect.value);
        toggleNewCategoryField();
        applyDirectStockSuggestion();
      } catch (error) {
        setBox(formStatus, 'error', error.message || 'Falha ao carregar categorias.');
      }
    }

    async function lookupProduct(code) {
      const normalizedCode = String(code || '').trim();
      if (!normalizedCode) return;

      try {
        const response = await fetch('/api/mobile-catalog/products/by-code?token=' + encodeURIComponent(token) + '&code=' + encodeURIComponent(normalizedCode));
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Nao foi possivel buscar o produto.');
        }

        if (result.found && result.product) {
          const product = result.product;
          productIdInput.value = product.id || '';
          nameInput.value = product.name || '';
          descriptionInput.value = product.description || '';
          priceInput.value = formatPrice(product.price);
          directStockToggle.checked = isStockMode || Number(product.stock_enabled || 0) === 1;
          quantityInput.value = isStockMode ? '1' : (product.stock_quantity === undefined || product.stock_quantity === null ? '0' : String(product.stock_quantity).replace('.', ','));
          minStockInput.value = product.min_stock === undefined || product.min_stock === null ? '0' : String(product.min_stock).replace('.', ',');
          costPriceInput.value = product.cost_price === undefined || product.cost_price === null ? '' : String(product.cost_price).replace('.', ',');
          if (product.type && !Array.from(typeSelect.options).some(function(option) { return option.value === product.type; })) {
            const option = document.createElement('option');
            option.value = product.type;
            option.textContent = product.type;
            typeSelect.insertBefore(option, typeSelect.querySelector('option[value="__new__"]'));
          }
          typeSelect.value = product.type || typeSelect.value;
          fillSizeOptions(typeSelect.value, product.size || undefined);
          toggleDirectStockFields();
          setProductState(isStockMode
            ? 'Produto encontrado. Saldo atual: ' + String(product.stock_quantity || 0).replace('.', ',') + ' ' + (product.stock_unit || 'un') + '. Informe quanto chegou para somar.'
            : 'Produto ja cadastrado. Escolha se deseja editar ou bipar outro.');
          setExistingProductPrompt(product);
          if (isStockMode) {
            quantityInput.focus();
            quantityInput.select();
          } else {
            editExistingButton.focus();
          }
        } else {
          productIdInput.value = '';
          nameInput.value = '';
          descriptionInput.value = '';
          priceInput.value = '';
          directStockToggle.checked = isDirectStockCategory(typeSelect.value);
          toggleDirectStockFields();
          setExistingProductPrompt(null);
          setProductState(isStockMode
            ? 'Codigo novo. Cadastre o produto e informe a quantidade inicial do estoque.'
            : 'Codigo novo. Preencha nome, quantidade e valor para cadastrar.');
          if (!quantityInput.value) quantityInput.value = '1';
          nameInput.focus();
        }
      } catch (error) {
        setBox(formStatus, 'error', error.message || 'Erro ao buscar produto.');
      }
    }

    typeSelect.addEventListener('change', function(event) {
      fillSizeOptions(event.target.value);
      toggleNewCategoryField();
      applyDirectStockSuggestion();
    });
    directStockToggle.addEventListener('change', toggleDirectStockFields);
    codeInput.addEventListener('change', function(event) {
      lookupProduct(event.target.value);
    });

    clearButton.addEventListener('click', async function() {
      const selectedType = typeSelect.value;
      productForm.reset();
      productIdInput.value = '';
      quantityInput.value = isDirectStockCategory(selectedType) ? '1' : '0';
      typeSelect.value = selectedType;
      fillSizeOptions(selectedType);
      applyDirectStockSuggestion();
      formStatus.className = 'status';
      setProductState('');
      setExistingProductPrompt(null);
      if (returnToScannerNow()) return;
      codeInput.focus();
    });

    editExistingButton.addEventListener('click', function() {
      existingProductRequiresConfirmation = false;
      existingProductPrompt.classList.remove('show');
      saveButton.disabled = false;
      setProductState('Editando produto cadastrado. Ajuste os dados e salve.');
      nameInput.focus();
    });

    scanAnotherButton.addEventListener('click', async function() {
      if (returnToScannerNow()) return;
      clearButton.click();
    });

    productForm.addEventListener('submit', async function(event) {
      event.preventDefault();
      const price = normalizeNumber(priceInput.value);
      const directStockEnabled = isStockMode || directStockToggle.checked;
      const stockQuantity = directStockEnabled ? normalizeNumber(quantityInput.value) : 0;
      const minStock = directStockEnabled ? normalizeNumber(minStockInput.value) : 0;
      const costPrice = directStockEnabled ? normalizeNumber(costPriceInput.value) : 0;

      if (!codeInput.value.trim()) {
        setBox(formStatus, 'error', 'Bipe ou digite o codigo do produto.');
        return;
      }

      if (existingProductRequiresConfirmation) {
        setBox(formStatus, 'error', 'Produto ja cadastrado. Toque em "Editar produto" antes de salvar alteracoes.');
        return;
      }

      if (!nameInput.value.trim()) {
        setBox(formStatus, 'error', 'Informe o nome do produto.');
        return;
      }

      if (!typeSelect.value) {
        setBox(formStatus, 'error', 'Cadastre uma categoria no Athos antes de salvar produtos.');
        return;
      }

      if (directStockEnabled && (!Number.isFinite(stockQuantity) || stockQuantity < 0)) {
        setBox(formStatus, 'error', 'Informe uma quantidade valida.');
        return;
      }

      if (directStockEnabled && (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(costPrice) || costPrice < 0)) {
        setBox(formStatus, 'error', 'Informe estoque minimo e custo validos.');
        return;
      }

      if (!Number.isFinite(price) || price < 0) {
        setBox(formStatus, 'error', 'Informe um valor valido.');
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Salvando...';
      try {
        const selectedCategory = await createCategoryIfNeeded();
        const payload = {
          id: productIdInput.value || null,
          code: codeInput.value,
          name: nameInput.value,
          type: selectedCategory,
          size: sizeSelect.value,
          stock_quantity: isStockMode ? undefined : stockQuantity,
          stock_adjustment_quantity: isStockMode ? stockQuantity : undefined,
          stock_operation: isStockMode ? 'add' : undefined,
          stock_enabled: directStockEnabled,
          stock_unit: 'un',
          min_stock: minStock,
          cost_price: costPrice,
          price: price,
          description: descriptionInput.value
        };

        const response = await fetch('/api/mobile-catalog/products?token=' + encodeURIComponent(token), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Nao foi possivel salvar o produto.');
        }

        setBox(formStatus, 'success', isStockMode
          ? 'Estoque atualizado no Athos. Voltando para bipar outro...'
          : (productIdInput.value ? 'Produto atualizado no Athos. Voltando para bipar outro...' : 'Produto cadastrado no Athos. Voltando para bipar outro...'));
        if (returnToScannerAfterSave()) {
          return;
        }

        const selectedType = typeSelect.value;
        productForm.reset();
        productIdInput.value = '';
        quantityInput.value = isDirectStockCategory(selectedType) ? '1' : '0';
        typeSelect.value = selectedType;
        fillSizeOptions(selectedType);
        toggleNewCategoryField();
        applyDirectStockSuggestion();
        setProductState('');
        setExistingProductPrompt(null);
        codeInput.focus();
      } catch (error) {
        setBox(formStatus, 'error', error.message || 'Erro ao salvar produto.');
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = isStockMode ? 'Adicionar ao estoque' : 'Salvar produto';
      }
    });

    async function boot() {
      setupModeLabels();
      await loadCategories();
      if (initialCode) {
        const normalizedCode = String(initialCode || '').trim();
        codeInput.value = normalizedCode;
        if (navigator.vibrate) navigator.vibrate(80);
        await lookupProduct(normalizedCode);
      } else {
        setProductState(isStockMode ? 'Informe ou bipe um codigo para adicionar estoque.' : 'Informe ou bipe um codigo para iniciar o cadastro.');
        codeInput.focus();
      }
    }

    boot();
  </script>
</body>
</html>`;
}

export function buildMobileStockHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <title>Athos | Entrada de estoque</title>
  <style>
    :root {
      --bg: #eef5ff;
      --card: #ffffff;
      --primary: #0f7fe5;
      --primary-dark: #075484;
      --purple: #7d4df4;
      --text: #161b2d;
      --muted: #60708f;
      --line: #dce6f5;
      --success: #147a31;
      --danger: #a32121;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      padding: 14px;
      background:
        radial-gradient(circle at top left, rgba(125, 77, 244, 0.22), transparent 32%),
        radial-gradient(circle at bottom right, rgba(15, 127, 229, 0.18), transparent 36%),
        linear-gradient(145deg, #f8fbff, var(--bg));
      color: var(--text);
    }

    .shell {
      max-width: 560px;
      margin: 0 auto;
      display: grid;
      gap: 12px;
    }

    .hero {
      border-radius: 24px;
      padding: 20px;
      background: linear-gradient(135deg, #073b5d, #0f7fe5);
      color: #fff;
      box-shadow: 0 18px 36px rgba(15, 127, 229, 0.22);
    }

    .eyebrow {
      display: inline-flex;
      border-radius: 999px;
      padding: 6px 10px;
      background: rgba(255, 255, 255, 0.16);
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }

    h1 {
      margin: 0;
      font-size: 28px;
      line-height: 1.05;
    }

    .hero p {
      margin: 8px 0 0;
      color: rgba(255, 255, 255, 0.86);
      font-size: 14px;
      line-height: 1.4;
    }

    .card {
      border: 1px solid var(--line);
      border-radius: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.96);
      box-shadow: 0 14px 32px rgba(36, 50, 88, 0.1);
    }

    button {
      border: 0;
      border-radius: 16px;
      min-height: 52px;
      padding: 13px 14px;
      font-size: 15px;
      font-weight: 900;
      cursor: pointer;
    }

    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .btn-success {
      background: #176f2a;
      color: #fff;
    }

    .btn-ghost {
      background: #f3f6fb;
      color: #41506c;
    }

    label {
      display: block;
      margin: 13px 0 6px;
      color: #34405a;
      font-size: 13px;
      font-weight: 850;
    }

    input, select {
      width: 100%;
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 13px;
      min-height: 50px;
      background: #fff;
      color: var(--text);
      font-size: 16px;
      outline: none;
    }

    input:focus, select:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(15, 127, 229, 0.12);
    }

    select:disabled {
      color: var(--muted);
      background: #f5f8fd;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .grid-3 {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 10px;
    }

    .hint {
      color: var(--muted);
      font-size: 12.5px;
      line-height: 1.35;
      margin-top: 7px;
    }

    .status,
    .item-state {
      display: none;
      border-radius: 16px;
      padding: 12px 13px;
      font-size: 14px;
      font-weight: 750;
      line-height: 1.35;
      border: 1px solid transparent;
      margin-bottom: 10px;
    }

    .status.show,
    .item-state.show { display: block; }
    .status.info,
    .item-state.info { color: #31527d; background: #eef6ff; border-color: #cbe4ff; }
    .status.success { color: var(--success); background: #ecfff1; border-color: #b9edc7; }
    .status.error { color: var(--danger); background: #fff0f0; border-color: #ffc4c4; }

    .form-actions {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin-top: 16px;
    }

    .footer {
      text-align: center;
      color: var(--muted);
      font-size: 12px;
      padding: 4px 8px 10px;
    }

    @media (max-width: 430px) {
      body { padding: 10px; }
      h1 { font-size: 25px; }
      .grid-2,
      .grid-3 { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <section class="hero">
      <div class="eyebrow">Athos Estoque</div>
      <h1>Entrada de estoque</h1>
      <p>Bipe o codigo e cadastre insumo, mercadoria ou reposicao. Isso salva somente no banco deste PDV.</p>
    </section>

    <section class="card">
      <div id="itemState" class="item-state"></div>
      <form id="stockForm">
        <input type="hidden" id="itemId" />
        <input type="hidden" id="productId" />
        <input type="hidden" id="itemSource" />

        <label for="code">Codigo de barras / SKU</label>
        <input id="code" name="code" inputmode="numeric" autocomplete="off" placeholder="Ex: 7891234567890" required />

        <div class="grid-2">
          <div>
            <label for="name">Nome</label>
            <input id="name" name="name" autocomplete="off" placeholder="Ex: Mussarela" required />
          </div>
          <div>
            <label for="category">Categoria</label>
            <input id="category" name="category" autocomplete="off" placeholder="Ex: Queijos, bebidas, embalagens" />
          </div>
        </div>

        <div class="grid-3">
          <div>
            <label for="kind">Tipo</label>
            <select id="kind" name="kind">
              <option value="insumo">Insumo</option>
              <option value="mercadoria">Mercadoria</option>
            </select>
          </div>
          <div>
            <label for="unit">Unidade</label>
            <select id="unit" name="unit">
              <option value="un">Unidade</option>
              <option value="kg">Kg</option>
              <option value="g">Grama</option>
              <option value="l">Litro</option>
              <option value="ml">ML</option>
            </select>
          </div>
          <div>
            <label for="quantity">Quantidade a adicionar</label>
            <input id="quantity" name="quantity" inputmode="decimal" autocomplete="off" placeholder="Ex: 12" value="1" required />
          </div>
        </div>

        <div class="grid-2">
          <div>
            <label for="minQuantity">Estoque minimo</label>
            <input id="minQuantity" name="minQuantity" inputmode="decimal" autocomplete="off" placeholder="Ex: 2" />
          </div>
          <div>
            <label for="costPerUnit">Custo por unidade</label>
            <input id="costPerUnit" name="costPerUnit" inputmode="decimal" autocomplete="off" placeholder="Ex: 32,90" />
          </div>
        </div>

        <div id="salePriceField">
          <label for="salePrice">Preco de venda</label>
          <input id="salePrice" name="salePrice" inputmode="decimal" autocomplete="off" placeholder="Ex: 8,00" />
          <p class="hint">Aparece somente para Mercadoria. Assim refrigerante, garrafa e lata ja entram tambem em Produtos para vender no PDV.</p>
        </div>

        <p class="hint" id="unitHint">Use kg/g para insumos de receita. Use unidade para bebidas, latas, garrafas e embalagens.</p>

        <div class="form-actions">
          <button type="submit" class="btn-success" id="saveButton">Adicionar ao estoque</button>
          <button type="button" class="btn-ghost" id="clearButton">Limpar e bipar outro</button>
        </div>
      </form>
      <div id="formStatus" class="status"></div>
    </section>

    <div class="footer">Pizza/lanche/prato usam ficha tecnica. Bebida e mercadoria pronta podem baixar como unidade vendida.</div>
  </div>

  <script>
    const pageParams = new URLSearchParams(window.location.search);
    const token = pageParams.get('token') || '';
    const initialCode = pageParams.get('code') || '';
    const scannerUrl = pageParams.get('scannerUrl') || '';
    const itemState = document.getElementById('itemState');
    const formStatus = document.getElementById('formStatus');
    const stockForm = document.getElementById('stockForm');
    const saveButton = document.getElementById('saveButton');
    const clearButton = document.getElementById('clearButton');
    const itemIdInput = document.getElementById('itemId');
    const productIdInput = document.getElementById('productId');
    const itemSourceInput = document.getElementById('itemSource');
    const codeInput = document.getElementById('code');
    const nameInput = document.getElementById('name');
    const categoryInput = document.getElementById('category');
    const kindSelect = document.getElementById('kind');
    const unitSelect = document.getElementById('unit');
    const quantityInput = document.getElementById('quantity');
    const minQuantityInput = document.getElementById('minQuantity');
    const costPerUnitInput = document.getElementById('costPerUnit');
    const salePriceField = document.getElementById('salePriceField');
    const salePriceInput = document.getElementById('salePrice');
    let foundExistingItem = false;

    function buildScannerReturnUrl() {
      if (!scannerUrl || !token) return '';

      try {
        const scannerTarget = new URL(scannerUrl);
        const localTarget = new URL(window.location.origin + window.location.pathname);
        localTarget.searchParams.set('token', token);
        localTarget.searchParams.set('mode', 'stock');
        scannerTarget.searchParams.set('returnUrl', localTarget.toString());
        return scannerTarget.toString();
      } catch (error) {
        return '';
      }
    }

    function returnToScannerAfterSave() {
      const nextScannerUrl = buildScannerReturnUrl();
      if (!nextScannerUrl) return false;

      setTimeout(function() {
        window.location.replace(nextScannerUrl);
      }, 650);
      return true;
    }

    function returnToScannerNow() {
      const nextScannerUrl = buildScannerReturnUrl();
      if (!nextScannerUrl) return false;

      window.location.replace(nextScannerUrl);
      return true;
    }

    function normalizeNumber(value) {
      let text = String(value || '').trim().replace(/[^0-9,.-]/g, '');
      if (text.includes(',') && text.includes('.')) {
        text = text.replace(/\\./g, '').replace(',', '.');
      } else if (text.includes(',')) {
        text = text.replace(',', '.');
      }
      return Number(text);
    }

    function formatNumber(value) {
      const number = Number(value || 0);
      return Number.isFinite(number) ? String(number).replace('.', ',') : '';
    }

    function setBox(element, type, message) {
      element.className = 'status show ' + type;
      element.textContent = message;
    }

    function setItemState(message) {
      itemState.className = message ? 'item-state show info' : 'item-state';
      itemState.textContent = message || '';
    }

    function toggleSalePriceField() {
      const isSellable = kindSelect.value === 'mercadoria';
      salePriceField.style.display = isSellable ? 'block' : 'none';
      salePriceInput.required = isSellable;
      if (!isSellable) {
        salePriceInput.value = '';
      }
    }

    async function lookupStockItem(code) {
      const normalizedCode = String(code || '').trim();
      if (!normalizedCode) return;

      try {
        const response = await fetch('/api/mobile-stock/items/by-code?token=' + encodeURIComponent(token) + '&code=' + encodeURIComponent(normalizedCode));
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Nao foi possivel buscar o item.');
        }

        if (result.found && result.item) {
          const item = result.item;
          foundExistingItem = true;
          itemSourceInput.value = result.source || item.source || 'stock_item';
          itemIdInput.value = item.source === 'product' || result.source === 'product' ? '' : (item.id || '');
          productIdInput.value = item.source === 'product' || result.source === 'product' ? (item.id || item.product_id || '') : '';
          nameInput.value = item.name || '';
          categoryInput.value = item.category || '';
          kindSelect.value = item.kind || 'insumo';
          toggleSalePriceField();
          unitSelect.value = item.unit || 'un';
          unitSelect.disabled = true;
          quantityInput.value = '1';
          minQuantityInput.value = formatNumber(item.min_quantity);
          costPerUnitInput.value = formatNumber(item.cost_per_unit);
          salePriceInput.value = item.price === undefined || item.price === null ? '' : formatNumber(item.price);
          setItemState('Item encontrado. Saldo atual: ' + formatNumber(item.quantity) + ' ' + (item.unit || 'un') + '. Informe quanto chegou para somar.');
          quantityInput.focus();
          quantityInput.select();
          return;
        }

        foundExistingItem = false;
        itemIdInput.value = '';
        productIdInput.value = '';
        itemSourceInput.value = '';
        nameInput.value = '';
        categoryInput.value = '';
        kindSelect.value = 'insumo';
        toggleSalePriceField();
        unitSelect.value = 'un';
        unitSelect.disabled = false;
        quantityInput.value = quantityInput.value || '1';
        minQuantityInput.value = '';
        costPerUnitInput.value = '';
        setItemState('Codigo novo. Cadastre o item e informe a quantidade inicial.');
        nameInput.focus();
      } catch (error) {
        setBox(formStatus, 'error', error.message || 'Erro ao buscar item.');
      }
    }

    codeInput.addEventListener('change', function(event) {
      lookupStockItem(event.target.value);
    });
    kindSelect.addEventListener('change', toggleSalePriceField);

    clearButton.addEventListener('click', function() {
      stockForm.reset();
      itemIdInput.value = '';
      productIdInput.value = '';
      itemSourceInput.value = '';
      quantityInput.value = '1';
      unitSelect.disabled = false;
      toggleSalePriceField();
      foundExistingItem = false;
      formStatus.className = 'status';
      setItemState('');
      if (returnToScannerNow()) return;
      codeInput.focus();
    });

    stockForm.addEventListener('submit', async function(event) {
      event.preventDefault();
      const quantity = normalizeNumber(quantityInput.value);
      const minQuantity = minQuantityInput.value.trim() ? normalizeNumber(minQuantityInput.value) : 0;
      const costPerUnit = costPerUnitInput.value.trim() ? normalizeNumber(costPerUnitInput.value) : 0;
      const salePrice = salePriceInput.value.trim() ? normalizeNumber(salePriceInput.value) : 0;

      if (!codeInput.value.trim()) {
        setBox(formStatus, 'error', 'Bipe ou digite o codigo do item.');
        return;
      }

      if (!nameInput.value.trim()) {
        setBox(formStatus, 'error', 'Informe o nome do item.');
        return;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        setBox(formStatus, 'error', 'Informe uma quantidade maior que zero.');
        return;
      }

      if (!Number.isFinite(minQuantity) || minQuantity < 0 || !Number.isFinite(costPerUnit) || costPerUnit < 0) {
        setBox(formStatus, 'error', 'Informe estoque minimo e custo validos.');
        return;
      }

      if (kindSelect.value === 'mercadoria' && (!Number.isFinite(salePrice) || salePrice < 0)) {
        setBox(formStatus, 'error', 'Informe um preco de venda valido para mercadoria.');
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Salvando...';

      try {
        const payload = {
          id: itemIdInput.value || null,
          product_id: productIdInput.value || null,
          source: itemSourceInput.value || '',
          code: codeInput.value,
          name: nameInput.value,
          category: categoryInput.value,
          kind: kindSelect.value,
          unit: unitSelect.value,
          quantity_delta: quantity,
          min_quantity: minQuantity,
          cost_per_unit: costPerUnit,
          price: salePrice
        };

        const response = await fetch('/api/mobile-stock/items?token=' + encodeURIComponent(token), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Nao foi possivel salvar entrada.');
        }

        setBox(formStatus, 'success', foundExistingItem ? 'Estoque somado no Athos. Voltando para bipar outro...' : 'Item criado e estoque adicionado. Voltando para bipar outro...');
        if (returnToScannerAfterSave()) return;

        stockForm.reset();
        itemIdInput.value = '';
        productIdInput.value = '';
        itemSourceInput.value = '';
        quantityInput.value = '1';
        unitSelect.disabled = false;
        toggleSalePriceField();
        foundExistingItem = false;
        setItemState('');
        codeInput.focus();
      } catch (error) {
        setBox(formStatus, 'error', error.message || 'Erro ao salvar estoque.');
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Adicionar ao estoque';
      }
    });

    async function boot() {
      toggleSalePriceField();
      if (initialCode) {
        const normalizedCode = String(initialCode || '').trim();
        codeInput.value = normalizedCode;
        if (navigator.vibrate) navigator.vibrate(80);
        await lookupStockItem(normalizedCode);
      } else {
        setItemState('Informe ou bipe um codigo para adicionar estoque.');
        codeInput.focus();
      }
    }

    boot();
  </script>
</body>
</html>`;
}
