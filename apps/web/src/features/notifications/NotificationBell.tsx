import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign, Bell, CheckCheck, Clock, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NotificationDTO } from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { api } from '../../lib/api';
import { cn, formatRelativeTime } from '../../lib/cn';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const setActiveProjectId = useUiStore((s) => s.setActiveProjectId);
  const setActiveTaskId = useUiStore((s) => s.setActiveTaskId);
  const setActiveView = useUiStore((s) => s.setActiveView);

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get<{ items: NotificationDTO[]; unreadCount: number }>(
        '/notifications',
      );
      return res.data;
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (payload: { notificationIds?: string[]; all?: boolean }) => {
      await api.post('/notifications/read', payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = query.data?.unreadCount ?? 0;
  const items = query.data?.items ?? [];

  const handleOpenItem = (item: NotificationDTO) => {
    if (!item.readAt) {
      markReadMutation.mutate({ notificationIds: [item.id] });
    }
    if (item.refs.projectId) {
      setActiveProjectId(item.refs.projectId);
      setActiveView('board');
    }
    if (item.refs.taskId) {
      setActiveTaskId(item.refs.taskId);
    }
    setOpen(false);
  };

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative flex h-8 w-8 items-center justify-center rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface)] shadow-xl z-40">
          <div className="flex items-center justify-between border-b border-[var(--tandem-border)] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[var(--tandem-text)]">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markReadMutation.mutate({ all: true })}
                className="flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
              >
                <CheckCheck className="h-3 w-3" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--tandem-border)]">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--tandem-text-muted)]">
                You are all caught up.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={cn(
                    'w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-[var(--tandem-surface-alt)] transition-colors cursor-pointer',
                    !item.readAt && 'bg-blue-500/5',
                  )}
                >
                  <div className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400">
                    {item.type === 'mention' ? (
                      <AtSign className="h-3.5 w-3.5" />
                    ) : item.type === 'due_soon' ? (
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                    ) : (
                      <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-[var(--tandem-text)]">
                      {item.type === 'mention' && (
                        <>
                          <span className="font-semibold">{item.refs.actorName}</span> mentioned you
                          on{' '}
                          <span className="font-mono font-medium">{item.refs.taskKey}</span>
                        </>
                      )}
                      {item.type === 'assignment' && (
                        <>
                          <span className="font-semibold">{item.refs.actorName}</span> assigned you
                          to <span className="font-mono font-medium">{item.refs.taskKey}</span>
                        </>
                      )}
                      {item.type === 'due_soon' && (
                        <>
                          <span className="font-mono font-medium">{item.refs.taskKey}</span> is due
                          within 24 hours
                        </>
                      )}
                    </p>
                    {item.refs.taskTitle && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--tandem-text-muted)]">
                        {item.refs.taskTitle}
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] text-[var(--tandem-text-muted)]">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                  {!item.readAt && (
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-blue-600 shrink-0" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
