import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDot,
  Clock,
  FileText,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  UserPlus,
  UserRound,
  UserX,
} from 'lucide-react';
import UserAvatar from '@/components/common/UserAvatar';
import {
  ACTIVITY_ACTION_LABELS,
  CATEGORY_LABELS,
  CHANGE_FIELD_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '@/utils/constants';
import { formatRelativeTime, formatUtcDateTime } from '@/utils/format';

const ACTION_ICONS = {
  incident_created: CircleDot,
  incident_updated: FileText,
  status_changed: RefreshCw,
  priority_changed: AlertTriangle,
  assigned: UserPlus,
  reassigned: UserRound,
  unassigned: UserX,
  comment_added: MessageSquare,
  resolved: CheckCircle2,
  reopened: RotateCcw,
};

const ACTION_TONES = {
  incident_created: {
    color: 'var(--info)',
    background: 'var(--info-surface)',
    borderColor: 'var(--info-border)',
  },
  incident_updated: {
    color: 'var(--muted-foreground)',
    background: 'var(--muted)',
    borderColor: 'var(--border)',
  },
  status_changed: {
    color: 'var(--status-investigating)',
    background: 'var(--status-investigating-bg)',
    borderColor: 'var(--status-investigating-border)',
  },
  priority_changed: {
    color: 'var(--priority-p2)',
    background: 'var(--priority-p2-bg)',
    borderColor: 'var(--priority-p2-border)',
  },
  assigned: {
    color: 'var(--primary)',
    background: 'var(--accent)',
    borderColor: 'var(--border)',
  },
  reassigned: {
    color: 'var(--primary)',
    background: 'var(--accent)',
    borderColor: 'var(--border)',
  },
  unassigned: {
    color: 'var(--muted-foreground)',
    background: 'var(--muted)',
    borderColor: 'var(--border)',
  },
  comment_added: {
    color: 'var(--cyan)',
    background: 'var(--info-surface)',
    borderColor: 'var(--info-border)',
  },
  resolved: {
    color: 'var(--success)',
    background: 'var(--success-surface)',
    borderColor: 'var(--success-border)',
  },
  reopened: {
    color: 'var(--warning)',
    background: 'var(--warning-surface)',
    borderColor: 'var(--warning-border)',
  },
};

const ACTION_LABELS = {
  ...ACTIVITY_ACTION_LABELS,
  assigned: 'Assigned',
  reassigned: 'Reassigned',
  unassigned: 'Unassigned',
  status_changed: 'Status changed',
  priority_changed: 'Priority changed',
  incident_updated: 'Details updated',
  comment_added: 'Comment',
  resolved: 'Resolved',
  reopened: 'Reopened',
};

function getActionLabel(action) {
  if (ACTION_LABELS[action]) {
    return ACTION_LABELS[action];
  }
  if (typeof action === 'string' && action.length > 0) {
    return action.replaceAll('_', ' ');
  }
  return 'Activity';
}

function getFieldLabel(field) {
  return CHANGE_FIELD_LABELS[field] ?? field ?? 'Field';
}

function formatChangeValue(field, value, resolveUser) {
  if (field === 'assignedTo' || field === 'resolvedBy') {
    if (value === null || value === undefined || value === '') {
      return field === 'assignedTo' ? 'Unassigned' : 'None';
    }
    const name = resolveUser?.(value);
    return name || 'Unknown user';
  }

  if (value === null || value === undefined || value === '') {
    return 'None';
  }

  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  const text = String(value);

  if (field === 'status' && STATUS_LABELS[text]) {
    return STATUS_LABELS[text];
  }
  if (field === 'priority' && PRIORITY_LABELS[text]) {
    return `${text} · ${PRIORITY_LABELS[text]}`;
  }
  if (field === 'category' && CATEGORY_LABELS[text]) {
    return CATEGORY_LABELS[text];
  }
  if (field === 'resolvedAt') {
    const formatted = formatUtcDateTime(text);
    return formatted === '—' ? text : formatted;
  }

  return text;
}

const LONG_FIELDS = new Set(['description', 'resolutionNotes']);

export default function ActivityTimeline({ activities, resolveUser }) {
  return (
    <ol className="relative space-y-5 pl-6">
      <span
        aria-hidden="true"
        className="timeline-line pointer-events-none absolute top-0 bottom-0 left-0 w-px"
      />
      {activities.map((activity) => {
        const Icon = ACTION_ICONS[activity.action] ?? Clock;
        const tone = ACTION_TONES[activity.action] ?? ACTION_TONES.incident_updated;
        const actorName = activity.actor?.name || 'Unknown user';
        const changes = Array.isArray(activity.changes) ? activity.changes : [];
        const message = typeof activity.message === 'string' ? activity.message : '';
        const relative = formatRelativeTime(activity.createdAt);
        const exact = formatUtcDateTime(activity.createdAt);
        const isComment = activity.action === 'comment_added';
        const showMessage =
          message && (changes.length === 0 || isComment || activity.action === 'reopened');

        return (
          <li key={activity.id} className="timeline-enter relative">
            <span
              className="absolute top-0 -left-[37px] flex size-7 items-center justify-center rounded-full border shadow-[var(--elevation-1)]"
              style={{
                color: tone.color,
                backgroundColor: tone.background,
                borderColor: tone.borderColor,
              }}
            >
              <Icon className="size-3.5" aria-hidden="true" />
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <UserAvatar name={actorName} size="sm" />
                  <h3 className="text-sm font-semibold text-foreground">
                    {getActionLabel(activity.action)}
                  </h3>
                </span>
                <p className="text-xs text-muted-foreground">
                  by <span className="text-secondary-foreground">{actorName}</span>
                </p>
              </div>

              <p className="mt-1 text-xs text-muted-foreground">
                <time
                  dateTime={activity.createdAt || undefined}
                  title={exact}
                  aria-label={`${relative}. Exact time: ${exact}`}
                  tabIndex={0}
                  className="rounded-sm underline decoration-dotted underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {relative}
                </time>
              </p>

              {showMessage ? (
                <p
                  className={
                    isComment
                      ? 'mt-2 rounded-xl border border-border bg-surface/70 px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground shadow-[var(--elevation-1)]'
                      : 'mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground'
                  }
                >
                  {message}
                </p>
              ) : null}

              {changes.length > 0 ? (
                <dl className="mt-2.5 space-y-2 rounded-lg border border-border bg-background/60 p-3 text-xs">
                  {changes.map((change, index) => {
                    const previousText = formatChangeValue(
                      change.field,
                      change.previousValue,
                      resolveUser
                    );
                    const nextText = formatChangeValue(change.field, change.newValue, resolveUser);
                    const long = LONG_FIELDS.has(change.field);
                    return (
                      <div key={`${activity.id}-change-${index}`}>
                        <dt className="font-medium text-muted-foreground">
                          {getFieldLabel(change.field)}
                        </dt>
                        <dd className="mt-1 flex flex-wrap items-start gap-1.5 text-secondary-foreground">
                          <span
                            className={
                              long
                                ? 'min-w-0 flex-1 basis-full break-words whitespace-pre-wrap line-through decoration-muted-foreground/60'
                                : 'min-w-0 break-words whitespace-pre-wrap'
                            }
                          >
                            {previousText}
                          </span>
                          <ArrowRight
                            className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="sr-only">changed to</span>
                          <span
                            className={
                              long
                                ? 'min-w-0 flex-1 basis-full break-words whitespace-pre-wrap'
                                : 'min-w-0 break-words whitespace-pre-wrap'
                            }
                          >
                            {nextText}
                          </span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
