import { APP_CONFIG } from '../config/appConfig.js';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount) {
  const numeric = Number(amount);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `${APP_CONFIG.DEFAULT_CURRENCY_SYMBOL}${currencyFormatter.format(safe)}`;
}

export function formatQuantity(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : String(Math.round(num * 1000) / 1000);
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Paise-safe frontend preview calculation (backend always performs authoritative math).
 */
export function calculateCartPreview(cartItems, gstRate = APP_CONFIG.DEFAULT_GST_RATE) {
  let subtotalPaise = 0;

  const lines = cartItems.map((item) => {
    const qty = Number(item.quantity) || 0;
    const unitPaise = Math.round(Number(item.price) * 100);
    const linePaise = Math.round(unitPaise * qty);
    subtotalPaise += linePaise;
    return {
      ...item,
      lineTotal: linePaise / 100,
    };
  });

  const gstPaise = Math.round((subtotalPaise * gstRate) / 100);
  const grandTotalPaise = subtotalPaise + gstPaise;

  return {
    lines,
    subtotal: subtotalPaise / 100,
    gstRate,
    gstAmount: gstPaise / 100,
    grandTotal: grandTotalPaise / 100,
  };
}

export function getBillStatusMeta(status) {
  switch (status) {
    case 'RETURNED':
      return { label: 'Returned', className: 'status-danger' };
    case 'PARTIALLY_RETURNED':
      return { label: 'Partially Returned', className: 'status-warning' };
    default:
      return { label: 'Completed', className: 'status-nominal' };
  }
}

export function getStockStatusMeta(stock, threshold = APP_CONFIG.LOW_STOCK_THRESHOLD) {
  if (stock <= 0) {
    return { label: 'Out of Stock', className: 'status-danger' };
  }
  if (stock < threshold) {
    return { label: 'Low Stock', className: 'status-warning' };
  }
  return { label: 'In Stock', className: 'status-nominal' };
}
