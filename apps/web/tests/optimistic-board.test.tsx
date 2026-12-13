import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardResponseDTO, TaskDetailDTO } from '@tandem/shared';
import { useUiStore } from '../src/app/uiStore';
import { BoardPage } from '../src/features/board/BoardPage';
import { useMoveTaskMutation } from '../src/features/board/useBoardMutations';
import { TaskDrawer } from '../src/features/task-drawer/TaskDrawer';
import { api } from '../src/lib/api';

function makeBoardFixture(): BoardResponseDTO {
  const now = new Date().toISOString();
  return {
    project: {
      id: 'proj-1',
      workspaceId: 'ws-1',
      name: 'Web App',
      key: 'WEB',
      taskCounter: 2,
      archived: false,
      createdAt: now,
    },
    role: 'member',
    columns: [
      { id: 'col-1', projectId: 'proj-1', name: 'To Do', position: 'a0', category: 'todo' },
      { id: 'col-2', projectId: 'proj-1', name: 'Done', position: 'a1', category: 'done' },
    ],
    tasks: [
      {
        id: 'task-1',
        projectId: 'proj-1',
        columnId: 'col-1',
        number: 1,
        key: 'WEB-1',
        title: 'Write tests',
        assigneeIds: ['u-1'],
        reporterId: 'u-1',
        priority: 'high',
        labels: [],
        dueDate: null,
        position: 'a0',
        version: 1,
        completedAt: null,
        checklistCount: 0,
        checklistCompletedCount: 0,
        attachmentCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-2',
        projectId: 'proj-1',
        columnId: 'col-2',
        number: 2,
        key: 'WEB-2',
        title: 'Deploy cluster',
        assigneeIds: [],
        reporterId: 'u-1',
        priority: 'low',
        labels: [],
        dueDate: null,
        position: 'a0',
        version: 1,
        completedAt: now,
        checklistCount: 0,
        checklistCompletedCount: 0,
        attachmentCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    members: [
      {
        userId: 'u-1',
        name: 'Alex Rivera',
        email: 'alex@tandem.dev',
        role: 'owner',
        joinedAt: now,
      },
    ],
  };
}

describe('Board optimistic move, filtering & conflict resolution UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useUiStore.setState({
      toasts: [],
      filters: { q: '', assignee: '', priority: '', due: '', label: '' },
    });
  });

  it('applies optimistic move immediately and rolls back with toast on API error', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    queryClient.setQueryData(['board', 'proj-1'], makeBoardFixture());

    let rejectApi!: (err: Error) => void;
    vi.spyOn(api, 'patch').mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectApi = reject;
        }),
    );

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTaskMutation('proj-1'), { wrapper });

    act(() => {
      result.current.mutate({
        taskId: 'task-1',
        toColumnId: 'col-2',
        targetIndex: 0,
        beforeTaskId: null,
        afterTaskId: null,
      });
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<BoardResponseDTO>(['board', 'proj-1']);
      expect(cached?.tasks.find((t) => t.id === 'task-1')?.columnId).toBe('col-2');
    });

    await act(async () => {
      rejectApi(new Error('Network failure'));
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<BoardResponseDTO>(['board', 'proj-1']);
      expect(cached?.tasks.find((t) => t.id === 'task-1')?.columnId).toBe('col-1');
      expect(useUiStore.getState().toasts.some((t) => t.variant === 'error')).toBe(true);
    });
  });

  it('renders BoardPage columns/cards and filters by search query', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.spyOn(api, 'get').mockResolvedValue({ data: makeBoardFixture() });

    render(
      <QueryClientProvider client={queryClient}>
        <BoardPage projectId="proj-1" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Write tests')).toBeInTheDocument();
    expect(screen.getByText('Deploy cluster')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Filter tasks...');
    fireEvent.change(searchInput, { target: { value: 'Deploy' } });

    expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    expect(screen.getByText('Deploy cluster')).toBeInTheDocument();
  });

  it('displays conflict banner on 409 version conflict and loads latest document', async () => {
    const initialDetail: TaskDetailDTO = {
      ...makeBoardFixture().tasks[0],
      description: 'Old description',
      checklist: [],
      attachments: [],
      lastEditedBy: null,
    };
    const latestDetail: TaskDetailDTO = {
      ...initialDetail,
      title: 'Updated by Priya',
      version: 2,
      lastEditedBy: { id: 'u-2', name: 'Priya Nair', email: 'priya@acme.com' },
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/tasks/task-1') return { data: { task: initialDetail } };
      if (url === '/tasks/task-1/comments') return { data: { items: [], nextCursor: null } };
      return { data: { items: [], nextCursor: null } };
    });

    const conflictErr = new axios.AxiosError('Conflict', '409', undefined, undefined, {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: {} as never,
      data: {
        error: {
          code: 'VERSION_CONFLICT',
          message: 'Updated by Priya Nair, review changes',
          details: { latest: latestDetail },
        },
      },
    });
    vi.spyOn(api, 'patch').mockRejectedValue(conflictErr);

    render(
      <QueryClientProvider client={queryClient}>
        <TaskDrawer
          taskId="task-1"
          projectId="proj-1"
          members={makeBoardFixture().members}
          role="member"
          onClose={() => undefined}
        />
      </QueryClientProvider>,
    );

    const titleInput = await screen.findByLabelText('Task title');
    fireEvent.change(titleInput, { target: { value: 'My conflicting edit' } });
    fireEvent.blur(titleInput);

    expect(await screen.findByRole('alert')).toHaveTextContent('Priya Nair');

    fireEvent.click(screen.getByRole('button', { name: /load latest/i }));

    await waitFor(() => {
      expect(screen.getByLabelText('Task title')).toHaveValue('Updated by Priya');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
