import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Columns3, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  COLUMN_CATEGORIES,
  PRIORITIES,
  ROLE_RANK,
  type ColumnCategory,
  type Priority,
  type TaskCardDTO,
} from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { registerClientMutation } from '../../lib/socket';
import { KanbanColumn } from './KanbanColumn';
import { TaskCard } from './TaskCard';
import {
  useBoardQuery,
  useColumnMutations,
  useCreateTaskMutation,
  useMoveTaskMutation,
} from './useBoardMutations';

export function BoardPage({ projectId }: { projectId: string }) {
  const filters = useUiStore((s) => s.filters);
  const setFilter = useUiStore((s) => s.setFilter);
  const resetFilters = useUiStore((s) => s.resetFilters);
  const setActiveTaskId = useUiStore((s) => s.setActiveTaskId);

  const boardQuery = useBoardQuery(projectId);
  const moveTaskMutation = useMoveTaskMutation(projectId);
  const createTaskMutation = useCreateTaskMutation(projectId);
  const { createColumn, deleteColumn } = useColumnMutations(projectId);

  const [activeDragTask, setActiveDragTask] = useState<TaskCardDTO | null>(null);
  const [addColOpen, setAddColOpen] = useState(false);
  const [colName, setColName] = useState('');
  const [colCategory, setColCategory] = useState<ColumnCategory>('todo');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const board = boardQuery.data;

  const membersById = useMemo(
    () => new Map((board?.members ?? []).map((m) => [m.userId, m])),
    [board?.members],
  );

  const filteredTasks = useMemo(() => {
    if (!board) return [];
    const now = Date.now();
    const in48h = now + 48 * 60 * 60 * 1000;
    const q = filters.q.trim().toLowerCase();

    return board.tasks.filter((task) => {
      if (q && !task.title.toLowerCase().includes(q) && !task.key.toLowerCase().includes(q)) {
        return false;
      }
      if (filters.assignee && !task.assigneeIds.includes(filters.assignee)) {
        return false;
      }
      if (filters.priority && task.priority !== filters.priority) {
        return false;
      }
      if (filters.due === 'overdue') {
        if (!task.dueDate || task.completedAt || new Date(task.dueDate).getTime() >= now) {
          return false;
        }
      } else if (filters.due === 'soon') {
        if (
          !task.dueDate ||
          task.completedAt ||
          new Date(task.dueDate).getTime() < now ||
          new Date(task.dueDate).getTime() > in48h
        ) {
          return false;
        }
      } else if (filters.due === 'none') {
        if (task.dueDate !== null) return false;
      }
      if (filters.label && !task.labels.some((l) => l.name === filters.label)) {
        return false;
      }
      return true;
    });
  }, [board, filters]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, TaskCardDTO[]>();
    for (const col of board?.columns ?? []) {
      map.set(col.id, []);
    }
    for (const task of filteredTasks) {
      const list = map.get(task.columnId);
      if (list) list.push(task);
    }
    for (const list of map.values()) {
      list.sort((a, b) =>
        a.position === b.position ? a.id.localeCompare(b.id) : a.position < b.position ? -1 : 1,
      );
    }
    return map;
  }, [board?.columns, filteredTasks]);

  const allLabels = useMemo(() => {
    const names = new Set<string>();
    for (const t of board?.tasks ?? []) {
      for (const l of t.labels) names.add(l.name);
    }
    return Array.from(names);
  }, [board?.tasks]);

  const hasActiveFilters = Boolean(
    filters.q || filters.assignee || filters.priority || filters.due || filters.label,
  );

  if (boardQuery.isLoading) {
    return (
      <div className="flex gap-4 p-6 overflow-x-auto">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[460px] w-[308px] shrink-0 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!board) {
    return (
      <div className="p-6 text-sm text-[var(--tandem-text-muted)]">
        Unable to load board data.
      </div>
    );
  }

  const canEditTasks = ROLE_RANK[board.role] >= ROLE_RANK.member;
  const canManageColumns = ROLE_RANK[board.role] >= ROLE_RANK.admin;

  const handleDragStart = (event: DragStartEvent) => {
    const task = board.tasks.find((t) => t.id === String(event.active.id));
    if (task) setActiveDragTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragTask(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const movingTask = board.tasks.find((t) => t.id === activeId);
    if (!movingTask) return;

    let toColumnId: string;
    let targetTasks: TaskCardDTO[];
    let targetIndex: number;

    if (overId.startsWith('col:')) {
      toColumnId = overId.slice(4);
      targetTasks = board.tasks
        .filter((t) => t.columnId === toColumnId && t.id !== activeId)
        .sort((a, b) =>
          a.position === b.position ? a.id.localeCompare(b.id) : a.position < b.position ? -1 : 1,
        );
      targetIndex = targetTasks.length;
    } else {
      const overTask = board.tasks.find((t) => t.id === overId);
      if (!overTask) return;
      toColumnId = overTask.columnId;
      targetTasks = board.tasks
        .filter((t) => t.columnId === toColumnId && t.id !== activeId)
        .sort((a, b) =>
          a.position === b.position ? a.id.localeCompare(b.id) : a.position < b.position ? -1 : 1,
        );
      const overIdx = targetTasks.findIndex((t) => t.id === overId);
      targetIndex = overIdx === -1 ? targetTasks.length : overIdx;
    }

    const beforeTask = targetIndex > 0 ? targetTasks[targetIndex - 1] : null;
    const afterTask = targetIndex < targetTasks.length ? targetTasks[targetIndex] : null;

    moveTaskMutation.mutate({
      taskId: activeId,
      toColumnId,
      beforeTaskId: beforeTask?.id ?? null,
      afterTaskId: afterTask?.id ?? null,
      targetIndex,
      clientMutationId: registerClientMutation(),
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="tandem-section-heading">Project board</h2>
          <p className="text-xs text-[var(--tandem-text-muted)]">{board.tasks.length} tasks across {board.columns.length} columns</p>
        </div>
        {hasActiveFilters && <span className="text-xs text-[var(--tandem-text-muted)]">Showing {filteredTasks.length} matching tasks</span>}
      </div>
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tandem-text-muted)]" />
            <input
              value={filters.q}
              onChange={(e) => setFilter('q', e.target.value)}
              placeholder="Filter tasks..."
              className="h-8 w-48 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] pl-8 pr-2.5 text-xs text-[var(--tandem-text)] placeholder:text-[var(--tandem-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
            />
          </div>

          <select
            aria-label="Filter by assignee"
            value={filters.assignee}
            onChange={(e) => setFilter('assignee', e.target.value)}
            className="h-8 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 text-xs text-[var(--tandem-text)]"
          >
            <option value="">All assignees</option>
            {board.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(e) => setFilter('priority', e.target.value as Priority | '')}
            className="h-8 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 text-xs text-[var(--tandem-text)] capitalize"
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by due date"
            value={filters.due}
            onChange={(e) =>
              setFilter('due', e.target.value as 'overdue' | 'soon' | 'none' | '')
            }
            className="h-8 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 text-xs text-[var(--tandem-text)]"
          >
            <option value="">Any due date</option>
            <option value="overdue">Overdue</option>
            <option value="soon">Due within 48h</option>
            <option value="none">No due date</option>
          </select>

          {allLabels.length > 0 && (
            <select
              aria-label="Filter by label"
              value={filters.label}
              onChange={(e) => setFilter('label', e.target.value)}
              className="h-8 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 text-xs text-[var(--tandem-text)]"
            >
              <option value="">All labels</option>
              {allLabels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}

          {hasActiveFilters && (
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        {canManageColumns && (
          <Button size="sm" variant="secondary" onClick={() => setAddColOpen(true)}>
            <Columns3 className="h-3.5 w-3.5" />
            Add column
          </Button>
        )}
      </div>

      {/* Kanban Lanes */}
      <div className="tandem-board-rail flex-1 overflow-x-auto overflow-y-hidden p-5">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex h-full items-start gap-4">
            {board.columns.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={tasksByColumn.get(col.id) ?? []}
                membersById={membersById}
                canEditTasks={canEditTasks}
                canManageColumns={canManageColumns}
                onSelectTask={(id) => setActiveTaskId(id)}
                onCreateTask={async (columnId, title) => {
                  await createTaskMutation.mutateAsync({
                    columnId,
                    title,
                    description: '',
                    assigneeIds: [],
                    priority: 'medium',
                    labels: [],
                    checklist: [],
                  });
                }}
                onDeleteColumn={(id) => deleteColumn.mutate(id)}
              />
            ))}

            {canManageColumns && (
              <button
                type="button"
                onClick={() => setAddColOpen(true)}
                className="flex h-11 w-[260px] shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--tandem-border)] text-xs font-medium text-[var(--tandem-text-muted)] hover:border-blue-500/50 hover:text-[var(--tandem-text)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add column
              </button>
            )}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <TaskCard
                task={activeDragTask}
                membersById={membersById}
                canEdit={false}
                onSelect={() => undefined}
                isOverlay
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <Dialog
        open={addColOpen}
        onClose={() => setAddColOpen(false)}
        title="New column"
        description="Columns map to Todo, In Progress, or Done categories for analytics."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!colName.trim()) return;
            await createColumn.mutateAsync({ name: colName.trim(), category: colCategory });
            setColName('');
            setAddColOpen(false);
          }}
          className="space-y-4"
        >
          <Input
            label="Column name"
            placeholder="Code Review"
            value={colName}
            onChange={(e) => setColName(e.target.value)}
            autoFocus
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--tandem-text-muted)]">
              Category
            </label>
            <select
              value={colCategory}
              onChange={(e) => setColCategory(e.target.value as ColumnCategory)}
              className="h-9 w-full rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-3 text-sm text-[var(--tandem-text)]"
            >
              {COLUMN_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddColOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createColumn.isPending || !colName.trim()}>
              {createColumn.isPending ? 'Adding...' : 'Create column'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
