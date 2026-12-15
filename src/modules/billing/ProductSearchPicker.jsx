import { Plus, Search } from 'lucide-react';
import {
  formatCurrency,
  formatQuantity,
  getStockStatusMeta,
} from '../../utils/formatters.js';
import './ProductSearchPicker.css';

function ProductSearchPicker({
  searchTerm,
  onSearchChange,
  products,
  loading,
  cartQuantities,
  onAddProduct,
}) {
  return (
    <section className="card" aria-label="Search products for billing">
      <div className="card-header">
        <div>
          <h2 className="card-title">Search Products</h2>
          <p className="card-subtitle">
            Live backend search by product name — click Add to include in bill
          </p>
        </div>
      </div>

      <div className="card-body">
        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search products to add to bill"
            className="input search-input"
            placeholder="Type product name (e.g. PVC, Cement, Valve, Hammer)..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            autoFocus
          />
        </div>

        <div className="picker-results">
          {loading ? (
            <div className="form-stack" style={{ paddingTop: '14px' }}>
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
            </div>
          ) : products.length === 0 ? (
            <p className="picker-empty">
              {searchTerm.trim()
                ? `No products matching "${searchTerm.trim()}".`
                : 'No products available in inventory.'}
            </p>
          ) : (
            products.map((product) => {
              const inCartQty = cartQuantities[product._id] || 0;
              const remaining = Math.max(
                0,
                Math.round((product.stock - inCartQty) * 1000) / 1000
              );
              const stockMeta = getStockStatusMeta(product.stock);
              const cannotAdd = remaining <= 0;

              return (
                <div key={product._id} className="picker-row">
                  <div className="picker-item-info">
                    <div className="picker-item-name">{product.name}</div>
                    <div className="picker-item-meta">
                      <span className="mono-num">
                        {formatCurrency(product.price)} / {product.unit}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`mono-num ${stockMeta.className}`}>
                        {formatQuantity(product.stock)} {product.unit} in stock
                      </span>
                      {inCartQty > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="mono-num">
                            {formatQuantity(inCartQty)} in bill
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Add ${product.name} to bill`}
                    disabled={cannotAdd}
                    onClick={() => onAddProduct(product)}
                  >
                    <Plus size={14} />
                    <span>{product.stock <= 0 ? 'Out of Stock' : cannotAdd ? 'Max Added' : 'Add'}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

export default ProductSearchPicker;
