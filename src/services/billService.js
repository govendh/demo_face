import { apiRequest } from './apiClient.js';

export async function createBill({ items, createdBy }) {
  const response = await apiRequest('/bills', {
    method: 'POST',
    body: JSON.stringify({ items, createdBy }),
  });
  return response.data;
}

export async function fetchBills({ page = 1, limit = 15, status = '' } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (status) params.set('status', status);

  const response = await apiRequest(`/bills?${params.toString()}`);
  return {
    bills: response.data,
    pagination: response.pagination,
  };
}

export async function fetchBillById(billId) {
  const response = await apiRequest(`/bills/${billId}`);
  return response.data;
}

export async function submitBillReturn(billId, { items, reason, processedBy }) {
  const response = await apiRequest(`/bills/${billId}/returns`, {
    method: 'POST',
    body: JSON.stringify({ items, reason, processedBy }),
  });
  return response.data;
}
