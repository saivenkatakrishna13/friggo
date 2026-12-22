import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import config from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';

const SHUTDOWN_TIMEOUT_MS = 10000;
const MAX_ERROR_DEPTH = 3;

const DATABASE_STARTUP_MESSAGES = Object.freeze({
  AUTHENTICATION:
    'MongoDB authentication failed. Check the database user name, password and authentication database.',
  TIMEOUT: 'MongoDB connection timed out. Check the network connection and the database host.',
  DNS: 'MongoDB host name could not be resolved. Check the host name in MONGODB_URI.',
  NETWORK:
    'Cannot reach MongoDB over the network. Check network connectivity and the database IP access list.',
  UNKNOWN: 'MongoDB connection failed for an unexpected reason. Check the database configuration.',
});

const AUTHENTICATION_CODES = ['18'];
const AUTHENTICATION_KEYWORDS = ['authentication failed', 'bad auth', 'auth failed'];
const DNS_CODES = ['enotfound', 'eai_again'];
const DNS_KEYWORDS = ['getaddrinfo', 'querysrv', 'enotfound', 'eai_again', 'could not resolve'];
const TIMEOUT_CODES = ['etimedout'];
const TIMEOUT_KEYWORDS = ['timed out', 'timeout'];
const NETWORK_CODES = [
  'econnrefused',
  'econnreset',
  'ehostunreach',
  'enetunreach',
  'econnaborted',
  'epipe',
];
const NETWORK_KEYWORDS = [
  'econnrefused',
  'econnreset',
  'network is unreachable',
  'host is unreachable',
  'whitelist',
  'ip access list',
  'connection refused',
  'socket',
];

let httpServer = null;
let isShuttingDown = false;

/**
 * Collect only the safe parts of a database error (codes and text) for local
 * classification. The collected values are never logged or returned to clients.
 */
function collectErrorSignals(error, signals, depth = 0) {
  if (!error || typeof error !== 'object' || depth > MAX_ERROR_DEPTH) {
    return;
  }

  if (error.code !== undefined && error.code !== null) {
    signals.codes.push(String(error.code).toLowerCase());
  }

  if (typeof error.message === 'string') {
    signals.texts.push(error.message.toLowerCase());
  }

  collectErrorSignals(error.reason, signals, depth + 1);
  collectErrorSignals(error.cause, signals, depth + 1);

  if (Array.isArray(error.errors)) {
    for (const nestedError of error.errors) {
      collectErrorSignals(nestedError, signals, depth + 1);
    }
  }
}

/**
 * Classify a MongoDB connection error into a safe diagnostic category.
 * The raw error message is never logged or shown because it can contain the
 * connection string or credentials.
 */
export function getDatabaseStartupErrorCategory(error) {
  const signals = { codes: [], texts: [] };
  collectErrorSignals(error, signals);

  const hasCode = (codes) => codes.some((code) => signals.codes.includes(code));
  const hasKeyword = (keywords) =>
    keywords.some((keyword) => signals.texts.some((text) => text.includes(keyword)));

  if (hasCode(AUTHENTICATION_CODES) || hasKeyword(AUTHENTICATION_KEYWORDS)) {
    return 'AUTHENTICATION';
  }

  if (hasCode(DNS_CODES) || hasKeyword(DNS_KEYWORDS)) {
    return 'DNS';
  }

  if (hasCode(TIMEOUT_CODES) || hasKeyword(TIMEOUT_KEYWORDS)) {
    return 'TIMEOUT';
  }

  if (hasCode(NETWORK_CODES) || hasKeyword(NETWORK_KEYWORDS)) {
    return 'NETWORK';
  }

  return 'UNKNOWN';
}

/**
 * Return a safe, user-friendly startup message for a database error.
 */
export function getDatabaseStartupMessage(error) {
  return DATABASE_STARTUP_MESSAGES[getDatabaseStartupErrorCategory(error)];
}

function getSafeErrorName(error) {
  return typeof error?.name === 'string' ? error.name.replace(/[^A-Za-z0-9_.-]/g, '') : 'Error';
}

async function startServer() {
  try {
    await connectDatabase();
  } catch (error) {
    console.error(`[startup] ${getDatabaseStartupMessage(error)} Server not started.`);
    process.exit(1);
  }

  httpServer = app.listen(config.port, () => {
    console.log(`[server] IncidentFlow API is running on http://localhost:${config.port}`);
    console.log(`[server] Environment: ${config.nodeEnv}`);
    console.log(`[server] Health check: http://localhost:${config.port}/api/v1/health`);
  });
}

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`[server] ${signal} received. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[server] Shutdown timed out. Forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  forceExitTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
      console.log('[server] HTTP server closed.');
    }

    await disconnectDatabase();
    console.log('[server] Shutdown complete.');
    process.exit(0);
  } catch (error) {
    console.error(`[server] Error during shutdown (${getSafeErrorName(error) || 'Error'}).`);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  startServer();
}
