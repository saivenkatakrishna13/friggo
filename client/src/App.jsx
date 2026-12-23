import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from '@/auth/AuthProvider';
import ScrollManager from '@/components/common/ScrollManager';
import { queryClient } from '@/lib/queryClient';
import AppRoutes from '@/routes/AppRoutes';
import ThemeProvider from '@/theme/ThemeProvider';
import ToastProvider from '@/toast/ToastProvider';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <ScrollManager />
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
