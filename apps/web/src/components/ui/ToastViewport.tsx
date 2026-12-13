import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUiStore } from '../../app/uiStore';
import { cn } from '../../lib/cn';

export function ToastViewport() {
  const { toasts, dismissToast } = useUiStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-lg bg-[var(--tandem-surface)] text-[var(--tandem-text)] border-[var(--tandem-border)]',
            toast.variant === 'error' && 'border-red-500/40',
            toast.variant === 'success' && 'border-emerald-500/40',
          )}
        >
          {toast.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
          ) : toast.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[var(--tandem-text-muted)]">{toast.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
