import * as productService from './product.service.js';

export async function getProducts(req, res, next) {
  try {
    const products = await productService.listProducts({
      search: req.query.search,
      lowStock: req.query.lowStock,
      limit: req.query.limit,
    });

    res.status(200).json({
      success: true,
      data: products,
    });
  } catch (error) {
    next(error);
  }
}

export async function getLowStock(req, res, next) {
  try {
    const products = await productService.getLowStockProducts();
    res.status(200).json({
      success: true,
      data: products,
    });
  } catch (error) {
    next(error);
  }
}

export async function postProduct(req, res, next) {
  try {
    const product = await productService.createProduct(req.body);
    res.status(201).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function patchProduct(req, res, next) {
  try {
    const product = await productService.updateProductDetails(req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function patchProductStock(req, res, next) {
  try {
    const product = await productService.restockProduct(req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function removeProduct(req, res, next) {
  try {
    const deleted = await productService.deleteProduct(req.params.id);
    res.status(200).json({
      success: true,
      data: deleted,
    });
  } catch (error) {
    next(error);
  }
}
