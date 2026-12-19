import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[var(--tandem-text-muted)]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full h-9 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-3 text-sm text-[var(--tandem-text)] placeholder:text-[var(--tandem-text-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 focus:border-blue-500 transition-colors',
            error && 'border-red-500 focus:ring-red-500/30',
            className,
          )}
          {...props}
        />
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';
