import { useRef, useState } from 'react';
import { AlertCircle, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useAddComment } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { getErrorMessage } from '@/utils/errors';
import { LIMITS, validateComment } from '@/utils/incidentMutations';

export default function CommentComposer({ incidentId }) {
  const addComment = useAddComment(incidentId);
  const { toast } = useToast();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const pendingRef = useRef(false);

  const trimmed = message.trim();

  async function submit() {
    if (pendingRef.current) {
      return;
    }
    const validation = validateComment(message);
    if (validation) {
      setError(validation);
      return;
    }
    pendingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      await addComment.mutateAsync(trimmed);
      // Clear only on success.
      setMessage('');
      toast.success('Comment added.');
    } catch (err) {
      // Keep the input on error.
      setError(getErrorMessage(err, 'The comment could not be added. Please try again.'));
    } finally {
      pendingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleKeyDown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form
      className="space-y-2 rounded-xl border border-border bg-surface/60 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="comment-message" className="field-label">
        Add a comment
      </label>
      <Textarea
        id="comment-message"
        value={message}
        onChange={(event) => {
          setMessage(event.target.value);
          if (error) {
            setError('');
          }
        }}
        onKeyDown={handleKeyDown}
        rows={3}
        maxLength={LIMITS.COMMENT_MAX}
        placeholder="Share an update or finding. Plain text only."
        disabled={submitting}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? 'comment-error' : 'comment-hint'}
        className="min-h-20"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="comment-hint" className="text-[11px] text-muted-foreground">
          {message.length} / {LIMITS.COMMENT_MAX} · Press Ctrl or ⌘ + Enter to send
        </p>
        <Button type="submit" size="sm" disabled={submitting || !trimmed} aria-busy={submitting}>
          {submitting ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Send aria-hidden="true" />
          )}
          {submitting ? 'Sending…' : 'Add comment'}
        </Button>
      </div>
      {error ? (
        <p
          id="comment-error"
          role="alert"
          className="flex items-start gap-1.5 text-xs text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="break-words">{error}</span>
        </p>
      ) : null}
    </form>
  );
}
