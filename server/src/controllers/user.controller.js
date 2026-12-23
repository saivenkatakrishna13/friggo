import { listEngineers as listEngineersService } from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/ApiResponse.js';

/**
 * GET /api/v1/users/engineers
 * Return active engineers with only id, name and role for assignment lists.
 */
export const listEngineers = asyncHandler(async (req, res) => {
  const { search } = req.validated.query;
  const engineers = await listEngineersService({ search });

  return successResponse(res, {
    message: 'Engineers retrieved successfully',
    data: { engineers },
  });
});

export default { listEngineers };
