import { create } from 'zustand';
import type { UserSummary } from '@tandem/shared';

interface AuthState {
  accessToken: string | null;
  user: UserSummary | null;
  isInitialized: boolean;
  setSession: (user: UserSummary, accessToken: string) => void;
  clearSession: () => void;
  setInitialized: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isInitialized: false,
  setSession: (user, accessToken) => set({ user, accessToken, isInitialized: true }),
  clearSession: () => set({ user: null, accessToken: null, isInitialized: true }),
  setInitialized: () => set({ isInitialized: true }),
}));
