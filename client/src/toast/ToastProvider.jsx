import { useCallback, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { ToastContext } from '@/toast/ToastContext';

const TOAST_DURATION_MS = 4500;

const TONE_META = {
  success: { Icon: CheckCircle2, color: 'var(--success)' },
  error: { Icon: AlertTriangle, color: 'var(--danger)' },
  info: { Icon: Info, color: 'var(--info)' },
};

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextIdRef = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback((message, tone = 'success') => {
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text) {
      return;
    }
    const id = nextIdRef.current++;
    setToasts((current) => [...current.slice(-2), { id, message: text, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, TOAST_DURATION_MS);
  }, []);

  const value = useMemo(
    () => ({
      toast: {
        success: (message) => push(message, 'success'),
        error: (message) => push(message, 'error'),
        info: (message) => push(message, 'info'),
      },
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed right-3 bottom-3 z-[80] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2 sm:right-5 sm:bottom-5"
      >
        {toasts.map((toast) => {
          const meta = TONE_META[toast.tone] ?? TONE_META.info;
          const { Icon } = meta;
          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className="toast-enter pointer-events-auto flex max-sm:not-last:hidden items-start gap-2.5 rounded-xl border border-border bg-popover p-3 shadow-lg"
            >
              <Icon
                className="mt-0.5 size-4 shrink-0"
                style={{ color: meta.color }}
                aria-hidden="true"
              />
              <p className="min-w-0 flex-1 text-sm break-words text-popover-foreground">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
