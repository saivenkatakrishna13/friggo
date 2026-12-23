import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/useAuth';
import FullPageLoader from '@/components/common/FullPageLoader';
import { getSafeReturnPath } from '@/utils/validation';

export default function PublicOnlyRoute() {
  const { status } = useAuth();
  const [searchParams] = useSearchParams();

  if (status === 'checking') {
    return <FullPageLoader label="Checking your session…" />;
  }

  if (status === 'authenticated') {
    const returnTo = getSafeReturnPath(searchParams.get('returnTo'), '/dashboard');
    return <Navigate to={returnTo} replace />;
  }

  // When session verification is temporarily unavailable, allow the login and
  // register forms to render so the visitor can try authenticating again.
  return <Outlet />;
}
