import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  FolderKanban,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  Users,
} from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROLE_RANK, type PresenceUser, type ProjectDTO, type WorkspaceDTO } from '@tandem/shared';
import { useUiStore } from './uiStore';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import {
  connectSocket,
  disconnectSocket,
  joinProjectRoom,
  leaveProjectRoom,
  useRealtimeStore,
} from '../lib/socket';
import { useAuthStore } from '../features/auth/authStore';
import { BoardPage } from '../features/board/BoardPage';
import { useBoardQuery } from '../features/board/useBoardMutations';
import { CommandPalette } from '../features/command-palette/CommandPalette';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { TaskDrawer } from '../features/task-drawer/TaskDrawer';
import {
  CreateProjectModal,
  CreateWorkspaceModal,
  MembersModal,
} from '../features/workspace/WorkspaceModals';

const EMPTY_PRESENCE: PresenceUser[] = [];

export function AppShell() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const activeProjectId = useUiStore((s) => s.activeProjectId);
  const activeTaskId = useUiStore((s) => s.activeTaskId);
  const activeView = useUiStore((s) => s.activeView);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const theme = useUiStore((s) => s.theme);

  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const setActiveProjectId = useUiStore((s) => s.setActiveProjectId);
  const setActiveTaskId = useUiStore((s) => s.setActiveTaskId);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setMembersModalOpen = useUiStore((s) => s.setMembersModalOpen);
  const setCreateWorkspaceOpen = useUiStore((s) => s.setCreateWorkspaceOpen);
  const setCreateProjectOpen = useUiStore((s) => s.setCreateProjectOpen);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const connected = useRealtimeStore((s) => s.connected);
  const presenceUsers = useRealtimeStore((s) =>
    activeProjectId ? s.presenceByProject[activeProjectId] ?? EMPTY_PRESENCE : EMPTY_PRESENCE,
  );

  const workspacesQuery = useQuery({
    queryKey: ['workspaces'],
    queryFn: async () => {
      const res = await api.get<{ workspaces: WorkspaceDTO[] }>('/workspaces');
      return res.data.workspaces;
    },
  });

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(activeWorkspace.id);
    }
  }, [activeWorkspace, activeWorkspaceId, setActiveWorkspaceId]);

  const projectsQuery = useQuery({
    queryKey: ['projects', activeWorkspace?.id],
    queryFn: async () => {
      const res = await api.get<{ projects: ProjectDTO[] }>(
        `/workspaces/${activeWorkspace!.id}/projects`,
      );
      return res.data.projects;
    },
    enabled: Boolean(activeWorkspace?.id),
  });

  const projects = projectsQuery.data ?? [];
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  useEffect(() => {
    if (activeProject && activeProject.id !== activeProjectId) {
      setActiveProjectId(activeProject.id);
    }
  }, [activeProject, activeProjectId, setActiveProjectId]);

  const boardQuery = useBoardQuery(activeProject?.id ?? null);

  useEffect(() => {
    connectSocket();
    return () => {
      disconnectSocket();
    };
  }, []);

  useEffect(() => {
    if (!activeProject?.id) return;
    const pid = activeProject.id;
    joinProjectRoom(pid);
    return () => {
      leaveProjectRoom(pid);
    };
  }, [activeProject?.id]);

  const handleLogout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    disconnectSocket();
    clearSession();
    navigate('/login', { replace: true });
  };

  const canManageWorkspace =
    activeWorkspace && ROLE_RANK[activeWorkspace.role] >= ROLE_RANK.admin;

  return (
    <div className="tandem-workspace flex h-dvh overflow-hidden bg-[var(--tandem-bg)] text-[var(--tandem-text)]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-[var(--tandem-border)] bg-[var(--tandem-surface)] transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--tandem-border)] px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight">Tandem</span>
          </div>
          <span
            title={connected ? 'Realtime connected' : 'Connecting...'}
            className={cn(
              'h-2 w-2 rounded-full',
              connected ? 'bg-emerald-500' : 'bg-amber-400',
            )}
          />
        </div>

        {/* Workspace Switcher */}
        <div className="border-b border-[var(--tandem-border)] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--tandem-text-muted)]">Workspace</span>
            <button
              type="button"
              onClick={() => setCreateWorkspaceOpen(true)}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              New
            </button>
          </div>

          {workspacesQuery.isLoading ? (
            <Skeleton className="h-8 w-full" />
          ) : (
            <select
              aria-label="Active workspace"
              value={activeWorkspace?.id ?? ''}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="h-8 w-full rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2 text-xs font-medium text-[var(--tandem-text)]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.role})
                </option>
              ))}
            </select>
          )}

          {activeWorkspace && (
            <button
              type="button"
              onClick={() => setMembersModalOpen(true)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              Members & invites
            </button>
          )}
        </div>

        {/* Command Palette Trigger */}
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="flex w-full items-center justify-between rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2.5 py-1.5 text-xs text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" />
              Quick jump
            </span>
            <kbd className="rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-1 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Projects List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[11px] font-medium text-[var(--tandem-text-muted)]">Projects</span>
            {canManageWorkspace && (
              <button
                type="button"
                aria-label="New project"
                onClick={() => setCreateProjectOpen(true)}
                className="rounded p-0.5 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] hover:text-[var(--tandem-text)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {projects.map((project) => {
            const isActive = activeProject?.id === project.id;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  setActiveProjectId(project.id);
                  setSidebarOpen(false);
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                  isActive
                    ? 'bg-blue-600/10 font-semibold text-blue-600 dark:text-blue-400'
                    : 'text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] hover:text-[var(--tandem-text)]',
                )}
              >
                <span className="font-mono text-[10px] opacity-80">{project.key}</span>
                <span className="truncate">{project.name}</span>
              </button>
            );
          })}
        </div>

        {/* User footer */}
        {user && (
          <div className="flex items-center justify-between border-t border-[var(--tandem-border)] p-3">
            <div className="flex items-center gap-2 min-w-0">
              <Avatar name={user.name} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[var(--tandem-text)]">{user.name}</p>
                <p className="truncate text-[10px] text-[var(--tandem-text-muted)]">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="rounded p-1.5 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--tandem-border)] bg-[var(--tandem-surface)] px-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Toggle sidebar"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="rounded p-1.5 text-[var(--tandem-text-muted)] hover:bg-[var(--tandem-surface-alt)] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            {activeProject ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded bg-[var(--tandem-surface-alt)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--tandem-text-muted)]">
                    {activeProject.key}
                  </span>
                  <h1 className="truncate text-sm font-semibold text-[var(--tandem-text)]">
                    {activeProject.name}
                  </h1>
                </div>

                <div className="flex shrink-0 items-center rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveView('board')}
                    aria-label="Board" aria-pressed={activeView === 'board'}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer',
                      activeView === 'board'
                        ? 'bg-[var(--tandem-surface)] text-[var(--tandem-text)] shadow-xs'
                        : 'text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)]',
                    )}
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Board</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('dashboard')}
                    aria-label="Analytics" aria-pressed={activeView === 'dashboard'}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer',
                      activeView === 'dashboard'
                        ? 'bg-[var(--tandem-surface)] text-[var(--tandem-text)] shadow-xs'
                        : 'text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)]',
                    )}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Analytics</span>
                  </button>
                </div>
              </>
            ) : (
              <h1 className="text-sm font-semibold text-[var(--tandem-text)]">Tandem</h1>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Live Presence Avatars */}
            {presenceUsers.length > 0 && (
              <div
                className="hidden md:flex items-center gap-2 rounded-full border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-2.5 py-1"
                title="Active viewers on this board"
              >
                <div className="flex -space-x-1.5">
                  {presenceUsers.slice(0, 4).map((u) => (
                    <Avatar key={u.userId} name={u.name} size="xs" />
                  ))}
                </div>
                <span className="text-[11px] text-[var(--tandem-text-muted)]">
                  {presenceUsers.length} viewing
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--tandem-border)] bg-[var(--tandem-surface)] text-[var(--tandem-text-muted)] hover:text-[var(--tandem-text)] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <NotificationBell />
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 overflow-hidden">
          {!workspacesQuery.isLoading && workspaces.length === 0 ? (
            <div className="p-8 max-w-lg mx-auto mt-12">
              <EmptyState
                icon={<Layers className="h-8 w-8" />}
                title="Create your first workspace"
                description="Workspaces organize your engineering projects, Kanban boards, and role-based team access."
                action={
                  <Button onClick={() => setCreateWorkspaceOpen(true)}>
                    <Plus className="h-4 w-4" />
                    New workspace
                  </Button>
                }
              />
            </div>
          ) : activeWorkspace && !projectsQuery.isLoading && projects.length === 0 ? (
            <div className="p-8 max-w-lg mx-auto mt-12">
              <EmptyState
                icon={<FolderKanban className="h-8 w-8" />}
                title="No projects in this workspace"
                description="Create a project to launch a real-time Kanban board with fractional card ordering."
                action={
                  canManageWorkspace ? (
                    <Button onClick={() => setCreateProjectOpen(true)}>
                      <Plus className="h-4 w-4" />
                      Create project
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : activeProject ? (
            <div key={activeView} className="tandem-view">
              {activeView === 'board' ? (
                <BoardPage projectId={activeProject.id} />
              ) : (
                <DashboardPage projectId={activeProject.id} />
              )}
            </div>
          ) : (
            <div className="p-6">
              <Skeleton className="h-96 w-full rounded-xl" />
            </div>
          )}
        </main>
      </div>

      {/* Task Detail Drawer */}
      {activeProject && activeTaskId && (
        <TaskDrawer
          taskId={activeTaskId}
          projectId={activeProject.id}
          members={boardQuery.data?.members ?? []}
          role={boardQuery.data?.role ?? activeWorkspace?.role ?? 'viewer'}
          onClose={() => setActiveTaskId(null)}
        />
      )}

      {/* Modals & Palette */}
      <CreateWorkspaceModal />
      <CreateProjectModal workspaceId={activeWorkspace?.id ?? null} />
      <MembersModal
        workspaceId={activeWorkspace?.id ?? null}
        currentUserRole={activeWorkspace?.role ?? 'viewer'}
      />
      <CommandPalette projects={projects} tasks={boardQuery.data?.tasks ?? []} />
    </div>
  );
}
