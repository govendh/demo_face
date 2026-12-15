import { apiRequest } from './apiClient.js';

export async function fetchSystemHealth() {
  const response = await apiRequest('/health');
  return response.data;
}
