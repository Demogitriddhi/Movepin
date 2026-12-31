import axios from 'axios';

/** VITE_API_URL is set when the API is on another domain. Without it, the API is on the same address as the site. */
export const API_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export const http = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 30_000, headers: { 'X-Requested-With': 'Movepin' } });

/** Every failure reaches the UI as { status, code, message, fields, retryAfter }. */
export class ApiError extends Error {
  constructor({ status = 0, code = 'NETWORK', message, fields = {}, retryAfter }) {
    super(message);
    Object.assign(this, { status, code, fields, retryAfter });
  }
}

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    let body = error.response?.data;
    if (body instanceof Blob) body = await body.text().then(JSON.parse).catch(() => null);
    const details = body?.error;
    const failure = new ApiError({
      status: error.response?.status,
      code: details?.code,
      fields: details?.fields,
      retryAfter: details?.retry_after,
      message: details?.message ?? (error.response ? 'Something went wrong. Please try again.' : 'We could not reach the server. Check your connection and try again.'),
    });
    if (failure.status === 401 && failure.code === 'UNAUTHENTICATED') window.dispatchEvent(new CustomEvent('session-ended', { detail: error.config?.url?.startsWith('/admin') ? 'admin' : 'user' }));
    throw failure;
  },
);

const send = (method) => async (url, data) => (await http.request({ method, url, data })).data;
export const api = { get: async (url, params) => (await http.get(url, { params })).data, post: send('post'), patch: send('patch'), put: send('put'), del: send('delete') };

export async function download(url, params) {
  const response = await http.get(url, { params, responseType: 'blob', timeout: 120_000 });
  const name = /filename="([^"]+)"/.exec(response.headers['content-disposition'])?.[1] ?? 'download';
  const href = URL.createObjectURL(response.data);
  const link = Object.assign(document.createElement('a'), { href, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
