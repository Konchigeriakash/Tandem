import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--tandem-border)] bg-[var(--tandem-surface)]/60 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-[var(--tandem-text-muted)]">{icon}</div>}
      <h3 className="text-sm font-semibold text-[var(--tandem-text)]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--tandem-text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
