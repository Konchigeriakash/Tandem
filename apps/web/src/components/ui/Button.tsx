import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#0d1017]',
        variant === 'primary' &&
          'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500',
        variant === 'secondary' &&
          'border border-[var(--tandem-border)] bg-[var(--tandem-surface)] text-[var(--tandem-text)] hover:bg-[var(--tandem-surface-alt)]',
        variant === 'ghost' &&
          'text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] hover:bg-[var(--tandem-surface-alt)]',
        variant === 'danger' &&
          'bg-red-600 text-white hover:bg-red-700',
        size === 'sm' && 'h-7 px-2.5 text-xs',
        size === 'md' && 'h-9 px-3.5 text-sm',
        size === 'lg' && 'h-10 px-4 text-sm',
        className,
      )}
      {...props}
    />
  );
}
