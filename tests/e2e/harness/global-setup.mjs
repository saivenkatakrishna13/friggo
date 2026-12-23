import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { appendFile, cp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { basename, join } from 'node:path';
import {
  APP_DIR,
  DB_DIR,
  LOG_DIR,
  REPO_ROOT,
  SESSION_ROOT,
  SHOT_DIR,
  STATE_FILE,
} from './paths.mjs';
import { objectId, startReplica, withDb } from './mongo.mjs';
import { E2E_PASSWORD, USERS } from '../fixtures/users.mjs';

const DB_NAME = 'incidentflow_e2e';
const REPL_SET = 'rsE2E';
const API_PREFIX = '/api/v1';

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitForHttp(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      lastError = new Error('HTTP ' + response.status);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('Service did not become ready: ' + (lastError?.message ?? 'unknown'));
}

const startedAt = Date.now();
const step = (message) =>
  console.log(`[e2e-setup] ${((Date.now() - startedAt) / 1000).toFixed(1)}s ${message}`);

export default async function globalSetup() {
  step('Reports and screenshots in ' + SHOT_DIR);
  await mkdir(SESSION_ROOT);
  const children = [];
  const cleanup = async () => {
    await Promise.all(
      children.map(async (child) => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const closed = once(child, 'close');
        child.kill('SIGTERM');
        const timeout = setTimeout(() => child.kill('SIGKILL'), 8000);
        try {
          await closed;
        } finally {
          clearTimeout(timeout);
        }
      })
    );
    await rm(SESSION_ROOT, { recursive: true, force: true });
  };
  try {
    await startServices(children);
    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function startServices(children) {
  await mkdir(APP_DIR, { recursive: true });
  await mkdir(DB_DIR, { recursive: true });
  await mkdir(LOG_DIR, { recursive: true });

  const skipNodeModules = (source) =>
    !['node_modules', 'dist'].includes(basename(source)) && !basename(source).startsWith('.env');

  for (const part of ['client', 'server']) {
    await cp(join(REPO_ROOT, part), join(APP_DIR, part), {
      recursive: true,
      filter: skipNodeModules,
      dereference: false,
    });
    await symlink(join(REPO_ROOT, part, 'node_modules'), join(APP_DIR, part, 'node_modules'));
  }

  step('copying application sources');

  const [mongoPort, apiPort, auxPort, webPort] = await Promise.all([
    freePort(),
    freePort(),
    freePort(),
    freePort(),
  ]);

  step('starting isolated MongoDB replica set');
  const replica = await startReplica({ port: mongoPort, dbPath: DB_DIR, replSet: REPL_SET });
  children.push(replica.child);
  replica.child.stdout.on('data', (chunk) => {
    appendFile(join(LOG_DIR, 'mongod.log'), String(chunk)).catch(() => {});
  });
  replica.child.stderr.on('data', (chunk) => {
    appendFile(join(LOG_DIR, 'mongod.log'), String(chunk)).catch(() => {});
  });
  step('replica set is primary');
  // A small pool keeps the number of sockets low on a developer machine, so
  // several short-lived API processes can coexist during verification.
  const mongoUri = `mongodb://127.0.0.1:${mongoPort}/${DB_NAME}?replicaSet=${REPL_SET}&maxPoolSize=4`;
  const jwtSecret = randomBytes(48).toString('hex');
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const auxOrigin = `http://127.0.0.1:${auxPort}`;
  const webOrigin = `http://127.0.0.1:${webPort}`;

  const baseEnv = {
    NODE_ENV: 'test',
    MONGODB_URI: mongoUri,
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: '1h',
    CLIENT_URL: webOrigin,
  };

  const spawnLogged = (name, command, args, options) => {
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    const write = (chunk) => appendFile(join(LOG_DIR, name + '.log'), chunk).catch(() => {});
    child.stdout.on('data', write);
    child.stderr.on('data', write);
    return child;
  };

  const startApi = async (name, port) => {
    const child = spawnLogged(name, process.execPath, ['src/server.js'], {
      cwd: join(APP_DIR, 'server'),
      env: { ...process.env, ...baseEnv, PORT: String(port) },
    });
    await waitForHttp(`http://127.0.0.1:${port}${API_PREFIX}/health`);
    return child;
  };

  step('starting API instances');
  await startApi('api', apiPort);
  await startApi('aux', auxPort);
  step('API instances are ready');

  // Build the real production client against the isolated API.
  const viteBin = join(APP_DIR, 'client', 'node_modules', 'vite', 'bin', 'vite.js');
  const build = spawn(process.execPath, [viteBin, 'build'], {
    cwd: join(APP_DIR, 'client'),
    env: { ...process.env, VITE_API_BASE_URL: `${apiOrigin}${API_PREFIX}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buildOutput = '';
  build.stdout.on('data', (chunk) => (buildOutput += chunk));
  build.stderr.on('data', (chunk) => (buildOutput += chunk));
  const [buildCode] = await once(build, 'close');

  if (buildCode !== 0) {
    throw new Error('Client build failed: ' + buildOutput.slice(-800));
  }

  step('serving the production build');
  spawnLogged(
    'web',
    process.execPath,
    [
      viteBin,
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(webPort),
      '--strictPort',
      // Several isolated runs share one dependency directory, so the project
      // command lock is not a reliable signal here.
      '--bypass-lock',
    ],
    { cwd: join(APP_DIR, 'client'), env: process.env }
  );
  await waitForHttp(webOrigin + '/');
  step('web server is ready');

  // Seed users through the real registration API on the auxiliary instance.
  const seeded = {};
  for (const user of Object.values(USERS)) {
    const response = await fetch(`${auxOrigin}${API_PREFIX}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: user.name,
        email: user.email(),
        password: E2E_PASSWORD,
      }),
    });
    if (response.status !== 201) {
      throw new Error(
        `Seeding user failed with HTTP ${response.status}: ${JSON.stringify(await response.json())}`
      );
    }
    const body = await response.json();
    seeded[user.key] = { id: body.data.user.id, name: user.name, email: user.email() };
  }

  // Promote the administrator and deactivate the inactive engineer inside the
  // isolated test database only.
  await withDb(mongoUri, async (connection) => {
    const users = connection.collection('users');
    await users.updateOne({ _id: objectId(seeded.admin.id) }, { $set: { role: 'admin' } });
    await users.updateOne({ _id: objectId(seeded.inactive.id) }, { $set: { isActive: false } });
  });

  step('users seeded and roles provisioned');

  const state = {
    runId: randomUUID().slice(0, 8),
    apiOrigin,
    auxOrigin,
    webOrigin,
    apiPrefix: API_PREFIX,
    mongoPort,
    mongoUri,
    dbName: DB_NAME,
    replSet: REPL_SET,
    startedAt: new Date().toISOString(),
    users: seeded,
  };

  await writeFile(STATE_FILE, JSON.stringify(state, null, 2));
  await writeFile(
    join(SESSION_ROOT, 'services.json'),
    JSON.stringify({ apiPort, auxPort, baseEnv, childrenStarted: true }, null, 2)
  );

  await writeFile(join(SHOT_DIR, 'client-build.log'), buildOutput);
}
