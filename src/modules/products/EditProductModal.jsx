import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import Modal from '../../components/Modal.jsx';

function EditProductModal({ product, isOpen, onClose, onSubmit, onDelete }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && product) {
      setName(product.name);
      setUnit(product.unit);
      setPrice(String(product.price));
      setStock(String(product.stock));
      setConfirmDelete(false);
      setError('');
      setSubmitting(false);
    }
  }, [isOpen, product]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);

    if (!trimmedName) {
      setError('Product name is required.');
      return;
    }
    if (!trimmedUnit) {
      setError('Unit is required.');
      return;
    }
    if (price === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Price must be a non-negative number.');
      return;
    }
    if (stock === '' || !Number.isFinite(parsedStock) || parsedStock < 0) {
      setError('Stock must be a non-negative number.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(product._id, {
        name: trimmedName,
        unit: trimmedUnit,
        price: parsedPrice,
        stock: parsedStock,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to update product.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!product || !onDelete) return;
    setError('');
    setSubmitting(true);
    try {
      await onDelete(product._id, product.name);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to delete product.');
      setConfirmDelete(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Edit Product & Stock"
      subtitle="Update details, reduce/clear stock, or delete item. Historical bills remain unchanged."
      onClose={onClose}
      footer={
        <>
          {onDelete && !confirmDelete && (
            <button
              type="button"
              className="btn btn-ghost-danger"
              style={{ marginRight: 'auto' }}
              onClick={() => setConfirmDelete(true)}
              disabled={submitting}
            >
              <Trash2 size={15} />
              <span>Delete Product</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={confirmDelete ? () => setConfirmDelete(false) : onClose}
            disabled={submitting}
          >
            Cancel
          </button>

          {confirmDelete ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmDelete}
              disabled={submitting}
            >
              {submitting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          ) : (
            <button
              type="submit"
              form="edit-product-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          )}
        </>
      }
    >
      <form id="edit-product-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}

        {confirmDelete && product && (
          <div className="notice notice-danger" role="status">
            <span>
              <strong>Delete &ldquo;{product.name}&rdquo;?</strong> This removes the product from active inventory. Saved historical bills are preserved.
            </span>
          </div>
        )}

        <div className="field">
          <label htmlFor="edit-product-name" className="field-label">
            Product Name
          </label>
          <input
            id="edit-product-name"
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            required
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="edit-product-unit" className="field-label">
              Unit
            </label>
            <input
              id="edit-product-unit"
              type="text"
              className="input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="edit-product-price" className="field-label">
              Unit Price (₹)
            </label>
            <input
              id="edit-product-price"
              type="number"
              step="0.01"
              className="input mono-num"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </div>

        <div className="field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="edit-product-stock" className="field-label">
              Stock Quantity ({unit || 'units'})
            </label>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setStock('0')}
              disabled={submitting || stock === '0'}
            >
              Clear Stock (0)
            </button>
          </div>
          <input
            id="edit-product-stock"
            type="number"
            step="any"
            min="0"
            className="input mono-num"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            disabled={submitting}
            required
          />
          <span className="field-hint">
            Reduce or clear damaged/removed stock directly, or set to 0. Negative values are blocked.
          </span>
        </div>
      </form>
    </Modal>
  );
}

export default EditProductModal;
