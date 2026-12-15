import { Trash2 } from 'lucide-react';
import { formatCurrency, formatQuantity } from '../../utils/formatters.js';
import './BillCartTable.css';

function BillCartTable({ lines, onQuantityChange, onRemoveItem }) {
  return (
    <section className="card" aria-label="Selected bill items">
      <div className="card-header">
        <div>
          <h2 className="card-title">Bill Line Items ({lines.length})</h2>
          <p className="card-subtitle">
            Adjust quantities or remove items — totals recalculate immediately
          </p>
        </div>
      </div>

      {lines.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">No items added to this bill yet</p>
          <p className="empty-state-text">
            Search products above and click Add to build a multi-item customer bill.
          </p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th className="text-right">Rate</th>
                <th className="text-right">Quantity</th>
                <th className="text-right">Line Total</th>
                <th className="text-right">Remove</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const numericQty = Number(line.quantity);
                const exceedsStock =
                  Number.isFinite(numericQty) && numericQty > line.availableStock;
                const invalidQty =
                  line.quantity === '' || !Number.isFinite(numericQty) || numericQty <= 0;

                return (
                  <tr key={line.productId}>
                    <td>
                      <div className="product-name-cell">{line.name}</div>
                      <div className={exceedsStock ? 'cart-item-warning' : 'cart-item-sub'}>
                        {exceedsStock
                          ? `Exceeds available stock (${formatQuantity(line.availableStock)} ${line.unit})`
                          : `Available: ${formatQuantity(line.availableStock)} ${line.unit}`}
                      </div>
                    </td>

                    <td className="text-right mono-num">
                      {formatCurrency(line.price)}
                    </td>

                    <td className="text-right">
                      <div className="qty-control">
                        <button
                          type="button"
                          className="qty-step-btn"
                          aria-label={`Decrease quantity for ${line.name}`}
                          disabled={!Number.isFinite(numericQty) || numericQty <= 1}
                          onClick={() =>
                            onQuantityChange(
                              line.productId,
                              Math.max(1, Math.round((numericQty - 1) * 1000) / 1000)
                            )
                          }
                        >
                          −
                        </button>

                        <input
                          type="number"
                          step="any"
                          min="0.001"
                          aria-label={`Quantity for ${line.name}`}
                          className="input mono-num qty-input"
                          value={line.quantity}
                          onChange={(e) =>
                            onQuantityChange(line.productId, e.target.value)
                          }
                        />

                        <button
                          type="button"
                          className="qty-step-btn"
                          aria-label={`Increase quantity for ${line.name}`}
                          disabled={
                            Number.isFinite(numericQty) &&
                            numericQty >= line.availableStock
                          }
                          onClick={() =>
                            onQuantityChange(
                              line.productId,
                              Math.round(((Number.isFinite(numericQty) ? numericQty : 0) + 1) * 1000) / 1000
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                      {invalidQty && (
                        <div className="cart-item-warning">Enter quantity &gt; 0</div>
                      )}
                    </td>

                    <td className="text-right mono-num">
                      <strong>{formatCurrency(line.lineTotal)}</strong>
                    </td>

                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        aria-label={`Remove ${line.name} from bill`}
                        onClick={() => onRemoveItem(line.productId)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default BillCartTable;
