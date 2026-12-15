import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { localStore } from '../storage/localFallbackStore.js';
import * as productService from '../modules/products/product.service.js';
import * as billService from '../modules/bills/bill.service.js';
import * as analyticsService from '../modules/analytics/analytics.service.js';
import { calculateBillTotals, calculateLineTotal } from '../utils/money.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardware-shop-test-'));
const testDbPath = path.join(tmpDir, 'test-store.json');

function resetIsolatedStore() {
  localStore.filePath = testDbPath;
  localStore.initialized = true;
  localStore.writeState({ products: [], bills: [] });
}

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('1-3. Product management: add valid product, reject negative price & negative stock, strict low-stock < 10', async () => {
  resetIsolatedStore();

  const hammer = await productService.createProduct({
    name: 'Steel Hammer',
    unit: 'pcs',
    price: 250.5,
    stock: 9,
  });
  assert.equal(hammer.name, 'Steel Hammer');
  assert.equal(hammer.price, 250.5);
  assert.equal(hammer.stock, 9);

  await assert.rejects(
    () => productService.createProduct({ name: 'Bad Price', unit: 'pcs', price: -10, stock: 5 }),
    (err) => err.statusCode === 400
  );

  await assert.rejects(
    () => productService.createProduct({ name: 'Bad Stock', unit: 'pcs', price: 10, stock: -1 }),
    (err) => err.statusCode === 400
  );

  // Strict < 10 check: stock 10 must NOT appear in low stock, stock 9 MUST appear
  await productService.createProduct({
    name: 'Borderline Pipe',
    unit: 'pcs',
    price: 100,
    stock: 10,
  });
  const lowStock = await productService.getLowStockProducts();
  assert.equal(lowStock.length, 1);
  assert.equal(lowStock[0].name, 'Steel Hammer');

  // Restocking requires positive quantity
  await assert.rejects(
    () => productService.restockProduct(hammer._id, { quantity: 0 }),
    (err) => err.statusCode === 400
  );
  const restocked = await productService.restockProduct(hammer._id, { quantity: 5 });
  assert.equal(restocked.stock, 14);
});

test('4-7. Billing validation: reject zero/negative qty, unavailable product, and insufficient stock', async () => {
  resetIsolatedStore();

  const wire = await productService.createProduct({
    name: 'Copper Wire',
    unit: 'coil',
    price: 1000,
    stock: 3,
  });

  await assert.rejects(
    () => billService.createBill({ items: [{ productId: wire._id, quantity: 0 }] }),
    (err) => err.statusCode === 400
  );

  await assert.rejects(
    () => billService.createBill({ items: [{ productId: wire._id, quantity: -2 }] }),
    (err) => err.statusCode === 400
  );

  const missingId = new mongoose.Types.ObjectId().toString();
  await assert.rejects(
    () => billService.createBill({ items: [{ productId: missingId, quantity: 1 }] }),
    (err) => err.statusCode === 404
  );

  await assert.rejects(
    () => billService.createBill({ items: [{ productId: wire._id, quantity: 5 }] }),
    (err) => err.statusCode === 409 && err.code === 'INSUFFICIENT_STOCK'
  );
});

test('8-9 & 17. Multi-item billing, duplicate product combining, and exact paise-safe 18% GST', async () => {
  resetIsolatedStore();

  const pipe = await productService.createProduct({
    name: 'PVC Pipe',
    unit: 'pcs',
    price: 199.95,
    stock: 20,
  });
  const tape = await productService.createProduct({
    name: 'Teflon Tape',
    unit: 'roll',
    price: 35.1,
    stock: 30,
  });

  // Duplicate productId for pipe (2 + 3 = 5)
  const bill = await billService.createBill({
    createdBy: 'Counter 1',
    items: [
      { productId: pipe._id, quantity: 2 },
      { productId: tape._id, quantity: 4 },
      { productId: pipe._id, quantity: 3 },
    ],
  });

  assert.equal(bill.billNumber, 'INV-0001');
  assert.equal(bill.items.length, 2);

  const expectedPipeLine = calculateLineTotal(199.95, 5); // 999.75
  const expectedTapeLine = calculateLineTotal(35.1, 4); // 140.40
  const expectedTotals = calculateBillTotals(
    [{ lineTotal: expectedPipeLine }, { lineTotal: expectedTapeLine }],
    18
  );

  assert.equal(bill.subtotal, expectedTotals.subtotal); // 1140.15
  assert.equal(bill.gstRate, 18);
  assert.equal(bill.gstAmount, expectedTotals.gstAmount); // 205.23
  assert.equal(bill.grandTotal, expectedTotals.grandTotal); // 1345.38

  const productsAfter = await productService.listProducts();
  const pipeAfter = productsAfter.find((p) => p._id === pipe._id);
  const tapeAfter = productsAfter.find((p) => p._id === tape._id);
  assert.equal(pipeAfter.stock, 15);
  assert.equal(tapeAfter.stock, 26);
});

test('10-12. Simultaneous counter billing, full rollback on failed item, and gapless sequential bill numbers', async () => {
  resetIsolatedStore();

  const valve = await productService.createProduct({
    name: 'Brass Valve',
    unit: 'pcs',
    price: 300,
    stock: 5,
  });
  const cement = await productService.createProduct({
    name: 'Cement Bag',
    unit: 'bag',
    price: 400,
    stock: 10,
  });

  // Transaction rollback test: item 1 (cement, qty 2) is valid, item 2 (valve, qty 9) fails
  await assert.rejects(
    () =>
      billService.createBill({
        items: [
          { productId: cement._id, quantity: 2 },
          { productId: valve._id, quantity: 9 },
        ],
      }),
    (err) => err.code === 'INSUFFICIENT_STOCK'
  );

  // Verify cement stock was NOT partially deducted
  const afterRollback = await productService.listProducts();
  assert.equal(afterRollback.find((p) => p._id === cement._id).stock, 10);

  // Verify failed bill did NOT consume INV-0001 — simultaneous 2-counter race for 4 valves out of 5
  const results = await Promise.allSettled([
    billService.createBill({ createdBy: 'Counter 1', items: [{ productId: valve._id, quantity: 4 }] }),
    billService.createBill({ createdBy: 'Counter 2', items: [{ productId: valve._id, quantity: 4 }] }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(fulfilled[0].value.billNumber, 'INV-0001'); // No gap from earlier failed bill!
  assert.equal(rejected[0].reason.code, 'INSUFFICIENT_STOCK');

  const finalValve = (await productService.listProducts()).find((p) => p._id === valve._id);
  assert.equal(finalValve.stock, 1); // Never negative!
});

test('13-16 & 18-19. Historical price snapshot, partial returns, duplicate return guard, and sales/best-seller analytics', async () => {
  resetIsolatedStore();

  const drill = await productService.createProduct({
    name: 'Hammer Drill',
    unit: 'pcs',
    price: 2000,
    stock: 10,
  });
  const bolt = await productService.createProduct({
    name: 'Anchor Bolt',
    unit: 'box',
    price: 100,
    stock: 50,
  });

  const bill = await billService.createBill({
    createdBy: 'Counter 1',
    items: [
      { productId: drill._id, quantity: 2 }, // 4000
      { productId: bolt._id, quantity: 5 }, // 500
    ],
  });
  // Subtotal = 4500, 18% GST = 810, Grand Total = 5310
  assert.equal(bill.grandTotal, 5310);

  // Update drill price to 2500 -> old bill must STILL show soldPrice 2000!
  await productService.updateProductDetails(drill._id, { price: 2500 });
  const fetchedOldBill = await billService.getBillById(bill._id);
  assert.equal(fetchedOldBill.items.find((i) => i.productId === drill._id).soldPrice, 2000);

  // Return 1 drill (partial return)
  const afterPartialReturn = await billService.processBillReturn(bill._id, {
    items: [{ productId: drill._id, quantity: 1 }],
    reason: 'Customer ordered extra',
  });
  assert.equal(afterPartialReturn.status, 'PARTIALLY_RETURNED');
  assert.equal(afterPartialReturn.items.find((i) => i.productId === drill._id).returnedQuantity, 1);

  // Verify returned stock restored exactly once (10 - 2 + 1 = 9)
  const drillAfterReturn = (await productService.listProducts()).find((p) => p._id === drill._id);
  assert.equal(drillAfterReturn.stock, 9);

  // Prevent over-returning (only 1 drill left returnable, trying to return 2 must fail)
  await assert.rejects(
    () =>
      billService.processBillReturn(bill._id, {
        items: [{ productId: drill._id, quantity: 2 }],
      }),
    (err) => err.code === 'RETURN_QUANTITY_EXCEEDED'
  );

  // Return remaining 1 drill and all 5 bolts -> status becomes RETURNED
  const fullyReturned = await billService.processBillReturn(bill._id, {
    items: [
      { productId: drill._id, quantity: 1 },
      { productId: bolt._id, quantity: 5 },
    ],
  });
  assert.equal(fullyReturned.status, 'RETURNED');

  // Prevent duplicate return on already returned bill
  await assert.rejects(
    () =>
      billService.processBillReturn(bill._id, {
        items: [{ productId: bolt._id, quantity: 1 }],
      }),
    (err) => err.code === 'ALREADY_RETURNED'
  );

  // Create a second bill today with partial return to verify Today's Sales & Best Sellers net math
  const bill2 = await billService.createBill({
    createdBy: 'Counter 2',
    items: [
      { productId: bolt._id, quantity: 10 }, // 1000
      { productId: drill._id, quantity: 1 }, // 2500 (new price!)
    ],
  });
  // Return 3 bolts from bill2 -> net bolts sold = 7, net drill sold = 1
  await billService.processBillReturn(bill2._id, {
    items: [{ productId: bolt._id, quantity: 3 }],
  });

  const today = await analyticsService.getTodaySales();
  // Bill 1 fully returned -> net 0; Bill 2 net subtotal = 7*100 + 2500 = 3200; + 18% GST = 3776
  assert.equal(today.billCount, 2);
  assert.equal(today.netSales, 3776);

  const bestSellers = await analyticsService.getMonthlyBestSellers({ limit: 5 });
  assert.equal(bestSellers.length, 2);
  assert.equal(bestSellers[0].productName, 'Anchor Bolt');
  assert.equal(bestSellers[0].netQuantitySold, 7);
  assert.equal(bestSellers[1].productName, 'Hammer Drill');
  assert.equal(bestSellers[1].netQuantitySold, 1);

  // Edit stock directly (reduce / clear to 0) and reject negative stock
  const clearedBolt = await productService.updateProductDetails(bolt._id, { stock: 0 });
  assert.equal(clearedBolt.stock, 0);

  await assert.rejects(
    () => productService.updateProductDetails(bolt._id, { stock: -3 }),
    (err) => err.statusCode === 400
  );

  // Delete product from catalog while preserving past bills
  const deletedDrill = await productService.deleteProduct(drill._id);
  assert.equal(deletedDrill._id, drill._id);
  const remainingProducts = await productService.listProducts();
  assert.equal(remainingProducts.some((p) => p._id === drill._id), false);

  const preservedBill = await billService.getBillById(bill._id);
  assert.equal(preservedBill.items.some((i) => i.productName === 'Hammer Drill'), true);
});
