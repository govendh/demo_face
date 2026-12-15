import { formatCurrency, formatQuantity } from '../../utils/formatters.js';
import './BestSellersCard.css';

function BestSellersCard({ items = [], loading = false }) {
  const maxQty = items.reduce(
    (highest, item) => Math.max(highest, Number(item.netQuantitySold) || 0),
    0
  );

  return (
    <section className="card" aria-label="Best sellers this month">
      <div className="card-header">
        <div>
          <h2 className="card-title">Best Sellers This Month</h2>
          <p className="card-subtitle">Net quantities sold after customer returns</p>
        </div>
      </div>

      <div className="card-body">
        {loading ? (
          <div className="best-sellers-list">
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">No monthly sales yet</p>
            <p className="empty-state-text">
              Completed bills from the current calendar month will rank top hardware items here.
            </p>
          </div>
        ) : (
          <ul className="best-sellers-list">
            {items.map((item, index) => {
              const widthPercent =
                maxQty > 0
                  ? Math.max(8, Math.round((item.netQuantitySold / maxQty) * 100))
                  : 0;
              return (
                <li key={item.productId} className="best-seller-item">
                  <div className="best-seller-row">
                    <span className="best-seller-name">
                      {index + 1}. {item.productName}
                    </span>
                    <span className="best-seller-meta mono-num">
                      {formatQuantity(item.netQuantitySold)} {item.unit} · {formatCurrency(item.netRevenue)}
                    </span>
                  </div>
                  <div className="best-seller-bar-track" aria-hidden="true">
                    <div
                      className="best-seller-bar-fill"
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default BestSellersCard;
