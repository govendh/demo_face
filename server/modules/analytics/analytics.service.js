import Bill from '../bills/bill.model.js';
import { BILL_RECORD_TYPES } from '../../config/constants.js';
import { isDatabaseConnected } from '../../config/db.js';
import { localStore } from '../../storage/localFallbackStore.js';
import {
  calculateBillNetSummary,
  fromPaise,
  toPaise,
} from '../../utils/money.js';

export function getStartOfToday(referenceDate = new Date()) {
  const start = new Date(referenceDate);
  start.setHours(0, 0, 0, 0);
  return start;
}

export function getStartOfCurrentMonth(referenceDate = new Date()) {
  return new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1, 0, 0, 0, 0);
}

/**
 * Pure aggregation helper for daily sales (accounting for returned amounts + GST).
 */
export function aggregateDailySales(bills) {
  let grossSalesPaise = 0;
  let returnedAmountPaise = 0;
  let netSalesPaise = 0;
  let totalItemsSold = 0;

  for (const bill of bills) {
    const netSummary = calculateBillNetSummary(bill);
    grossSalesPaise += toPaise(bill.grandTotal || 0);
    returnedAmountPaise += toPaise(netSummary.returnedTotal);
    netSalesPaise += toPaise(netSummary.netGrandTotal);

    for (const item of bill.items || []) {
      const netQty = Math.max(0, Number(item.quantity || 0) - Number(item.returnedQuantity || 0));
      totalItemsSold = Math.round((totalItemsSold + netQty) * 1000) / 1000;
    }
  }

  return {
    billCount: bills.length,
    totalItemsSold,
    grossSales: fromPaise(grossSalesPaise),
    returnedAmount: fromPaise(returnedAmountPaise),
    netSales: fromPaise(netSalesPaise),
  };
}

/**
 * Pure aggregation helper for monthly best sellers (net of returned quantities).
 */
export function aggregateMonthlyBestSellers(bills, limit = 5) {
  const productTotals = new Map();

  for (const bill of bills) {
    for (const item of bill.items || []) {
      const netQty = Math.max(0, Number(item.quantity || 0) - Number(item.returnedQuantity || 0));
      if (netQty <= 0) continue;

      const key = String(item.productId);
      const netRevenuePaise = Math.round(toPaise(item.soldPrice) * netQty);
      const existing = productTotals.get(key) || {
        productId: key,
        productName: item.productName,
        unit: item.unit,
        netQuantitySold: 0,
        netRevenuePaise: 0,
      };

      existing.netQuantitySold =
        Math.round((existing.netQuantitySold + netQty) * 1000) / 1000;
      existing.netRevenuePaise += netRevenuePaise;
      productTotals.set(key, existing);
    }
  }

  return Array.from(productTotals.values())
    .sort((a, b) => {
      if (b.netQuantitySold !== a.netQuantitySold) {
        return b.netQuantitySold - a.netQuantitySold;
      }
      return b.netRevenuePaise - a.netRevenuePaise;
    })
    .slice(0, limit)
    .map((entry) => ({
      productId: entry.productId,
      productName: entry.productName,
      unit: entry.unit,
      netQuantitySold: entry.netQuantitySold,
      netRevenue: fromPaise(entry.netRevenuePaise),
    }));
}

/**
 * Today's total sales using MongoDB aggregation pipeline (with local store fallback).
 */
export async function getTodaySales(referenceDate = new Date()) {
  const startOfDay = getStartOfToday(referenceDate);
  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  if (isDatabaseConnected()) {
    const [result] = await Bill.aggregate([
      {
        $match: {
          recordType: BILL_RECORD_TYPES.BILL,
          createdAt: { $gte: startOfDay, $lt: endOfDay },
        },
      },
      {
        $addFields: {
          returnedSubtotal: {
            $sum: {
              $map: {
                input: '$items',
                as: 'item',
                in: {
                  $multiply: [
                    '$$item.soldPrice',
                    { $ifNull: ['$$item.returnedQuantity', 0] },
                  ],
                },
              },
            },
          },
          netUnits: {
            $sum: {
              $map: {
                input: '$items',
                as: 'item',
                in: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        '$$item.quantity',
                        { $ifNull: ['$$item.returnedQuantity', 0] },
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          returnedTotal: {
            $multiply: [
              '$returnedSubtotal',
              { $add: [1, { $divide: ['$gstRate', 100] }] },
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          billCount: { $sum: 1 },
          totalItemsSold: { $sum: '$netUnits' },
          grossSales: { $sum: '$grandTotal' },
          returnedAmount: { $sum: '$returnedTotal' },
        },
      },
    ]);

    if (!result) {
      return {
        date: startOfDay.toISOString().slice(0, 10),
        billCount: 0,
        totalItemsSold: 0,
        grossSales: 0,
        returnedAmount: 0,
        netSales: 0,
      };
    }

    const grossPaise = toPaise(result.grossSales || 0);
    const returnedPaise = toPaise(result.returnedAmount || 0);
    return {
      date: startOfDay.toISOString().slice(0, 10),
      billCount: result.billCount,
      totalItemsSold: Math.round((result.totalItemsSold || 0) * 1000) / 1000,
      grossSales: fromPaise(grossPaise),
      returnedAmount: fromPaise(returnedPaise),
      netSales: fromPaise(Math.max(0, grossPaise - returnedPaise)),
    };
  }

  const state = localStore.readState();
  const todaysBills = state.bills.filter((doc) => {
    if (doc.recordType !== BILL_RECORD_TYPES.BILL) return false;
    const created = new Date(doc.createdAt);
    return created >= startOfDay && created < endOfDay;
  });

  return {
    date: startOfDay.toISOString().slice(0, 10),
    ...aggregateDailySales(todaysBills),
  };
}

/**
 * Best sellers this month using MongoDB aggregation pipeline (net of returns).
 */
export async function getMonthlyBestSellers({ limit = 5, referenceDate = new Date() } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 5, 1), 20);
  const startOfMonth = getStartOfCurrentMonth(referenceDate);
  const startOfNextMonth = new Date(
    startOfMonth.getFullYear(),
    startOfMonth.getMonth() + 1,
    1
  );

  if (isDatabaseConnected()) {
    const rows = await Bill.aggregate([
      {
        $match: {
          recordType: BILL_RECORD_TYPES.BILL,
          createdAt: { $gte: startOfMonth, $lt: startOfNextMonth },
        },
      },
      { $unwind: '$items' },
      {
        $addFields: {
          netQuantity: {
            $max: [
              0,
              {
                $subtract: [
                  '$items.quantity',
                  { $ifNull: ['$items.returnedQuantity', 0] },
                ],
              },
            ],
          },
        },
      },
      { $match: { netQuantity: { $gt: 0 } } },
      {
        $group: {
          _id: '$items.productId',
          productName: { $last: '$items.productName' },
          unit: { $last: '$items.unit' },
          netQuantitySold: { $sum: '$netQuantity' },
          netRevenue: {
            $sum: { $multiply: ['$netQuantity', '$items.soldPrice'] },
          },
        },
      },
      { $sort: { netQuantitySold: -1, netRevenue: -1 } },
      { $limit: safeLimit },
    ]);

    return rows.map((row) => ({
      productId: String(row._id),
      productName: row.productName,
      unit: row.unit,
      netQuantitySold: Math.round(row.netQuantitySold * 1000) / 1000,
      netRevenue: fromPaise(toPaise(row.netRevenue)),
    }));
  }

  const state = localStore.readState();
  const monthBills = state.bills.filter((doc) => {
    if (doc.recordType !== BILL_RECORD_TYPES.BILL) return false;
    const created = new Date(doc.createdAt);
    return created >= startOfMonth && created < startOfNextMonth;
  });

  return aggregateMonthlyBestSellers(monthBills, safeLimit);
}
