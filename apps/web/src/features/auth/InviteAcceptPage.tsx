import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { WorkspaceDTO } from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { Button } from '../../components/ui/Button';
import { api, getApiErrorMessage } from '../../lib/api';

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);
  const [error, setError] = useState<string | null>(null);

  const acceptMutation = useMutation({
    mutationFn: async (inviteToken: string) => {
      const res = await api.post<{ workspace: WorkspaceDTO }>(`/invites/${inviteToken}/accept`);
      return res.data.workspace;
    },
    onSuccess: (workspace) => {
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setActiveWorkspaceId(workspace.id);
      pushToast({ title: `Joined ${workspace.name}`, variant: 'success' });
      navigate('/', { replace: true });
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Could not accept workspace invite'));
    },
  });

  const triggeredRef = useRef(false);

  useEffect(() => {
    if (token && !triggeredRef.current) {
      triggeredRef.current = true;
      acceptMutation.mutate(token);
    }
  }, [token, acceptMutation]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--tandem-bg)] p-4">
      <div className="w-full max-w-sm rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-6 text-center">
        <h2 className="text-base font-semibold text-[var(--tandem-text)]">
          {error ? 'Invite could not be accepted' : 'Joining workspace...'}
        </h2>
        <p className="mt-2 text-xs text-[var(--tandem-text-muted)]">
          {error ?? 'Verifying your invitation token and membership.'}
        </p>
        {error && (
          <Button className="mt-4" onClick={() => navigate('/', { replace: true })}>
            Go to dashboard
          </Button>
        )}
      </div>
    </div>
  );
}
