import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../src/features/auth/authStore';
import { refreshSession } from '../src/lib/api';

const user = { id: 'user-1', name: 'First', email: 'first@example.test', avatarUrl: null };
const second = { id: 'user-2', name: 'Second', email: 'second@example.test', avatarUrl: null };

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().clearSession();
});

describe('refresh lifecycle', () => {
  it('coalesces simultaneous refresh calls in one tab', async () => {
    useAuthStore.getState().setSession(user, 'old');
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { user, accessToken: 'new' } });
    const results = await Promise.all([refreshSession(), refreshSession()]);
    expect(results).toEqual(['new', 'new']);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('ignores a stale refresh response after switching accounts', async () => {
    useAuthStore.getState().setSession(user, 'old');
    let resolve!: (value: { data: { user: typeof user; accessToken: string } }) => void;
    vi.spyOn(axios, 'post').mockImplementation(() => new Promise((done) => { resolve = done; }));
    const pending = refreshSession();
    useAuthStore.getState().setSession(second, 'current');
    resolve({ data: { user, accessToken: 'stale' } });
    expect(await pending).toBeNull();
    expect(useAuthStore.getState().user?.id).toBe(second.id);
    expect(useAuthStore.getState().accessToken).toBe('current');
  });
});
