import { readFileSync } from 'node:fs';
import { STATE_FILE } from './paths.mjs';

let cached = null;

/**
 * Read the setup state written by global-setup.mjs.
 * The file holds ports, the database name and seeded user ids. It never holds
 * passwords or tokens.
 */
export function readState() {
  if (cached) return cached;
  cached = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  return cached;
}

export function apiUrl(pathname = '/') {
  const { apiOrigin, apiPrefix } = readState();
  return `${apiOrigin}${apiPrefix}${pathname}`;
}
