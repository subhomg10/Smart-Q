/* SMART-Q HTTP client.
   Axios is intentionally hidden behind this module so React pages only use
   the SmartQApi adapter. Every protected request receives the saved bearer
   token here, once, rather than each page managing authentication itself.
*/

import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { getAccessToken } from '@/services/authSession';

export function createHttpClient(baseURL: string): AxiosInstance {
  const client = axios.create({
    baseURL: baseURL || undefined,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: 30000,
  });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;

    const method = (config.method ?? 'GET').toUpperCase();
    const url = `${config.baseURL ?? ''}${config.url ?? ''}`;
    if (import.meta.env.DEV) console.debug(`[SMART-Q][HTTP →] ${method} ${url}`);
    return config;
  });

  client.interceptors.response.use(
    (response) => {
      const method = (response.config.method ?? 'GET').toUpperCase();
      if (import.meta.env.DEV) {
        console.debug(`[SMART-Q][HTTP ←] ${response.status} ${method} ${response.config.url ?? ''}`);
      }
      return response;
    },
    (error: unknown) => {
      if (axios.isAxiosError(error)) {
        const method = (error.config?.method ?? 'GET').toUpperCase();
        const url = error.config?.url ?? '(unknown URL)';
        const status = error.response?.status ?? 'NETWORK';
        console.error(`[SMART-Q][HTTP !] ${status} ${method} ${url}`, error.response?.data ?? error.message);
      }
      return Promise.reject(error);
    },
  );

  return client;
}
