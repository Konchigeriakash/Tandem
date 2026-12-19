import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, Layers } from 'lucide-react';
import type { ProjectStatsDTO } from '@tandem/shared';
import { Avatar } from '../../components/ui/Avatar';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';

export function DashboardPage({ projectId }: { projectId: string }) {
  const statsQuery = useQuery({
    queryKey: ['stats', projectId],
    queryFn: async () => {
      const res = await api.get<{ stats: ProjectStatsDTO }>(`/projects/${projectId}/stats`);
      return res.data.stats;
    },
  });

  if (statsQuery.isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  const stats = statsQuery.data;
  if (!stats) return null;

  const doneCount = stats.byCategory.find((c) => c.category === 'done')?.count ?? 0;
  const inProgressCount = stats.byCategory.find((c) => c.category === 'in_progress')?.count ?? 0;
  const completionPct = stats.totalTasks > 0 ? Math.round((doneCount / stats.totalTasks) * 100) : 0;
  const maxDaily = Math.max(1, ...stats.completedPerDay.map((d) => d.count));

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="tandem-section-heading">Project analytics</h2><p className="text-xs text-[var(--tandem-text-muted)]">Track delivery, team workload and progress.</p></div>
        <div className="min-w-40">
          <p className="text-xs text-[var(--tandem-text-muted)]">Overall completion <strong className="ml-2 text-[var(--tandem-text)]">{completionPct}%</strong></p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--tandem-border)]">
            <div className="h-full rounded-full bg-[var(--tandem-accent)] transition-[width]" style={{ width: `${completionPct}%` }} />
          </div>
        </div>
      </div>
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--tandem-text-muted)]">
            <span>Total tasks</span>
            <Layers className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[var(--tandem-text)]">
            {stats.totalTasks}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--tandem-text-muted)]">
            <span>In progress</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[var(--tandem-text)]">
            {inProgressCount}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--tandem-text-muted)]">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[var(--tandem-text)]">
            {doneCount}{' '}
            <span className="text-xs font-normal text-[var(--tandem-text-muted)]">
              ({completionPct}%)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--tandem-text-muted)]">
            <span>Overdue</span>
            <AlertCircle className="h-4 w-4 text-red-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[var(--tandem-text)]">
            {stats.overdueCount}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 14-day completed throughput */}
        <div className="lg:col-span-2 rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--tandem-text)]">
                Completed per day (last 14 days)
              </h3>
              <p className="text-xs text-[var(--tandem-text-muted)]">
                Aggregated by task completion timestamp
              </p>
            </div>
          </div>

          <div className="flex items-end gap-2 h-44 pt-4">
            {stats.completedPerDay.map((day) => {
              const heightPct = Math.round((day.count / maxDaily) * 100);
              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] text-[var(--tandem-text-muted)]">
                    {day.count > 0 ? day.count : ''}
                  </span>
                  <div
                    title={`${day.date}: ${day.count} completed`}
                    className="w-full rounded-t bg-blue-600/85 dark:bg-blue-500/85 transition-all min-h-[4px]"
                    style={{ height: `${Math.max(4, heightPct)}%` }}
                  />
                  <span className="font-mono text-[9px] text-[var(--tandem-text-muted)]">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Status & Priority breakdown */}
        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--tandem-text)] mb-3">Tasks by status</h3>
            <div className="space-y-2.5">
              {stats.byCategory.map((item) => {
                const pct =
                  stats.totalTasks > 0 ? Math.round((item.count / stats.totalTasks) * 100) : 0;
                const barColor =
                  item.category === 'done'
                    ? 'bg-emerald-500'
                    : item.category === 'in_progress'
                      ? 'bg-amber-500'
                      : 'bg-slate-400';
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="capitalize text-[var(--tandem-text)]">
                        {item.category.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[var(--tandem-text-muted)]">{item.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--tandem-surface-alt)] overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[var(--tandem-border)] pt-4">
            <h3 className="text-sm font-semibold text-[var(--tandem-text)] mb-3">
              Active workload per assignee
            </h3>
            {stats.workloadPerAssignee.length === 0 ? (
              <p className="text-xs text-[var(--tandem-text-muted)]">No open assigned tasks.</p>
            ) : (
              <div className="space-y-2.5">
                {stats.workloadPerAssignee.map((w) => (
                  <div key={w.userId} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar name={w.name} size="xs" />
                      <span className="truncate text-[var(--tandem-text)]">{w.name}</span>
                    </div>
                    <span className="font-mono font-semibold text-[var(--tandem-text)]">
                      {w.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
