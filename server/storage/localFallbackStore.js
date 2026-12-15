import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import {
  BILLING_CONFIG,
  BILL_RECORD_TYPES,
  BILL_STATUS,
} from '../config/constants.js';
import {
  calculateBillTotals,
  calculateLineTotal,
  formatBillNumber,
} from '../utils/money.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '../../.data/hardware-shop.json');

/**
 * Persistent local JSON-backed transactional store mirroring the exact two
 * MongoDB collections (`products` and `bills`, including the in-collection
 * sequential counter document). Used only when MONGODB_URI is not configured
 * so the prototype remains fully functional and testable across reloads.
 */
class LocalFallbackStore {
  constructor(filePath = DEFAULT_DATA_FILE) {
    this.filePath = filePath;
    this.txChain = Promise.resolve();
    this.initialized = false;
  }

  ensureInitialized() {
    if (this.initialized && fs.existsSync(this.filePath)) {
      return;
    }

    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(this.filePath)) {
      const initialData = this.buildInitialSeedData();
      this.writeState(initialData);
    }

    this.initialized = true;
  }

  buildInitialSeedData() {
    const now = new Date();
    const earlierToday = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const yesterday = new Date(now.getTime() - 26 * 60 * 60 * 1000);

    const p1Id = new mongoose.Types.ObjectId().toString();
    const p2Id = new mongoose.Types.ObjectId().toString();
    const p3Id = new mongoose.Types.ObjectId().toString();
    const p4Id = new mongoose.Types.ObjectId().toString();
    const p5Id = new mongoose.Types.ObjectId().toString();
    const p6Id = new mongoose.Types.ObjectId().toString();
    const p7Id = new mongoose.Types.ObjectId().toString();
    const p8Id = new mongoose.Types.ObjectId().toString();

    const products = [
      {
        _id: p1Id,
        name: 'PVC Pipe 1 inch (10 ft)',
        unit: 'pcs',
        price: 185,
        stock: 42,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p2Id,
        name: 'Brass Ball Valve 1 inch',
        unit: 'pcs',
        price: 340,
        stock: 7,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p3Id,
        name: 'Portland Cement 53 Grade',
        unit: 'bag',
        price: 410,
        stock: 64,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p4Id,
        name: 'Copper Electrical Wire 1.5mm (90m)',
        unit: 'coil',
        price: 1450,
        stock: 6,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p5Id,
        name: 'Stainless Wood Screw 2 inch',
        unit: 'box',
        price: 220,
        stock: 28,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p6Id,
        name: 'Heavy Duty Claw Hammer 16oz',
        unit: 'pcs',
        price: 360,
        stock: 15,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p7Id,
        name: 'Weatherproof Exterior Primer 4L',
        unit: 'bucket',
        price: 890,
        stock: 4,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: p8Id,
        name: 'Teflon Plumbing Tape 12mm',
        unit: 'roll',
        price: 35,
        stock: 95,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
    ];

    const bill1Items = [
      {
        productId: p1Id,
        productName: 'PVC Pipe 1 inch (10 ft)',
        unit: 'pcs',
        quantity: 6,
        soldPrice: 185,
        lineTotal: calculateLineTotal(185, 6),
        returnedQuantity: 0,
      },
      {
        productId: p8Id,
        productName: 'Teflon Plumbing Tape 12mm',
        unit: 'roll',
        quantity: 5,
        soldPrice: 35,
        lineTotal: calculateLineTotal(35, 5),
        returnedQuantity: 0,
      },
    ];
    const bill1Totals = calculateBillTotals(bill1Items, BILLING_CONFIG.GST_RATE);

    const bill2Items = [
      {
        productId: p3Id,
        productName: 'Portland Cement 53 Grade',
        unit: 'bag',
        quantity: 8,
        soldPrice: 410,
        lineTotal: calculateLineTotal(410, 8),
        returnedQuantity: 0,
      },
      {
        productId: p5Id,
        productName: 'Stainless Wood Screw 2 inch',
        unit: 'box',
        quantity: 3,
        soldPrice: 220,
        lineTotal: calculateLineTotal(220, 3),
        returnedQuantity: 0,
      },
    ];
    const bill2Totals = calculateBillTotals(bill2Items, BILLING_CONFIG.GST_RATE);

    const bills = [
      {
        _id: new mongoose.Types.ObjectId().toString(),
        recordType: BILL_RECORD_TYPES.COUNTER,
        counterKey: BILLING_CONFIG.BILL_COUNTER_KEY,
        seq: 2,
        createdAt: yesterday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
      {
        _id: new mongoose.Types.ObjectId().toString(),
        recordType: BILL_RECORD_TYPES.BILL,
        billNumber: formatBillNumber(1),
        items: bill1Items,
        ...bill1Totals,
        status: BILL_STATUS.COMPLETED,
        createdBy: 'Counter 1',
        returns: [],
        createdAt: yesterday.toISOString(),
        updatedAt: yesterday.toISOString(),
      },
      {
        _id: new mongoose.Types.ObjectId().toString(),
        recordType: BILL_RECORD_TYPES.BILL,
        billNumber: formatBillNumber(2),
        items: bill2Items,
        ...bill2Totals,
        status: BILL_STATUS.COMPLETED,
        createdBy: 'Counter 2',
        returns: [],
        createdAt: earlierToday.toISOString(),
        updatedAt: earlierToday.toISOString(),
      },
    ];

    return { products, bills };
  }

  readState() {
    this.ensureInitialized();
    const raw = fs.readFileSync(this.filePath, 'utf8');
    return JSON.parse(raw);
  }

  writeState(state) {
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempPath, this.filePath);
  }

  /**
   * Serialized atomic transaction wrapper: works on a deep copy of state
   * and commits atomically to disk ONLY if the callback succeeds. If any
   * step throws, state is completely unchanged (full rollback).
   */
  runTransaction(workFn) {
    const execution = this.txChain.then(async () => {
      const draft = structuredClone(this.readState());
      const result = await workFn(draft);
      this.writeState(draft);
      return result;
    });

    // Keep the chain alive even when an individual transaction aborts/rejects
    this.txChain = execution.catch(() => {});
    return execution;
  }
}

export const localStore = new LocalFallbackStore();
export default LocalFallbackStore;
