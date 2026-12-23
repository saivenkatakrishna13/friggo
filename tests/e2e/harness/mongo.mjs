import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { REPO_ROOT } from './paths.mjs';

const require = createRequire(join(REPO_ROOT, 'server', 'package.json'));
const mongoose = require('mongoose');

const MONGO_HOST = '127.0.0.1';

export function objectId(value) {
  return new mongoose.Types.ObjectId(String(value));
}

function adminUri(port) {
  return `mongodb://${MONGO_HOST}:${port}/admin?directConnection=true`;
}

/**
 * Start a single-node replica set in a throwaway directory.
 * Binds to 127.0.0.1 only and uses the given free port.
 */
export async function startReplica({ port, dbPath, replSet = 'rs0' }) {
  const child = spawn(
    'mongod',
    [
      '--dbpath',
      dbPath,
      '--bind_ip',
      MONGO_HOST,
      '--port',
      String(port),
      '--replSet',
      replSet,
      '--nounixsocket',
      '--quiet',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr += chunk));

  const host = `${MONGO_HOST}:${port}`;
  const client = new mongoose.mongo.MongoClient(adminUri(port), {
    directConnection: true,
    serverSelectionTimeoutMS: 20000,
  });

  const deadline = Date.now() + 40000;
  let initiated = false;

  while (Date.now() < deadline) {
    try {
      await client.connect();
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  while (Date.now() < deadline) {
    try {
      if (!initiated) {
        await client.db('admin').command({
          replSetInitiate: { _id: replSet, members: [{ _id: 0, host }] },
        });
        initiated = true;
      } else if ((await client.db('admin').command({ hello: 1 })).isWritablePrimary) {
        await client.close();
        return { child, stderr: () => stderr, uri: `mongodb://${host}` };
      }
    } catch (error) {
      // Member already initiated, or the primary is still being elected.
      initiated = true;
      stderr += String(error?.message ?? '');
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  await client.close().catch(() => {});
  child.kill('SIGKILL');
  throw new Error(`Replica set did not elect a primary. mongod stderr: ${stderr.slice(0, 400)}`);
}

/**
 * Run one function inside the isolated test database.
 * Only the temporary database created by this session is ever opened.
 */
export async function withDb(uri, fn) {
  const target = new URL(uri);
  if (
    target.protocol !== 'mongodb:' ||
    target.hostname !== MONGO_HOST ||
    !target.port ||
    target.pathname !== '/incidentflow_e2e' ||
    target.searchParams.get('replicaSet') !== 'rsE2E'
  ) {
    throw new Error('Expected the local IncidentFlow test replica set');
  }
  const connection = await mongoose.createConnection(uri).asPromise();
  try {
    return await fn(connection);
  } finally {
    await connection.close();
  }
}
