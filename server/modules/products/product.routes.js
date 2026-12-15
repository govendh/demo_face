import { Router } from 'express';
import {
  getLowStock,
  getProducts,
  patchProduct,
  patchProductStock,
  postProduct,
  removeProduct,
} from './product.controller.js';

const router = Router();

router.get('/', getProducts);
router.get('/low-stock', getLowStock);
router.post('/', postProduct);
router.patch('/:id', patchProduct);
router.patch('/:id/stock', patchProductStock);
router.delete('/:id', removeProduct);

export default router;
