import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2, LogIn, Mail } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import PasswordInput from '@/components/common/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getErrorMessage } from '@/utils/errors';
import { getAuthQueryForReturnTo, getSafeReturnPath, validateLoginForm } from '@/utils/validation';

export default function LoginPage() {
  usePageTitle('Sign in');
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawReturnTo = searchParams.get('returnTo');
  const returnTo = getSafeReturnPath(rawReturnTo, '/dashboard');
  const registerQuery = getAuthQueryForReturnTo(rawReturnTo);

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (submitError) {
      setSubmitError('');
    }
  }

  function handleBlur(field) {
    const nextErrors = validateLoginForm(values);
    if (nextErrors[field]) {
      setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const nextErrors = validateLoginForm(values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitError('');
      return;
    }

    setSubmitError('');
    submittingRef.current = true;
    setSubmitting(true);

    try {
      await login({
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      navigate(returnTo, { replace: true });
    } catch (error) {
      if (error?.status === 429) {
        setSubmitError(error.message || 'Too many login attempts. Please try again later.');
      } else if (error?.status === 401) {
        setSubmitError(error.message || 'Invalid email or password.');
      } else {
        setSubmitError(getErrorMessage(error, 'Sign in failed. Please try again.'));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="surface-raised rounded-2xl border border-border bg-card p-6 sm:p-7">
      <div>
        <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-accent text-primary">
          <LogIn className="size-4" aria-hidden="true" />
        </span>
        <p className="section-label mt-4">Workspace access</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in to IncidentFlow</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Continue to your team&apos;s incident workspace.
        </p>
      </div>

      {submitError ? (
        <div
          role="alert"
          className="enter-up mt-5 flex items-start gap-2.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3 text-sm text-foreground"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
          <p className="break-words">{submitError}</p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div>
          <label htmlFor="login-email" className="field-label">
            Email
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="you@company.com"
              value={values.email}
              onChange={(event) => updateField('email', event.target.value)}
              onBlur={() => handleBlur('email')}
              disabled={submitting}
              required
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              className="pl-9"
            />
          </div>
          {errors.email ? (
            <p
              id="login-email-error"
              className="field-error-enter mt-1.5 text-xs text-[var(--danger)]"
            >
              {errors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="login-password" className="field-label">
            Password
          </label>
          <PasswordInput
            id="login-password"
            name="password"
            value={values.password}
            onChange={(event) => updateField('password', event.target.value)}
            onBlur={() => handleBlur('password')}
            autoComplete="current-password"
            placeholder="Enter your password"
            disabled={submitting}
            invalid={Boolean(errors.password)}
            describedBy={errors.password ? 'login-password-error' : undefined}
          />
          {errors.password ? (
            <p
              id="login-password-error"
              className="field-error-enter mt-1.5 text-xs text-[var(--danger)]"
            >
              {errors.password}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={submitting} aria-busy={submitting}>
          {submitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            <>
              <LogIn aria-hidden="true" />
              Sign in
            </>
          )}
        </Button>
      </form>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
        The hosted API can take a few seconds to wake after inactivity. Sign in waits for it.
      </p>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        New to IncidentFlow?{' '}
        <Link
          to={`/register${registerQuery}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
