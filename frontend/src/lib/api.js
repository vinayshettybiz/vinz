import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API_URL = `${BACKEND_URL}/api`;

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  getMe: () => api.get('/auth/me'),
};

// User APIs
export const userAPI = {
  getAll: () => api.get('/users'),
  getEditors: () => api.get('/users/editors'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
};

// Client APIs
export const clientAPI = {
  getAll: () => api.get('/clients'),
  getOne: (id) => api.get(`/clients/${id}`),
  create: (data) => api.post('/clients', data),
  update: (id, data) => api.put(`/clients/${id}`, data),
  delete: (id) => api.delete(`/clients/${id}`),
  getImportConfig: () => api.get('/clients/import/config'),
  bulkImport: (data) => api.post('/clients/bulk-import', data),
};

// Photo Task APIs
export const photoTaskAPI = {
  getAll: () => api.get('/photo-tasks'),
  getOne: (id) => api.get(`/photo-tasks/${id}`),
  create: (data) => api.post('/photo-tasks', data),
  update: (id, data) => api.put(`/photo-tasks/${id}`, data),
  delete: (id) => api.delete(`/photo-tasks/${id}`),
};

// Video Task APIs
export const videoTaskAPI = {
  getAll: () => api.get('/video-tasks'),
  create: (data) => api.post('/video-tasks', data),
  update: (id, data) => api.put(`/video-tasks/${id}`, data),
  delete: (id) => api.delete(`/video-tasks/${id}`),
};

// Album APIs
export const albumAPI = {
  getAll: () => api.get('/albums'),
  create: (data) => api.post('/albums', data),
  update: (id, data) => api.put(`/albums/${id}`, data),
  delete: (id) => api.delete(`/albums/${id}`),
};

// HDD Record APIs
export const hddAPI = {
  getAll: () => api.get('/hdd-records'),
  update: (id, data) => api.put(`/hdd-records/${id}`, data),
  confirmPurge: (id) => api.post(`/hdd-records/${id}/confirm-purge`),
};

// Notification APIs
export const notificationAPI = {
  getAll: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/mark-all-read'),
};

// Dashboard APIs
export const dashboardAPI = {
  getStats: () => api.get('/dashboard/stats'),
  getOverview: () => api.get('/dashboard/overview'),
};

// Report APIs
export const reportAPI = {
  getEditorProductivity: () => api.get('/reports/editor-productivity'),
  getSLASummary: () => api.get('/reports/sla-summary'),
};

// Seed API
export const seedAPI = {
  seed: () => api.post('/seed'),
};

export default api;
