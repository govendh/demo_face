import { BILLING_CONFIG } from '../config/constants.js';

/**
 * Convert rupee number to integer paise to prevent IEEE-754 floating-point drift.
 */
export function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

/**
 * Convert integer paise back to rupee number rounded to 2 decimal places.
 */
export function fromPaise(paise) {
  return Math.round(paise) / 100;
}

/**
 * Calculate line total in rupees using exact integer paise math.
 */
export function calculateLineTotal(unitPriceRupees, quantity) {
  const unitPaise = toPaise(unitPriceRupees);
  const linePaise = Math.round(unitPaise * Number(quantity));
  return fromPaise(linePaise);
}

/**
 * Calculate subtotal, GST amount, and grand total in integer paise.
 */
export function calculateBillTotals(items, gstRate = BILLING_CONFIG.GST_RATE) {
  const subtotalPaise = items.reduce((sum, item) => {
    return sum + toPaise(item.lineTotal);
  }, 0);

  const gstPaise = Math.round((subtotalPaise * Number(gstRate)) / 100);
  const grandTotalPaise = subtotalPaise + gstPaise;

  return {
    subtotal: fromPaise(subtotalPaise),
    gstRate: Number(gstRate),
    gstAmount: fromPaise(gstPaise),
    grandTotal: fromPaise(grandTotalPaise),
  };
}

/**
 * Calculate returned value (including GST) and net bill totals after returns.
 */
export function calculateBillNetSummary(bill) {
  const gstRate = Number(bill.gstRate ?? BILLING_CONFIG.GST_RATE);
  const returnedSubtotalPaise = (bill.items || []).reduce((sum, item) => {
    const returnedQty = Number(item.returnedQuantity || 0);
    if (returnedQty <= 0) return sum;
    return sum + Math.round(toPaise(item.soldPrice) * returnedQty);
  }, 0);

  const returnedGstPaise = Math.round((returnedSubtotalPaise * gstRate) / 100);
  const returnedTotalPaise = returnedSubtotalPaise + returnedGstPaise;

  const grossSubtotalPaise = toPaise(bill.subtotal || 0);
  const grossTotalPaise = toPaise(bill.grandTotal || 0);

  const netSubtotalPaise = Math.max(0, grossSubtotalPaise - returnedSubtotalPaise);
  const netGstPaise = Math.max(0, toPaise(bill.gstAmount || 0) - returnedGstPaise);
  const netGrandTotalPaise = Math.max(0, grossTotalPaise - returnedTotalPaise);

  return {
    returnedSubtotal: fromPaise(returnedSubtotalPaise),
    returnedGst: fromPaise(returnedGstPaise),
    returnedTotal: fromPaise(returnedTotalPaise),
    netSubtotal: fromPaise(netSubtotalPaise),
    netGst: fromPaise(netGstPaise),
    netGrandTotal: fromPaise(netGrandTotalPaise),
  };
}

/**
 * Format sequential bill number, e.g., INV-0001.
 */
export function formatBillNumber(sequenceNumber) {
  const padded = String(sequenceNumber).padStart(
    BILLING_CONFIG.BILL_NUMBER_PADDING,
    '0'
  );
  return `${BILLING_CONFIG.BILL_NUMBER_PREFIX}${padded}`;
}
