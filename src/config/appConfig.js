export const APP_CONFIG = Object.freeze({
  APP_NAME: 'Hardware Shop Billing',
  DEFAULT_GST_RATE: 18,
  DEFAULT_CURRENCY_SYMBOL: '₹',
  LOW_STOCK_THRESHOLD: 10,
});

export const NAV_ITEMS = Object.freeze([
  {
    path: '/products',
    label: 'Products & Inventory',
    shortLabel: 'Inventory',
    phase: 'Phase 2 & 6',
  },
  {
    path: '/billing',
    label: 'Create Bill',
    shortLabel: 'Create Bill',
    phase: 'Phase 3 & 4',
  },
  {
    path: '/bills',
    label: 'Bill History',
    shortLabel: 'Bill History',
    phase: 'Phase 5 & 6',
  },
]);
