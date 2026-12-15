import { Router } from 'express';
import {
  getBill,
  getBills,
  postBill,
  postBillReturn,
} from './bill.controller.js';

const router = Router();

router.get('/', getBills);
router.post('/', postBill);
router.get('/:id', getBill);
router.post('/:id/returns', postBillReturn);

export default router;
