import { cn, getInitials } from '../../lib/cn';

const PALETTE = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-600 text-white',
  'bg-indigo-600 text-white',
  'bg-rose-600 text-white',
  'bg-teal-600 text-white',
];

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

interface AvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function Avatar({ name, size = 'sm', className }: AvatarProps) {
  return (
    <span
      title={name}
      className={cn(
        'inline-flex items-center justify-center rounded-full font-semibold select-none shrink-0 ring-2 ring-[var(--tandem-surface)]',
        pickColor(name),
        size === 'xs' && 'h-5 w-5 text-[10px]',
        size === 'sm' && 'h-6 w-6 text-[11px]',
        size === 'md' && 'h-8 w-8 text-xs',
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
