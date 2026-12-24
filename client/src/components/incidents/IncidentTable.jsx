import { Link } from 'react-router-dom';
import IncidentRowActions from '@/components/incidents/IncidentRowActions';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import CategoryBadge from '@/components/common/CategoryBadge';
import UserAvatar from '@/components/common/UserAvatar';
import { formatRelativeTime, formatUtcDateTime } from '@/utils/format';

export default function IncidentTable({ incidents, listPath }) {
  return (
    <div className="surface-raised hidden overflow-x-auto rounded-xl border border-border bg-card xl:block">
      <table className="w-full min-w-[960px] text-left text-sm">
        <caption className="sr-only">Incident list</caption>
        <thead className="border-b border-border bg-surface/70 text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Incident
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Status
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Priority
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Category
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Affected service
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Assigned to
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Created (UTC)
            </th>
            <th scope="col" className="px-3 py-3 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {incidents.map((incident) => (
            <tr
              key={incident.id}
              className="group align-top transition-colors hover:bg-accent/35 focus-within:bg-accent/35"
            >
              <td className="max-w-[320px] px-4 py-3.5">
                <Link
                  to={`/incidents/${incident.id}`}
                  state={{ from: listPath }}
                  className="block rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="mono-id inline-flex rounded border border-border/70 bg-background/60 px-1.5 py-0.5 text-muted-foreground transition-colors group-hover:border-primary/35 group-hover:text-primary">
                    {incident.incidentNumber}
                  </span>
                  <span
                    className="mt-1.5 block line-clamp-2 font-medium text-foreground transition-colors group-hover:text-primary"
                    title={incident.title}
                  >
                    {incident.title}
                  </span>
                </Link>
              </td>
              <td className="px-3 py-3.5">
                <StatusBadge status={incident.status} />
              </td>
              <td className="px-3 py-3.5">
                <PriorityBadge priority={incident.priority} />
              </td>
              <td className="px-3 py-3.5">
                <CategoryBadge category={incident.category} />
              </td>
              <td className="max-w-[180px] px-3 py-3.5">
                <span
                  className="block truncate text-secondary-foreground"
                  title={incident.affectedService}
                >
                  {incident.affectedService}
                </span>
              </td>
              <td className="max-w-[180px] px-3 py-3.5 text-secondary-foreground">
                {incident.assignedTo?.name ? (
                  <span className="flex min-w-0 items-center gap-2">
                    <UserAvatar name={incident.assignedTo.name} size="sm" />
                    <span className="truncate" title={incident.assignedTo.name}>
                      {incident.assignedTo.name}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Unassigned</span>
                )}
              </td>
              <td className="px-4 py-3.5 text-xs whitespace-nowrap text-muted-foreground">
                <span className="block">{formatUtcDateTime(incident.createdAt)}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground/80">
                  {formatRelativeTime(incident.createdAt)}
                </span>
              </td>
              <td className="px-3 py-2.5 text-right">
                <div className="flex justify-end">
                  <IncidentRowActions incident={incident} listPath={listPath} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
