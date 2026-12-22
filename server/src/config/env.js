import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const envFilePath = path.resolve(currentDirectory, '../../.env');

const DEFAULT_PORT = 5001;
const DEFAULT_NODE_ENV = 'development';
const DEFAULT_CLIENT_URL = 'http://localhost:5173';
const SUPPORTED_NODE_ENVS = ['development', 'test', 'production'];
const SUPPORTED_MONGODB_PREFIXES = ['mongodb://', 'mongodb+srv://'];
const SUPPORTED_CLIENT_PROTOCOLS = ['http:', 'https:'];

/**
 * Read server/.env as a plain object. Returns an empty object when the file
 * does not exist. File contents are never logged.
 */
function readEnvFile() {
  let fileContents;

  try {
    fileContents = fs.readFileSync(envFilePath, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return {};
    }

    throw new Error('Unable to read the server environment file (server/.env).');
  }

  return dotenv.parse(fileContents);
}

/**
 * Build the effective environment without changing process.env.
 *
 * Precedence rules:
 * - Process environment variables (shell, process manager, deployment platform)
 *   take priority over server/.env. The file only fills missing variables.
 * - Test and production keep that full priority so callers can control values.
 * - In development, only PORT from server/.env takes priority over an inherited
 *   process PORT. This keeps the local backend on port 5001 without overriding
 *   other externally supplied variables.
 */
function buildEnvironment(externalEnv, fileEnv) {
  const effectiveNodeEnv = externalEnv.NODE_ENV ?? fileEnv.NODE_ENV ?? DEFAULT_NODE_ENV;
  const environment = { ...fileEnv };

  for (const [key, value] of Object.entries(externalEnv)) {
    if (value !== undefined) {
      environment[key] = value;
    }
  }

  if (effectiveNodeEnv === 'development' && fileEnv.PORT !== undefined) {
    environment.PORT = fileEnv.PORT;
  }

  return environment;
}

/**
 * Validate CLIENT_URL as an HTTP or HTTPS origin. Returns the normalized origin.
 */
function validateClientUrl(value) {
  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error(
      'Invalid environment variable: CLIENT_URL must be a valid HTTP or HTTPS origin.'
    );
  }

  const hasUnsupportedParts =
    !SUPPORTED_CLIENT_PROTOCOLS.includes(url.protocol) ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.pathname !== '/';

  if (hasUnsupportedParts) {
    throw new Error(
      'Invalid environment variable: CLIENT_URL must be a valid HTTP or HTTPS origin.'
    );
  }

  return url.origin;
}

/**
 * Read and validate required environment variables.
 * Throws a clear error when a variable is missing or invalid.
 */
function loadConfig() {
  const environment = buildEnvironment(process.env, readEnvFile());

  const nodeEnv = environment.NODE_ENV || DEFAULT_NODE_ENV;
  const port = Number(environment.PORT || DEFAULT_PORT);
  const mongodbUri = environment.MONGODB_URI || '';
  const rawClientUrl = environment.CLIENT_URL || DEFAULT_CLIENT_URL;

  if (!SUPPORTED_NODE_ENVS.includes(nodeEnv)) {
    throw new Error(
      'Invalid environment variable: NODE_ENV must be one of development, test or production.'
    );
  }

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('Invalid environment variable: PORT must be a number between 1 and 65535.');
  }

  if (!mongodbUri) {
    throw new Error('Missing required environment variable: MONGODB_URI.');
  }

  if (!SUPPORTED_MONGODB_PREFIXES.some((prefix) => mongodbUri.startsWith(prefix))) {
    throw new Error(
      'Invalid environment variable: MONGODB_URI must start with mongodb:// or mongodb+srv://.'
    );
  }

  const clientUrl = validateClientUrl(rawClientUrl);

  return Object.freeze({
    nodeEnv,
    port,
    mongodbUri,
    clientUrl,
    isProduction: nodeEnv === 'production',
    isDevelopment: nodeEnv === 'development',
  });
}

const config = loadConfig();

export default config;
