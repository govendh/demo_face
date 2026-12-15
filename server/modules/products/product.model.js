import mongoose from 'mongoose';

function hasAtMostTwoDecimals(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-8;
}

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required.'],
      trim: true,
      minlength: [1, 'Product name cannot be empty.'],
      maxlength: [150, 'Product name cannot exceed 150 characters.'],
    },
    unit: {
      type: String,
      required: [true, 'Product unit is required.'],
      trim: true,
      minlength: [1, 'Product unit cannot be empty.'],
      maxlength: [30, 'Product unit cannot exceed 30 characters.'],
    },
    price: {
      type: Number,
      required: [true, 'Product price is required.'],
      min: [0, 'Product price cannot be negative.'],
      validate: {
        validator: hasAtMostTwoDecimals,
        message: 'Product price must be a finite number with at most 2 decimal places.',
      },
    },
    stock: {
      type: Number,
      required: [true, 'Product stock is required.'],
      min: [0, 'Product stock cannot be negative.'],
      validate: {
        validator: (value) => typeof value === 'number' && Number.isFinite(value),
        message: 'Product stock must be a valid finite number.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

// Search and reporting indexes
productSchema.index({ name: 1 });
productSchema.index({ name: 'text' });
productSchema.index({ stock: 1 });

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);

export default Product;
