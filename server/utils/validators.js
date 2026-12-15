import mongoose from 'mongoose';
import AppError from './AppError.js';

export function assertValidObjectId(id, label = 'ID') {
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} format.`, 400, 'INVALID_ID');
  }
}

export function assertNonEmptyString(value, fieldLabel, maxLength = 150) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      `${fieldLabel} cannot exceed ${maxLength} characters.`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return trimmed;
}

export function parseNonNegativeMoney(value, fieldLabel = 'Price') {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new AppError(`${fieldLabel} must be a valid number.`, 400, 'VALIDATION_ERROR');
  }
  if (num < 0) {
    throw new AppError(`${fieldLabel} cannot be negative.`, 400, 'VALIDATION_ERROR');
  }
  if (Math.abs(Math.round(num * 100) - num * 100) >= 1e-8) {
    throw new AppError(
      `${fieldLabel} can have at most 2 decimal places.`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return num;
}

export function parseNonNegativeStock(value, fieldLabel = 'Stock') {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new AppError(`${fieldLabel} must be a valid number.`, 400, 'VALIDATION_ERROR');
  }
  if (num < 0) {
    throw new AppError(`${fieldLabel} cannot be negative.`, 400, 'VALIDATION_ERROR');
  }
  return Math.round(num * 1000) / 1000;
}

export function parsePositiveQuantity(value, fieldLabel = 'Quantity') {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new AppError(`${fieldLabel} must be a valid number.`, 400, 'VALIDATION_ERROR');
  }
  if (num <= 0) {
    throw new AppError(`${fieldLabel} must be greater than zero.`, 400, 'VALIDATION_ERROR');
  }
  return Math.round(num * 1000) / 1000;
}

/**
 * Safely escape user search terms before building RegExp queries (prevents ReDoS / injection).
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Combine duplicate product IDs in an incoming item list by summing their validated quantities.
 */
export function mergeAndValidateLineItems(rawItems, quantityLabel = 'Quantity') {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError('At least one line item is required.', 400, 'VALIDATION_ERROR');
  }

  const mergedMap = new Map();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') {
      throw new AppError('Each line item must be a valid object.', 400, 'VALIDATION_ERROR');
    }

    const productId = String(entry.productId || '').trim();
    assertValidObjectId(productId, 'productId');

    const quantity = parsePositiveQuantity(entry.quantity, quantityLabel);
    const existing = mergedMap.get(productId) || 0;
    mergedMap.set(productId, Math.round((existing + quantity) * 1000) / 1000);
  }

  return Array.from(mergedMap.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}
