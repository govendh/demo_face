import * as analyticsService from './analytics.service.js';

export async function getTodayAnalytics(req, res, next) {
  try {
    const summary = await analyticsService.getTodaySales();
    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

export async function getBestSellers(req, res, next) {
  try {
    const items = await analyticsService.getMonthlyBestSellers({
      limit: req.query.limit,
    });
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}
