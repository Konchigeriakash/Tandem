import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, CheckSquare, Paperclip } from 'lucide-react';
import type { TaskCardDTO, WorkspaceMemberDTO } from '@tandem/shared';
import { Avatar } from '../../components/ui/Avatar';
import { cn } from '../../lib/cn';

const PRIORITY_EDGE: Record<TaskCardDTO['priority'], string> = {
  urgent: 'border-l-red-500',
  high: 'border-l-amber-500',
  medium: 'border-l-blue-500',
  low: 'border-l-slate-400',
};

interface TaskCardProps {
  task: TaskCardDTO;
  membersById: Map<string, WorkspaceMemberDTO>;
  canEdit: boolean;
  onSelect: (taskId: string) => void;
  isOverlay?: boolean;
}

export function TaskCard({
  task,
  membersById,
  canEdit,
  onSelect,
  isOverlay = false,
}: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: !canEdit || isOverlay,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue =
    task.dueDate !== null &&
    task.completedAt === null &&
    new Date(task.dueDate).getTime() < Date.now();

  const assignees = task.assigneeIds
    .map((id) => membersById.get(id))
    .filter((m): m is WorkspaceMemberDTO => Boolean(m));

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      data-testid={`task-card-${task.key}`}
      onClick={() => onSelect(task.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isDragging) {
          e.preventDefault();
          onSelect(task.id);
          return;
        }
        listeners?.onKeyDown?.(e);
      }}
      className={cn(
        'group rounded-lg border border-[var(--tandem-border)] border-l-[3px] bg-[var(--tandem-surface)] p-3 text-left transition-colors select-none cursor-pointer hover:border-blue-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
        PRIORITY_EDGE[task.priority],
        isDragging && 'opacity-35',
        isOverlay && 'shadow-xl ring-1 ring-blue-500/40 cursor-grabbing',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-medium text-[var(--tandem-text-muted)]">
          {task.key}
        </span>
        <span className="text-[10px] font-medium capitalize text-[var(--tandem-text-muted)]">
          {task.priority}
        </span>
      </div>

      <p className="mt-1.5 text-[13px] font-medium leading-snug text-[var(--tandem-text)]">
        {task.title}
      </p>

      {task.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 3).map((label) => (
            <span
              key={label.name}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-[var(--tandem-surface-alt)] text-[var(--tandem-text-muted)]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: label.color }}
              />
              {label.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-[11px] text-[var(--tandem-text-muted)]">
          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                isOverdue && 'font-medium text-red-600 dark:text-red-400',
              )}
            >
              <Calendar className="h-3 w-3" />
              {new Date(task.dueDate).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          )}
          {task.checklistCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              {task.checklistCompletedCount}/{task.checklistCount}
            </span>
          )}
          {task.attachmentCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3 w-3" />
              {task.attachmentCount}
            </span>
          )}
        </div>

        {assignees.length > 0 && (
          <div className="flex -space-x-1.5">
            {assignees.slice(0, 3).map((m) => (
              <Avatar key={m.userId} name={m.name} size="xs" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
