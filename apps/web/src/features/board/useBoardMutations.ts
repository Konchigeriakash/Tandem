import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BoardResponseDTO,
  ColumnCategory,
  ColumnDTO,
  CreateColumnInput,
  CreateTaskInput,
  MoveTaskInput,
  TaskCardDTO,
  TaskDetailDTO,
  UpdateColumnInput,
} from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { api, getApiErrorMessage } from '../../lib/api';
import { registerClientMutation } from '../../lib/socket';

export function useBoardQuery(projectId: string | null) {
  return useQuery({
    queryKey: ['board', projectId],
    queryFn: async () => {
      const res = await api.get<BoardResponseDTO>(`/projects/${projectId}/board`);
      return res.data;
    },
    enabled: Boolean(projectId),
  });
}

export interface OptimisticMoveVariables extends MoveTaskInput {
  taskId: string;
  targetIndex: number;
}

function buildOptimisticPosition(
  targetColumnTasks: TaskCardDTO[],
  targetIndex: number,
): string {
  const before = targetIndex > 0 ? targetColumnTasks[targetIndex - 1] : undefined;
  const after = targetIndex < targetColumnTasks.length ? targetColumnTasks[targetIndex] : undefined;
  if (!before && !after) return 'a0';
  if (!before && after) return `${after.position.slice(0, -1)}0`;
  if (before && !after) return `${before.position}z`;
  return `${before!.position}m`;
}

export function useMoveTaskMutation(projectId: string) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  return useMutation({
    mutationFn: async ({ taskId, toColumnId, beforeTaskId, afterTaskId, clientMutationId }: OptimisticMoveVariables) => {
      const res = await api.patch<{ task: TaskCardDTO }>(`/tasks/${taskId}/move`, {
        toColumnId,
        beforeTaskId: beforeTaskId ?? null,
        afterTaskId: afterTaskId ?? null,
        clientMutationId,
      });
      return res.data.task;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ['board', projectId] });
      const previous = queryClient.getQueryData<BoardResponseDTO>(['board', projectId]);

      if (previous) {
        const movingTask = previous.tasks.find((t) => t.id === vars.taskId);
        if (movingTask) {
          const remaining = previous.tasks.filter((t) => t.id !== vars.taskId);
          const targetColTasks = remaining
            .filter((t) => t.columnId === vars.toColumnId)
            .sort((a, b) => a.position.localeCompare(b.position));

          const clampedIndex = Math.max(0, Math.min(vars.targetIndex, targetColTasks.length));
          const optimisticPos = buildOptimisticPosition(targetColTasks, clampedIndex);
          const targetCol = previous.columns.find((c) => c.id === vars.toColumnId);

          const updatedTask: TaskCardDTO = {
            ...movingTask,
            columnId: vars.toColumnId,
            position: optimisticPos,
            completedAt:
              targetCol?.category === 'done'
                ? movingTask.completedAt ?? new Date().toISOString()
                : targetCol
                  ? null
                  : movingTask.completedAt,
          };

          targetColTasks.splice(clampedIndex, 0, updatedTask);
          const otherTasks = remaining.filter((t) => t.columnId !== vars.toColumnId);

          queryClient.setQueryData<BoardResponseDTO>(['board', projectId], {
            ...previous,
            tasks: [...otherTasks, ...targetColTasks],
          });
        }
      }

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['board', projectId], context.previous);
      }
      pushToast({
        title: 'Move reverted',
        description: getApiErrorMessage(err, 'Could not save task position'),
        variant: 'error',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['stats', projectId] });
    },
  });
}

export function useCreateTaskMutation(projectId: string) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  return useMutation({
    mutationFn: async (input: Omit<CreateTaskInput, 'clientMutationId'>) => {
      const clientMutationId = registerClientMutation();
      const res = await api.post<{ task: TaskDetailDTO }>(`/projects/${projectId}/tasks`, {
        ...input,
        clientMutationId,
      });
      return res.data.task;
    },
    onSuccess: (task) => {
      queryClient.setQueryData<BoardResponseDTO>(['board', projectId], (old) => {
        if (!old) return old;
        if (old.tasks.some((t) => t.id === task.id)) return old;
        return { ...old, tasks: [...old.tasks, task] };
      });
      void queryClient.invalidateQueries({ queryKey: ['stats', projectId] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not create task',
        description: getApiErrorMessage(err),
        variant: 'error',
      });
    },
  });
}

export function useColumnMutations(projectId: string) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const createColumn = useMutation({
    mutationFn: async (input: CreateColumnInput) => {
      const res = await api.post<{ column: ColumnDTO }>(`/projects/${projectId}/columns`, input);
      return res.data.column;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
      pushToast({ title: 'Column added', variant: 'success' });
    },
    onError: (err) => {
      pushToast({ title: 'Failed to add column', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const updateColumn = useMutation({
    mutationFn: async ({
      columnId,
      ...input
    }: UpdateColumnInput & { columnId: string; category?: ColumnCategory }) => {
      const res = await api.patch<{ column: ColumnDTO }>(`/columns/${columnId}`, input);
      return res.data.column;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['stats', projectId] });
    },
    onError: (err) => {
      pushToast({ title: 'Failed to update column', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const deleteColumn = useMutation({
    mutationFn: async (columnId: string) => {
      await api.delete(`/columns/${columnId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
      pushToast({ title: 'Column deleted' });
    },
    onError: (err) => {
      pushToast({ title: 'Cannot delete column', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  return { createColumn, updateColumn, deleteColumn };
}
