import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Search } from 'lucide-react';
import StatCard from '../../components/StatCard.jsx';
import BestSellersCard from '../analytics/BestSellersCard.jsx';
import LowStockCard from '../inventory/LowStockCard.jsx';
import RestockModal from '../inventory/RestockModal.jsx';
import AddProductModal from './AddProductModal.jsx';
import EditProductModal from './EditProductModal.jsx';
import useDebounce from '../../hooks/useDebounce.js';
import {
  createProduct,
  deleteProduct,
  fetchLowStockProducts,
  fetchProducts,
  restockProduct,
  updateProduct,
} from '../../services/productService.js';
import {
  fetchBestSellers,
  fetchTodaySales,
} from '../../services/analyticsService.js';
import {
  formatCurrency,
  formatQuantity,
  getStockStatusMeta,
} from '../../utils/formatters.js';
import './ProductsPage.css';

function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [todaySales, setTodaySales] = useState(null);
  const [bestSellers, setBestSellers] = useState([]);

  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'low-stock'
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 220);

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingInsights, setLoadingInsights] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [restockTarget, setRestockTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setError('');
    try {
      const list = await fetchProducts({
        search: debouncedSearch,
        lowStock: filterMode === 'low-stock',
        limit: 200,
      });
      setProducts(list);
    } catch (err) {
      setError(err.message || 'Failed to load products.');
    } finally {
      setLoadingCatalog(false);
    }
  }, [debouncedSearch, filterMode]);

  const loadInsights = useCallback(async () => {
    setLoadingInsights(true);
    try {
      const [lowStockData, todayData, bestSellerData] = await Promise.all([
        fetchLowStockProducts(),
        fetchTodaySales(),
        fetchBestSellers(5),
      ]);
      setLowStockItems(lowStockData);
      setTodaySales(todayData);
      setBestSellers(bestSellerData);
    } catch (err) {
      setError((prev) => prev || err.message || 'Failed to load dashboard summary.');
    } finally {
      setLoadingInsights(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  async function handleRefreshAll() {
    setFeedback('');
    await Promise.all([loadCatalog(), loadInsights()]);
  }

  async function handleAddProduct(productData) {
    const created = await createProduct(productData);
    setFeedback(`Added "${created.name}" (${formatQuantity(created.stock)} ${created.unit}).`);
    await Promise.all([loadCatalog(), loadInsights()]);
  }

  async function handleRestock(productId, quantity) {
    const updated = await restockProduct(productId, quantity);
    setFeedback(
      `Restocked "${updated.name}" to ${formatQuantity(updated.stock)} ${updated.unit}.`
    );
    await Promise.all([loadCatalog(), loadInsights()]);
  }

  async function handleEditProduct(productId, updates) {
    const updated = await updateProduct(productId, updates);
    setFeedback(
      `Updated "${updated.name}" — ${formatCurrency(updated.price)} · ${formatQuantity(updated.stock)} ${updated.unit} in stock.`
    );
    await Promise.all([loadCatalog(), loadInsights()]);
  }

  async function handleDeleteProduct(productId, productName) {
    await deleteProduct(productId);
    setFeedback(`Deleted "${productName}" from inventory.`);
    await Promise.all([loadCatalog(), loadInsights()]);
  }

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Products &amp; Inventory</h1>
          <p className="page-subtitle">
            Manage central shop stock, monitor low-stock alerts (&lt; 10), and review live sales insights across both counters.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRefreshAll}
            disabled={loadingCatalog || loadingInsights}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAddModalOpen(true)}
          >
            <Plus size={16} />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefreshAll}
          >
            Retry
          </button>
        </div>
      )}

      {feedback && (
        <div className="notice notice-success" role="status">
          <span>{feedback}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback('')}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="stat-cards-grid" aria-label="Shop summary metrics">
        <StatCard
          label="Today's Net Sales"
          value={loadingInsights ? '—' : formatCurrency(todaySales?.netSales || 0)}
          subtext={
            loadingInsights
              ? 'Calculating daily aggregation'
              : todaySales?.returnedAmount > 0
                ? `After ${formatCurrency(todaySales.returnedAmount)} returned`
                : 'Includes 18% GST'
          }
          tone="accent"
        />
        <StatCard
          label="Bills Issued Today"
          value={loadingInsights ? '—' : String(todaySales?.billCount || 0)}
          subtext={
            loadingInsights
              ? 'Loading counter activity'
              : `${formatQuantity(todaySales?.totalItemsSold || 0)} net units sold`
          }
        />
        <StatCard
          label="Catalog Products"
          value={loadingCatalog ? '—' : String(products.length)}
          subtext={filterMode === 'low-stock' ? 'Filtered to low stock' : 'Active hardware items'}
        />
        <StatCard
          label="Low Stock Alerts"
          value={loadingInsights ? '—' : String(lowStockItems.length)}
          subtext="Strict rule: stock < 10"
          tone={lowStockItems.length > 0 ? 'warning' : 'default'}
        />
      </section>

      <div className="insights-grid">
        <BestSellersCard items={bestSellers} loading={loadingInsights} />
        <LowStockCard
          items={lowStockItems}
          loading={loadingInsights}
          onRestockClick={(item) => setRestockTarget(item)}
        />
      </div>

      <section className="card" aria-label="Product catalog">
        <div className="card-header">
          <div className="catalog-toolbar" style={{ width: '100%' }}>
            <div className="catalog-toolbar-left">
              <div className="search-input-wrap">
                <Search size={16} className="search-input-icon" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search products by name"
                  className="input search-input"
                  placeholder="Search hardware products by name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="segmented-control" role="tablist" aria-label="Inventory filter">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterMode === 'all'}
                  className={`segmented-btn ${filterMode === 'all' ? 'segmented-btn-active' : ''}`}
                  onClick={() => setFilterMode('all')}
                >
                  All Products
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterMode === 'low-stock'}
                  className={`segmented-btn ${filterMode === 'low-stock' ? 'segmented-btn-active' : ''}`}
                  onClick={() => setFilterMode('low-stock')}
                >
                  Low Stock ({lowStockItems.length})
                </button>
              </div>
            </div>
          </div>
        </div>

        {loadingCatalog ? (
          <div className="card-body form-stack">
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
          </div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">
              {searchTerm.trim()
                ? 'No matching products found'
                : filterMode === 'low-stock'
                  ? 'No low-stock products'
                  : 'No products in inventory yet'}
            </p>
            <p className="empty-state-text">
              {searchTerm.trim()
                ? `No items matched "${searchTerm.trim()}". Try another keyword or add a new product.`
                : filterMode === 'low-stock'
                  ? 'All products currently have 10 or more units in stock.'
                  : 'Add your first hardware item to start tracking stock and creating GST bills.'}
            </p>
            {!searchTerm.trim() && filterMode === 'all' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setAddModalOpen(true)}
              >
                <Plus size={16} />
                <span>Add First Product</span>
              </button>
            )}
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>Unit</th>
                  <th className="text-right">Unit Price</th>
                  <th className="text-right">Available Stock</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const statusMeta = getStockStatusMeta(product.stock);
                  return (
                    <tr key={product._id}>
                      <td className="product-name-cell">{product.name}</td>
                      <td>{product.unit}</td>
                      <td className="text-right mono-num">
                        {formatCurrency(product.price)}
                      </td>
                      <td className="text-right mono-num">
                        {formatQuantity(product.stock)}
                      </td>
                      <td>
                        <span className={`status-text ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label={`Restock ${product.name}`}
                            onClick={() => setRestockTarget(product)}
                          >
                            Restock
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Edit ${product.name}`}
                            onClick={() => setEditTarget(product)}
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AddProductModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddProduct}
      />

      <RestockModal
        product={restockTarget}
        isOpen={Boolean(restockTarget)}
        onClose={() => setRestockTarget(null)}
        onSubmit={handleRestock}
      />

      <EditProductModal
        product={editTarget}
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        onSubmit={handleEditProduct}
        onDelete={handleDeleteProduct}
      />
    </div>
  );
}

export default ProductsPage;
