import { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Receipt } from 'lucide-react';
import ProductSearchPicker from './ProductSearchPicker.jsx';
import BillCartTable from './BillCartTable.jsx';
import PrintableInvoiceModal from '../invoices/PrintableInvoiceModal.jsx';
import useDebounce from '../../hooks/useDebounce.js';
import { fetchProducts } from '../../services/productService.js';
import { createBill } from '../../services/billService.js';
import { APP_CONFIG } from '../../config/appConfig.js';
import { calculateCartPreview, formatCurrency } from '../../utils/formatters.js';
import './BillingPage.css';

const COUNTER_OPTIONS = ['Counter 1', 'Counter 2'];

function BillingPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 200);
  const [searchResults, setSearchResults] = useState([]);
  const [loadingSearch, setLoadingSearch] = useState(true);

  const [cart, setCart] = useState([]);
  const [counterName, setCounterName] = useState('Counter 1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastSavedBill, setLastSavedBill] = useState(null);
  const [invoiceModalBill, setInvoiceModalBill] = useState(null);

  const loadSearchResults = useCallback(async () => {
    setLoadingSearch(true);
    try {
      const list = await fetchProducts({
        search: debouncedSearch,
        limit: 15,
      });
      setSearchResults(list);
    } catch (err) {
      setError(err.message || 'Failed to search products.');
    } finally {
      setLoadingSearch(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    loadSearchResults();
  }, [loadSearchResults]);

  const cartQuantities = useMemo(() => {
    const map = {};
    for (const item of cart) {
      map[item.productId] = Number(item.quantity) || 0;
    }
    return map;
  }, [cart]);

  const preview = useMemo(
    () => calculateCartPreview(cart, APP_CONFIG.DEFAULT_GST_RATE),
    [cart]
  );

  function handleAddProduct(product) {
    setError('');
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product._id);
      if (existing) {
        const nextQty = Math.min(
          product.stock,
          Math.round(((Number(existing.quantity) || 0) + 1) * 1000) / 1000
        );
        return prev.map((item) =>
          item.productId === product._id
            ? { ...item, quantity: nextQty, availableStock: product.stock }
            : item
        );
      }

      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          unit: product.unit,
          price: product.price,
          availableStock: product.stock,
          quantity: 1,
        },
      ];
    });
  }

  function handleQuantityChange(productId, rawValue) {
    setError('');
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: rawValue } : item
      )
    );
  }

  function handleRemoveItem(productId) {
    setError('');
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }

  function handleClearCart() {
    setCart([]);
    setError('');
  }

  async function handleSaveBill() {
    setError('');

    if (cart.length === 0) {
      setError('Add at least one product before saving the bill.');
      return;
    }

    for (const item of cart) {
      const qty = Number(item.quantity);
      if (item.quantity === '' || !Number.isFinite(qty) || qty <= 0) {
        setError(`Enter a valid quantity greater than zero for "${item.name}".`);
        return;
      }
      if (qty > item.availableStock) {
        setError(
          `Insufficient stock for "${item.name}". Available: ${item.availableStock} ${item.unit}, requested: ${qty} ${item.unit}.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const savedBill = await createBill({
        createdBy: counterName,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
        })),
      });

      setLastSavedBill(savedBill);
      setInvoiceModalBill(savedBill);
      setCart([]);
      await loadSearchResults();
    } catch (err) {
      setError(err.message || 'Unable to save bill.');
      // Refresh live stock in case the other billing counter sold the item first
      await loadSearchResults();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Bill</h1>
          <p className="page-subtitle">
            Search hardware stock from the central database, build multi-item bills, and commit 18% GST invoices atomically.
          </p>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setError('')}
          >
            Dismiss
          </button>
        </div>
      )}

      {lastSavedBill && (
        <div className="notice notice-success" role="status">
          <span>
            Bill <strong className="mono-num">{lastSavedBill.billNumber}</strong> saved for{' '}
            <strong className="mono-num">{formatCurrency(lastSavedBill.grandTotal)}</strong>. Stock has been decremented.
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setInvoiceModalBill(lastSavedBill)}
          >
            <Printer size={14} />
            <span>View / Print {lastSavedBill.billNumber}</span>
          </button>
        </div>
      )}

      <div className="billing-layout">
        <div className="billing-main-col">
          <ProductSearchPicker
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            products={searchResults}
            loading={loadingSearch}
            cartQuantities={cartQuantities}
            onAddProduct={handleAddProduct}
          />

          <BillCartTable
            lines={preview.lines}
            onQuantityChange={handleQuantityChange}
            onRemoveItem={handleRemoveItem}
          />
        </div>

        <aside className="card billing-summary-card" aria-label="Bill totals and checkout">
          <div className="card-header">
            <div>
              <h2 className="card-title">Invoice Summary</h2>
              <p className="card-subtitle">Backend calculates final GST &amp; stock atomically</p>
            </div>
          </div>

          <div className="card-body">
            <div className="field" style={{ marginBottom: '16px' }}>
              <label htmlFor="billing-counter" className="field-label">
                Billing Counter
              </label>
              <select
                id="billing-counter"
                className="select"
                value={counterName}
                onChange={(e) => setCounterName(e.target.value)}
              >
                {COUNTER_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="summary-rows">
              <div className="summary-row">
                <span>Line Items</span>
                <span className="mono-num">{preview.lines.length}</span>
              </div>
              <div className="summary-row">
                <span>Subtotal</span>
                <span className="mono-num">{formatCurrency(preview.subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>GST ({preview.gstRate}%)</span>
                <span className="mono-num">{formatCurrency(preview.gstAmount)}</span>
              </div>
            </div>

            <div className="summary-grand-row">
              <span className="summary-grand-label">Grand Total</span>
              <span className="summary-grand-value mono-num">
                {formatCurrency(preview.grandTotal)}
              </span>
            </div>

            <div className="summary-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting || cart.length === 0}
                onClick={handleSaveBill}
              >
                <Receipt size={16} />
                <span>{submitting ? 'Saving Bill...' : 'Save & Generate Bill'}</span>
              </button>

              {cart.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={submitting}
                  onClick={handleClearCart}
                >
                  Clear Bill
                </button>
              )}
            </div>

            <p className="summary-note">
              Prices are locked into the bill as historical snapshots. If any item lacks sufficient stock, the entire transaction rolls back cleanly without consuming a bill number.
            </p>
          </div>
        </aside>
      </div>

      <PrintableInvoiceModal
        bill={invoiceModalBill}
        isOpen={Boolean(invoiceModalBill)}
        onClose={() => setInvoiceModalBill(null)}
      />
    </div>
  );
}

export default BillingPage;
