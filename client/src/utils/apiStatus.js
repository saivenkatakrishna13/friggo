export function apiStatus({ isPending, isPaused, error, data }) {
  if (isPaused) return { label: 'API offline', tone: 'danger' };
  if (isPending) return { label: 'Connecting…', tone: 'warning' };
  if (error?.status === 503) return { label: 'API degraded', tone: 'warning' };
  if (error || data?.data?.status !== 'healthy') return { label: 'API offline', tone: 'danger' };
  if (data.data.database !== 'connected') return { label: 'API degraded', tone: 'warning' };
  return { label: 'API online', tone: 'success' };
}
