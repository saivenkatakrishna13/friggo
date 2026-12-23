import { getDashboardStats as getDashboardStatsService } from '../services/dashboard.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/ApiResponse.js';
import { toIncidentSummary } from '../utils/incidentResponse.js';

/**
 * GET /api/v1/dashboard/stats
 * Return team incident statistics and the five newest safe incident summaries.
 */
export const getDashboardStats = asyncHandler(async (req, res) => {
  const stats = await getDashboardStatsService({ actorId: req.user.id });

  return successResponse(res, {
    message: 'Dashboard statistics retrieved successfully',
    data: {
      ...stats,
      recentIncidents: stats.recentIncidents.map(toIncidentSummary),
    },
  });
});

export default { getDashboardStats };
