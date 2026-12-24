import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2, Mail, User, UserPlus } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import PasswordInput from '@/components/common/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getErrorMessage, isOfflineError } from '@/utils/errors';
import {
  getAuthQueryForReturnTo,
  getSafeReturnPath,
  utf8ByteLength,
  validateRegisterForm,
} from '@/utils/validation';

const PASSWORD_MAX_BYTES = 72;

export default function RegisterPage() {
  usePageTitle('Create account');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawReturnTo = searchParams.get('returnTo');
  const returnTo = getSafeReturnPath(rawReturnTo, '/dashboard');
  const loginQuery = getAuthQueryForReturnTo(rawReturnTo);

  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const passwordBytes = utf8ByteLength(values.password);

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
    const nextErrors = validateRegisterForm(values);
    if (nextErrors[field]) {
      setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const nextErrors = validateRegisterForm(values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitError('');
      return;
    }

    setSubmitError('');
    submittingRef.current = true;
    setSubmitting(true);

    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      navigate(returnTo, { replace: true });
    } catch (error) {
      if (isOfflineError(error)) {
        setSubmitError(
          'We could not confirm registration. Your account may already exist. Wait a minute, then try signing in before registering again.'
        );
      } else if (error?.status === 409) {
        const message = error.message || 'An account with this email already exists';
        setErrors((current) => ({ ...current, email: message }));
        setSubmitError(message);
      } else if (error?.status === 429) {
        setSubmitError(error.message || 'Too many registration attempts. Please try again later.');
      } else {
        setSubmitError(getErrorMessage(error, 'Account creation failed. Please try again.'));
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
          <UserPlus className="size-4" aria-hidden="true" />
        </span>
        <p className="section-label mt-4">Create your account</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Join IncidentFlow</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          New accounts are created with the engineer role. Choose your own password.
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
          <label htmlFor="register-name" className="field-label">
            Name
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              value={values.name}
              onChange={(event) => updateField('name', event.target.value)}
              onBlur={() => handleBlur('name')}
              disabled={submitting}
              required
              maxLength={60}
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={errors.name ? 'register-name-error' : undefined}
              className="pl-9"
            />
          </div>
          {errors.name ? (
            <p
              id="register-name-error"
              className="field-error-enter mt-1.5 text-xs text-[var(--danger)]"
            >
              {errors.name}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-email" className="field-label">
            Email
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@company.com"
              value={values.email}
              onChange={(event) => updateField('email', event.target.value)}
              onBlur={() => handleBlur('email')}
              disabled={submitting}
              required
              maxLength={254}
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
              className="pl-9"
            />
          </div>
          {errors.email ? (
            <p
              id="register-email-error"
              className="field-error-enter mt-1.5 text-xs text-[var(--danger)]"
            >
              {errors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-password" className="field-label">
            Password
          </label>
          <PasswordInput
            id="register-password"
            name="password"
            value={values.password}
            onChange={(event) => updateField('password', event.target.value)}
            onBlur={() => handleBlur('password')}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            disabled={submitting}
            invalid={Boolean(errors.password)}
            describedBy={
              errors.password
                ? 'register-password-error register-password-hint'
                : 'register-password-hint'
            }
          />
          <div className="mt-1.5 text-xs text-muted-foreground">
            <p id="register-password-hint">Use at least 8 characters. Spaces count.</p>
            <p
              className={
                passwordBytes > PASSWORD_MAX_BYTES
                  ? 'mt-1 font-medium text-[var(--danger)]'
                  : 'mt-1 tabular-nums'
              }
              title={`Password size in bytes. The maximum is ${PASSWORD_MAX_BYTES} bytes.`}
            >
              <span className="sr-only">Password size: </span>
              {passwordBytes} / {PASSWORD_MAX_BYTES} bytes
            </p>
          </div>
          {errors.password ? (
            <p
              id="register-password-error"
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
              Creating account…
            </>
          ) : (
            <>
              <UserPlus aria-hidden="true" />
              Create account
            </>
          )}
        </Button>
      </form>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
        The hosted API can take a few seconds to wake after inactivity. Account creation waits for
        it.
      </p>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to={`/login${loginQuery}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
