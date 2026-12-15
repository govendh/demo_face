import { Router } from 'express';
import { getBestSellers, getTodayAnalytics } from './analytics.controller.js';

const router = Router();

router.get('/today', getTodayAnalytics);
router.get('/best-sellers', getBestSellers);

export default router;
