const DEFAULT_SUCCESS_STATUS = 200;

/**
 * Send a standard success response: { success, message, data }.
 */
export function successResponse(
  res,
  { statusCode = DEFAULT_SUCCESS_STATUS, message = 'Success', data = null } = {}
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export default successResponse;
