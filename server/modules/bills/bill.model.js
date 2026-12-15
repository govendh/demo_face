import mongoose from 'mongoose';
import {
  BILLING_CONFIG,
  BILL_RECORD_TYPES,
  BILL_STATUS,
} from '../../config/constants.js';

function isNonNegativeMoney(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return false;
  }
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-8;
}

const billItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product ID is required for each bill item.'],
    },
    productName: {
      type: String,
      required: [true, 'Product name snapshot is required.'],
      trim: true,
    },
    unit: {
      type: String,
      required: [true, 'Product unit snapshot is required.'],
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required.'],
      validate: {
        validator: (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
        message: 'Quantity must be greater than zero.',
      },
    },
    soldPrice: {
      type: Number,
      required: [true, 'Sold price snapshot is required.'],
      min: [0, 'Sold price cannot be negative.'],
      validate: {
        validator: isNonNegativeMoney,
        message: 'Sold price must be a non-negative amount with at most 2 decimal places.',
      },
    },
    lineTotal: {
      type: Number,
      required: [true, 'Line total is required.'],
      min: [0, 'Line total cannot be negative.'],
      validate: {
        validator: isNonNegativeMoney,
        message: 'Line total must be a non-negative amount with at most 2 decimal places.',
      },
    },
    returnedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Returned quantity cannot be negative.'],
      validate: {
        validator(value) {
          if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
            return false;
          }
          return typeof this.quantity === 'number' ? value <= this.quantity : true;
        },
        message: 'Returned quantity cannot exceed the purchased quantity.',
      },
    },
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    // Distinguishes customer bills from the internal sequential bill counter document
    // so the database strictly maintains only two primary collections (products & bills).
    recordType: {
      type: String,
      enum: Object.values(BILL_RECORD_TYPES),
      default: BILL_RECORD_TYPES.BILL,
      required: true,
    },

    // Counter fields (used only when recordType === 'counter')
    counterKey: {
      type: String,
      trim: true,
      required() {
        return this.recordType === BILL_RECORD_TYPES.COUNTER;
      },
    },
    seq: {
      type: Number,
      min: [0, 'Sequence number cannot be negative.'],
      required() {
        return this.recordType === BILL_RECORD_TYPES.COUNTER;
      },
    },

    // Customer bill fields (used when recordType === 'bill')
    billNumber: {
      type: String,
      trim: true,
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
    },
    items: {
      type: [billItemSchema],
      default: undefined,
      validate: {
        validator(value) {
          if (this.recordType !== BILL_RECORD_TYPES.BILL) {
            return true;
          }
          return Array.isArray(value) && value.length > 0;
        },
        message: 'A bill must contain at least one line item.',
      },
    },
    subtotal: {
      type: Number,
      min: [0, 'Subtotal cannot be negative.'],
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
      validate: {
        validator(value) {
          if (this.recordType !== BILL_RECORD_TYPES.BILL) return true;
          return isNonNegativeMoney(value);
        },
        message: 'Subtotal must be a non-negative amount with at most 2 decimal places.',
      },
    },
    gstRate: {
      type: Number,
      min: [0, 'GST rate cannot be negative.'],
      max: [100, 'GST rate cannot exceed 100%.'],
      default() {
        return this.recordType === BILL_RECORD_TYPES.BILL ? BILLING_CONFIG.GST_RATE : undefined;
      },
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
    },
    gstAmount: {
      type: Number,
      min: [0, 'GST amount cannot be negative.'],
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
      validate: {
        validator(value) {
          if (this.recordType !== BILL_RECORD_TYPES.BILL) return true;
          return isNonNegativeMoney(value);
        },
        message: 'GST amount must be a non-negative amount with at most 2 decimal places.',
      },
    },
    grandTotal: {
      type: Number,
      min: [0, 'Grand total cannot be negative.'],
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
      validate: {
        validator(value) {
          if (this.recordType !== BILL_RECORD_TYPES.BILL) return true;
          return isNonNegativeMoney(value);
        },
        message: 'Grand total must be a non-negative amount with at most 2 decimal places.',
      },
    },
    status: {
      type: String,
      enum: Object.values(BILL_STATUS),
      default() {
        return this.recordType === BILL_RECORD_TYPES.BILL ? BILL_STATUS.COMPLETED : undefined;
      },
      required() {
        return this.recordType === BILL_RECORD_TYPES.BILL;
      },
    },
    createdBy: {
      type: String,
      trim: true,
      default: null,
    },
    returns: {
      type: [
        new mongoose.Schema(
          {
            returnedAt: { type: Date, default: Date.now },
            processedBy: { type: String, trim: true, default: null },
            reason: { type: String, trim: true, default: null },
            items: [
              new mongoose.Schema(
                {
                  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
                  productName: { type: String, required: true, trim: true },
                  quantity: { type: Number, required: true },
                  refundAmount: { type: Number, required: true },
                },
                { _id: false }
              ),
            ],
            totalRefundAmount: { type: Number, required: true, min: 0 },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
  },
  {
    timestamps: true,
    collection: 'bills',
  }
);

// Partial unique indexes prevent collisions between customer bills and counter documents
billSchema.index(
  { billNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { recordType: BILL_RECORD_TYPES.BILL },
  }
);

billSchema.index(
  { counterKey: 1 },
  {
    unique: true,
    partialFilterExpression: { recordType: BILL_RECORD_TYPES.COUNTER },
  }
);

// Supports newest-first bill history pagination and date-based sales analytics
billSchema.index({ recordType: 1, createdAt: -1 });

const Bill = mongoose.models.Bill || mongoose.model('Bill', billSchema);

export default Bill;
