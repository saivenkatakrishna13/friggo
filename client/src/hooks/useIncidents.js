import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  buildIncidentListParams,
  createIncidentRequest,
  fetchIncident,
  fetchIncidentActivities,
  fetchIncidents,
} from '@/api/incidents';

export function useIncidents(filters, { enabled = true } = {}) {
  const params = buildIncidentListParams(filters);

  return useQuery({
    queryKey: ['incidents', 'list', params],
    queryFn: ({ signal }) => fetchIncidents(params, { signal }),
    enabled,
  });
}

export function useIncident(id) {
  return useQuery({
    queryKey: ['incidents', 'detail', id],
    queryFn: ({ signal }) => fetchIncident(id, { signal }),
    enabled: Boolean(id),
  });
}

export function useIncidentActivities(id, { page = 1, limit = 20 } = {}) {
  return useQuery({
    queryKey: ['incidents', 'activities', id, page, limit],
    queryFn: ({ signal }) => fetchIncidentActivities(id, { page, limit }, { signal }),
    enabled: Boolean(id),
  });
}

export function useCreateIncident() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createIncidentRequest,
    onSuccess: (incident) => {
      if (incident?.id) {
        queryClient.setQueryData(['incidents', 'detail', incident.id], incident);
        queryClient.removeQueries({
          queryKey: ['incidents', 'activities', incident.id],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['incidents', 'list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
