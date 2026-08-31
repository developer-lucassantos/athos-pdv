import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { 
  Package, 
  Pizza, 
  Beer, 
  Layers, 
  PlusCircle, 
  Tag,
  Smartphone,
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

const initialForm = {
  code: '',
  name: '',
  description: '',
  type: '',
  size: 'unico',
  price: '',
  stock_quantity: '',
  stock_enabled: false,
  stock_unit: 'un',
  min_stock: '',
  cost_price: '',
};

const defaultCategories = [];

function normalizeCategoryKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function looksLikeDirectStockCategory(value, label = '') {
  const text = `${value || ''} ${label || ''}`.toLowerCase();
  return /bebida|refrigerante|cerveja|adega|drink|mercadoria|garrafa|lata/.test(text);
}

function Produtos() {
  const [categoryAliases, setCategoryAliases] = useState({});
  const [categories, setCategories] = useState(defaultCategories);
  const [products, setProducts] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [filterType, setFilterType] = useState('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState(initialForm);
  const [categoryName, setCategoryName] = useState('');
  const [categoryMenu, setCategoryMenu] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showMobileModal, setShowMobileModal] = useState(false);
  const [mobileSession, setMobileSession] = useState(null);
  const [mobileQrCode, setMobileQrCode] = useState('');
  const [mobileSessionError, setMobileSessionError] = useState('');
  const [isStartingMobileSession, setIsStartingMobileSession] = useState(false);

  const loadProducts = async () => {
    const result = await api.products.list();
    setProducts(Array.isArray(result) ? result : []);
  };

  const loadCategories = async () => {
    const result = await api.products.categories?.();
    if (Array.isArray(result)) {
      setCategories(result);
    }
  };

  useEffect(() => {
    loadProducts();
    loadCategories();

    const reloadOnFocus = () => {
      loadProducts();
    };
    const closeCategoryMenu = () => setCategoryMenu(null);

    window.addEventListener('focus', reloadOnFocus);
    window.addEventListener('click', closeCategoryMenu);
    window.addEventListener('keydown', closeCategoryMenu);
    const unsubscribeProductsChanged = api.products.onChanged?.(() => {
      loadProducts();
    });

    return () => {
      window.removeEventListener('focus', reloadOnFocus);
      window.removeEventListener('click', closeCategoryMenu);
      window.removeEventListener('keydown', closeCategoryMenu);
      unsubscribeProductsChanged?.();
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

  const getCategoryLabel = (type, fallback) => {
    const category = categories.find((item) => item.value === type);
    return categoryAliases[type] || category?.label || fallback || type;
  };

  const shouldUseDirectStockByDefault = (type) => (
    looksLikeDirectStockCategory(type, getCategoryLabel(type))
  );

  const openModal = (product = null) => {
    if (product) {
      setEditingProduct(product);
      setFormData({
        code: product.code || '',
        name: product.name,
        description: product.description || '',
        type: product.type,
        size: product.size || 'tradicional',
        price: product.price.toString(),
        stock_quantity: product.stock_quantity === undefined || product.stock_quantity === null ? '' : String(product.stock_quantity),
        stock_enabled: Boolean(product.stock_enabled),
        stock_unit: product.stock_unit || 'un',
        min_stock: product.min_stock === undefined || product.min_stock === null ? '' : String(product.min_stock),
        cost_price: product.cost_price === undefined || product.cost_price === null ? '' : String(product.cost_price),
      });
    } else {
      setEditingProduct(null);
      const firstCategory = categories[0]?.value || '';
      const shouldControlStock = shouldUseDirectStockByDefault(firstCategory);
      setFormData({
        ...initialForm,
        type: firstCategory,
        size: ['pizza', 'adicional'].includes(firstCategory) ? 'tradicional' : 'unico',
        stock_quantity: shouldControlStock ? '0' : '',
        stock_enabled: shouldControlStock,
        min_stock: shouldControlStock ? '2' : '',
      });
    }

    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingProduct(null);
    setFormData(initialForm);
  };

  const openMobileCatalogModal = async () => {
    setShowMobileModal(true);
    setMobileSession(null);
    setMobileQrCode('');
    setMobileSessionError('');
    setIsStartingMobileSession(true);

    try {
      const result = await api.products.createMobileSession?.();
      if (!result?.success || !result?.url) {
        throw new Error(result?.error || 'Não foi possível gerar o QR Code.');
      }

      const qrCodeDataUrl = await QRCode.toDataURL(result.url, {
        margin: 2,
        scale: 7,
        color: {
          dark: '#082f49',
          light: '#ffffff',
        },
      });

      setMobileSession(result);
      setMobileQrCode(qrCodeDataUrl);
    } catch (error) {
      const message = error?.message || 'Não foi possível iniciar o cadastro pelo celular.';
      setMobileSessionError(message);
      notifyError(message);
    } finally {
      setIsStartingMobileSession(false);
    }
  };

  const closeMobileCatalogModal = () => {
    setShowMobileModal(false);
  };

  const copyMobileCatalogUrl = async () => {
    if (!mobileSession?.url) {
      return;
    }

    try {
      await navigator.clipboard.writeText(mobileSession.url);
      notifySuccess('Link copiado para enviar ou abrir no celular.');
    } catch {
      notifyError('Não foi possível copiar o link automaticamente.');
    }
  };

  const openCategoryModal = () => {
    setCategoryName('');
    setShowCategoryModal(true);
  };

  const closeCategoryModal = () => {
    setShowCategoryModal(false);
    setCategoryName('');
  };

  const handleSaveCategory = async (event) => {
    event.preventDefault();
    const label = categoryName.trim();
    const value = normalizeCategoryKey(label);

    if (!label || !value) {
      notifyError('Informe o nome da categoria.');
      return;
    }

    const result = await api.products.saveCategory?.({ value, label });
    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível salvar a categoria.');
      return;
    }

    if (Array.isArray(result.categories)) {
      setCategories(result.categories);
    } else {
      await loadCategories();
    }
    setFilterType(value);
    setFormData((current) => ({ ...current, type: value, size: 'unico' }));
    closeCategoryModal();
    notifySuccess('Categoria cadastrada com sucesso.');
  };

  const handleTypeChange = (type) => {
    const shouldControlStock = shouldUseDirectStockByDefault(type);
    setFormData((current) => ({
      ...current,
      type,
      size: ['pizza', 'adicional'].includes(type) ? 'tradicional' : 'unico',
      stock_enabled: shouldControlStock,
      stock_quantity: shouldControlStock ? (current.stock_quantity || '0') : '',
      min_stock: shouldControlStock ? (current.min_stock || '2') : '',
      cost_price: shouldControlStock ? current.cost_price : '',
    }));
  };

  const openCategoryMenu = (event, category) => {
    event.preventDefault();
    setCategoryMenu({
      category,
      x: event.clientX,
      y: event.clientY,
    });
  };

  const handleDeleteCategory = async (category) => {
    const count = products.filter((product) => product.type === category.value).length;
    const label = getCategoryLabel(category.value, category.label);

    const message = count > 0
      ? `Remover a categoria "${label}" e arquivar ${count} produto(s) dentro dela?`
      : `Remover a categoria "${label}"?`;
    if (!window.confirm(message)) {
      return;
    }

    setCategoryMenu(null);
    const result = await api.products.deleteCategory?.(category.value);
    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível remover a categoria.');
      return;
    }

    if (Array.isArray(result.categories)) {
      setCategories(result.categories);
    } else {
      await loadCategories();
    }

    if (filterType === category.value) {
      setFilterType('todos');
    }

    if (formData.type === category.value) {
      const nextCategories = Array.isArray(result.categories) ? result.categories : categories.filter((item) => item.value !== category.value);
      const nextType = nextCategories[0]?.value || '';
      setFormData((current) => ({
        ...current,
        type: nextType,
        size: nextType === 'pizza' ? 'tradicional' : 'unico',
      }));
    }

    await loadProducts();
    notifySuccess(count > 0 ? 'Categoria removida e produtos arquivados.' : 'Categoria removida com sucesso.');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.name.trim()) {
      notifyError('Informe o nome do produto.');
      return;
    }

    if (!formData.type) {
      notifyError('Cadastre uma categoria antes de salvar produtos.');
      return;
    }

    const price = Number(formData.price);
    const stockQuantity = formData.stock_quantity === ''
      ? null
      : Number(String(formData.stock_quantity).replace(',', '.'));
    const minStock = formData.min_stock === ''
      ? 0
      : Number(String(formData.min_stock).replace(',', '.'));
    const costPrice = formData.cost_price === ''
      ? 0
      : Number(String(formData.cost_price).replace(',', '.'));

    if (!Number.isFinite(price) || price < 0) {
      notifyError('Informe um preço válido.');
      return;
    }

    if (formData.stock_enabled && (stockQuantity === null || !Number.isFinite(stockQuantity) || stockQuantity < 0)) {
      notifyError('Informe uma quantidade válida.');
      return;
    }

    if (formData.stock_enabled && (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(costPrice) || costPrice < 0)) {
      notifyError('Informe valores válidos para estoque mínimo e custo.');
      return;
    }

    const product = {
      id: editingProduct?.id,
      code: formData.code.trim(),
      name: formData.name.trim(),
      description: formData.description.trim(),
      type: formData.type,
      size: ['pizza', 'adicional'].includes(formData.type) ? formData.size : null,
      price,
      stock_quantity: formData.stock_enabled ? stockQuantity : 0,
      stock_enabled: Boolean(formData.stock_enabled),
      stock_unit: formData.stock_unit || 'un',
      min_stock: formData.stock_enabled ? minStock : 0,
      cost_price: formData.stock_enabled ? costPrice : 0,
    };

    setIsSaving(true);

    try {
      const result = await api.products.save(product);

      if (!result?.success) {
        notifyError(result?.error || 'Não foi possível salvar o produto.');
        return;
      }

      await loadProducts();
      closeModal();
      notifySuccess(editingProduct ? 'Produto atualizado com sucesso.' : 'Produto cadastrado com sucesso.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Tem certeza que deseja arquivar este produto?')) {
      return;
    }

    const result = await api.products.remove(id);

    if (!result?.success) {
      notifyError(result?.error || 'Não foi possível remover o produto.');
      return;
    }

    await loadProducts();
    notifySuccess('Produto arquivado com sucesso.');
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredProducts = products.filter((product) => {
    const matchesType = filterType === 'todos' ? true : product.type === filterType;
    const haystack = `${product.code || ''} ${product.name} ${product.description || ''} ${product.size || ''} ${product.stock_quantity || ''}`.toLowerCase();
    const matchesSearch = normalizedSearch ? haystack.includes(normalizedSearch) : true;
    return matchesType && matchesSearch;
  });

  return (
    <div className="page page-lowres-aware produtos-page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="logo-glyph" style={{ background: 'var(--accent-2)', padding: '10px', borderRadius: '12px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Package size={24} />
          </div>
          <div>
            <h2>Produtos</h2>
            <p className="page-subtitle">Cadastro simples e direto do cardápio.</p>
          </div>
        </div>

        <div className="flex" style={{ gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={openMobileCatalogModal} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Smartphone size={18} /> Cadastrar pelo celular
          </button>
          <button className="btn btn-secondary" onClick={openCategoryModal} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Tag size={18} /> Nova categoria
          </button>
          <button className="btn btn-primary" onClick={() => openModal()} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PlusCircle size={18} /> Novo produto
          </button>
        </div>
      </div>

      <div className="grid grid-2 section-fill produtos-layout" style={{ gridTemplateColumns: '320px minmax(0, 1fr)' }}>
        <div className="card produtos-filters-card">
          <div className="produtos-filters-header">
            <h3>Filtros</h3>
            <span>{categories.length} categorias</span>
          </div>

          <div className="tabs produtos-category-tabs">
            <button type="button" className={`produtos-category-row ${filterType === 'todos' ? 'active' : ''}`} onClick={() => setFilterType('todos')}>
              <span className="produtos-category-row-icon"><Package size={15} /></span>
              <span className="produtos-category-row-label">Todos</span>
              <span className="produtos-category-count">{products.length}</span>
            </button>
            {categories.length === 0 ? (
              <div className="ui-empty-state produtos-empty-categories">
                <p>Nenhuma categoria cadastrada.</p>
                <button type="button" className="btn btn-secondary" onClick={openCategoryModal}>
                  Criar primeira categoria
                </button>
              </div>
            ) : null}
            {categories.map((category) => {
              const Icon = category.value === 'pizza' ? Pizza : category.value === 'bebida' ? Beer : category.value === 'adicional' ? Layers : Tag;
              const label = getCategoryLabel(category.value, category.label);
              return (
                <button
                  key={category.value}
                  type="button"
                  className={`produtos-category-row ${filterType === category.value ? 'active' : ''}`}
                  onClick={() => setFilterType(category.value)}
                  onContextMenu={(event) => openCategoryMenu(event, category)}
                  title="Clique com o botão direito para remover"
                >
                  <span className="produtos-category-row-icon"><Icon size={15} /></span>
                  <span className="produtos-category-row-label">{label}</span>
                  <span className="produtos-category-count">{products.filter((product) => product.type === category.value).length}</span>
                </button>
              );
            })}
          </div>

          {categoryMenu ? (
            <div
              className="produtos-category-menu"
              style={{ left: categoryMenu.x, top: categoryMenu.y }}
              onClick={(event) => event.stopPropagation()}
            >
              <button type="button" onClick={() => handleDeleteCategory(categoryMenu.category)}>
                Remover categoria
              </button>
            </div>
          ) : null}

          <div className="produtos-search-block">
            <label>Buscar</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Código, nome, descrição ou tamanho"
            />
          </div>
        </div>

        <div className="card section-fill produtos-table-card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="flex-between mb-20">
            <h3>Produtos cadastrados</h3>
            <span style={{ color: 'var(--muted)', fontSize: '14px' }}>
              {filteredProducts.length} item(ns)
            </span>
          </div>

          <div className="app-scroll-area produtos-table-scroll" style={{ flex: 1, minHeight: 0 }}>
            <table className="produtos-table produtos-table-responsive">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nome</th>
                  <th>Tipo</th>
                  <th>Tamanho</th>
                  <th>Preço</th>
                  <th>Estoque</th>
                  <th className="text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <div className="ui-empty-state">
                          <div className="ui-empty-state-icon">
                            <Package size={48} />
                          </div>
                          <h3>Nenhum produto encontrado</h3>
                          <p>Tente ajustar os filtros ou cadastrar um novo produto.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                  filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <span className="produtos-code">
                          {product.code || '-'}
                        </span>
                      </td>
                      <td>
                        <div className="produtos-name">{product.name}</div>
                        <div className="produtos-desc">
                          {product.description || 'Sem descrição'}
                        </div>
                      </td>
                      <td>{getCategoryLabel(product.type)}</td>
                      <td>{product.size || '-'}</td>
                      <td>{formatCurrency(product.price)}</td>
                      <td>
                        {product.stock_enabled ? (
                          <span className={Number(product.min_stock || 0) > 0 && Number(product.stock_quantity || 0) <= Number(product.min_stock || 0) ? 'stock-badge stock-badge-low' : 'stock-badge'}>
                            {Number(product.stock_quantity || 0).toLocaleString('pt-BR')} {product.stock_unit || 'un'}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>Sem controle</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="flex" style={{ justifyContent: 'flex-end' }}>
                          <button className="btn btn-secondary" onClick={() => openModal(product)}>
                            Editar
                          </button>
                          <button className="btn btn-danger" onClick={() => handleDelete(product.id)}>
                            Arquivar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showModal ? (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingProduct ? 'Editar produto' : 'Novo produto'}</h2>
              <button className="close-btn" onClick={closeModal}>×</button>
            </div>

            <form onSubmit={handleSubmit} className="grid">
              <div className="grid grid-2">
                <div>
                  <label>Nome do produto</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(event) => setFormData({ ...formData, name: event.target.value })}
                    placeholder="Ex: Heineken long neck"
                    required
                  />
                </div>

                <div>
                  <label>Código do produto</label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(event) => setFormData({ ...formData, code: event.target.value })}
                    placeholder="Ex: 789123 ou CERV-001"
                  />
                  <div className="field-helper">
                    Opcional. Use para SKU, código interno ou leitor de código de barras.
                  </div>
                </div>
              </div>

              <div>
                <label>Descrição</label>
                <textarea
                  rows={4}
                  value={formData.description}
                  onChange={(event) => setFormData({ ...formData, description: event.target.value })}
                />
              </div>

              <div className="grid grid-2">
                <div>
                  <label>Tipo</label>
                  <select
                    value={formData.type}
                    onChange={(event) => handleTypeChange(event.target.value)}
                  >
                    {categories.length === 0 ? (
                      <option value="">Cadastre uma categoria primeiro</option>
                    ) : null}
                    {categories.map((category) => (
                      <option key={category.value} value={category.value}>
                        {getCategoryLabel(category.value, category.label)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Tamanho</label>
                  <select
                    value={formData.size || 'unico'}
                    onChange={(event) => setFormData({ ...formData, size: event.target.value })}
                    disabled={formData.type === 'bebida' || formData.type === 'adicional'}
                  >
                    {formData.type === 'pizza' ? (
                      <>
                        <option value="tradicional">Tradicional</option>
                        <option value="broto">Broto</option>
                      </>
                    ) : (
                      <>
                        <option value="unico">Preço Único</option>
                        <option value="P">Pequeno (P)</option>
                        <option value="M">Médio (M)</option>
                        <option value="G">Grande (G)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label>Preço</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.price}
                  onChange={(event) => setFormData({ ...formData, price: event.target.value })}
                  required
                />
              </div>

              <div className="product-stock-panel">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={formData.stock_enabled}
                    onChange={(event) => setFormData((current) => ({
                      ...current,
                      stock_enabled: event.target.checked,
                      stock_quantity: event.target.checked ? (current.stock_quantity || '0') : '',
                      min_stock: event.target.checked ? (current.min_stock || '2') : '',
                      cost_price: event.target.checked ? current.cost_price : '',
                    }))}
                  />
                  Produto pronto com estoque direto
                </label>

                {formData.stock_enabled ? (
                  <div className="grid grid-4 product-stock-fields">
                    <div>
                      <label>Quantidade atual</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={formData.stock_quantity}
                        onChange={(event) => setFormData({ ...formData, stock_quantity: event.target.value })}
                        placeholder="Ex: 12"
                      />
                    </div>

                    <div>
                      <label>Unidade</label>
                      <select
                        value={formData.stock_unit}
                        onChange={(event) => setFormData({ ...formData, stock_unit: event.target.value })}
                      >
                        <option value="un">Unidade</option>
                        <option value="kg">Kg</option>
                        <option value="g">Grama</option>
                        <option value="l">Litro</option>
                        <option value="ml">ML</option>
                      </select>
                    </div>

                    <div>
                      <label>Estoque mínimo</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={formData.min_stock}
                        onChange={(event) => setFormData({ ...formData, min_stock: event.target.value })}
                        placeholder="Ex: 2"
                      />
                    </div>

                    <div>
                      <label>Custo unitário</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formData.cost_price}
                        onChange={(event) => setFormData({ ...formData, cost_price: event.target.value })}
                        placeholder="Ex: 4.50"
                      />
                    </div>
                  </div>
                ) : null}

                <div className="field-helper">
                  Ligue apenas para bebidas, refrigerantes, garrafas, latas e mercadorias prontas. Pizza, lanche e prato feito baixam insumos pela ficha tecnica da aba Estoque.
                </div>
              </div>

              <div className="flex" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={closeModal}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving || categories.length === 0}>
                  {isSaving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showMobileModal ? (
        <div className="modal-overlay" onClick={closeMobileCatalogModal}>
          <div className="modal-content mobile-catalog-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>Cadastro pelo celular</h2>
                <p className="mobile-catalog-subtitle">
                  O QR abre um leitor seguro em HTTPS e volta para este PDV com o código bipado.
                </p>
              </div>
              <button className="close-btn" onClick={closeMobileCatalogModal}>×</button>
            </div>

            {isStartingMobileSession ? (
              <div className="mobile-catalog-loading">
                Gerando QR Code seguro para esta loja...
              </div>
            ) : mobileSessionError ? (
              <div className="mobile-catalog-error">
                {mobileSessionError}
              </div>
            ) : (
              <div className="mobile-catalog-content">
                <div className="mobile-catalog-qr-card">
                  {mobileQrCode ? (
                    <img src={mobileQrCode} alt="QR Code para cadastro pelo celular" />
                  ) : null}
                </div>

                <div className="mobile-catalog-info">
                  <h3>Como usar</h3>
                  <p>
                    Aponte a câmera do celular para este QR Code. Depois de bipar, o formulário volta para o Athos e salva somente no banco deste PDV.
                  </p>
                  <div className="mobile-catalog-tips">
                    <span>1. Abra o QR no celular</span>
                    <span>2. Bipe com a câmera ao vivo</span>
                    <span>3. Complete nome, categoria, qtd. e preço</span>
                  </div>
                  {mobileSession?.expiresAt ? (
                    <div className="field-helper">
                      QR válido até {new Date(mobileSession.expiresAt).toLocaleString('pt-BR')}.
                    </div>
                  ) : null}

                  <div className="mobile-catalog-link-box">
                    <span>{mobileSession?.url || ''}</span>
                    <button type="button" className="btn btn-secondary" onClick={copyMobileCatalogUrl}>
                      Copiar link
                    </button>
                  </div>

                  {mobileSession?.localUrls?.length > 1 ? (
                    <div className="field-helper">
                      Se o retorno não abrir no celular, copie outro link local da mesma rede: {mobileSession.localUrls.slice(1).join(' | ')}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {showCategoryModal ? (
        <div className="modal-overlay" onClick={closeCategoryModal}>
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Nova categoria</h2>
              <button className="close-btn" onClick={closeCategoryModal}>×</button>
            </div>

            <form onSubmit={handleSaveCategory} className="grid">
              <div>
                <label>Nome da categoria</label>
                <input
                  type="text"
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="Ex: Sobremesas"
                  autoFocus
                  required
                />
                <div className="field-helper">
                  Depois de salvar, essa categoria aparece nos filtros e no cadastro de produto.
                </div>
              </div>

              <div className="flex" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={closeCategoryModal}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Salvar categoria
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Produtos;
