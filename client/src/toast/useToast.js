import { useContext } from 'react';
import { ToastContext } from '@/toast/ToastContext';

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      toast: { success: () => {}, error: () => {}, info: () => {} },
      dismiss: () => {},
    };
  }
  return context;
}
