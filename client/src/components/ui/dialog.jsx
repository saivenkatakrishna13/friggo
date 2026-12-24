import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const openStack = [];
let scrollLockCount = 0;
let previousBodyOverflow = '';

function lockScroll() {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
}

function unlockScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
  }
}

function getFocusable(container) {
  if (!container) {
    return [];
  }
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0
  );
}

/**
 * Accessible modal dialog or side drawer with focus trap, Escape close,
 * backdrop click and focus restoration. Works with nested dialogs.
 */
export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'dialog',
  size = 'md',
  preventClose = false,
  className,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const preventCloseRef = useRef(preventClose);
  const stackIdRef = useRef(Symbol('modal'));

  useEffect(() => {
    onCloseRef.current = onClose;
    preventCloseRef.current = preventClose;
  });

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const stackId = stackIdRef.current;
    const trigger = document.activeElement;
    const panel = panelRef.current;
    openStack.push(stackId);
    lockScroll();

    const focusTimer = window.setTimeout(() => {
      const active = document.activeElement;
      const inside = panel && panel.contains(active);
      if (!inside || active === document.body) {
        const focusable = getFocusable(panel);
        const preferred = panel?.querySelector('[data-autofocus]');
        (preferred || focusable[0] || panel)?.focus?.();
      }
    }, 0);

    function handleKeyDown(event) {
      if (openStack[openStack.length - 1] !== stackId) {
        return;
      }

      if (event.key === 'Escape') {
        if (event.defaultPrevented || event.isComposing || preventCloseRef.current) {
          return;
        }
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== 'Tab' || !panel) {
        return;
      }

      const focusable = getFocusable(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = panel.contains(active);

      if (event.shiftKey && (!inside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const index = openStack.lastIndexOf(stackId);
      if (index >= 0) {
        openStack.splice(index, 1);
      }
      unlockScroll();
      if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
        window.setTimeout(() => {
          if (trigger.isConnected) {
            trigger.focus();
          }
        }, 0);
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const isDrawer = variant === 'drawer';
  const sizeClass = isDrawer
    ? 'w-full max-w-lg'
    : size === 'sm'
      ? 'w-full max-w-md'
      : size === 'lg'
        ? 'w-full max-w-2xl'
        : 'w-full max-w-lg';

  return createPortal(
    <div className="fixed inset-0 z-[70] flex justify-center" role="presentation">
      <div
        className="overlay-enter absolute inset-0 bg-black/65 backdrop-blur-[2px]"
        aria-hidden="true"
        onMouseDown={() => {
          if (!preventCloseRef.current) {
            onCloseRef.current?.();
          }
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        aria-label={title ? undefined : 'Dialog'}
        tabIndex={-1}
        className={cn(
          'surface-float relative z-10 flex flex-col border border-border bg-card text-card-foreground outline-none',
          isDrawer
            ? 'drawer-enter ml-auto h-full max-h-screen rounded-l-2xl border-y-0 border-r-0'
            : 'dialog-enter m-3 max-h-[calc(100vh-1.5rem)] self-center rounded-xl sm:m-6 sm:max-h-[calc(100vh-3rem)]',
          sizeClass,
          className
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {title ? (
              <h2 id={titleId} className="text-base font-semibold tracking-tight break-words">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p id={descriptionId} className="mt-1 text-sm break-words text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!preventCloseRef.current) {
                onCloseRef.current?.();
              }
            }}
            aria-label="Close dialog"
            disabled={preventClose}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {children}
        </div>

        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3.5 sm:px-5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
