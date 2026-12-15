import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';

function EditProductModal({ product, isOpen, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && product) {
      setName(product.name);
      setUnit(product.unit);
      setPrice(String(product.price));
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

    setSubmitting(true);
    try {
      await onSubmit(product._id, {
        name: trimmedName,
        unit: trimmedUnit,
        price: parsedPrice,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to update product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Edit Product Details"
      subtitle="Price changes apply only to future bills; past invoice snapshots remain unchanged."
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
            form="edit-product-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : 'Save Changes'}
          </button>
        </>
      }
    >
      <form id="edit-product-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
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
              required
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default EditProductModal;
