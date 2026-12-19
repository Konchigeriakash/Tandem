import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  AlertTriangle,
  AtSign,
  Check,
  CheckSquare,
  Download,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  PRIORITIES,
  ROLE_RANK,
  SOCKET_EVENTS,
  type ActivityDTO,
  type BoardResponseDTO,
  type ChecklistItem,
  type CommentDTO,
  type PaginatedResponse,
  type Priority,
  type Role,
  type TaskDetailDTO,
  type TaskLabel,
  type WorkspaceMemberDTO,
} from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { api, getApiErrorMessage } from '../../lib/api';
import { cn, formatRelativeTime } from '../../lib/cn';
import { getSocket, registerClientMutation, useRealtimeStore } from '../../lib/socket';

interface TaskDrawerProps {
  taskId: string | null;
  projectId: string;
  members: WorkspaceMemberDTO[];
  role: Role;
  onClose: () => void;
}

const LABEL_COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED', '#0891B2'];
const EMPTY_TYPING: Array<{ userId: string; name: string }> = [];

export function TaskDrawer({ taskId, projectId, members, role, onClose }: TaskDrawerProps) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const typingUsers = useRealtimeStore((s) =>
    taskId ? s.typingByTask[taskId] ?? EMPTY_TYPING : EMPTY_TYPING,
  );

  const canEdit = ROLE_RANK[role] >= ROLE_RANK.member;

  const taskQuery = useQuery({
    queryKey: ['task', taskId],
    queryFn: async () => {
      const res = await api.get<{ task: TaskDetailDTO }>(`/tasks/${taskId}`);
      return res.data.task;
    },
    enabled: Boolean(taskId),
  });

  const commentsQuery = useQuery({
    queryKey: ['comments', taskId],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<CommentDTO>>(`/tasks/${taskId}/comments`);
      return res.data;
    },
    enabled: Boolean(taskId),
  });

  const activityQuery = useQuery({
    queryKey: ['activity', projectId, taskId],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<ActivityDTO>>(
        `/projects/${projectId}/activity`,
        { params: { taskId, limit: 30 } },
      );
      return res.data;
    },
    enabled: Boolean(taskId),
  });

  const task = taskQuery.data;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [descMode, setDescMode] = useState<'edit' | 'preview'>('preview');
  const [conflictLatest, setConflictLatest] = useState<TaskDetailDTO | null>(null);
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');

  // Checklist & label inputs
  const [newCheckText, setNewCheckText] = useState('');
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState(LABEL_COLORS[0]);

  // Comment + @mention state
  const [commentBody, setCommentBody] = useState('');
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [showMentions, setShowMentions] = useState(false);
  const typingTimeoutRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setConflictLatest(null);
    }
  }, [task?.id, task?.version]);

  useEffect(() => {
    if (!taskId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [taskId, onClose]);

  const membersById = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  const patchTaskMutation = useMutation({
    mutationFn: async (patch: {
      title?: string;
      description?: string;
      priority?: Priority;
      assigneeIds?: string[];
      dueDate?: string | null;
      labels?: TaskLabel[];
      checklist?: ChecklistItem[];
      version: number;
    }) => {
      const clientMutationId = registerClientMutation();
      const res = await api.patch<{ task: TaskDetailDTO }>(`/tasks/${taskId}`, {
        ...patch,
        clientMutationId,
      });
      return res.data.task;
    },
    onSuccess: (updated) => {
      setConflictLatest(null);
      queryClient.setQueryData(['task', updated.id], updated);
      queryClient.setQueryData<BoardResponseDTO>(['board', projectId], (old) =>
        old
          ? {
              ...old,
              tasks: old.tasks.map((t) => (t.id === updated.id ? updated : t)),
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['activity', projectId, taskId] });
      void queryClient.invalidateQueries({ queryKey: ['stats', projectId] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const data = err.response.data as {
          error?: { message?: string; details?: { latest?: TaskDetailDTO } };
        };
        if (data.error?.details?.latest) {
          setConflictLatest(data.error.details.latest);
        }
        pushToast({
          title: 'Edit conflict detected',
          description: data.error?.message || 'Someone else updated this task.',
          variant: 'error',
        });
        return;
      }
      pushToast({
        title: 'Update failed',
        description: getApiErrorMessage(err),
        variant: 'error',
      });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/tasks/${taskId}`);
    },
    onSuccess: () => {
      queryClient.setQueryData<BoardResponseDTO>(['board', projectId], (old) =>
        old ? { ...old, tasks: old.tasks.filter((t) => t.id !== taskId) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['stats', projectId] });
      pushToast({ title: 'Task deleted' });
      onClose();
    },
    onError: (err) => {
      pushToast({ title: 'Could not delete task', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post(`/tasks/${taskId}/attachments`, form);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['activity', projectId, taskId] });
      pushToast({ title: 'Attachment uploaded', variant: 'success' });
    },
    onError: (err) => {
      pushToast({ title: 'Upload failed', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async (attachmentId: string) => {
      await api.delete(`/tasks/${taskId}/attachments/${attachmentId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['board', projectId] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: async () => {
      const clientMutationId = registerClientMutation();
      const res = await api.post<{ comment: CommentDTO }>(`/tasks/${taskId}/comments`, {
        body: commentBody.trim(),
        mentions: mentionIds,
        clientMutationId,
      });
      return res.data.comment;
    },
    onSuccess: (comment) => {
      setCommentBody('');
      setMentionIds([]);
      setShowMentions(false);
      getSocket()?.emit(SOCKET_EVENTS.TYPING_STOP, { projectId, taskId });
      queryClient.setQueryData<PaginatedResponse<CommentDTO>>(['comments', taskId], (old) => {
        if (!old) return { items: [comment], nextCursor: null };
        if (old.items.some((c) => c.id === comment.id)) return old;
        return { ...old, items: [...old.items, comment] };
      });
      void queryClient.invalidateQueries({ queryKey: ['activity', projectId, taskId] });
    },
    onError: (err) => {
      pushToast({ title: 'Comment failed', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  if (!taskId) return null;

  const saveTitleIfChanged = () => {
    if (!task || !canEdit) return;
    const trimmed = title.trim();
    if (!trimmed || trimmed === task.title) return;
    patchTaskMutation.mutate({ title: trimmed, version: task.version });
  };

  const saveDescription = () => {
    if (!task || !canEdit) return;
    patchTaskMutation.mutate({ description, version: task.version });
    setDescMode('preview');
  };

  const handleToggleAssignee = (userId: string) => {
    if (!task || !canEdit) return;
    const exists = task.assigneeIds.includes(userId);
    const next = exists
      ? task.assigneeIds.filter((id) => id !== userId)
      : [...task.assigneeIds, userId];
    patchTaskMutation.mutate({ assigneeIds: next, version: task.version });
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !canEdit || !newCheckText.trim()) return;
    const next: ChecklistItem[] = [
      ...task.checklist,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: newCheckText.trim(),
        completed: false,
      },
    ];
    setNewCheckText('');
    patchTaskMutation.mutate({ checklist: next, version: task.version });
  };

  const handleToggleChecklist = (id: string) => {
    if (!task || !canEdit) return;
    const next = task.checklist.map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item,
    );
    patchTaskMutation.mutate({ checklist: next, version: task.version });
  };

  const handleDeleteChecklist = (id: string) => {
    if (!task || !canEdit) return;
    const next = task.checklist.filter((item) => item.id !== id);
    patchTaskMutation.mutate({ checklist: next, version: task.version });
  };

  const handleAddLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !canEdit || !newLabelName.trim()) return;
    if (task.labels.some((l) => l.name.toLowerCase() === newLabelName.trim().toLowerCase())) {
      return;
    }
    const next = [...task.labels, { name: newLabelName.trim(), color: newLabelColor }];
    setNewLabelName('');
    patchTaskMutation.mutate({ labels: next, version: task.version });
  };

  const handleRemoveLabel = (name: string) => {
    if (!task || !canEdit) return;
    const next = task.labels.filter((l) => l.name !== name);
    patchTaskMutation.mutate({ labels: next, version: task.version });
  };

  const handleCommentChange = (val: string) => {
    setCommentBody(val);
    if (val.endsWith('@')) {
      setShowMentions(true);
    }
    const sock = getSocket();
    if (sock && taskId) {
      sock.emit(SOCKET_EVENTS.TYPING_START, { projectId, taskId });
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = window.setTimeout(() => {
        sock.emit(SOCKET_EVENTS.TYPING_STOP, { projectId, taskId });
      }, 2000);
    }
  };

  const insertMention = (member: WorkspaceMemberDTO) => {
    const updated = commentBody.endsWith('@')
      ? `${commentBody}${member.name} `
      : `${commentBody} @${member.name} `;
    setCommentBody(updated);
    if (!mentionIds.includes(member.userId)) {
      setMentionIds([...mentionIds, member.userId]);
    }
    setShowMentions(false);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        aria-label="Task details"
        className="flex h-full w-full max-w-[540px] flex-col border-l border-[var(--tandem-border)] bg-[var(--tandem-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--tandem-border)] px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="rounded bg-[var(--tandem-surface-alt)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--tandem-text)]">
              {task?.key ?? '...'}
            </span>
            {task && (
              <span className="font-mono text-[11px] text-[var(--tandem-text-muted)]">
                v{task.version}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {canEdit && task && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => deleteTaskMutation.mutate()}
                disabled={deleteTaskMutation.isPending}
                aria-label="Delete task"
                className="text-red-600 hover:bg-red-500/10 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded p-1.5 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {taskQuery.isLoading || !task ? (
            <div className="space-y-3">
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <>
              {/* Optimistic concurrency conflict banner */}
              {conflictLatest && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Updated by{' '}
                      <strong>{conflictLatest.lastEditedBy?.name ?? 'a teammate'}</strong>. Review
                      latest changes before saving.
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      queryClient.setQueryData(['task', conflictLatest.id], conflictLatest);
                      setTitle(conflictLatest.title);
                      setDescription(conflictLatest.description);
                      setConflictLatest(null);
                    }}
                  >
                    Load latest
                  </Button>
                </div>
              )}

              {/* Title */}
              <div>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={saveTitleIfChanged}
                  disabled={!canEdit}
                  aria-label="Task title"
                  className="w-full bg-transparent text-base font-semibold text-[var(--tandem-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1 -mx-1 py-0.5"
                />
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] p-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--tandem-text-muted)] mb-1">
                    Priority
                  </label>
                  <select
                    value={task.priority}
                    disabled={!canEdit}
                    onChange={(e) =>
                      patchTaskMutation.mutate({
                        priority: e.target.value as Priority,
                        version: task.version,
                      })
                    }
                    className="h-8 w-full rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2 text-xs capitalize text-[var(--tandem-text)]"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--tandem-text-muted)] mb-1">
                    Due date
                  </label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={task.dueDate ? task.dueDate.slice(0, 10) : ''}
                    onChange={(e) =>
                      patchTaskMutation.mutate({
                        dueDate: e.target.value
                          ? new Date(`${e.target.value}T17:00:00.000Z`).toISOString()
                          : null,
                        version: task.version,
                      })
                    }
                    className="h-8 w-full rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2 text-xs text-[var(--tandem-text)]"
                  />
                </div>

                <div className="col-span-2">
                  <span className="block text-[11px] font-medium text-[var(--tandem-text-muted)] mb-1.5">
                    Assignees
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((m) => {
                      const active = task.assigneeIds.includes(m.userId);
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleAssignee(m.userId)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                            active
                              ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium'
                              : 'border-[var(--tandem-border)] bg-[var(--tandem-surface)] text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)]',
                          )}
                        >
                          <Avatar name={m.name} size="xs" />
                          <span>{m.name.split(' ')[0]}</span>
                          {active && <Check className="h-3 w-3" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Labels */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tandem-text)]">
                  <Tag className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
                  Labels
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {task.labels.map((label) => (
                    <span
                      key={label.name}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 py-0.5 text-xs text-[var(--tandem-text)]"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: label.color }}
                      />
                      {label.name}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLabel(label.name)}
                          className="text-[var(--tandem-text-muted)] hover:text-red-500 cursor-pointer"
                          aria-label={`Remove label ${label.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {canEdit && (
                    <form onSubmit={handleAddLabel} className="inline-flex items-center gap-1">
                      <input
                        value={newLabelName}
                        onChange={(e) => setNewLabelName(e.target.value)}
                        placeholder="Add label..."
                        className="h-6 w-24 rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2 text-xs text-[var(--tandem-text)]"
                      />
                      <select
                        aria-label="Label color"
                        value={newLabelColor}
                        onChange={(e) => setNewLabelColor(e.target.value)}
                        className="h-6 rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-1 text-xs"
                      >
                        {LABEL_COLORS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <Button type="submit" size="sm" variant="secondary" className="h-6 px-2">
                        <Plus className="h-3 w-3" />
                      </Button>
                    </form>
                  )}
                </div>
              </div>

              {/* Description (Markdown) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--tandem-text)]">Description</span>
                  {canEdit && (
                    <div className="flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setDescMode(descMode === 'edit' ? 'preview' : 'edit')}
                        className="text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                      >
                        {descMode === 'edit' ? 'Preview' : 'Edit markdown'}
                      </button>
                    </div>
                  )}
                </div>

                {descMode === 'edit' && canEdit ? (
                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Write task details in Markdown..."
                      className="w-full rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-3 text-xs leading-relaxed text-[var(--tandem-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDescription(task.description);
                          setDescMode('preview');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={saveDescription}
                        disabled={patchTaskMutation.isPending}
                      >
                        Save description
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => canEdit && setDescMode('edit')}
                    className={cn(
                      'rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)]/60 p-3 text-xs leading-relaxed text-[var(--tandem-text)] prose prose-sm dark:prose-invert max-w-none',
                      canEdit && 'cursor-text hover:border-blue-500/40',
                    )}
                  >
                    {task.description ? (
                      <Markdown>{task.description}</Markdown>
                    ) : (
                      <span className="text-[var(--tandem-text-muted)]">
                        {canEdit ? 'Click to add a Markdown description...' : 'No description.'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Checklist */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--tandem-text)]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckSquare className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
                    Checklist
                  </span>
                  {task.checklist.length > 0 && (
                    <span className="font-mono text-[11px] text-[var(--tandem-text-muted)]">
                      {task.checklist.filter((c) => c.completed).length}/{task.checklist.length}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {task.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2.5 py-1.5 text-xs"
                    >
                      <label className="flex items-center gap-2 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          disabled={!canEdit}
                          onChange={() => handleToggleChecklist(item.id)}
                          className="rounded border-[var(--tandem-border)] accent-blue-600"
                        />
                        <span
                          className={cn(
                            item.completed && 'line-through text-[var(--tandem-text-muted)]',
                          )}
                        >
                          {item.text}
                        </span>
                      </label>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDeleteChecklist(item.id)}
                          className="text-[var(--tandem-text-muted)] hover:text-red-500 cursor-pointer"
                          aria-label="Remove checklist item"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {canEdit && (
                    <form onSubmit={handleAddChecklistItem} className="flex gap-2">
                      <input
                        value={newCheckText}
                        onChange={(e) => setNewCheckText(e.target.value)}
                        placeholder="Add checklist step..."
                        className="h-8 flex-1 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2.5 text-xs text-[var(--tandem-text)]"
                      />
                      <Button type="submit" size="sm" variant="secondary">
                        Add
                      </Button>
                    </form>
                  )}
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--tandem-text)]">
                    <Paperclip className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
                    Attachments ({task.attachments.length}/10)
                  </span>
                  {canEdit && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.md"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadMutation.mutate(file);
                          e.target.value = '';
                        }}
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={uploadMutation.isPending}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="h-3 w-3" />
                        {uploadMutation.isPending ? 'Uploading...' : 'Upload'}
                      </Button>
                    </>
                  )}
                </div>

                {task.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    {task.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[var(--tandem-text)]">
                            {att.filename}
                          </p>
                          <p className="text-[10px] text-[var(--tandem-text-muted)]">
                            {(att.sizeBytes / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const { data } = await api.get<Blob>(`/tasks/${taskId}/attachments/${att.id}/download`, { responseType: 'blob' });
                                const url = URL.createObjectURL(data);
                                const link = document.createElement('a');
                                link.href = url;
                                link.download = att.filename;
                                link.click();
                                setTimeout(() => URL.revokeObjectURL(url), 1000);
                              } catch (error) {
                                pushToast({ title: getApiErrorMessage(error, 'Download failed'), variant: 'error' });
                              }
                            }}
                            className="rounded p-1 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface)] hover:text-[var(--tandem-text)]"
                            aria-label={`Download ${att.filename}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => deleteAttachmentMutation.mutate(att.id)}
                              className="rounded p-1 text-[var(--tandem-text-muted)] hover:text-red-500 cursor-pointer"
                              aria-label={`Delete ${att.filename}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments & Activity Tabs */}
              <div className="border-t border-[var(--tandem-border)] pt-4 space-y-4">
                <div className="flex items-center gap-4 border-b border-[var(--tandem-border)]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('comments')}
                    className={cn(
                      'flex items-center gap-1.5 pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer',
                      activeTab === 'comments'
                        ? 'border-blue-600 text-[var(--tandem-text)]'
                        : 'border-transparent text-[var(--tandem-text-muted)]',
                    )}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Comments ({commentsQuery.data?.items.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('activity')}
                    className={cn(
                      'flex items-center gap-1.5 pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer',
                      activeTab === 'activity'
                        ? 'border-blue-600 text-[var(--tandem-text)]'
                        : 'border-transparent text-[var(--tandem-text-muted)]',
                    )}
                  >
                    <History className="h-3.5 w-3.5" />
                    Activity
                  </button>
                </div>

                {activeTab === 'comments' ? (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      {(commentsQuery.data?.items ?? []).map((comment) => {
                        const authorName =
                          comment.author?.name ??
                          membersById.get(comment.authorId)?.name ??
                          'Member';
                        return (
                          <div key={comment.id} className="flex gap-2.5">
                            <Avatar name={authorName} size="sm" />
                            <div className="flex-1 rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--tandem-text)]">
                                  {authorName}
                                </span>
                                <span className="text-[10px] text-[var(--tandem-text-muted)]">
                                  {formatRelativeTime(comment.createdAt)}
                                </span>
                              </div>
                              <div className="mt-1 text-xs text-[var(--tandem-text)] prose prose-sm dark:prose-invert max-w-none">
                                <Markdown>{comment.body}</Markdown>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {typingUsers.length > 0 && (
                      <p className="text-[11px] italic text-[var(--tandem-text-muted)]">
                        {typingUsers.map((u) => u.name.split(' ')[0]).join(', ')}{' '}
                        {typingUsers.length === 1 ? 'is' : 'are'} typing...
                      </p>
                    )}

                    {canEdit && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (commentBody.trim()) commentMutation.mutate();
                        }}
                        className="relative space-y-2"
                      >
                        {showMentions && (
                          <div className="absolute bottom-full left-0 mb-1 w-60 rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-1 shadow-lg z-20">
                            {members.map((m) => (
                              <button
                                key={m.userId}
                                type="button"
                                onClick={() => insertMention(m)}
                                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
                              >
                                <Avatar name={m.name} size="xs" />
                                <span className="truncate text-[var(--tandem-text)]">{m.name}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        <textarea
                          rows={2}
                          value={commentBody}
                          onChange={(e) => handleCommentChange(e.target.value)}
                          placeholder="Write a comment... type @ to mention a teammate"
                          className="w-full rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-2.5 text-xs text-[var(--tandem-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
                        />
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setShowMentions((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] cursor-pointer"
                          >
                            <AtSign className="h-3.5 w-3.5" />
                            Mention
                          </button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={commentMutation.isPending || !commentBody.trim()}
                          >
                            <Send className="h-3 w-3" />
                            Comment
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(activityQuery.data?.items ?? []).map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-2 text-xs text-[var(--tandem-text-muted)]"
                      >
                        <div>
                          <span className="font-medium text-[var(--tandem-text)]">
                            {act.actor?.name ?? 'Someone'}
                          </span>{' '}
                          <span>{act.type.replace('.', ' ')}</span>
                          {typeof act.meta?.toColumnName === 'string' && (
                            <span>
                              {' '}
                              to <strong>{act.meta.toColumnName}</strong>
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px]">
                          {formatRelativeTime(act.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
