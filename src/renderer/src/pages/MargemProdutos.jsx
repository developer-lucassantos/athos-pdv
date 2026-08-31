import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calculator,
  DollarSign,
  PackageSearch,
  Plus,
  RefreshCw,
  Save,
  Search,
  TrendingUp,
  Trash2,
  X,
} from 'lucide-react';
import { notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;
const AUTOMATIC_PIZZA_PACKAGING_CODE = 'ATHOS-EMBALAGEM-PIZZA';
const NEW_STOCK_ITEM_VALUE = '__new__';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function parseCurrency(value) {
  if (value === null || value === undefined || value === '') return 0;
  const text = String(value).trim();
  const hasComma = text.includes(',');
  const hasDot = text.includes('.');
  const normalized = hasComma && hasDot
    ? text.replace(/\./g, '').replace(',', '.')
    : text.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

function formatPercent(value) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  })}%`;
}

function formatQuantity(value, unit) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    maximumFractionDigits: 3,
  })} ${unit || 'un'}`;
}

function convertQuantity(quantity, fromUnit, toUnit) {
  const value = Number(quantity || 0);
  const from = String(fromUnit || '').toLowerCase();
  const to = String(toUnit || '').toLowerCase();

  if (!value || !from || !to || from === to) return value;
  if (from === 'g' && to === 'kg') return value / 1000;
  if (from === 'kg' && to === 'g') return value * 1000;
  if (from === 'ml' && to === 'l') return value / 1000;
  if (from === 'l' && to === 'ml') return value * 1000;

  return value;
}

function isPizzaProduct(product) {
  return String(product?.type || '').toLowerCase() === 'pizza';
}

function getMarginTone(row) {
  if (row.missingCost) return 'warning';
  if (row.profit < 0) return 'danger';
  if (row.marginPercent < 25) return 'warning';
  return 'success';
}

function getProductSubtitle(product) {
  return [product.type, product.size]
    .filter(Boolean)
    .join(' • ');
}

function createEmptyRecipeRow(defaultUnit = 'g') {
  return {
    stock_item_id: NEW_STOCK_ITEM_VALUE,
    quantity: '',
    unit: defaultUnit,
    new_name: '',
    new_category: 'Insumos',
    new_unit: defaultUnit === 'g' ? 'kg' : defaultUnit === 'ml' ? 'l' : 'un',
    new_cost_per_unit: '',
  };
}

function MargemProdutos() {
  const [products, setProducts] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [recipes, setRecipes] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('todos');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [draftPrice, setDraftPrice] = useState('');
  const [draftCostPrice, setDraftCostPrice] = useState('');
  const [recipeRows, setRecipeRows] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  const stockById = useMemo(() => {
    const map = new Map();
    stockItems.forEach((item) => {
      map.set(Number(item.id), item);
    });
    return map;
  }, [stockItems]);

  const packagingItem = useMemo(
    () => stockItems.find((item) => item.code === AUTOMATIC_PIZZA_PACKAGING_CODE),
    [stockItems]
  );

  const recipeStockItems = useMemo(
    () => stockItems.filter((item) => item.code !== AUTOMATIC_PIZZA_PACKAGING_CODE),
    [stockItems]
  );

  const calculateProductMargin = (product, recipeOverride = null) => {
    const price = Number(product?.price || 0);
    const isDirectStock = Boolean(product?.stock_enabled);
    const recipe = recipeOverride || recipes[product.id] || [];

    const recipeDetails = recipe.map((row) => {
      const stockItem = row.stockItem || stockById.get(Number(row.stock_item_id));
      const quantity = Number(row.quantity || 0);
      if (!stockItem || quantity <= 0) {
        return {
          ...row,
          stockItem,
          cost: 0,
          convertedQuantity: 0,
        };
      }

      const convertedQuantity = convertQuantity(quantity, row.unit, stockItem.unit);
      const cost = convertedQuantity * Number(stockItem.cost_per_unit || 0);

      return {
        ...row,
        stockItem,
        cost,
        convertedQuantity,
      };
    });

    const recipeCost = recipeDetails.reduce((total, row) => total + Number(row.cost || 0), 0);
    const packagingCost = isPizzaProduct(product) ? Number(packagingItem?.cost_per_unit || 0) : 0;
    const directCost = Number(product?.cost_price || 0);
    const cost = isDirectStock ? directCost : recipeCost + packagingCost;
    const profit = price - cost;
    const marginPercent = price > 0 ? (profit / price) * 100 : 0;
    const missingCost = isDirectStock ? directCost <= 0 : recipe.length === 0 || cost <= 0;

    return {
      isDirectStock,
      recipe,
      recipeDetails,
      recipeCost,
      packagingCost,
      directCost,
      cost,
      price,
      profit,
      marginPercent,
      missingCost,
      sourceLabel: isDirectStock ? 'Estoque direto' : 'Ficha tecnica',
    };
  };

  const marginRows = useMemo(
    () => products.map((product) => ({
      product,
      ...calculateProductMargin(product),
    })),
    [products, recipes, stockById, packagingItem]
  );

  const visibleRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return marginRows.filter((row) => {
      const searchable = [
        row.product.name,
        row.product.description,
        row.product.type,
        row.product.size,
        row.product.code,
      ].filter(Boolean).join(' ').toLowerCase();
      const matchesSearch = !term || searchable.includes(term);

      if (!matchesSearch) return false;
      if (filter === 'sem_custo') return row.missingCost;
      if (filter === 'baixo_lucro') return !row.missingCost && row.marginPercent < 25;
      if (filter === 'estoque_direto') return row.isDirectStock;
      if (filter === 'preparados') return !row.isDirectStock;
      return true;
    });
  }, [marginRows, searchTerm, filter]);

  const summary = useMemo(() => {
    const pricedRows = marginRows.filter((row) => !row.missingCost && row.price > 0);
    const averageMargin = pricedRows.length
      ? pricedRows.reduce((total, row) => total + row.marginPercent, 0) / pricedRows.length
      : 0;
    const missingCost = marginRows.filter((row) => row.missingCost).length;
    const lowMargin = marginRows.filter((row) => !row.missingCost && row.marginPercent < 25).length;
    const bestRow = pricedRows.reduce((best, row) => (
      !best || row.profit > best.profit ? row : best
    ), null);

    return {
      products: marginRows.length,
      averageMargin,
      missingCost,
      lowMargin,
      bestRow,
    };
  }, [marginRows]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [productList, overview] = await Promise.all([
        api.products?.list?.(),
        api.inventory?.overview?.(),
      ]);

      const normalizedProducts = Array.isArray(productList) ? productList : [];
      const normalizedStockItems = Array.isArray(overview?.stockItems) ? overview.stockItems : [];
      const recipePairs = await Promise.all(
        normalizedProducts.map(async (product) => {
          try {
            const recipe = await api.inventory?.getRecipe?.(product.id);
            return [product.id, Array.isArray(recipe) ? recipe : []];
          } catch {
            return [product.id, []];
          }
        })
      );

      setProducts(normalizedProducts);
      setStockItems(normalizedStockItems);
      setRecipes(Object.fromEntries(recipePairs));
    } catch (error) {
      notifyError(error?.message || 'Nao foi possivel carregar as margens.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const unsubscribeProductsChanged = api.products?.onChanged?.(() => {
      loadData();
    });
    const unsubscribeInventoryChanged = api.inventory?.onChanged?.(() => {
      loadData();
    });

    return () => {
      unsubscribeProductsChanged?.();
      unsubscribeInventoryChanged?.();
    };
  }, []);

  const openEditor = (row) => {
    const currentRecipe = row.recipe || [];
    setSelectedProduct(row.product);
    setDraftPrice(String(row.product.price ?? '').replace('.', ','));
    setDraftCostPrice(String(row.product.cost_price ?? '').replace('.', ','));
    setRecipeRows(
      !row.product.stock_enabled && !currentRecipe.length
        ? [createEmptyRecipeRow()]
        : currentRecipe.map((recipeRow) => ({
          stock_item_id: String(recipeRow.stock_item_id || ''),
          quantity: String(recipeRow.quantity || '').replace('.', ','),
          unit: recipeRow.unit || 'g',
          new_name: '',
          new_category: 'Insumos',
          new_unit: recipeRow.unit === 'g' ? 'kg' : recipeRow.unit === 'ml' ? 'l' : recipeRow.unit || 'un',
          new_cost_per_unit: '',
        }))
    );
  };

  const closeEditor = () => {
    setSelectedProduct(null);
    setDraftPrice('');
    setDraftCostPrice('');
    setRecipeRows([]);
  };

  const updateRecipeRow = (index, field, value) => {
    setRecipeRows((current) => current.map((row, rowIndex) => (
      rowIndex === index ? { ...row, [field]: value } : row
    )));
  };

  const addRecipeRow = () => {
    setRecipeRows((current) => [...current, createEmptyRecipeRow()]);
  };

  const removeRecipeRow = (index) => {
    setRecipeRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  };

  const saveEditor = async () => {
    if (!selectedProduct) return;

    const price = parseCurrency(draftPrice);
    if (!Number.isFinite(price) || price < 0) {
      notifyError('Informe um valor de venda valido.');
      return;
    }

    const directCostPrice = parseCurrency(draftCostPrice);
    if (selectedProduct.stock_enabled && (!Number.isFinite(directCostPrice) || directCostPrice < 0)) {
      notifyError('Informe um custo de compra valido.');
      return;
    }

    const preparedRecipeRows = recipeRows
      .map((row) => ({
        ...row,
        quantity: parseCurrency(row.quantity),
        new_cost_per_unit: parseCurrency(row.new_cost_per_unit),
      }))
      .filter((row) => row.quantity > 0);

    if (!selectedProduct.stock_enabled && preparedRecipeRows.length === 0) {
      notifyError('Adicione pelo menos um insumo ou custo na ficha tecnica.');
      return;
    }

    if (!selectedProduct.stock_enabled) {
      for (const row of preparedRecipeRows) {
        if (row.stock_item_id === NEW_STOCK_ITEM_VALUE) {
          if (!String(row.new_name || '').trim()) {
            notifyError('Informe o nome do novo insumo.');
            return;
          }
          if (!Number.isFinite(row.new_cost_per_unit) || row.new_cost_per_unit <= 0) {
            notifyError('Informe o custo por unidade do novo insumo.');
            return;
          }
        } else if (!Number(row.stock_item_id || 0)) {
          notifyError('Selecione um insumo ou cadastre um novo.');
          return;
        }
      }
    }

    setIsSaving(true);
    try {
      const payload = {
        id: selectedProduct.id,
        code: selectedProduct.code || '',
        name: selectedProduct.name,
        description: selectedProduct.description || '',
        type: selectedProduct.type,
        size: selectedProduct.size || 'unico',
        price,
        stock_quantity: selectedProduct.stock_quantity ?? 0,
        stock_unit: selectedProduct.stock_unit || 'un',
        min_stock: selectedProduct.min_stock ?? 0,
        stock_enabled: Boolean(selectedProduct.stock_enabled),
        cost_price: selectedProduct.stock_enabled ? directCostPrice : Number(selectedProduct.cost_price || 0),
      };

      const productResult = await api.products?.save?.(payload);
      if (productResult?.success === false) {
        throw new Error(productResult?.error || 'Nao foi possivel salvar o produto.');
      }

      if (!selectedProduct.stock_enabled) {
        const cleanRecipeRows = [];

        for (const row of preparedRecipeRows) {
          if (row.stock_item_id === NEW_STOCK_ITEM_VALUE) {
            const stockResult = await api.inventory?.saveItem?.({
              name: String(row.new_name || '').trim(),
              code: '',
              category: String(row.new_category || '').trim() || 'Insumos',
              kind: 'insumo',
              unit: row.new_unit || 'un',
              quantity: 0,
              min_quantity: 0,
              cost_per_unit: row.new_cost_per_unit,
            });

            if (!stockResult?.success) {
              throw new Error(stockResult?.error || `Nao foi possivel cadastrar o insumo "${row.new_name}".`);
            }

            const stockItemId = Number(stockResult?.item?.id || stockResult?.id || 0);
            if (!stockItemId) {
              throw new Error(`O insumo "${row.new_name}" foi salvo, mas o sistema nao retornou o ID para vincular a ficha tecnica.`);
            }

            cleanRecipeRows.push({
              stock_item_id: stockItemId,
              quantity: row.quantity,
              unit: row.unit || 'g',
            });
          } else {
            cleanRecipeRows.push({
              stock_item_id: Number(row.stock_item_id || 0),
              quantity: row.quantity,
              unit: row.unit || 'g',
            });
          }
        }

        const recipeResult = await api.inventory?.saveRecipe?.(selectedProduct.id, cleanRecipeRows);
        if (recipeResult?.success === false) {
          throw new Error(recipeResult?.error || 'Nao foi possivel salvar a ficha tecnica.');
        }
      }

      notifySuccess('Margem atualizada com sucesso.');
      closeEditor();
      loadData();
    } catch (error) {
      notifyError(error?.message || 'Nao foi possivel salvar a margem.');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedRecipeRows = recipeRows.map((row) => ({
    stock_item_id: row.stock_item_id,
    quantity: parseCurrency(row.quantity),
    unit: row.unit || 'g',
    stockItem: row.stock_item_id === NEW_STOCK_ITEM_VALUE
      ? {
        name: row.new_name || 'Novo insumo',
        unit: row.new_unit || 'un',
        cost_per_unit: parseCurrency(row.new_cost_per_unit),
      }
      : undefined,
  }));
  const selectedMargin = selectedProduct ? calculateProductMargin({
    ...selectedProduct,
    price: parseCurrency(draftPrice),
    cost_price: selectedProduct.stock_enabled ? parseCurrency(draftCostPrice) : selectedProduct.cost_price,
  }, selectedProduct.stock_enabled ? null : selectedRecipeRows) : null;

  return (
    <div className="page page-lowres-aware margem-page">
      <div className="page-header margem-header">
        <div className="margem-header-title">
          <div className="logo-glyph margem-header-icon">
            <Calculator size={24} />
          </div>
          <div>
            <h2>Margem de produtos</h2>
            <p className="page-subtitle">Veja custo, lucro e margem de cada item vendido no Athos.</p>
          </div>
        </div>

        <button type="button" className="btn btn-secondary" onClick={loadData} disabled={isLoading}>
          <RefreshCw size={18} /> {isLoading ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      <div className="margem-summary-grid">
        <div className="card margem-summary-card">
          <span>Produtos avaliados</span>
          <strong>{summary.products}</strong>
          <small>Itens ativos do cardapio</small>
        </div>
        <div className="card margem-summary-card">
          <span>Margem media</span>
          <strong>{formatPercent(summary.averageMargin)}</strong>
          <small>Produtos com custo configurado</small>
        </div>
        <div className="card margem-summary-card margem-summary-warning">
          <span>Sem custo</span>
          <strong>{summary.missingCost}</strong>
          <small>Precisam de ficha tecnica ou custo</small>
        </div>
        <div className="card margem-summary-card">
          <span>Melhor lucro</span>
          <strong>{summary.bestRow ? formatCurrency(summary.bestRow.profit) : formatCurrency(0)}</strong>
          <small>{summary.bestRow?.product?.name || 'Sem dados suficientes'}</small>
        </div>
      </div>

      <div className="card margem-toolbar">
        <div className="margem-search">
          <Search size={18} />
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar produto, categoria ou codigo..."
          />
        </div>

        <div className="margem-filter-tabs">
          <button type="button" className={filter === 'todos' ? 'active' : ''} onClick={() => setFilter('todos')}>Todos</button>
          <button type="button" className={filter === 'sem_custo' ? 'active' : ''} onClick={() => setFilter('sem_custo')}>Sem custo</button>
          <button type="button" className={filter === 'baixo_lucro' ? 'active' : ''} onClick={() => setFilter('baixo_lucro')}>Baixa margem</button>
          <button type="button" className={filter === 'preparados' ? 'active' : ''} onClick={() => setFilter('preparados')}>Preparados</button>
          <button type="button" className={filter === 'estoque_direto' ? 'active' : ''} onClick={() => setFilter('estoque_direto')}>Mercadorias</button>
        </div>
      </div>

      <div className="margem-list">
        {visibleRows.length ? visibleRows.map((row) => {
          const tone = getMarginTone(row);
          return (
            <div key={row.product.id} className={`card margem-product-card margem-tone-${tone}`}>
              <div className="margem-product-main">
                <div>
                  <strong>{row.product.name}</strong>
                  <span>{getProductSubtitle(row.product) || 'Produto'}</span>
                </div>
                <div className="margem-badges">
                  <span className="margem-badge">{row.sourceLabel}</span>
                  {row.missingCost ? (
                    <span className="margem-badge warning">Falta custo</span>
                  ) : null}
                </div>
              </div>

              <div className="margem-metrics">
                <div className="margem-metric">
                  <span>Venda</span>
                  <strong>{formatCurrency(row.price)}</strong>
                </div>
                <div className="margem-metric">
                  <span>Custo</span>
                  <strong>{row.missingCost ? 'Pendente' : formatCurrency(row.cost)}</strong>
                </div>
                <div className="margem-metric">
                  <span>Lucro</span>
                  <strong>{row.missingCost ? '-' : formatCurrency(row.profit)}</strong>
                </div>
                <div className="margem-metric margem-metric-highlight">
                  <span>Margem</span>
                  <strong>{row.missingCost ? '-' : formatPercent(row.marginPercent)}</strong>
                </div>
              </div>

              <button type="button" className="btn btn-primary" onClick={() => openEditor(row)}>
                {row.missingCost ? <AlertTriangle size={17} /> : <TrendingUp size={17} />}
                {row.missingCost ? 'Configurar custo' : 'Editar margem'}
              </button>
            </div>
          );
        }) : (
          <div className="card ui-empty-state margem-empty-state">
            <PackageSearch size={42} />
            <h3>Nenhum produto encontrado</h3>
            <p>Ajuste a busca ou o filtro para visualizar as margens.</p>
          </div>
        )}
      </div>

      {selectedProduct ? createPortal((
        <div className="modal-overlay" onClick={closeEditor}>
          <div className="modal-content margem-modal-content" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{selectedProduct.name}</h2>
                <p className="page-subtitle">
                  {selectedProduct.stock_enabled
                    ? 'Mercadoria com estoque direto: informe custo de compra e venda.'
                    : 'Produto preparado: monte a ficha tecnica para calcular custo real.'}
                </p>
              </div>
              <button type="button" className="close-btn" onClick={closeEditor}>×</button>
            </div>

            <div className="margem-editor-summary">
              <div>
                <span>Venda</span>
                <strong>{formatCurrency(selectedMargin?.price)}</strong>
              </div>
              <div>
                <span>Custo estimado</span>
                <strong>{formatCurrency(selectedMargin?.cost)}</strong>
              </div>
              <div>
                <span>Lucro liquido</span>
                <strong>{formatCurrency(selectedMargin?.profit)}</strong>
              </div>
              <div>
                <span>Margem</span>
                <strong>{formatPercent(selectedMargin?.marginPercent)}</strong>
              </div>
            </div>

            <div className="margem-editor-grid">
              <div>
                <label>Preco de venda</label>
                <input
                  value={draftPrice}
                  onChange={(event) => setDraftPrice(event.target.value)}
                  placeholder="Ex: 45,00"
                />
              </div>

              {selectedProduct.stock_enabled ? (
                <div>
                  <label>Custo de compra por unidade</label>
                  <input
                    value={draftCostPrice}
                    onChange={(event) => setDraftCostPrice(event.target.value)}
                    placeholder="Ex: 8,50"
                  />
                </div>
              ) : null}
            </div>

            {selectedProduct.stock_enabled ? (
              <div className="margem-info-box">
                <DollarSign size={20} />
                <span>
                  Use este modelo para bebidas, garrafas, latas e produtos prontos. A margem e calculada com o custo unitario salvo no produto.
                </span>
              </div>
            ) : (
              <>
                {isPizzaProduct(selectedProduct) ? (
                  <div className="margem-auto-row">
                    <div>
                      <strong>Embalagem automatica de pizza</strong>
                      <span>O Athos adiciona 1 embalagem ao custo e baixa 1 unidade do estoque a cada pizza vendida.</span>
                    </div>
                    <strong>{formatCurrency(packagingItem?.cost_per_unit || 0)}</strong>
                  </div>
                ) : null}

                <div className="margem-recipe-header">
                  <div>
                    <h3>Ficha tecnica</h3>
                    <p>Informe o consumo medio por unidade vendida.</p>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={addRecipeRow}>
                    <Plus size={17} /> Adicionar insumo
                  </button>
                </div>

                <div className="margem-recipe-list">
                  {recipeRows.length ? recipeRows.map((row, index) => {
                    const isNewStockItem = row.stock_item_id === NEW_STOCK_ITEM_VALUE;
                    const item = isNewStockItem
                      ? {
                        name: row.new_name || 'Novo insumo',
                        unit: row.new_unit || 'un',
                        cost_per_unit: parseCurrency(row.new_cost_per_unit),
                      }
                      : stockById.get(Number(row.stock_item_id));
                    return (
                      <div key={`${row.stock_item_id}-${index}`} className="margem-recipe-row-card">
                        <div className="margem-recipe-row">
                          <select
                            value={row.stock_item_id}
                            onChange={(event) => updateRecipeRow(index, 'stock_item_id', event.target.value)}
                          >
                            <option value="">Usar insumo existente</option>
                            {recipeStockItems.map((stockItem) => (
                              <option key={stockItem.id} value={stockItem.id}>
                                {stockItem.name} ({stockItem.unit})
                              </option>
                            ))}
                            <option value={NEW_STOCK_ITEM_VALUE}>+ Cadastrar novo insumo</option>
                          </select>
                          <input
                            value={row.quantity}
                            onChange={(event) => updateRecipeRow(index, 'quantity', event.target.value)}
                            placeholder="Qtd. usada"
                          />
                          <select value={row.unit} onChange={(event) => updateRecipeRow(index, 'unit', event.target.value)}>
                            <option value="g">g</option>
                            <option value="kg">kg</option>
                            <option value="un">un</option>
                            <option value="ml">ml</option>
                            <option value="l">l</option>
                          </select>
                          <span className="margem-row-cost">
                            {item ? formatCurrency(
                              convertQuantity(parseCurrency(row.quantity), row.unit, item.unit) * Number(item.cost_per_unit || 0)
                            ) : '-'}
                          </span>
                          <button type="button" className="btn btn-danger" onClick={() => removeRecipeRow(index)}>
                            <Trash2 size={16} />
                          </button>
                        </div>

                        {isNewStockItem ? (
                          <div className="margem-new-stock-fields">
                            <div>
                              <label>Nome do insumo</label>
                              <input
                                value={row.new_name}
                                onChange={(event) => updateRecipeRow(index, 'new_name', event.target.value)}
                                placeholder="Ex: Mussarela"
                              />
                            </div>
                            <div>
                              <label>Categoria</label>
                              <input
                                value={row.new_category}
                                onChange={(event) => updateRecipeRow(index, 'new_category', event.target.value)}
                                placeholder="Ex: Queijos"
                              />
                            </div>
                            <div>
                              <label>Unidade do estoque</label>
                              <select value={row.new_unit} onChange={(event) => updateRecipeRow(index, 'new_unit', event.target.value)}>
                                <option value="kg">Kg</option>
                                <option value="g">Grama</option>
                                <option value="un">Unidade</option>
                                <option value="l">Litro</option>
                                <option value="ml">ML</option>
                              </select>
                            </div>
                            <div>
                              <label>Custo por unidade</label>
                              <input
                                value={row.new_cost_per_unit}
                                onChange={(event) => updateRecipeRow(index, 'new_cost_per_unit', event.target.value)}
                                placeholder="Ex: 35,00"
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  }) : (
                    <div className="ui-empty-state margem-empty-recipe">
                      <PackageSearch size={34} />
                      <p>Este produto ainda nao tem ficha tecnica. Adicione os insumos usados no preparo.</p>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="margem-modal-actions">
              <button type="button" className="btn btn-secondary" onClick={closeEditor}>
                <X size={17} /> Cancelar
              </button>
              <button type="button" className="btn btn-primary" onClick={saveEditor} disabled={isSaving}>
                <Save size={17} /> {isSaving ? 'Salvando...' : 'Salvar margem'}
              </button>
            </div>
          </div>
        </div>
      ), document.body) : null}
    </div>
  );
}

export default MargemProdutos;
