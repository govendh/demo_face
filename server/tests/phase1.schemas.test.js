import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Product from '../modules/products/product.model.js';
import Bill from '../modules/bills/bill.model.js';
import {
  BILLING_CONFIG,
  BILL_RECORD_TYPES,
  BILL_STATUS,
} from '../config/constants.js';
import AppError from '../utils/AppError.js';
import { errorHandler } from '../middleware/errorHandler.js';

async function getValidationError(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

test('BILLING_CONFIG centralizes 18% GST and low stock threshold', () => {
  assert.equal(BILLING_CONFIG.GST_RATE, 18);
  assert.equal(BILLING_CONFIG.LOW_STOCK_THRESHOLD, 10);
  assert.equal(BILLING_CONFIG.CURRENCY_CODE, 'INR');
});

test('Product schema accepts valid product and trims whitespace', async () => {
  const doc = new Product({
    name: '  PVC Elbow 1 inch  ',
    unit: '  pcs  ',
    price: 45.5,
    stock: 100,
  });

  const error = await getValidationError(doc);
  assert.equal(error, null);
  assert.equal(doc.name, 'PVC Elbow 1 inch');
  assert.equal(doc.unit, 'pcs');
});

test('Product schema rejects missing name, missing unit, negative price, and negative stock', async () => {
  const missingFields = await getValidationError(new Product({ price: 10, stock: 5 }));
  assert.ok(missingFields?.errors.name);
  assert.ok(missingFields?.errors.unit);

  const negativePrice = await getValidationError(
    new Product({
      name: 'Hammer',
      unit: 'pcs',
      price: -5,
      stock: 10,
    })
  );
  assert.ok(negativePrice?.errors.price);

  const tooManyDecimals = await getValidationError(
    new Product({
      name: 'Hammer',
      unit: 'pcs',
      price: 10.999,
      stock: 10,
    })
  );
  assert.ok(tooManyDecimals?.errors.price);

  const negativeStock = await getValidationError(
    new Product({
      name: 'Hammer',
      unit: 'pcs',
      price: 250,
      stock: -1,
    })
  );
  assert.ok(negativeStock?.errors.stock);
});

test('Product schema defines required search and stock indexes', () => {
  const indexes = Product.schema.indexes();
  assert.ok(indexes.some(([fields]) => fields.name === 1));
  assert.ok(indexes.some(([fields]) => fields.name === 'text'));
  assert.ok(indexes.some(([fields]) => fields.stock === 1));
});

test('Bill schema accepts valid customer bill with embedded historical snapshots', async () => {
  const doc = new Bill({
    recordType: BILL_RECORD_TYPES.BILL,
    billNumber: 'INV-0001',
    items: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: '10mm Steel Rod',
        unit: 'pcs',
        quantity: 4,
        soldPrice: 450,
        lineTotal: 1800,
        returnedQuantity: 0,
      },
    ],
    subtotal: 1800,
    gstRate: 18,
    gstAmount: 324,
    grandTotal: 2124,
    status: BILL_STATUS.COMPLETED,
    createdBy: 'Counter-1',
  });

  const error = await getValidationError(doc);
  assert.equal(error, null);
});

test('Bill schema rejects empty items, zero/negative quantity, and returnedQuantity > quantity', async () => {
  const emptyItems = await getValidationError(
    new Bill({
      billNumber: 'INV-0002',
      items: [],
      subtotal: 0,
      gstRate: 18,
      gstAmount: 0,
      grandTotal: 0,
    })
  );
  assert.ok(emptyItems?.errors.items);

  const badItem = await getValidationError(
    new Bill({
      billNumber: 'INV-0003',
      items: [
        {
          productId: new mongoose.Types.ObjectId(),
          productName: 'Wire Coil',
          unit: 'roll',
          quantity: 0,
          soldPrice: 500,
          lineTotal: 0,
          returnedQuantity: 1,
        },
      ],
      subtotal: 0,
      gstRate: 18,
      gstAmount: 0,
      grandTotal: 0,
    })
  );
  assert.ok(badItem?.errors['items.0.quantity']);
  assert.ok(badItem?.errors['items.0.returnedQuantity']);
});

test('Bill schema accepts sequential counter document inside the bills collection', async () => {
  const counterDoc = new Bill({
    recordType: BILL_RECORD_TYPES.COUNTER,
    counterKey: BILLING_CONFIG.BILL_COUNTER_KEY,
    seq: 1,
  });

  const error = await getValidationError(counterDoc);
  assert.equal(error, null);
});

test('Bill schema defines partial unique indexes and newest-first history index', () => {
  const indexes = Bill.schema.indexes();
  assert.ok(
    indexes.some(
      ([fields, opts]) =>
        fields.billNumber === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.recordType === BILL_RECORD_TYPES.BILL
    )
  );
  assert.ok(
    indexes.some(
      ([fields, opts]) =>
        fields.counterKey === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.recordType === BILL_RECORD_TYPES.COUNTER
    )
  );
  assert.ok(
    indexes.some(
      ([fields]) => fields.recordType === 1 && fields.createdAt === -1
    )
  );
});

test('errorHandler formats AppError and suppresses stack traces in production', () => {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  let statusCode = null;
  let body = null;
  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  errorHandler(new AppError('Insufficient stock', 409, 'INSUFFICIENT_STOCK'), {}, mockRes, () => {});
  assert.equal(statusCode, 409);
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'INSUFFICIENT_STOCK');
  assert.equal(body.error.stack, undefined);

  process.env.NODE_ENV = previousEnv;
});
