import { Link } from 'react-router-dom';
import IncidentRowActions from '@/components/incidents/IncidentRowActions';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import CategoryBadge from '@/components/common/CategoryBadge';
import { formatUtcDateTime } from '@/utils/format';

export default function IncidentTable({ incidents, listPath }) {
  return (
    <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
      <table className="w-full min-w-[920px] text-left text-sm">
        <caption className="sr-only">Incident list</caption>
        <thead className="border-b border-border bg-surface/60 text-[11px] tracking-wide text-muted-foreground uppercase">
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
            <tr key={incident.id} className="align-top transition-colors hover:bg-accent/30">
              <td className="max-w-[320px] px-4 py-3">
                <Link
                  to={`/incidents/${incident.id}`}
                  state={{ from: listPath }}
                  className="group block rounded-md focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="mono-id text-muted-foreground group-hover:text-primary">
                    {incident.incidentNumber}
                  </span>
                  <span className="mt-1 block font-medium text-foreground group-hover:text-primary">
                    {incident.title}
                  </span>
                </Link>
              </td>
              <td className="px-3 py-3">
                <StatusBadge status={incident.status} />
              </td>
              <td className="px-3 py-3">
                <PriorityBadge priority={incident.priority} />
              </td>
              <td className="px-3 py-3">
                <CategoryBadge category={incident.category} />
              </td>
              <td className="max-w-[180px] px-3 py-3">
                <span className="block truncate text-secondary-foreground">
                  {incident.affectedService}
                </span>
              </td>
              <td className="px-3 py-3 whitespace-nowrap text-secondary-foreground">
                {incident.assignedTo?.name || (
                  <span className="text-muted-foreground">Unassigned</span>
                )}
              </td>
              <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground">
                {formatUtcDateTime(incident.createdAt)}
              </td>
              <td className="px-3 py-2 text-right">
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
