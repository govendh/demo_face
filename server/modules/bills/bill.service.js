import mongoose from 'mongoose';
import Bill from './bill.model.js';
import Product from '../products/product.model.js';
import {
  BILLING_CONFIG,
  BILL_RECORD_TYPES,
  BILL_STATUS,
} from '../../config/constants.js';
import { isDatabaseConnected } from '../../config/db.js';
import { localStore } from '../../storage/localFallbackStore.js';
import AppError from '../../utils/AppError.js';
import {
  calculateBillNetSummary,
  calculateBillTotals,
  calculateLineTotal,
  formatBillNumber,
  fromPaise,
  toPaise,
} from '../../utils/money.js';
import {
  assertValidObjectId,
  mergeAndValidateLineItems,
} from '../../utils/validators.js';

const MAX_TX_RETRIES = 3;

function isTransientMongoError(error) {
  if (!error) return false;
  if (typeof error.hasErrorLabel === 'function') {
    return (
      error.hasErrorLabel('TransientTransactionError') ||
      error.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  return error.code === 112; // WriteConflict
}

function enrichBill(bill) {
  return {
    ...bill,
    netSummary: calculateBillNetSummary(bill),
  };
}

/**
 * Create a customer bill transactionally:
 * 1. Merge duplicate product IDs & validate quantities (> 0)
 * 2. Fetch live product snapshots from DB (never trust client prices)
 * 3. Atomically decrement stock with conditional filter (stock >= qty)
 * 4. Increment sequential counter inside bills collection in the SAME transaction
 * 5. Compute paise-safe subtotal, 18% GST, and grand total on backend
 * 6. Save bill snapshot & commit (aborting everything on any failure)
 */
export async function createBill(payload = {}) {
  const mergedItems = mergeAndValidateLineItems(payload.items, 'Quantity');
  const createdBy =
    typeof payload.createdBy === 'string' && payload.createdBy.trim()
      ? payload.createdBy.trim().slice(0, 60)
      : 'Counter 1';

  if (isDatabaseConnected()) {
    return createBillInMongo(mergedItems, createdBy);
  }

  return createBillInLocalStore(mergedItems, createdBy);
}

async function createBillInMongo(mergedItems, createdBy) {
  let attempt = 0;

  while (attempt < MAX_TX_RETRIES) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let createdBill = null;

      await session.withTransaction(async () => {
        const productIds = mergedItems.map((item) => item.productId);
        const products = await Product.find({ _id: { $in: productIds } })
          .session(session)
          .lean();

        const productMap = new Map(products.map((p) => [String(p._id), p]));

        // Validate existence and stock availability before atomic deduction
        for (const item of mergedItems) {
          const product = productMap.get(item.productId);
          if (!product) {
            throw new AppError(
              `Product not found (ID: ${item.productId}).`,
              404,
              'PRODUCT_NOT_FOUND'
            );
          }
          if (product.stock < item.quantity) {
            throw new AppError(
              `Insufficient stock for "${product.name}". Available: ${product.stock} ${product.unit}, requested: ${item.quantity} ${product.unit}.`,
              409,
              'INSUFFICIENT_STOCK',
              {
                productId: item.productId,
                productName: product.name,
                availableStock: product.stock,
                requestedQuantity: item.quantity,
              }
            );
          }
        }

        // Atomically decrement stock using conditional filter to guard concurrent counters
        const snapshotItems = [];
        for (const item of mergedItems) {
          const product = productMap.get(item.productId);
          const updated = await Product.findOneAndUpdate(
            { _id: item.productId, stock: { $gte: item.quantity } },
            { $inc: { stock: -item.quantity } },
            { new: true, session }
          );

          if (!updated) {
            throw new AppError(
              `Insufficient stock for "${product.name}" due to a concurrent counter sale. Please refresh and try again.`,
              409,
              'INSUFFICIENT_STOCK',
              { productId: item.productId, productName: product.name }
            );
          }

          snapshotItems.push({
            productId: updated._id,
            productName: product.name,
            unit: product.unit,
            quantity: item.quantity,
            soldPrice: product.price,
            lineTotal: calculateLineTotal(product.price, item.quantity),
            returnedQuantity: 0,
          });
        }

        // Increment sequential bill counter inside the bills collection within the SAME transaction
        const counterDoc = await Bill.findOneAndUpdate(
          {
            recordType: BILL_RECORD_TYPES.COUNTER,
            counterKey: BILLING_CONFIG.BILL_COUNTER_KEY,
          },
          {
            $inc: { seq: 1 },
            $setOnInsert: {
              recordType: BILL_RECORD_TYPES.COUNTER,
              counterKey: BILLING_CONFIG.BILL_COUNTER_KEY,
            },
          },
          {
            upsert: true,
            new: true,
            session,
          }
        );

        const billNumber = formatBillNumber(counterDoc.seq);
        const totals = calculateBillTotals(snapshotItems, BILLING_CONFIG.GST_RATE);

        const [savedBill] = await Bill.create(
          [
            {
              recordType: BILL_RECORD_TYPES.BILL,
              billNumber,
              items: snapshotItems,
              ...totals,
              status: BILL_STATUS.COMPLETED,
              createdBy,
              returns: [],
            },
          ],
          { session }
        );

        createdBill = savedBill.toObject();
      });

      return enrichBill(createdBill);
    } catch (error) {
      if (isTransientMongoError(error) && attempt < MAX_TX_RETRIES) {
        continue;
      }
      if (String(error?.message || '').includes('Transaction numbers are only allowed')) {
        throw new AppError(
          'MongoDB transactions require a replica set (e.g., MongoDB Atlas).',
          503,
          'TRANSACTIONS_UNSUPPORTED'
        );
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new AppError(
    'Unable to complete billing transaction after concurrent write retries. Please try again.',
    409,
    'WRITE_CONFLICT'
  );
}

async function createBillInLocalStore(mergedItems, createdBy) {
  const saved = await localStore.runTransaction((draft) => {
    const productMap = new Map(draft.products.map((p) => [p._id, p]));

    for (const item of mergedItems) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new AppError(
          `Product not found (ID: ${item.productId}).`,
          404,
          'PRODUCT_NOT_FOUND'
        );
      }
      if (product.stock < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${product.stock} ${product.unit}, requested: ${item.quantity} ${product.unit}.`,
          409,
          'INSUFFICIENT_STOCK',
          {
            productId: item.productId,
            productName: product.name,
            availableStock: product.stock,
            requestedQuantity: item.quantity,
          }
        );
      }
    }

    const now = new Date().toISOString();
    const snapshotItems = [];

    for (const item of mergedItems) {
      const product = productMap.get(item.productId);
      product.stock = Math.round((product.stock - item.quantity) * 1000) / 1000;
      product.updatedAt = now;

      snapshotItems.push({
        productId: product._id,
        productName: product.name,
        unit: product.unit,
        quantity: item.quantity,
        soldPrice: product.price,
        lineTotal: calculateLineTotal(product.price, item.quantity),
        returnedQuantity: 0,
      });
    }

    let counter = draft.bills.find(
      (doc) =>
        doc.recordType === BILL_RECORD_TYPES.COUNTER &&
        doc.counterKey === BILLING_CONFIG.BILL_COUNTER_KEY
    );
    if (!counter) {
      counter = {
        _id: new mongoose.Types.ObjectId().toString(),
        recordType: BILL_RECORD_TYPES.COUNTER,
        counterKey: BILLING_CONFIG.BILL_COUNTER_KEY,
        seq: 0,
        createdAt: now,
        updatedAt: now,
      };
      draft.bills.push(counter);
    }

    counter.seq += 1;
    counter.updatedAt = now;

    const billNumber = formatBillNumber(counter.seq);
    const totals = calculateBillTotals(snapshotItems, BILLING_CONFIG.GST_RATE);

    const billDoc = {
      _id: new mongoose.Types.ObjectId().toString(),
      recordType: BILL_RECORD_TYPES.BILL,
      billNumber,
      items: snapshotItems,
      ...totals,
      status: BILL_STATUS.COMPLETED,
      createdBy,
      returns: [],
      createdAt: now,
      updatedAt: now,
    };

    draft.bills.push(billDoc);
    return billDoc;
  });

  return enrichBill(saved);
}

export async function listBills({ page = 1, limit = 20, status = '' } = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const skip = (safePage - 1) * safeLimit;
  const safeStatus = Object.values(BILL_STATUS).includes(status) ? status : '';

  if (isDatabaseConnected()) {
    const filter = { recordType: BILL_RECORD_TYPES.BILL };
    if (safeStatus) {
      filter.status = safeStatus;
    }

    const [bills, total] = await Promise.all([
      Bill.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Bill.countDocuments(filter),
    ]);

    return {
      bills: bills.map(enrichBill),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  const state = localStore.readState();
  const filtered = state.bills
    .filter((doc) => {
      if (doc.recordType !== BILL_RECORD_TYPES.BILL) return false;
      if (safeStatus && doc.status !== safeStatus) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const total = filtered.length;
  const slice = filtered.slice(skip, skip + safeLimit);

  return {
    bills: slice.map(enrichBill),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getBillById(billId) {
  assertValidObjectId(billId, 'billId');

  if (isDatabaseConnected()) {
    const bill = await Bill.findOne({
      _id: billId,
      recordType: BILL_RECORD_TYPES.BILL,
    }).lean();

    if (!bill) {
      throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
    }
    return enrichBill(bill);
  }

  const state = localStore.readState();
  const bill = state.bills.find(
    (doc) => doc._id === billId && doc.recordType === BILL_RECORD_TYPES.BILL
  );
  if (!bill) {
    throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
  }
  return enrichBill(bill);
}

/**
 * Process a partial or full return transactionally:
 * - Validates bill existence & remaining returnable quantity per item
 * - Restores exact returned quantities to Product.stock
 * - Updates bill item returnedQuantity & bill status
 * - Prevents duplicate or over-quantity returns while preserving original bill history
 */
export async function processBillReturn(billId, payload = {}) {
  assertValidObjectId(billId, 'billId');
  const returnItems = mergeAndValidateLineItems(payload.items, 'Return quantity');
  const processedBy =
    typeof payload.processedBy === 'string' && payload.processedBy.trim()
      ? payload.processedBy.trim().slice(0, 60)
      : 'Counter 1';
  const reason =
    typeof payload.reason === 'string' && payload.reason.trim()
      ? payload.reason.trim().slice(0, 200)
      : null;

  if (isDatabaseConnected()) {
    return processReturnInMongo(billId, returnItems, processedBy, reason);
  }

  return processReturnInLocalStore(billId, returnItems, processedBy, reason);
}

async function processReturnInMongo(billId, returnItems, processedBy, reason) {
  let attempt = 0;

  while (attempt < MAX_TX_RETRIES) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let updatedBill = null;

      await session.withTransaction(async () => {
        const bill = await Bill.findOne({
          _id: billId,
          recordType: BILL_RECORD_TYPES.BILL,
        }).session(session);

        if (!bill) {
          throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
        }

        if (bill.status === BILL_STATUS.RETURNED) {
          throw new AppError(
            `Bill ${bill.billNumber} has already been fully returned.`,
            409,
            'ALREADY_RETURNED'
          );
        }

        const itemMap = new Map(
          bill.items.map((item) => [String(item.productId), item])
        );

        const auditItems = [];
        let returnSubtotalPaise = 0;

        for (const reqItem of returnItems) {
          const billItem = itemMap.get(reqItem.productId);
          if (!billItem) {
            throw new AppError(
              `Product ${reqItem.productId} is not part of bill ${bill.billNumber}.`,
              400,
              'ITEM_NOT_IN_BILL'
            );
          }

          const remainingReturnable =
            Math.round((billItem.quantity - (billItem.returnedQuantity || 0)) * 1000) / 1000;

          if (remainingReturnable <= 0) {
            throw new AppError(
              `"${billItem.productName}" has already been fully returned.`,
              409,
              'ALREADY_RETURNED'
            );
          }

          if (reqItem.quantity > remainingReturnable) {
            throw new AppError(
              `Cannot return ${reqItem.quantity} ${billItem.unit} of "${billItem.productName}". Remaining returnable quantity: ${remainingReturnable}.`,
              409,
              'RETURN_QUANTITY_EXCEEDED'
            );
          }

          billItem.returnedQuantity =
            Math.round(((billItem.returnedQuantity || 0) + reqItem.quantity) * 1000) / 1000;

          const itemReturnSubtotalPaise = Math.round(
            toPaise(billItem.soldPrice) * reqItem.quantity
          );
          returnSubtotalPaise += itemReturnSubtotalPaise;

          auditItems.push({
            productId: billItem.productId,
            productName: billItem.productName,
            quantity: reqItem.quantity,
            refundAmount: fromPaise(
              itemReturnSubtotalPaise +
                Math.round((itemReturnSubtotalPaise * bill.gstRate) / 100)
            ),
          });
        }

        // Restore exact returned stock to products inside the same transaction
        for (const reqItem of returnItems) {
          await Product.findByIdAndUpdate(
            reqItem.productId,
            { $inc: { stock: reqItem.quantity } },
            { session }
          );
        }

        const allFullyReturned = bill.items.every(
          (item) => (item.returnedQuantity || 0) >= item.quantity
        );
        bill.status = allFullyReturned
          ? BILL_STATUS.RETURNED
          : BILL_STATUS.PARTIALLY_RETURNED;

        const returnGstPaise = Math.round((returnSubtotalPaise * bill.gstRate) / 100);
        const totalRefundAmount = fromPaise(returnSubtotalPaise + returnGstPaise);

        if (!Array.isArray(bill.returns)) {
          bill.returns = [];
        }
        bill.returns.push({
          returnedAt: new Date(),
          processedBy,
          reason,
          items: auditItems,
          totalRefundAmount,
        });

        await bill.save({ session });
        updatedBill = bill.toObject();
      });

      return enrichBill(updatedBill);
    } catch (error) {
      if (isTransientMongoError(error) && attempt < MAX_TX_RETRIES) {
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new AppError(
    'Unable to process return after concurrent write conflict. Please retry.',
    409,
    'WRITE_CONFLICT'
  );
}

async function processReturnInLocalStore(billId, returnItems, processedBy, reason) {
  const updated = await localStore.runTransaction((draft) => {
    const bill = draft.bills.find(
      (doc) => doc._id === billId && doc.recordType === BILL_RECORD_TYPES.BILL
    );

    if (!bill) {
      throw new AppError('Bill not found.', 404, 'BILL_NOT_FOUND');
    }

    if (bill.status === BILL_STATUS.RETURNED) {
      throw new AppError(
        `Bill ${bill.billNumber} has already been fully returned.`,
        409,
        'ALREADY_RETURNED'
      );
    }

    const itemMap = new Map(bill.items.map((item) => [item.productId, item]));
    const productMap = new Map(draft.products.map((p) => [p._id, p]));
    const auditItems = [];
    let returnSubtotalPaise = 0;

    for (const reqItem of returnItems) {
      const billItem = itemMap.get(reqItem.productId);
      if (!billItem) {
        throw new AppError(
          `Product ${reqItem.productId} is not part of bill ${bill.billNumber}.`,
          400,
          'ITEM_NOT_IN_BILL'
        );
      }

      const remainingReturnable =
        Math.round((billItem.quantity - (billItem.returnedQuantity || 0)) * 1000) / 1000;

      if (remainingReturnable <= 0) {
        throw new AppError(
          `"${billItem.productName}" has already been fully returned.`,
          409,
          'ALREADY_RETURNED'
        );
      }

      if (reqItem.quantity > remainingReturnable) {
        throw new AppError(
          `Cannot return ${reqItem.quantity} ${billItem.unit} of "${billItem.productName}". Remaining returnable quantity: ${remainingReturnable}.`,
          409,
          'RETURN_QUANTITY_EXCEEDED'
        );
      }

      billItem.returnedQuantity =
        Math.round(((billItem.returnedQuantity || 0) + reqItem.quantity) * 1000) / 1000;

      const itemReturnSubtotalPaise = Math.round(
        toPaise(billItem.soldPrice) * reqItem.quantity
      );
      returnSubtotalPaise += itemReturnSubtotalPaise;

      auditItems.push({
        productId: billItem.productId,
        productName: billItem.productName,
        quantity: reqItem.quantity,
        refundAmount: fromPaise(
          itemReturnSubtotalPaise +
            Math.round((itemReturnSubtotalPaise * bill.gstRate) / 100)
        ),
      });
    }

    const now = new Date().toISOString();
    for (const reqItem of returnItems) {
      const product = productMap.get(reqItem.productId);
      if (product) {
        product.stock = Math.round((product.stock + reqItem.quantity) * 1000) / 1000;
        product.updatedAt = now;
      }
    }

    const allFullyReturned = bill.items.every(
      (item) => (item.returnedQuantity || 0) >= item.quantity
    );
    bill.status = allFullyReturned
      ? BILL_STATUS.RETURNED
      : BILL_STATUS.PARTIALLY_RETURNED;

    const returnGstPaise = Math.round((returnSubtotalPaise * bill.gstRate) / 100);
    const totalRefundAmount = fromPaise(returnSubtotalPaise + returnGstPaise);

    if (!Array.isArray(bill.returns)) {
      bill.returns = [];
    }
    bill.returns.push({
      returnedAt: now,
      processedBy,
      reason,
      items: auditItems,
      totalRefundAmount,
    });
    bill.updatedAt = now;

    return bill;
  });

  return enrichBill(updated);
}
