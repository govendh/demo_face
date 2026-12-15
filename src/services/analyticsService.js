import { apiRequest } from './apiClient.js';

export async function fetchTodaySales() {
  const response = await apiRequest('/analytics/today');
  return response.data;
}

export async function fetchBestSellers(limit = 5) {
  const response = await apiRequest(`/analytics/best-sellers?limit=${limit}`);
  return response.data;
}
