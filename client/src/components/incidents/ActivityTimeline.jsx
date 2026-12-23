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
import {
  ACTIVITY_ACTION_LABELS,
  CATEGORY_LABELS,
  CHANGE_FIELD_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '@/utils/constants';
import { formatUtcDateTime } from '@/utils/format';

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

function getActionLabel(action) {
  if (ACTIVITY_ACTION_LABELS[action]) {
    return ACTIVITY_ACTION_LABELS[action];
  }

  if (typeof action === 'string' && action.length > 0) {
    return action.replaceAll('_', ' ');
  }

  return 'Activity';
}

function getFieldLabel(field) {
  return CHANGE_FIELD_LABELS[field] ?? field ?? 'Field';
}

function formatChangeValue(field, value) {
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

  return text;
}

export default function ActivityTimeline({ activities }) {
  return (
    <ol className="relative space-y-5 border-l border-border pl-6">
      {activities.map((activity) => {
        const Icon = ACTION_ICONS[activity.action] ?? Clock;
        const actorName = activity.actor?.name || 'Unknown user';
        const changes = Array.isArray(activity.changes) ? activity.changes : [];
        const message = typeof activity.message === 'string' ? activity.message : '';

        return (
          <li key={activity.id} className="relative">
            <span className="absolute top-0 -left-[37px] flex size-7 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                  {getActionLabel(activity.action)}
                </h3>
                <p className="text-xs text-muted-foreground">
                  by <span className="text-secondary-foreground">{actorName}</span>
                </p>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatUtcDateTime(activity.createdAt)}
              </p>

              {message ? (
                <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground">
                  {message}
                </p>
              ) : null}

              {changes.length > 0 ? (
                <dl className="mt-2.5 space-y-2 rounded-lg border border-border bg-background/60 p-3 text-xs">
                  {changes.map((change, index) => (
                    <div key={`${activity.id}-change-${index}`}>
                      <dt className="font-medium text-muted-foreground">
                        {getFieldLabel(change.field)}
                      </dt>
                      <dd className="mt-1 flex flex-wrap items-center gap-1.5 break-words text-secondary-foreground">
                        <span>{formatChangeValue(change.field, change.previousValue)}</span>
                        <ArrowRight
                          className="size-3 shrink-0 text-muted-foreground"
                          aria-label="changed to"
                        />
                        <span>{formatChangeValue(change.field, change.newValue)}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
