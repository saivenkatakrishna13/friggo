import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function PaginationControls({
  page,
  totalPages,
  hasPreviousPage,
  hasNextPage,
  onPageChange,
  disabled = false,
  label = 'Pagination',
}) {
  const safeTotalPages = Math.max(1, totalPages || 0);

  return (
    <nav aria-label={label} className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || !hasPreviousPage}
        aria-label="Previous page"
      >
        <ChevronLeft aria-hidden="true" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      <span className="px-1 text-xs text-muted-foreground tabular-nums" aria-live="polite">
        Page {page} of {safeTotalPages}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || !hasNextPage}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}
