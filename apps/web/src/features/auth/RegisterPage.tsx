import { zodResolver } from '@hookform/resolvers/zod';
import { Layers } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { registerSchema, type RegisterInput, type UserSummary } from '@tandem/shared';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { api, getApiErrorMessage } from '../../lib/api';
import { useAuthStore } from './authStore';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      const res = await api.post<{ user: UserSummary; accessToken: string }>(
        '/auth/register',
        values,
      );
      setSession(res.data.user, res.data.accessToken);
      navigate(redirect, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to create account'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--tandem-bg)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--tandem-text)]">Tandem</h1>
            <p className="text-xs text-[var(--tandem-text-muted)]">Real-time engineering boards</p>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--tandem-border)] bg-[var(--tandem-surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--tandem-text)]">Create your account</h2>
          <p className="mt-1 text-xs text-[var(--tandem-text-muted)]">
            Start a workspace or join an existing team invite.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <Input
              label="Full name"
              placeholder="Priya Nair"
              autoComplete="name"
              error={errors.name?.message}
              {...register('name')}
            />
            <Input
              label="Email"
              type="email"
              placeholder="priya@company.com"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Password"
              type="password"
              placeholder="At least 8 characters"
              autoComplete="new-password"
              error={errors.password?.message}
              {...register('password')}
            />

            {serverError && (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {serverError}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-[var(--tandem-text-muted)]">
          Already have an account?{' '}
          <Link
            to={`/login${redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`}
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
