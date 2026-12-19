import { zodResolver } from '@hookform/resolvers/zod';
import { Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { loginSchema, type LoginInput, type UserSummary } from '@tandem/shared';
import { useUiStore } from '../../app/uiStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { api, getApiErrorMessage } from '../../lib/api';
import { useAuthStore } from './authStore';
import { AuthLayout } from './AuthLayout';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useUiStore((s) => s.pushToast);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const submitCredentials = async (values: LoginInput) => {
    setServerError(null);
    try {
      const res = await api.post<{ user: UserSummary; accessToken: string }>('/auth/login', values);
      setSession(res.data.user, res.data.accessToken);
      navigate(redirect, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to sign in'));
    }
  };

  const handleDemoLogin = async () => {
    setValue('email', 'alex@tandem.dev');
    setValue('password', 'DemoPass123!');
    await submitCredentials({ email: 'alex@tandem.dev', password: 'DemoPass123!' });
    pushToast({ title: 'Signed in as Alex Rivera (Demo Owner)', variant: 'success' });
  };

  return (
    <AuthLayout>
      <div className="w-full max-w-md tandem-form-content">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight text-[var(--tandem-text)]">Tandem</p>
            <p className="text-xs text-[var(--tandem-text-muted)]">Real-time engineering boards</p>
          </div>
        </div>

        <div className="tandem-auth-card">
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--tandem-text)]">Welcome back.</h2>
          <p className="mt-1 text-xs text-[var(--tandem-text-muted)]">
            Enter your credentials to sync with your team.
          </p>

          <form onSubmit={handleSubmit(submitCredentials)} className="mt-5 space-y-4">
            <Input
              label="Email"
              type="email"
              placeholder="alex@tandem.dev"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />

            {serverError && (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {serverError}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-4 border-t border-[var(--tandem-border)] pt-4">
            <Button
              variant="secondary"
              className="w-full"
              onClick={handleDemoLogin}
              disabled={isSubmitting}
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Use demo account (alex@tandem.dev)
            </Button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-[var(--tandem-text-muted)]">
          New to Tandem?{' '}
          <Link
            to={`/register${redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`}
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
