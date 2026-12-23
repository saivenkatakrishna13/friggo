import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));

/** Repository root, resolved from this file so no absolute paths are stored. */
export const REPO_ROOT = resolve(join(here, '..', '..', '..'));

export const SHOT_DIR = process.env.INCIDENTFLOW_RUN_DIR;
export const SESSION_ROOT = join(SHOT_DIR, 'session');

export const STATE_FILE = join(SESSION_ROOT, 'state.json');
export const APP_DIR = join(SESSION_ROOT, 'app');
export const DB_DIR = join(SESSION_ROOT, 'db');
export const LOG_DIR = join(SESSION_ROOT, 'logs');
