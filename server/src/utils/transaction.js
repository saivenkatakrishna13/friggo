import mongoose from 'mongoose';

/**
 * Run work inside a MongoDB transaction with a dedicated session.
 *
 * The callback receives a session and must pass it to every related query and
 * write. Do not run parallel operations inside the callback and do not add
 * external side effects because MongoDB can retry the callback.
 *
 * When the callback throws, MongoDB aborts the transaction and the error is
 * re-thrown. The session is always ended.
 */
export async function runInTransaction(work) {
  const session = await mongoose.startSession();

  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export default runInTransaction;
