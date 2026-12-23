import { lazy, Suspense } from 'react';
import FullPageLoader from '@/components/common/FullPageLoader';
import { Route, Routes } from 'react-router-dom';
import ProtectedRoute from '@/auth/ProtectedRoute';
import PublicOnlyRoute from '@/auth/PublicOnlyRoute';
import AuthLayout from '@/layouts/AuthLayout';
import MainLayout from '@/layouts/MainLayout';
import WorkspaceLayout from '@/layouts/WorkspaceLayout';
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const IncidentDetailPage = lazy(() => import('@/pages/IncidentDetailPage'));
const IncidentsPage = lazy(() => import('@/pages/IncidentsPage'));
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const NewIncidentPage = lazy(() => import('@/pages/NewIncidentPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const SystemStatusPage = lazy(() => import('@/pages/SystemStatusPage'));

export default function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/status" element={<SystemStatusPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<WorkspaceLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/incidents/new" element={<NewIncidentPage />} />
            <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
