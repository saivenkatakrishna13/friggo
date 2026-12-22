import mongoose from 'mongoose';
import config from './env.js';

const SERVER_SELECTION_TIMEOUT_MS = 5000;
const CONNECTION_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Return a readable label for the current Mongoose connection state.
 * The value always reflects the live connection, never a hardcoded status.
 */
export function getDatabaseStatus() {
  const state = mongoose.connection.readyState;
  return CONNECTION_STATE_LABELS[state] || 'unknown';
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Connect to MongoDB. Supports local and Atlas connection strings.
 * Never logs the connection string.
 */
export async function connectDatabase() {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB connection lost.');
  });

  mongoose.connection.on('reconnected', () => {
    console.log('[db] MongoDB connection restored.');
  });

  await mongoose.connect(config.mongodbUri, {
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });

  console.log(`[db] MongoDB connected (database: ${mongoose.connection.name}).`);
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
  console.log('[db] MongoDB connection closed.');
}
