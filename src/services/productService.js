import { apiRequest } from './apiClient.js';

export async function fetchProducts({ search = '', lowStock = false, limit = 100 } = {}) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (lowStock) params.set('lowStock', 'true');
  if (limit) params.set('limit', String(limit));

  const query = params.toString();
  const response = await apiRequest(`/products${query ? `?${query}` : ''}`);
  return response.data;
}

export async function fetchLowStockProducts() {
  const response = await apiRequest('/products/low-stock');
  return response.data;
}

export async function createProduct(productData) {
  const response = await apiRequest('/products', {
    method: 'POST',
    body: JSON.stringify(productData),
  });
  return response.data;
}

export async function updateProduct(productId, updates) {
  const response = await apiRequest(`/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return response.data;
}

export async function restockProduct(productId, quantity) {
  const response = await apiRequest(`/products/${productId}/stock`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity }),
  });
  return response.data;
}

export async function deleteProduct(productId) {
  const response = await apiRequest(`/products/${productId}`, {
    method: 'DELETE',
  });
  return response.data;
}
