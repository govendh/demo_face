import * as billService from './bill.service.js';

export async function postBill(req, res, next) {
  try {
    const bill = await billService.createBill(req.body);
    res.status(201).json({
      success: true,
      data: bill,
    });
  } catch (error) {
    next(error);
  }
}

export async function getBills(req, res, next) {
  try {
    const result = await billService.listBills({
      page: req.query.page,
      limit: req.query.limit,
      status: req.query.status,
    });
    res.status(200).json({
      success: true,
      data: result.bills,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getBill(req, res, next) {
  try {
    const bill = await billService.getBillById(req.params.id);
    res.status(200).json({
      success: true,
      data: bill,
    });
  } catch (error) {
    next(error);
  }
}

export async function postBillReturn(req, res, next) {
  try {
    const updatedBill = await billService.processBillReturn(req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: updatedBill,
    });
  } catch (error) {
    next(error);
  }
}
