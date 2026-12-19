import { create } from 'zustand';
import type { UserSummary } from '@tandem/shared';

interface AuthState {
  accessToken: string | null;
  user: UserSummary | null;
  isInitialized: boolean;
  sessionGeneration: number;
  renewSession: (user: UserSummary, accessToken: string) => void;
  setSession: (user: UserSummary, accessToken: string) => void;
  clearSession: () => void;
  setInitialized: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isInitialized: false,
  sessionGeneration: 0,
  setSession: (user, accessToken) => set((state) => ({ user, accessToken, isInitialized: true, sessionGeneration: state.sessionGeneration + 1 })),
  renewSession: (user, accessToken) => set({ user, accessToken, isInitialized: true }),
  clearSession: () => set((state) => ({ user: null, accessToken: null, isInitialized: true, sessionGeneration: state.sessionGeneration + 1 })),
  setInitialized: () => set({ isInitialized: true }),
}));
