/**
 * Wrap an asynchronous Express handler so rejected promises are forwarded to
 * the centralized error handler with next(error). Express 4 does not catch
 * rejected promises from async handlers by itself.
 */
export function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export default asyncHandler;
