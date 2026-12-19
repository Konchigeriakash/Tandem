import { create } from 'zustand';
import type { Priority } from '@tandem/shared';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'error' | 'success';
}

export interface BoardFilters {
  q: string;
  assignee: string;
  priority: Priority | '';
  due: 'overdue' | 'soon' | 'none' | '';
  label: string;
}

interface UiState {
  theme: 'light' | 'dark';
  activeWorkspaceId: string | null;
  activeProjectId: string | null;
  activeTaskId: string | null;
  activeView: 'board' | 'dashboard';
  commandPaletteOpen: boolean;
  membersModalOpen: boolean;
  createWorkspaceOpen: boolean;
  createProjectOpen: boolean;
  sidebarOpen: boolean;
  filters: BoardFilters;
  toasts: ToastItem[];
  toggleTheme: () => void;
  setActiveWorkspaceId: (id: string | null) => void;
  setActiveProjectId: (id: string | null) => void;
  setActiveTaskId: (id: string | null) => void;
  setActiveView: (view: 'board' | 'dashboard') => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setMembersModalOpen: (open: boolean) => void;
  setCreateWorkspaceOpen: (open: boolean) => void;
  setCreateProjectOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  setFilter: <K extends keyof BoardFilters>(key: K, value: BoardFilters[K]) => void;
  resetFilters: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

const initialTheme: 'light' | 'dark' = safeGetItem('tandem_theme') === 'dark' ? 'dark' : 'light';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialTheme === 'dark');
}

const defaultFilters: BoardFilters = {
  q: '',
  assignee: '',
  priority: '',
  due: '',
  label: '',
};

export const useUiStore = create<UiState>((set) => ({
  theme: initialTheme,
  activeWorkspaceId: safeGetItem('tandem_workspace'),
  activeProjectId: safeGetItem('tandem_project'),
  activeTaskId: null,
  activeView: safeGetItem('tandem_view') === 'dashboard' ? 'dashboard' : 'board',
  commandPaletteOpen: false,
  membersModalOpen: false,
  createWorkspaceOpen: false,
  createProjectOpen: false,
  sidebarOpen: false,
  filters: { ...defaultFilters },
  toasts: [],
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      safeSetItem('tandem_theme', next);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      return { theme: next };
    }),
  setActiveWorkspaceId: (id) => {
    if (id) safeSetItem('tandem_workspace', id);
    else safeRemoveItem('tandem_workspace');
    set({ activeWorkspaceId: id, activeProjectId: null, activeTaskId: null });
  },
  setActiveProjectId: (id) => {
    if (id) safeSetItem('tandem_project', id);
    else safeRemoveItem('tandem_project');
    set({ activeProjectId: id, activeTaskId: null });
  },
  setActiveTaskId: (id) => set({ activeTaskId: id }),
  setActiveView: (view) => {
    safeSetItem('tandem_view', view);
    set({ activeView: view });
  },
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setMembersModalOpen: (open) => set({ membersModalOpen: open }),
  setCreateWorkspaceOpen: (open) => set({ createWorkspaceOpen: open }),
  setCreateProjectOpen: (open) => set({ createProjectOpen: open }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setFilter: (key, value) => set((s) => ({ filters: { ...s.filters, [key]: value } })),
  resetFilters: () => set({ filters: { ...defaultFilters } }),
  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
