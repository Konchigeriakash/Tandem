import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  ASSIGNABLE_ROLES,
  createInviteSchema,
  createProjectSchema,
  createWorkspaceSchema,
  type CreateInviteInput,
  type CreateProjectInput,
  type CreateWorkspaceInput,
  type InviteDTO,
  type ProjectDTO,
  type Role,
  type WorkspaceDTO,
  type WorkspaceMemberDTO,
} from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { api, getApiErrorMessage } from '../../lib/api';

export function CreateWorkspaceModal() {
  const open = useUiStore((s) => s.createWorkspaceOpen);
  const setOpen = useUiStore((s) => s.setCreateWorkspaceOpen);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceSchema),
  });

  const mutation = useMutation({
    mutationFn: async (data: CreateWorkspaceInput) => {
      const res = await api.post<{ workspace: WorkspaceDTO }>('/workspaces', data);
      return res.data.workspace;
    },
    onSuccess: (ws) => {
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setActiveWorkspaceId(ws.id);
      pushToast({ title: `Workspace "${ws.name}" created`, variant: 'success' });
      reset();
      setOpen(false);
    },
    onError: (err) => {
      pushToast({ title: 'Could not create workspace', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="New workspace"
      description="Workspaces isolate projects, members, and permissions."
    >
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <Input
          label="Workspace name"
          placeholder="Platform Team"
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Slug (optional)"
          placeholder="platform-team"
          error={errors.slug?.message}
          {...register('slug', { setValueAs: (value: string | undefined) => value?.trim() || undefined })}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting || mutation.isPending}>
            {mutation.isPending ? 'Creating...' : 'Create workspace'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CreateProjectModal({ workspaceId }: { workspaceId: string | null }) {
  const open = useUiStore((s) => s.createProjectOpen);
  const setOpen = useUiStore((s) => s.setCreateProjectOpen);
  const setActiveProjectId = useUiStore((s) => s.setActiveProjectId);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
  });

  const mutation = useMutation({
    mutationFn: async (data: CreateProjectInput) => {
      const res = await api.post<{ project: ProjectDTO }>(
        `/workspaces/${workspaceId}/projects`,
        data,
      );
      return res.data.project;
    },
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      setActiveProjectId(project.id);
      pushToast({ title: `Project ${project.key} created`, variant: 'success' });
      reset();
      setOpen(false);
    },
    onError: (err) => {
      pushToast({ title: 'Could not create project', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="New project"
      description="Starts with To Do, In Progress, and Done columns."
    >
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <Input
          label="Project name"
          placeholder="Mobile App"
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Issue key"
          placeholder="MOB"
          className="font-mono uppercase"
          error={errors.key?.message}
          {...register('key')}
        />
        <Input
          label="Description (optional)"
          placeholder="iOS & Android release tasks"
          error={errors.description?.message}
          {...register('description')}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending || !workspaceId}>
            {mutation.isPending ? 'Creating...' : 'Create project'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function MembersModal({
  workspaceId,
  currentUserRole,
}: {
  workspaceId: string | null;
  currentUserRole: Role;
}) {
  const open = useUiStore((s) => s.membersModalOpen);
  const setOpen = useUiStore((s) => s.setMembersModalOpen);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canManage = currentUserRole === 'owner' || currentUserRole === 'admin';

  const membersQuery = useQuery({
    queryKey: ['members', workspaceId],
    queryFn: async () => {
      const res = await api.get<{ members: WorkspaceMemberDTO[] }>(
        `/workspaces/${workspaceId}/members`,
      );
      return res.data.members;
    },
    enabled: open && Boolean(workspaceId),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateInviteInput>({
    resolver: zodResolver(createInviteSchema),
    defaultValues: { role: 'member' },
  });

  const inviteMutation = useMutation({
    mutationFn: async (data: CreateInviteInput) => {
      const res = await api.post<{ invite: InviteDTO }>(
        `/workspaces/${workspaceId}/invites`,
        data,
      );
      return res.data.invite;
    },
    onSuccess: (invite) => {
      const link = `${window.location.origin}/invite/${invite.token}`;
      setLastInviteLink(link);
      reset({ email: '', role: 'member' });
      pushToast({ title: `Invite created for ${invite.email}`, variant: 'success' });
    },
    onError: (err) => {
      pushToast({ title: 'Invite failed', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const roleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: Role }) => {
      await api.patch(`/workspaces/${workspaceId}/members/${userId}`, { role });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
      pushToast({ title: 'Role updated', variant: 'success' });
    },
    onError: (err) => {
      pushToast({ title: 'Role update failed', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) => {
      await api.delete(`/workspaces/${workspaceId}/members/${userId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
      pushToast({ title: 'Member removed' });
    },
    onError: (err) => {
      pushToast({ title: 'Could not remove member', description: getApiErrorMessage(err), variant: 'error' });
    },
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        setLastInviteLink(null);
        setOpen(false);
      }}
      title="Workspace members"
      description="Manage roles and invite teammates."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {canManage && (
          <form
            onSubmit={handleSubmit((d) => inviteMutation.mutate(d))}
            className="rounded-lg border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] p-3.5 space-y-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tandem-text)]">
              <UserPlus className="h-3.5 w-3.5" />
              Invite teammate
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <Input
                  placeholder="teammate@company.com"
                  error={errors.email?.message}
                  {...register('email')}
                />
              </div>
              <select
                className="h-9 rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2.5 text-xs text-[var(--tandem-text)]"
                {...register('role')}
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={inviteMutation.isPending}>
                {inviteMutation.isPending ? 'Sending...' : 'Invite'}
              </Button>
            </div>
            {lastInviteLink && (
              <div className="flex items-center justify-between gap-2 rounded border border-blue-500/30 bg-blue-500/10 px-2.5 py-1.5 text-xs">
                <span className="truncate font-mono text-[11px] text-[var(--tandem-text)]">
                  {lastInviteLink}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(lastInviteLink);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            )}
          </form>
        )}

        <div className="divide-y divide-[var(--tandem-border)] max-h-72 overflow-y-auto">
          {(membersQuery.data ?? []).map((member) => (
            <div key={member.userId} className="flex items-center justify-between py-2.5 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={member.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--tandem-text)]">{member.name}</p>
                  <p className="truncate text-xs text-[var(--tandem-text-muted)]">{member.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canManage && member.role !== 'owner' ? (
                  <>
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      onChange={(e) =>
                        roleMutation.mutate({
                          userId: member.userId,
                          role: e.target.value as Role,
                        })
                      }
                      className="h-7 rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-2 text-xs text-[var(--tandem-text)]"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeMutation.mutate(member.userId)}
                      aria-label={`Remove ${member.name}`}
                      className="rounded p-1 text-[var(--tandem-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <span className="rounded bg-[var(--tandem-surface-alt)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--tandem-text-muted)]">
                    {member.role}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
