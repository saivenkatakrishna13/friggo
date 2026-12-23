import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Link2, Loader2, MoreHorizontal, UserPlus } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { fetchIncident } from '@/api/incidents';
import { useAssignIncident } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { getErrorMessage } from '@/utils/errors';
import { classifyIncidentConflict, CONFLICT_TYPES } from '@/utils/incidentConflicts';
import { canClaimIncident, toIdString } from '@/utils/incidentPermissions';
import { cn } from '@/lib/utils';

const MENU_WIDTH = 220;

async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error('Clipboard is not available in this browser.');
}

export default function IncidentRowActions({ incident, listPath }) {
  const { user } = useAuth();
  const assignIncident = useAssignIncident();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [menuError, setMenuError] = useState('');
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const itemRefs = useRef([]);
  const assigningRef = useRef(false);

  const canAssignToMe =
    incident.status !== 'resolved' &&
    incident.assignedTo?.id !== toIdString(user?.id) &&
    canClaimIncident(user, incident);

  const updatePosition = useCallback(() => {
    const button = buttonRef.current;
    if (!button) {
      return;
    }
    const rect = button.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, viewportWidth - MENU_WIDTH - 8));
    const estimatedHeight = 190;
    const top =
      rect.bottom + estimatedHeight + 8 > viewportHeight
        ? Math.max(8, rect.top - estimatedHeight - 6)
        : rect.bottom + 6;
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    updatePosition();

    function handlePointerDown(event) {
      if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        return;
      }
      const items = itemRefs.current.filter(Boolean);
      if (items.length === 0) {
        return;
      }
      event.preventDefault();
      const currentIndex = items.indexOf(document.activeElement);
      let nextIndex = currentIndex;
      if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = items.length - 1;
      } else if (event.key === 'ArrowDown') {
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
      } else if (event.key === 'ArrowUp') {
        nextIndex =
          currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
      }
      items[nextIndex]?.focus();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const focusTimer = window.setTimeout(() => {
      const first = itemRefs.current.find(Boolean);
      first?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  if (!incident?.id) {
    return null;
  }

  function toggleMenu() {
    setMenuError('');
    setOpen((current) => !current);
  }

  async function handleCopy(kind) {
    const value =
      kind === 'number'
        ? incident.incidentNumber
        : `${window.location.origin}/incidents/${incident.id}`;
    try {
      await copyText(value);
      toast.success(kind === 'number' ? 'Incident number copied.' : 'Incident link copied.');
      setOpen(false);
    } catch {
      setMenuError(
        kind === 'number'
          ? `Could not copy. Incident number: ${incident.incidentNumber}`
          : `Could not copy. Link: ${value}`
      );
    }
  }

  async function handleAssignToMe() {
    if (assigningRef.current) {
      return;
    }
    assigningRef.current = true;
    setAssigning(true);
    setMenuError('');
    try {
      // The list summary has no version. Load fresh detail first.
      const fresh = await fetchIncident(incident.id);
      if (!fresh) {
        throw new Error('The incident could not be loaded.');
      }
      if (fresh.status === 'resolved') {
        setMenuError('Resolved incidents must be reopened before assignment changes.');
        return;
      }
      if (toIdString(fresh.assignedTo) === toIdString(user?.id)) {
        setMenuError('You are already assigned to this incident.');
        return;
      }
      if (!canClaimIncident(user, fresh)) {
        setMenuError('This incident is no longer available to claim. Refresh the list.');
        return;
      }
      await assignIncident.mutateAsync({
        id: incident.id,
        payload: { assignedTo: toIdString(user?.id), version: fresh.version },
      });
      toast.success('Incident assigned to you.');
      setOpen(false);
    } catch (error) {
      const classified = classifyIncidentConflict(error);
      if (classified.type === CONFLICT_TYPES.STALE_VERSION) {
        setMenuError(
          'Another user updated this incident. Open it to review the latest version, then try again.'
        );
      } else {
        setMenuError(getErrorMessage(error, 'The incident could not be assigned.'));
      }
    } finally {
      assigningRef.current = false;
      setAssigning(false);
    }
  }

  const items = [
    {
      key: 'view',
      visible: true,
      content: (
        <Link
          to={`/incidents/${incident.id}`}
          state={{ from: listPath }}
          role="menuitem"
          onClick={() => setOpen(false)}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ExternalLink className="size-4 text-muted-foreground" aria-hidden="true" />
          View incident
        </Link>
      ),
    },
    {
      key: 'copy-number',
      visible: true,
      content: (
        <button
          type="button"
          role="menuitem"
          onClick={() => handleCopy('number')}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Copy className="size-4 text-muted-foreground" aria-hidden="true" />
          Copy incident number
        </button>
      ),
    },
    {
      key: 'copy-link',
      visible: true,
      content: (
        <button
          type="button"
          role="menuitem"
          onClick={() => handleCopy('link')}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Link2 className="size-4 text-muted-foreground" aria-hidden="true" />
          Copy incident link
        </button>
      ),
    },
    {
      key: 'assign-me',
      visible: canAssignToMe,
      content: (
        <button
          type="button"
          role="menuitem"
          onClick={handleAssignToMe}
          disabled={assigning}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          {assigning ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : (
            <UserPlus className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          {assigning ? 'Assigning…' : 'Assign to me'}
        </button>
      ),
    },
  ].filter((item) => item.visible);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${incident.incidentNumber}`}
        className={cn(
          'press-feedback flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
          open && 'bg-accent text-foreground'
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>

      {open && coords
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${incident.incidentNumber}`}
              style={{ top: coords.top, left: coords.left, width: MENU_WIDTH }}
              className="dialog-enter fixed z-[65] rounded-xl border border-border bg-popover p-1.5 shadow-xl"
            >
              {items.map((item, index) => (
                <div
                  key={item.key}
                  ref={(node) => {
                    itemRefs.current[index] = node?.firstElementChild ?? null;
                  }}
                >
                  {item.content}
                </div>
              ))}
              {menuError ? (
                <p
                  role="alert"
                  className="mt-1 rounded-md border border-[var(--danger-border)] bg-[var(--danger-surface)] px-2.5 py-2 text-xs break-words text-foreground"
                >
                  {menuError}
                </p>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
