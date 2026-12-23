import { useEffect, useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addIncidentCommentRequest,
  assignIncidentRequest,
  buildIncidentListParams,
  createIncidentRequest,
  fetchIncident,
  fetchIncidentActivities,
  fetchIncidents,
  reopenIncidentRequest,
  resolveIncidentRequest,
  updateIncidentPriorityRequest,
  updateIncidentRequest,
  updateIncidentStatusRequest,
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

/**
 * Newest-first infinite timeline with Load more pages.
 */
export function useIncidentActivitiesTimeline(id, { limit = 20, enabled = true } = {}) {
  return useInfiniteQuery({
    queryKey: ['incidents', 'activities', id, 'timeline', limit],
    queryFn: ({ pageParam = 1, signal }) =>
      fetchIncidentActivities(id, { page: pageParam, limit }, { signal }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage?.pagination?.hasNextPage ? lastPage.pagination.page + 1 : undefined,
    enabled: Boolean(id) && enabled,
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

function applyIncidentMutationSuccess(queryClient, incident) {
  if (!incident?.id) {
    return;
  }

  // The server response is the full detail. Use it as the new cache value
  // instead of refetching the detail.
  queryClient.setQueryData(['incidents', 'detail', incident.id], incident);
  queryClient.invalidateQueries({ queryKey: ['incidents', 'list'] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  queryClient.invalidateQueries({ queryKey: ['incidents', 'activities', incident.id] });
}

function useIncidentMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    retry: false,
    onSuccess: (incident) => applyIncidentMutationSuccess(queryClient, incident),
  });
}

export function useUpdateIncident() {
  return useIncidentMutation(({ id, payload }) => updateIncidentRequest(id, payload));
}

export function useAssignIncident() {
  return useIncidentMutation(({ id, payload }) => assignIncidentRequest(id, payload));
}

export function useUpdatePriority() {
  return useIncidentMutation(({ id, payload }) => updateIncidentPriorityRequest(id, payload));
}

export function useUpdateStatus() {
  return useIncidentMutation(({ id, payload }) => updateIncidentStatusRequest(id, payload));
}

export function useResolveIncident() {
  return useIncidentMutation(({ id, payload }) => resolveIncidentRequest(id, payload));
}

export function useReopenIncident() {
  return useIncidentMutation(({ id, payload }) => reopenIncidentRequest(id, payload));
}

export function useAddComment(id) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (message) => addIncidentCommentRequest(id, message),
    retry: false,
    onSuccess: () => {
      // Comments only add a timeline event; do not refetch the incident detail.
      queryClient.invalidateQueries({ queryKey: ['incidents', 'activities', id] });
    },
  });
}

/**
 * Keep the URL activityPage in sync with the loaded pages of the infinite
 * timeline. When the URL asks for a later page, fetch pages until it is loaded.
 */
export function useActivityPageSync(timelineQuery, targetPage, onSyncedPages) {
  const pages = timelineQuery.data?.pages;
  const loadedPages = pages?.length ?? 0;
  const hasNextPage = Boolean(timelineQuery.hasNextPage);
  const isFetchingNextPage = Boolean(timelineQuery.isFetchingNextPage);
  const fetchNextPage = timelineQuery.fetchNextPage;
  const failed = timelineQuery.isFetchNextPageError;

  const flat = useMemo(() => {
    if (!pages) {
      return { activities: [], pagination: undefined };
    }
    const seen = new Set();
    const activities = [];
    for (const page of pages) {
      for (const activity of page?.activities ?? []) {
        if (activity?.id && seen.has(activity.id)) {
          continue;
        }
        if (activity?.id) {
          seen.add(activity.id);
        }
        activities.push(activity);
      }
    }
    return { activities, pagination: pages[0]?.pagination };
  }, [pages]);

  useEffect(() => {
    if (failed || !hasNextPage || isFetchingNextPage) {
      return;
    }
    if (loadedPages < targetPage) {
      fetchNextPage();
    }
  }, [loadedPages, targetPage, hasNextPage, isFetchingNextPage, fetchNextPage, failed]);

  useEffect(() => {
    if (loadedPages === 0 || (loadedPages < targetPage && hasNextPage)) {
      return;
    }
    onSyncedPages(Math.max(1, loadedPages));
  }, [loadedPages, targetPage, hasNextPage, onSyncedPages]);

  return flat;
}
