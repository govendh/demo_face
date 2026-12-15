const parsedGstRate = Number(process.env.GST_RATE);

export const BILLING_CONFIG = Object.freeze({
  GST_RATE: Number.isFinite(parsedGstRate) && parsedGstRate >= 0 && parsedGstRate <= 100
    ? parsedGstRate
    : 18,
  CURRENCY_CODE: process.env.CURRENCY_CODE || 'INR',
  CURRENCY_SYMBOL: process.env.CURRENCY_SYMBOL || '₹',
  LOW_STOCK_THRESHOLD: 10,
  BILL_NUMBER_PREFIX: 'INV-',
  BILL_NUMBER_PADDING: 4,
  BILL_COUNTER_KEY: 'billNumber',
});

export const BILL_RECORD_TYPES = Object.freeze({
  BILL: 'bill',
  COUNTER: 'counter',
});

export const BILL_STATUS = Object.freeze({
  COMPLETED: 'COMPLETED',
  PARTIALLY_RETURNED: 'PARTIALLY_RETURNED',
  RETURNED: 'RETURNED',
});
