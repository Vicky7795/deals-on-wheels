const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export const API_BASE = rawApiUrl || '/api';
export const API_ORIGIN = API_BASE === '/api' ? '' : API_BASE.replace(/\/api$/, '');

/**
 * Prefix relative upload/media paths (e.g. "/uploads/...") with API_ORIGIN
 * while leaving absolute http(s), data, and blob URLs untouched.
 */
export const resolveMediaUrl = (url, fallback = '') => {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_ORIGIN}${normalizedPath}`;
};
