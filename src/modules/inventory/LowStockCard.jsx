import { formatQuantity } from '../../utils/formatters.js';
import './LowStockCard.css';

function LowStockCard({ items = [], loading = false, onRestockClick }) {
  return (
    <section className="card" aria-label="Low stock alert report">
      <div className="card-header">
        <div>
          <h2 className="card-title">Low Stock Alert (&lt; 10)</h2>
          <p className="card-subtitle">
            Strict condition: products with stock strictly below 10
          </p>
        </div>
      </div>

      <div className="card-body">
        {loading ? (
          <div className="form-stack">
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">All stock levels are healthy</p>
            <p className="empty-state-text">
              Every product currently has 10 or more units available in inventory.
            </p>
          </div>
        ) : (
          <ul className="low-stock-list">
            {items.slice(0, 5).map((product) => (
              <li key={product._id} className="low-stock-row">
                <div className="low-stock-info">
                  <div className="low-stock-name">{product.name}</div>
                  <div
                    className={`low-stock-qty mono-num ${
                      product.stock <= 0 ? 'low-stock-qty-zero' : ''
                    }`}
                  >
                    {product.stock <= 0
                      ? 'Out of stock (0)'
                      : `${formatQuantity(product.stock)} ${product.unit} left`}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label={`Restock ${product.name}`}
                  onClick={() => onRestockClick(product)}
                >
                  Restock
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default LowStockCard;
