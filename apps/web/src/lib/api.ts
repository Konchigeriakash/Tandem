import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { UserSummary } from '@tandem/shared';
import { useAuthStore } from '../features/auth/authStore';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

type SessionRequest = InternalAxiosRequestConfig & { _retry?: boolean; sessionGeneration?: number };
let refreshPromise: Promise<string | null> | null = null;
let refreshGeneration = -1;

export function refreshSession(): Promise<string | null> {
  const state = useAuthStore.getState();
  const generation = state.sessionGeneration;
  if (refreshPromise && refreshGeneration === generation) return refreshPromise;

  const refresh = () => axios.post<{ user: UserSummary; accessToken: string }>(
    `${API_BASE}/auth/refresh`, {}, { withCredentials: true },
  );
  // Serialize cookie rotation across browser tabs where Web Locks is supported.
  const request = typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('tandem-refresh', refresh)
    : refresh();

  const pending = request.then(async (result) => {
    const res = await result;
    const current = useAuthStore.getState();
    if (current.sessionGeneration !== generation) return null;
    if (state.user && state.user.id !== res.data.user.id) {
      current.clearSession();
      return null;
    }
    current.renewSession(res.data.user, res.data.accessToken);
    return res.data.accessToken;
  }).catch(() => {
    const current = useAuthStore.getState();
    if (current.sessionGeneration === generation) current.clearSession();
    return null;
  }).finally(() => {
    if (refreshPromise === pending) refreshPromise = null;
  });
  refreshGeneration = generation;
  refreshPromise = pending;
  return pending;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const state = useAuthStore.getState();
  (config as SessionRequest).sessionGeneration = state.sessionGeneration;
  const token = state.accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as SessionRequest | undefined;
    const status = error.response?.status;
    const url = original?.url ?? '';

    if (
      status === 401 &&
      original &&
      !original._retry &&
      original.sessionGeneration === useAuthStore.getState().sessionGeneration &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/register') &&
      !url.includes('/auth/refresh')
    ) {
      original._retry = true;
      const currentToken = useAuthStore.getState().accessToken;
      const newToken = currentToken && original.headers.Authorization !== `Bearer ${currentToken}`
        ? currentToken : await refreshSession();
      if (newToken && original.sessionGeneration === useAuthStore.getState().sessionGeneration) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
    }

    return Promise.reject(error);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string } } | undefined;
    if (data?.error?.message) return data.error.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
