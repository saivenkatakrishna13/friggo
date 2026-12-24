/**
 * Copy plain text to the clipboard. Throws when the browser blocks access.
 */
export async function copyToClipboard(text) {
  const value = String(text ?? '');
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  throw new Error('Clipboard is not available in this browser.');
}
