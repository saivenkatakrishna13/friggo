import { queryClient } from '@/lib/queryClient';

const PRIVATE_QUERY_ROOTS = ['auth', 'dashboard', 'incidents', 'engineers'];

/**
 * Remove authenticated query caches while keeping the public health check.
 */
export function clearPrivateQueryCache() {
  queryClient.removeQueries({
    predicate: (query) => PRIVATE_QUERY_ROOTS.includes(query.queryKey[0]),
  });
}
