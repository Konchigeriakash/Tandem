import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ColumnDTO, TaskCardDTO, WorkspaceMemberDTO } from '@tandem/shared';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { TaskCard } from './TaskCard';

const CATEGORY_DOT: Record<ColumnDTO['category'], string> = {
  todo: 'bg-slate-400',
  in_progress: 'bg-amber-500',
  done: 'bg-emerald-500',
};

interface KanbanColumnProps {
  column: ColumnDTO;
  tasks: TaskCardDTO[];
  membersById: Map<string, WorkspaceMemberDTO>;
  canEditTasks: boolean;
  canManageColumns: boolean;
  onSelectTask: (taskId: string) => void;
  onCreateTask: (columnId: string, title: string) => Promise<void>;
  onDeleteColumn: (columnId: string) => void;
}

export function KanbanColumn({
  column,
  tasks,
  membersById,
  canEditTasks,
  canManageColumns,
  onSelectTask,
  onCreateTask,
  onDeleteColumn,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const overWip = Boolean(column.wipLimit && tasks.length > column.wipLimit);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onCreateTask(column.id, trimmed);
      setNewTitle('');
      setAdding(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      ref={setNodeRef}
      data-testid={`column-${column.id}`}
      aria-label={column.name}
      className={cn(
        'flex w-[308px] shrink-0 flex-col rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] max-h-full transition-colors',
        isOver && 'border-blue-500/60 bg-blue-500/5',
      )}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--tandem-border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn('h-2 w-2 rounded-full shrink-0', CATEGORY_DOT[column.category])} />
          <h3 className="truncate text-xs font-semibold text-[var(--tandem-text)]">{column.name}</h3>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 font-mono text-[11px] font-medium',
              overWip
                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                : 'bg-[var(--tandem-surface)] text-[var(--tandem-text-muted)]',
            )}
          >
            {tasks.length}
            {column.wipLimit ? `/${column.wipLimit}` : ''}
          </span>
        </div>

        {canManageColumns && (
          <div className="relative">
            <button
              type="button"
              aria-label={`Column options for ${column.name}`}
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded p-1 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-36 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] py-1 shadow-lg z-20">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDeleteColumn(column.id);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete column
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-[120px]">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              membersById={membersById}
              canEdit={canEditTasks}
              onSelect={onSelectTask}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && !adding && (
          <div className="rounded-lg border border-dashed border-[var(--tandem-border)] py-6 text-center text-[11px] text-[var(--tandem-text-muted)]">
            No tasks here
          </div>
        )}
      </div>

      {canEditTasks && (
        <div className="border-t border-[var(--tandem-border)] p-2">
          {adding ? (
            <form onSubmit={handleAdd} className="space-y-2">
              <input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Task title..."
                className="w-full rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2.5 py-1.5 text-xs text-[var(--tandem-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
              />
              <div className="flex items-center gap-1.5">
                <Button type="submit" size="sm" disabled={submitting || !newTitle.trim()}>
                  {submitting ? 'Adding...' : 'Add task'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setAdding(false);
                    setNewTitle('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add task
            </button>
          )}
        </div>
      )}
    </section>
  );
}
