import { Route, Routes } from 'react-router-dom';
import MainLayout from '@/layouts/MainLayout';
import NotFoundPage from '@/pages/NotFoundPage';
import SystemStatusPage from '@/pages/SystemStatusPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<SystemStatusPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
