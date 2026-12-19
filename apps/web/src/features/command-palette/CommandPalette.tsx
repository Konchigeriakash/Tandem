import { BarChart3, FolderKanban, Moon, Plus, Search, Sun, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ProjectDTO, TaskCardDTO } from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';

interface CommandPaletteProps {
  projects: ProjectDTO[];
  tasks: TaskCardDTO[];
}

export function CommandPalette({ projects, tasks }: CommandPaletteProps) {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setActiveProjectId = useUiStore((s) => s.setActiveProjectId);
  const setActiveTaskId = useUiStore((s) => s.setActiveTaskId);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setMembersModalOpen = useUiStore((s) => s.setMembersModalOpen);
  const setCreateProjectOpen = useUiStore((s) => s.setCreateProjectOpen);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const matchedTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks.slice(0, 6);
    return tasks
      .filter((t) => t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q))
      .slice(0, 8);
  }, [tasks, query]);

  const matchedProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.key.toLowerCase().includes(q),
    );
  }, [projects, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-[14vh] px-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-[var(--tandem-border)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--tandem-text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to task, switch project, or run action..."
            className="flex-1 bg-transparent text-sm text-[var(--tandem-text)] placeholder:text-[var(--tandem-text-muted)] focus-visible:outline-2 focus-visible:outline-blue-500"
          />
          <kbd className="rounded border border-[var(--tandem-border)] bg-[var(--tandem-surface-alt)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--tandem-text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3">
          {matchedTasks.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[11px] font-medium text-[var(--tandem-text-muted)]">
                Tasks
              </p>
              {matchedTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    setActiveView('board');
                    setActiveTaskId(task.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
                >
                  <span className="font-mono text-[11px] font-medium text-[var(--tandem-text-muted)]">
                    {task.key}
                  </span>
                  <span className="truncate text-[var(--tandem-text)]">{task.title}</span>
                </button>
              ))}
            </div>
          )}

          {matchedProjects.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[11px] font-medium text-[var(--tandem-text-muted)]">
                Projects
              </p>
              {matchedProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    setActiveProjectId(project.id);
                    setActiveView('board');
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
                >
                  <FolderKanban className="h-3.5 w-3.5 text-blue-500" />
                  <span className="font-mono text-[11px] text-[var(--tandem-text-muted)]">
                    {project.key}
                  </span>
                  <span className="text-[var(--tandem-text)]">{project.name}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="px-2 py-1 text-[11px] font-medium text-[var(--tandem-text-muted)]">
              Actions
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveView('board');
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
            >
              <FolderKanban className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              <span>Switch to Kanban board</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('dashboard');
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              <span>Open project analytics</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateProjectOpen(true);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              <span>Create new project</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMembersModalOpen(true);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              <span>Manage workspace members</span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleTheme();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--tandem-surface-alt)] cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--tandem-text-muted)]" />
              )}
              <span>Switch to {theme === 'light' ? 'dark' : 'light'} mode</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
