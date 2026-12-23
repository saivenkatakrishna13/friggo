import { Link } from 'react-router-dom';
import IncidentRowActions from '@/components/incidents/IncidentRowActions';
import CategoryBadge from '@/components/common/CategoryBadge';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import { formatUtcDateTime } from '@/utils/format';

export default function IncidentCards({ incidents, listPath }) {
  return (
    <ul className="space-y-3 xl:hidden">
      {incidents.map((incident) => (
        <li key={incident.id}>
          <article className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="mono-id text-muted-foreground">{incident.incidentNumber}</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {formatUtcDateTime(incident.createdAt)}
                </span>
                <IncidentRowActions incident={incident} listPath={listPath} />
              </div>
            </div>

            <Link
              to={`/incidents/${incident.id}`}
              state={{ from: listPath }}
              className="mt-1.5 block rounded-md font-medium break-words hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {incident.title}
            </Link>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <StatusBadge status={incident.status} />
              <PriorityBadge priority={incident.priority} />
              <CategoryBadge category={incident.category} />
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border pt-3 text-xs">
              <div className="min-w-0">
                <dt className="text-muted-foreground">Affected service</dt>
                <dd
                  className="mt-0.5 truncate text-secondary-foreground"
                  title={incident.affectedService}
                >
                  {incident.affectedService}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Assigned to</dt>
                <dd
                  className="mt-0.5 truncate text-secondary-foreground"
                  title={incident.assignedTo?.name || 'Unassigned'}
                >
                  {incident.assignedTo?.name || 'Unassigned'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Reported by</dt>
                <dd
                  className="mt-0.5 truncate text-secondary-foreground"
                  title={incident.reportedBy?.name || 'Unknown user'}
                >
                  {incident.reportedBy?.name || 'Unknown user'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="mt-0.5 truncate text-secondary-foreground">
                  {formatUtcDateTime(incident.updatedAt)}
                </dd>
              </div>
            </dl>
          </article>
        </li>
      ))}
    </ul>
  );
}
