import { Loader2 } from 'lucide-react';
import PulseMark from '@/components/common/PulseMark';

export default function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <PulseMark className="size-9" />
        <span className="text-lg font-semibold tracking-tight">IncidentFlow</span>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
