import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Boxes,
  Copy,
  DollarSign,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const AUTOMATIC_PIZZA_PACKAGING_CODE = 'ATHOS-EMBALAGEM-PIZZA';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const emptyItemForm = {
  id: null,
  code: '',
  name: '',
  category: '',
  kind: 'insumo',
  unit: 'kg',
  quantity: '',
  min_quantity: '',
  cost_per_unit: '',
  sale_price: '',
};

const emptyRecipeRow = {
  stock_item_id: '',
  quantity: '',
  unit: 'g',
};

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function formatQuantity(value, unit) {
  return `${Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unit || 'un'}`;
}

function Estoque() {
  const [overview, setOverview] = useState({
    products: [],
    stockItems: [],
    lowStock: [],
    totals: {},
  });
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [recipeRows, setRecipeRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [showMobileModal, setShowMobileModal] = useState(false);
  const [mobileSession, setMobileSession] = useState(null);
  const [mobileQrCode, setMobileQrCode] = useState('');
  const [mobileSessionError, setMobileSessionError] = useState('');
  const [isStartingMobileSession, setIsStartingMobileSession] = useState(false);

  const products = overview.products || [];
  const stockItems = overview.stockItems || [];
  const controlledProducts = products.filter((product) => product.stock_enabled);
  const recipeStockItems = stockItems.filter((item) => item.code !== AUTOMATIC_PIZZA_PACKAGING_CODE);

  const selectedProduct = useMemo(
    () => products.find((product) => String(product.id) === String(selectedProductId)),
    [products, selectedProductId]
  );

  const loadOverview = async () => {
    setIsLoading(true);
    try {
      const result = await api.inventory?.overview?.();
      if (result?.error) {
        throw new Error(result.error);
      }
      setOverview({
        products: Array.isArray(result?.products) ? result.products : [],
        stockItems: Array.isArray(result?.stockItems) ? result.stockItems : [],
        lowStock: Array.isArray(result?.lowStock) ? result.lowStock : [],
        totals: result?.totals || {},
      });
    } catch (error) {
      notifyError(error?.message || 'Nao foi possivel carregar o estoque.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadRecipe = async (productId) => {
    if (!productId) {
      setRecipeRows([]);
      return;
    }

    try {
      const result = await api.inventory?.getRecipe?.(productId);
      const rows = Array.isArray(result) ? result : [];
      setRecipeRows(rows.map((row) => ({
        stock_item_id: String(row.stock_item_id || ''),
        quantity: String(row.quantity || ''),
        unit: row.unit || 'g',
      })));
    } catch {
      setRecipeRows([]);
    }
  };

  useEffect(() => {
    loadOverview();
    const unsubscribeProductsChanged = api.products.onChanged?.(() => {
      loadOverview();
    });
    const unsubscribeInventoryChanged = api.inventory.onChanged?.(() => {
      loadOverview();
    });

    return () => {
      unsubscribeProductsChanged?.();
      unsubscribeInventoryChanged?.();
    };
  }, []);

  useEffect(() => {
    loadRecipe(selectedProductId);
  }, [selectedProductId]);

  const updateItemForm = (field, value) => {
    setItemForm((current) => ({ ...current, [field]: value }));
  };

  const resetItemForm = () => {
    setItemForm(emptyItemForm);
  };

  const editStockItem = (item) => {
    setItemForm({
      id: item.id,
      code: item.code || '',
      name: item.name || '',
      category: item.category || '',
      kind: item.kind || 'insumo',
      unit: item.unit || 'kg',
      quantity: String(item.quantity ?? ''),
      min_quantity: String(item.min_quantity ?? ''),
      cost_per_unit: String(item.cost_per_unit ?? ''),
      sale_price: '',
    });
  };

  const saveStockItem = async (event) => {
    event.preventDefault();

    if (!itemForm.name.trim()) {
      notifyError('Informe o nome do item de estoque.');
      return;
    }

    if (itemForm.kind === 'mercadoria') {
      const salePrice = Number(String(itemForm.sale_price || '').replace(',', '.'));
      if (!Number.isFinite(salePrice) || salePrice < 0) {
        notifyError('Informe o preço de venda da mercadoria.');
        return;
      }
    }

    setIsSavingItem(true);
    try {
      const result = await api.inventory?.saveItem?.(itemForm);
      if (!result?.success) {
        throw new Error(result?.error || 'Nao foi possivel salvar o item.');
      }
      notifySuccess(itemForm.id ? 'Item de estoque atualizado.' : 'Item de estoque cadastrado.');
      resetItemForm();
      await loadOverview();
    } catch (error) {
      notifyError(error?.message || 'Nao foi possivel salvar o item.');
    } finally {
      setIsSavingItem(false);
    }
  };

  const deleteStockItem = async (item) => {
    if (!window.confirm(`Arquivar "${item.name}" do estoque?`)) {
      return;
    }

    const result = await api.inventory?.deleteItem?.(item.id);
    if (!result?.success) {
      notifyError(result?.error || 'Nao foi possivel arquivar o item.');
      return;
    }

    notifySuccess('Item arquivado.');
    await loadOverview();
  };

  const updateRecipeRow = (index, field, value) => {
    setRecipeRows((current) => current.map((row, rowIndex) => (
      rowIndex === index ? { ...row, [field]: value } : row
    )));
  };

  const addRecipeRow = () => {
    setRecipeRows((current) => [...current, emptyRecipeRow]);
  };

  const removeRecipeRow = (index) => {
    setRecipeRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  };

  const saveRecipe = async () => {
    if (!selectedProductId) {
      notifyError('Selecione um produto para configurar o consumo.');
      return;
    }

    setIsSavingRecipe(true);
    try {
      const result = await api.inventory?.saveRecipe?.(selectedProductId, recipeRows);
      if (!result?.success) {
        throw new Error(result?.error || 'Nao foi possivel salvar a ficha tecnica.');
      }
      notifySuccess('Ficha tecnica salva.');
      await loadRecipe(selectedProductId);
      await loadOverview();
    } catch (error) {
      notifyError(error?.message || 'Nao foi possivel salvar a ficha tecnica.');
    } finally {
      setIsSavingRecipe(false);
    }
  };

  const openMobileStockModal = async () => {
    setShowMobileModal(true);
    setMobileSession(null);
    setMobileQrCode('');
    setMobileSessionError('');
    setIsStartingMobileSession(true);

    try {
      const result = await api.inventory?.createMobileSession?.();
      if (!result?.success || !result?.url) {
        throw new Error(result?.error || 'Nao foi possivel gerar o QR Code.');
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
      const message = error?.message || 'Nao foi possivel iniciar entrada pelo celular.';
      setMobileSessionError(message);
      notifyError(message);
    } finally {
      setIsStartingMobileSession(false);
    }
  };

  const closeMobileStockModal = () => {
    setShowMobileModal(false);
    loadOverview();
  };

  const copyMobileStockUrl = async () => {
    if (!mobileSession?.url) {
      return;
    }

    try {
      await navigator.clipboard.writeText(mobileSession.url);
      notifySuccess('Link copiado para abrir no celular.');
    } catch {
      notifyError('Nao foi possivel copiar o link automaticamente.');
    }
  };

  return (
    <div className="page page-lowres-aware estoque-page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="logo-glyph" style={{ background: 'var(--accent-2)', padding: '10px', borderRadius: '12px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Boxes size={24} />
          </div>
          <div>
            <h2>Estoque</h2>
            <p className="page-subtitle">Controle produtos, mercadorias e insumos usados na operacao.</p>
          </div>
        </div>

        <div className="stock-header-actions">
          <button className="btn btn-primary" onClick={openMobileStockModal}>
            <Smartphone size={18} /> Adicionar pelo celular
          </button>
          <button className="btn btn-secondary" onClick={loadOverview} disabled={isLoading}>
            <RefreshCw size={18} /> {isLoading ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      <div className="stock-summary-grid">
        <div className="card stock-summary-card">
          <span>Valor em estoque</span>
          <strong>{formatCurrency(overview.totals?.stockValue)}</strong>
          <small>Produtos + insumos</small>
        </div>
        <div className="card stock-summary-card">
          <span>Produtos controlados</span>
          <strong>{overview.totals?.controlledProducts || 0}</strong>
          <small>Baixam ao vender</small>
        </div>
        <div className="card stock-summary-card">
          <span>Insumos técnicos</span>
          <strong>{overview.totals?.stockItems || 0}</strong>
          <small>Usados na ficha técnica</small>
        </div>
        <div className="card stock-summary-card stock-alert-card">
          <span>Alertas</span>
          <strong>{overview.lowStock?.length || 0}</strong>
          <small>Itens abaixo do minimo</small>
        </div>
      </div>

      <div className="estoque-layout">
        <form className="card stock-form-card" onSubmit={saveStockItem}>
          <div className="stock-section-title">
            <h3>{itemForm.id ? 'Editar item de estoque' : 'Novo insumo / mercadoria'}</h3>
            {itemForm.id ? (
              <button type="button" className="btn btn-secondary" onClick={resetItemForm}>
                Novo
              </button>
            ) : null}
          </div>

          <div className="grid grid-2">
            <div>
              <label>Nome</label>
              <input value={itemForm.name} onChange={(event) => updateItemForm('name', event.target.value)} placeholder="Ex: Mussarela" required />
            </div>
            <div>
              <label>Codigo / SKU</label>
              <input value={itemForm.code} onChange={(event) => updateItemForm('code', event.target.value)} placeholder="Opcional" />
            </div>
          </div>

          <div className="grid grid-3">
            <div>
              <label>Tipo</label>
              <select
                value={itemForm.kind}
                onChange={(event) => {
                  const nextKind = event.target.value;
                  setItemForm((current) => ({
                    ...current,
                    kind: nextKind,
                    unit: nextKind === 'mercadoria' ? 'un' : current.unit,
                    sale_price: nextKind === 'mercadoria' ? current.sale_price : '',
                  }));
                }}
              >
                <option value="insumo">Insumo</option>
                <option value="mercadoria">Mercadoria vendida</option>
              </select>
            </div>
            <div>
              <label>Categoria</label>
              <input value={itemForm.category} onChange={(event) => updateItemForm('category', event.target.value)} placeholder="Ex: Queijos" />
            </div>
            <div>
              <label>Unidade</label>
              <select value={itemForm.unit} onChange={(event) => updateItemForm('unit', event.target.value)}>
                <option value="un">Unidade</option>
                <option value="kg">Kg</option>
                <option value="g">Grama</option>
                <option value="l">Litro</option>
                <option value="ml">ML</option>
              </select>
            </div>
          </div>

          <div className="grid grid-3">
            <div>
              <label>Quantidade atual</label>
              <input type="number" min="0" step="0.001" value={itemForm.quantity} onChange={(event) => updateItemForm('quantity', event.target.value)} placeholder="Ex: 12" />
            </div>
            <div>
              <label>Estoque minimo</label>
              <input type="number" min="0" step="0.001" value={itemForm.min_quantity} onChange={(event) => updateItemForm('min_quantity', event.target.value)} placeholder="Ex: 2" />
            </div>
            <div>
              <label>Custo por unidade</label>
              <input type="number" min="0" step="0.01" value={itemForm.cost_per_unit} onChange={(event) => updateItemForm('cost_per_unit', event.target.value)} placeholder="Ex: 32.90" />
            </div>
          </div>

          {itemForm.kind === 'mercadoria' ? (
            <div>
              <label>Preço de venda</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={itemForm.sale_price}
                onChange={(event) => updateItemForm('sale_price', event.target.value)}
                placeholder="Ex: 8.00"
                required
              />
            </div>
          ) : null}

          <div className="field-helper">
            Insumo entra na ficha técnica por kg, g, litro ou unidade. Mercadoria vendida cria/atualiza o produto com estoque direto, ideal para bebidas, latas, garrafas e itens prontos.
          </div>

          <button type="submit" className="btn btn-primary" disabled={isSavingItem}>
            <Save size={18} /> {isSavingItem ? 'Salvando...' : 'Salvar item'}
          </button>
        </form>

        <div className="card stock-alerts-panel">
          <div className="stock-section-title">
            <h3>Alertas de estoque baixo</h3>
            <AlertTriangle size={20} />
          </div>
          {overview.lowStock?.length ? (
            <div className="stock-alert-list">
              {overview.lowStock.map((item) => (
                <div key={`${item.source}-${item.id}`} className="stock-alert-row">
                  <div>
                    <strong>{item.name}</strong>
                    <span>Atual: {formatQuantity(item.quantity, item.unit)} / minimo: {formatQuantity(item.min_quantity, item.unit)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="ui-empty-state stock-empty-state">
              <AlertTriangle size={32} />
              <p>Nenhum item abaixo do minimo agora.</p>
            </div>
          )}
        </div>
      </div>

      <div className="estoque-layout">
        <div className="card stock-table-card">
          <div className="stock-section-title">
            <h3>Insumos técnicos</h3>
            <span>{stockItems.length} item(ns)</span>
          </div>

          <div className="stock-list">
            {stockItems.length ? stockItems.map((item) => (
              <div key={item.id} className="stock-list-row">
                <div className="stock-list-main">
                  <strong>{item.name}</strong>
                  <span>{item.kind} {item.category ? `• ${item.category}` : ''}</span>
                </div>
                <div className="stock-list-metric">
                  <strong>{formatQuantity(item.quantity, item.unit)}</strong>
                  <span>Min: {formatQuantity(item.min_quantity, item.unit)}</span>
                </div>
                <div className="stock-list-metric">
                  <strong>{formatCurrency(item.stock_value)}</strong>
                  <span>{formatCurrency(item.cost_per_unit)} / {item.unit}</span>
                </div>
                <div className="stock-list-actions">
                  <button className="btn btn-secondary" onClick={() => editStockItem(item)}>Editar</button>
                  <button className="btn btn-danger" onClick={() => deleteStockItem(item)}><Trash2 size={16} /></button>
                </div>
              </div>
            )) : (
              <div className="ui-empty-state stock-empty-state">
                <Package size={38} />
                <h3>Nenhum insumo cadastrado</h3>
                <p>Cadastre mussarela, calabresa, embalagens ou outros itens usados na ficha técnica.</p>
              </div>
            )}
          </div>
        </div>

        <div className="card stock-table-card">
          <div className="stock-section-title">
            <h3>Produtos com estoque direto</h3>
            <DollarSign size={20} />
          </div>

          <div className="stock-list">
            {controlledProducts.length ? controlledProducts.map((product) => (
              <div key={product.id} className="stock-list-row compact">
                <div className="stock-list-main">
                  <strong>{product.name}</strong>
                  <span>{product.type}</span>
                </div>
                <div className="stock-list-metric">
                  <strong>{formatQuantity(product.stock_quantity, product.stock_unit)}</strong>
                  <span>Min: {formatQuantity(product.min_stock, product.stock_unit)}</span>
                </div>
                <div className="stock-list-metric">
                  <strong>{formatCurrency(product.stock_value)}</strong>
                  <span>Custo: {formatCurrency(product.cost_price)}</span>
                </div>
              </div>
            )) : (
              <div className="ui-empty-state stock-empty-state">
                <Package size={38} />
                <p>Nenhum produto final com controle direto ainda.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card recipe-card">
        <div className="stock-section-title">
          <div>
            <h3>Ficha tecnica / consumo medio</h3>
            <p>Vincule insumos aos produtos. Ao vender, o Athos baixa automaticamente o consumo.</p>
          </div>
          <button className="btn btn-secondary" onClick={addRecipeRow} disabled={!selectedProductId || !recipeStockItems.length}>
            <Plus size={18} /> Adicionar insumo
          </button>
        </div>

        <div className="grid grid-2">
          <div>
            <label>Produto vendido</label>
            <select value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)}>
              <option value="">Selecione um produto</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>{product.name} {product.size ? `(${product.size})` : ''}</option>
              ))}
            </select>
          </div>
          <div className="recipe-help">
            {selectedProduct ? (
              <span>Configurando consumo de <strong>{selectedProduct.name}</strong>. Pizza meia a meia consome metade de cada sabor; embalagem de pizza baixa automaticamente.</span>
            ) : (
              <span>Exemplo: Pizza Mussarela = 300g de mussarela. A embalagem de pizza já baixa 1 unidade por pizza vendida.</span>
            )}
          </div>
        </div>

        <div className="recipe-rows">
          {recipeRows.map((row, index) => (
            <div key={`${row.stock_item_id}-${index}`} className="recipe-row">
              <select value={row.stock_item_id} onChange={(event) => updateRecipeRow(index, 'stock_item_id', event.target.value)}>
                <option value="">Insumo</option>
                {recipeStockItems.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="0.001"
                value={row.quantity}
                onChange={(event) => updateRecipeRow(index, 'quantity', event.target.value)}
                placeholder="Qtd."
              />
              <select value={row.unit} onChange={(event) => updateRecipeRow(index, 'unit', event.target.value)}>
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="un">un</option>
                <option value="ml">ml</option>
                <option value="l">l</option>
              </select>
              <button className="btn btn-danger" onClick={() => removeRecipeRow(index)}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>

        <button className="btn btn-primary" onClick={saveRecipe} disabled={!selectedProductId || isSavingRecipe}>
          <Save size={18} /> {isSavingRecipe ? 'Salvando...' : 'Salvar ficha tecnica'}
        </button>
      </div>

      {showMobileModal ? (
        <div className="modal-overlay" onClick={closeMobileStockModal}>
          <div className="modal-content mobile-catalog-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>Adicionar estoque pelo celular</h2>
                <p className="mobile-catalog-subtitle">
                  Bipe o codigo de barras no celular e informe insumo, mercadoria, unidade, quantidade, minimo e custo.
                </p>
              </div>
              <button className="close-btn" onClick={closeMobileStockModal}>×</button>
            </div>

            {isStartingMobileSession ? (
              <div className="mobile-catalog-loading">
                Gerando QR Code seguro para entrada de estoque...
              </div>
            ) : mobileSessionError ? (
              <div className="mobile-catalog-error">
                {mobileSessionError}
              </div>
            ) : (
              <div className="mobile-catalog-content">
                <div className="mobile-catalog-qr-card">
                  {mobileQrCode ? (
                    <img src={mobileQrCode} alt="QR Code para adicionar estoque pelo celular" />
                  ) : (
                    <QrCode size={96} />
                  )}
                </div>

                <div className="mobile-catalog-info">
                  <h3>Como funciona</h3>
                  <p>
                    Se o codigo ja existir, o Athos soma a nova quantidade no item de estoque. Se for novo, ele cria o insumo ou mercadoria e ja entra com saldo inicial.
                  </p>
                  <div className="mobile-catalog-tips">
                    <span>1. Abra o QR no celular</span>
                    <span>2. Bipe o codigo de barras</span>
                    <span>3. Informe tipo, unidade, quantidade e custo</span>
                  </div>
                  {mobileSession?.expiresAt ? (
                    <div className="field-helper">
                      QR valido ate {new Date(mobileSession.expiresAt).toLocaleString('pt-BR')}.
                    </div>
                  ) : null}

                  <div className="mobile-catalog-link-box">
                    <span>{mobileSession?.url || ''}</span>
                    <button type="button" className="btn btn-secondary" onClick={copyMobileStockUrl}>
                      <Copy size={16} /> Copiar link
                    </button>
                  </div>

                  {mobileSession?.localUrls?.length > 1 ? (
                    <div className="field-helper">
                      Se o retorno nao abrir no celular, copie outro link local da mesma rede: {mobileSession.localUrls.slice(1).join(' | ')}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Estoque;
