import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_DIR, SESSION_ROOT } from './paths.mjs';

const API_PREFIX = '/api/v1';

async function freePort() {
  const { createServer } = await import('node:net');
  const { once } = await import('node:events');
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/**
 * Run a callback against a brand new API process with clean rate limit
 * counters. The process is started for this call only and stopped afterwards,
 * so shared instances stay untouched.
 */
export async function withFreshApi(fn, { env = {} } = {}) {
  const config = servicesConfig();
  const port = await freePort();
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: join(APP_DIR, 'server'),
    env: { ...process.env, ...config.baseEnv, ...env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));

  try {
    try {
      await waitForHttp(`http://127.0.0.1:${port}${API_PREFIX}/health`);
    } catch (error) {
      console.warn(`[fresh-api] failed to start on ${port}: ${output.slice(-600)}`);
      throw error;
    }
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    child.kill('SIGTERM');
    const deadline = Date.now() + 8000;
    while (isAlive(child.pid) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (isAlive(child.pid)) child.kill('SIGKILL');
    if (output.includes('Error')) {
      // Keep startup errors visible in the test output without leaking secrets.
      console.warn('[fresh-api] ' + output.slice(-400));
    }
  }
}

function servicesConfig() {
  return JSON.parse(readFileSync(join(SESSION_ROOT, 'services.json'), 'utf8'));
}

async function waitForHttp(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Service did not become ready: ' + url);
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
