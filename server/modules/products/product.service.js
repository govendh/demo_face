import mongoose from 'mongoose';
import Product from './product.model.js';
import { BILLING_CONFIG } from '../../config/constants.js';
import { isDatabaseConnected } from '../../config/db.js';
import { localStore } from '../../storage/localFallbackStore.js';
import AppError from '../../utils/AppError.js';
import {
  assertNonEmptyString,
  assertValidObjectId,
  escapeRegex,
  parseNonNegativeMoney,
  parseNonNegativeStock,
  parsePositiveQuantity,
} from '../../utils/validators.js';

export async function listProducts({ search = '', lowStock = false, limit = 100 } = {}) {
  const safeSearch = typeof search === 'string' ? search.trim() : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
  const onlyLowStock = lowStock === true || lowStock === 'true';

  if (isDatabaseConnected()) {
    const filter = {};
    if (safeSearch) {
      filter.name = { $regex: escapeRegex(safeSearch), $options: 'i' };
    }
    if (onlyLowStock) {
      filter.stock = { $lt: BILLING_CONFIG.LOW_STOCK_THRESHOLD };
    }

    const sort = onlyLowStock ? { stock: 1, name: 1 } : { name: 1 };
    const products = await Product.find(filter).sort(sort).limit(safeLimit).lean();
    return products;
  }

  const state = localStore.readState();
  const needle = safeSearch.toLowerCase();
  let items = state.products.filter((product) => {
    if (needle && !product.name.toLowerCase().includes(needle)) {
      return false;
    }
    if (onlyLowStock && !(product.stock < BILLING_CONFIG.LOW_STOCK_THRESHOLD)) {
      return false;
    }
    return true;
  });

  items = items.sort((a, b) => {
    if (onlyLowStock && a.stock !== b.stock) {
      return a.stock - b.stock;
    }
    return a.name.localeCompare(b.name);
  });

  return items.slice(0, safeLimit);
}

export async function getLowStockProducts() {
  return listProducts({ lowStock: true, limit: 200 });
}

export async function createProduct(payload = {}) {
  const name = assertNonEmptyString(payload.name, 'Product name', 150);
  const unit = assertNonEmptyString(payload.unit, 'Unit', 30);
  const price = parseNonNegativeMoney(payload.price, 'Price');
  const stock = parseNonNegativeStock(payload.stock, 'Stock');

  if (isDatabaseConnected()) {
    const product = await Product.create({ name, unit, price, stock });
    return product.toObject();
  }

  return localStore.runTransaction((draft) => {
    const now = new Date().toISOString();
    const product = {
      _id: new mongoose.Types.ObjectId().toString(),
      name,
      unit,
      price,
      stock,
      createdAt: now,
      updatedAt: now,
    };
    draft.products.push(product);
    return product;
  });
}

export async function updateProductDetails(productId, payload = {}) {
  assertValidObjectId(productId, 'productId');

  const updates = {};
  if (payload.name !== undefined) {
    updates.name = assertNonEmptyString(payload.name, 'Product name', 150);
  }
  if (payload.unit !== undefined) {
    updates.unit = assertNonEmptyString(payload.unit, 'Unit', 30);
  }
  if (payload.price !== undefined) {
    updates.price = parseNonNegativeMoney(payload.price, 'Price');
  }
  if (payload.stock !== undefined) {
    updates.stock = parseNonNegativeStock(payload.stock, 'Stock');
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      'Provide at least one field (name, unit, price, or stock) to update.',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (isDatabaseConnected()) {
    const updated = await Product.findByIdAndUpdate(
      productId,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    return updated;
  }

  return localStore.runTransaction((draft) => {
    const product = draft.products.find((item) => item._id === productId);
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    Object.assign(product, updates, { updatedAt: new Date().toISOString() });
    return product;
  });
}

export async function deleteProduct(productId) {
  assertValidObjectId(productId, 'productId');

  if (isDatabaseConnected()) {
    const deleted = await Product.findByIdAndDelete(productId).lean();
    if (!deleted) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    return deleted;
  }

  return localStore.runTransaction((draft) => {
    const index = draft.products.findIndex((item) => item._id === productId);
    if (index === -1) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    const [deleted] = draft.products.splice(index, 1);
    return deleted;
  });
}

export async function restockProduct(productId, payload = {}) {
  assertValidObjectId(productId, 'productId');
  const quantity = parsePositiveQuantity(payload.quantity, 'Restock quantity');

  if (isDatabaseConnected()) {
    const updated = await Product.findByIdAndUpdate(
      productId,
      { $inc: { stock: quantity } },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    return updated;
  }

  return localStore.runTransaction((draft) => {
    const product = draft.products.find((item) => item._id === productId);
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }
    product.stock = Math.round((product.stock + quantity) * 1000) / 1000;
    product.updatedAt = new Date().toISOString();
    return product;
  });
}
