import { useEffect, useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import {
  formatCurrency,
  formatQuantity,
} from '../../utils/formatters.js';
import './ReturnBillModal.css';

function ReturnBillModal({ bill, isOpen, onClose, onSubmit }) {
  const [quantities, setQuantities] = useState({});
  const [reason, setReason] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && bill) {
      const initial = {};
      for (const item of bill.items || []) {
        initial[item.productId] = '';
      }
      setQuantities(initial);
      setReason('');
      setConfirmStep(false);
      setError('');
      setSubmitting(false);
    }
  }, [isOpen, bill]);

  const itemRows = useMemo(() => {
    if (!bill) return [];
    return (bill.items || []).map((item) => {
      const returned = Number(item.returnedQuantity || 0);
      const remaining = Math.max(
        0,
        Math.round((Number(item.quantity) - returned) * 1000) / 1000
      );
      return {
        ...item,
        returned,
        remaining,
      };
    });
  }, [bill]);

  const selectedReturnItems = useMemo(() => {
    const selected = [];
    for (const row of itemRows) {
      const raw = quantities[row.productId];
      if (raw === '' || raw === undefined) continue;
      const qty = Number(raw);
      if (Number.isFinite(qty) && qty > 0) {
        selected.push({
          productId: row.productId,
          productName: row.productName,
          unit: row.unit,
          quantity: qty,
          soldPrice: row.soldPrice,
          remaining: row.remaining,
        });
      }
    }
    return selected;
  }, [itemRows, quantities]);

  const estimatedRefund = useMemo(() => {
    if (!bill) return 0;
    const gstRate = Number(bill.gstRate ?? 18);
    const subPaise = selectedReturnItems.reduce(
      (sum, item) => sum + Math.round(Math.round(item.soldPrice * 100) * item.quantity),
      0
    );
    const gstPaise = Math.round((subPaise * gstRate) / 100);
    return (subPaise + gstPaise) / 100;
  }, [bill, selectedReturnItems]);

  function handleSelectAllRemaining() {
    const next = {};
    for (const row of itemRows) {
      next[row.productId] = row.remaining > 0 ? String(row.remaining) : '';
    }
    setQuantities(next);
    setConfirmStep(false);
    setError('');
  }

  function validateSelection() {
    if (selectedReturnItems.length === 0) {
      setError('Enter a return quantity for at least one item.');
      return false;
    }

    for (const item of selectedReturnItems) {
      if (item.quantity > item.remaining) {
        setError(
          `Cannot return ${formatQuantity(item.quantity)} ${item.unit} of "${item.productName}". Remaining returnable: ${formatQuantity(item.remaining)}.`
        );
        return false;
      }
    }
    return true;
  }

  function handleRequestConfirm() {
    setError('');
    if (!validateSelection()) return;
    setConfirmStep(true);
  }

  async function handleConfirmReturn() {
    setError('');
    if (!validateSelection()) return;

    setSubmitting(true);
    try {
      await onSubmit(bill._id, {
        items: selectedReturnItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to process bill return.');
      setConfirmStep(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (!bill) return null;

  return (
    <Modal
      isOpen={isOpen}
      wide
      title={`Process Return · ${bill.billNumber}`}
      subtitle="Supports full or partial returns. Restores only returned quantities to inventory."
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={confirmStep ? () => setConfirmStep(false) : onClose}
            disabled={submitting}
          >
            {confirmStep ? 'Back' : 'Cancel'}
          </button>

          {!confirmStep ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRequestConfirm}
              disabled={selectedReturnItems.length === 0}
            >
              Review Return
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmReturn}
              disabled={submitting}
            >
              {submitting ? 'Processing Return...' : 'Confirm Return & Restore Stock'}
            </button>
          )}
        </>
      }
    >
      <div className="form-stack">
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSelectAllRemaining}
            disabled={submitting}
          >
            Return All Remaining
          </button>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th className="text-right">Purchased</th>
                <th className="text-right">Already Returned</th>
                <th className="text-right">Returnable</th>
                <th className="text-right">Return Qty</th>
              </tr>
            </thead>
            <tbody>
              {itemRows.map((row) => (
                <tr key={row.productId}>
                  <td>
                    <div className="product-name-cell">{row.productName}</div>
                    <div className="cart-item-sub mono-num">
                      {formatCurrency(row.soldPrice)} / {row.unit}
                    </div>
                  </td>
                  <td className="text-right mono-num">
                    {formatQuantity(row.quantity)}
                  </td>
                  <td className="text-right mono-num">
                    {formatQuantity(row.returned)}
                  </td>
                  <td className="text-right mono-num">
                    <strong>{formatQuantity(row.remaining)}</strong>
                  </td>
                  <td className="text-right">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={row.remaining}
                      disabled={row.remaining <= 0 || submitting}
                      aria-label={`Return quantity for ${row.productName}`}
                      className="input mono-num return-qty-input"
                      placeholder="0"
                      value={quantities[row.productId] ?? ''}
                      onChange={(e) => {
                        setConfirmStep(false);
                        setError('');
                        setQuantities((prev) => ({
                          ...prev,
                          [row.productId]: e.target.value,
                        }));
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="field">
          <label htmlFor="return-reason" className="field-label">
            Return Note (optional)
          </label>
          <input
            id="return-reason"
            type="text"
            className="input"
            placeholder="e.g. Wrong pipe diameter or unused surplus"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="return-summary-bar">
          <span>Estimated Refund Value (incl. {bill.gstRate}% GST)</span>
          <strong className="mono-num">{formatCurrency(estimatedRefund)}</strong>
        </div>

        {confirmStep && (
          <div className="return-confirm-box" role="status">
            <strong>Confirm irreversible stock restoration:</strong> Returning{' '}
            {selectedReturnItems
              .map((i) => `${formatQuantity(i.quantity)} ${i.unit} of ${i.productName}`)
              .join(', ')}{' '}
            will immediately restore those quantities to shop stock and update {bill.billNumber}.
          </div>
        )}
      </div>
    </Modal>
  );
}

export default ReturnBillModal;
