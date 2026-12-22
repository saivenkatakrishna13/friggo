import { Router } from 'express';
import { getDatabaseStatus, isDatabaseConnected } from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { successResponse } from '../utils/ApiResponse.js';

const router = Router();

/**
 * GET /api/v1/health
 * Report live API and MongoDB connection status.
 * Returns 503 when the database is not connected.
 */
router.get('/', (req, res, next) => {
  try {
    const database = getDatabaseStatus();

    if (!isDatabaseConnected()) {
      throw new ApiError(503, `Database is ${database}. IncidentFlow API is not ready.`);
    }

    return successResponse(res, {
      message: 'IncidentFlow API is running',
      data: {
        status: 'healthy',
        database,
        timestamp: new Date().toISOString(),
        uptime: Math.floor(process.uptime()),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
