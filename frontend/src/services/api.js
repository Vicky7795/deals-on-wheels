import axios from 'axios';
import { API_BASE } from '../config';
import { startPendingRequest, endPendingRequest } from './coldStartStore';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor to attach JWT authorization token and track pending requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config.__coldStartReqId = startPendingRequest();
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for unified error formatting
api.interceptors.response.use(
  (response) => {
    if (response.config && response.config.__coldStartReqId !== undefined) {
      endPendingRequest(response.config.__coldStartReqId);
      response.config.__coldStartReqId = undefined;
    }
    return response;
  },
  (error) => {
    if (error.config && error.config.__coldStartReqId !== undefined) {
      endPendingRequest(error.config.__coldStartReqId);
      error.config.__coldStartReqId = undefined;
    } else if (!error.config) {
      endPendingRequest();
    }
    if (error.response && error.response.status === 401) {
      const url = error.config?.url || '';
      // Don't log out if the 401 came from a payment or admin route
      // (those may return 401 for reasons other than expired session)
      const isPaymentRoute = url.includes('/payments');
      const isAdminRoute = url.includes('/admin');
      if (!isPaymentRoute && !isAdminRoute && localStorage.getItem('token')) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
