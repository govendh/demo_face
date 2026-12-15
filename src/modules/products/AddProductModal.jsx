import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';

const COMMON_UNITS = ['pcs', 'box', 'kg', 'bag', 'meter', 'roll', 'coil', 'bucket', 'set', 'litre'];

function AddProductModal({ isOpen, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setUnit('pcs');
      setPrice('');
      setStock('');
      setError('');
      setSubmitting(false);
    }
  }, [isOpen]);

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
      setError('Product unit is required.');
      return;
    }
    if (price === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Price must be a non-negative number.');
      return;
    }
    if (stock === '' || !Number.isFinite(parsedStock) || parsedStock < 0) {
      setError('Opening stock must be a non-negative number.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        unit: trimmedUnit,
        price: parsedPrice,
        stock: parsedStock,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to add product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Add New Product"
      subtitle="Register a hardware item in central shop inventory."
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
            form="add-product-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : 'Save Product'}
          </button>
        </>
      }
    >
      <form id="add-product-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}

        <div className="field">
          <label htmlFor="product-name" className="field-label">
            Product Name
          </label>
          <input
            id="product-name"
            type="text"
            className="input"
            placeholder="e.g. Galvanized Iron Elbow 1 inch"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="product-unit" className="field-label">
              Unit
            </label>
            <input
              id="product-unit"
              type="text"
              list="hardware-unit-options"
              className="input"
              placeholder="e.g. pcs, kg, bag"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              required
            />
            <datalist id="hardware-unit-options">
              {COMMON_UNITS.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label htmlFor="product-price" className="field-label">
              Unit Price (₹)
            </label>
            <input
              id="product-price"
              type="number"
              step="0.01"
              className="input mono-num"
              placeholder="0.00"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="product-stock" className="field-label">
            Opening Stock Quantity
          </label>
          <input
            id="product-stock"
            type="number"
            step="any"
            className="input mono-num"
            placeholder="0"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            required
          />
          <span className="field-hint">
            Items with stock below 10 automatically appear in the Low Stock report.
          </span>
        </div>
      </form>
    </Modal>
  );
}

export default AddProductModal;
