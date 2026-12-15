import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { formatQuantity } from '../../utils/formatters.js';

function RestockModal({ product, isOpen, onClose, onSubmit }) {
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setQuantity('');
      setError('');
      setSubmitting(false);
    }
  }, [isOpen, product]);

  const parsedQty = Number(quantity);
  const validPreview =
    quantity !== '' && Number.isFinite(parsedQty) && parsedQty > 0;
  const projectedStock = validPreview && product
    ? Math.round((Number(product.stock) + parsedQty) * 1000) / 1000
    : null;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!validPreview) {
      setError('Restock quantity must be a positive number greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(product._id, parsedQty);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update stock.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Restock Product"
      subtitle={product ? `${product.name} (${product.unit})` : ''}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="restock-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Updating...' : 'Add Stock'}
          </button>
        </>
      }
    >
      <form id="restock-form" className="form-stack" onSubmit={handleSubmit}>
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}

        {product && (
          <div className="notice">
            <span>Current available stock</span>
            <strong className="mono-num">
              {formatQuantity(product.stock)} {product.unit}
            </strong>
          </div>
        )}

        <div className="field">
          <label htmlFor="restock-qty" className="field-label">
            Quantity to Add ({product?.unit || 'units'})
          </label>
          <input
            id="restock-qty"
            type="number"
            step="any"
            min="0.001"
            className="input mono-num"
            placeholder="e.g. 25"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
            autoFocus
          />
          <span className="field-hint">
            Only positive quantities are accepted. Inventory updates atomically.
          </span>
        </div>

        {projectedStock !== null && (
          <div className="notice notice-success">
            <span>New stock after restock</span>
            <strong className="mono-num">
              {formatQuantity(projectedStock)} {product.unit}
            </strong>
          </div>
        )}
      </form>
    </Modal>
  );
}

export default RestockModal;
