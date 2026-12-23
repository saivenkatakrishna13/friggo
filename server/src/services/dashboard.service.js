import { Types } from 'mongoose';
import Incident from '../models/Incident.js';
import {
  INCIDENT_CATEGORY_VALUES,
  INCIDENT_PRIORITIES,
  INCIDENT_PRIORITY_VALUES,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_VALUES,
} from '../constants/incident.constants.js';
import {
  INCIDENT_SUMMARY_POPULATE,
  INCIDENT_SUMMARY_PROJECTION,
} from '../utils/incidentResponse.js';

const TREND_DAYS = 7;
const RECENT_INCIDENT_LIMIT = 5;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

function createCountMap(values) {
  return Object.fromEntries(values.map((value) => [value, 0]));
}

function toCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

function fillEnumCounts(values, groups = []) {
  const counts = createCountMap(values);

  for (const group of groups ?? []) {
    if (group && Object.hasOwn(counts, group._id)) {
      counts[group._id] = toCount(group.count);
    }
  }

  return counts;
}

function mapDailyCounts(groups = []) {
  const counts = new Map();

  for (const group of groups ?? []) {
    if (group && typeof group._id === 'string') {
      counts.set(group._id, toCount(group.count));
    }
  }

  return counts;
}

function getUtcDayStartMs(date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function getUtcDateKey(epochMs) {
  return new Date(epochMs).toISOString().slice(0, 10);
}

function getTrendDateKeys(trendStartMs) {
  return Array.from({ length: TREND_DAYS }, (_item, index) =>
    getUtcDateKey(trendStartMs + index * DAY_IN_MS)
  );
}

function isActiveExpression() {
  return { $ne: ['$status', INCIDENT_STATUSES.RESOLVED] };
}

function recentIncidentStages() {
  const projection = Object.fromEntries(
    INCIDENT_SUMMARY_PROJECTION.split(' ').map((field) => [field, 1])
  );
  return [
    { $sort: { createdAt: -1, _id: -1 } },
    { $limit: RECENT_INCIDENT_LIMIT },
    { $project: projection },
    ...INCIDENT_SUMMARY_POPULATE.flatMap(({ path }) => [
      {
        $lookup: {
          from: 'users',
          localField: path,
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: path,
        },
      },
      { $set: { [path]: { $first: '$' + path } } },
    ]),
  ];
}

function buildStatsPipeline({ actorObjectId, trendStart, trendEnd }) {
  return [
    {
      $facet: {
        recentIncidents: recentIncidentStages(),
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: { $sum: { $cond: [isActiveExpression(), 1, 0] } },
              resolved: {
                $sum: {
                  $cond: [{ $eq: ['$status', INCIDENT_STATUSES.RESOLVED] }, 1, 0],
                },
              },
              activeP1: {
                $sum: {
                  $cond: [
                    {
                      $and: [isActiveExpression(), { $eq: ['$priority', INCIDENT_PRIORITIES.P1] }],
                    },
                    1,
                    0,
                  ],
                },
              },
              unassignedActive: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        isActiveExpression(),
                        { $eq: [{ $ifNull: ['$assignedTo', null] }, null] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              activeAssignedToMe: {
                $sum: {
                  $cond: [
                    {
                      $and: [isActiveExpression(), { $eq: ['$assignedTo', actorObjectId] }],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
        byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
        createdTrend: [
          { $match: { createdAt: { $gte: trendStart, $lt: trendEnd } } },
          {
            $group: {
              _id: {
                $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' },
              },
              count: { $sum: 1 },
            },
          },
        ],
        resolvedTrend: [
          {
            $match: {
              status: INCIDENT_STATUSES.RESOLVED,
              resolvedAt: { $gte: trendStart, $lt: trendEnd },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt', timezone: 'UTC' },
              },
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ];
}

/**
 * Build team dashboard statistics for the current UTC day.
 *
 * - Aggregates compute count metrics and grouped counts in MongoDB.
 * - The trend covers seven UTC days including today. Created counts use
 *   createdAt. Resolved counts include incidents that are currently resolved
 *   and have a resolvedAt date in the window, so reopened incidents are excluded.
 * - Recent incidents use the existing compact summary projection.
 */
export async function getDashboardStats({ actorId } = {}) {
  const actorObjectId = new Types.ObjectId(String(actorId));
  const now = new Date();
  const todayStartMs = getUtcDayStartMs(now);
  const trendStartMs = todayStartMs - (TREND_DAYS - 1) * DAY_IN_MS;
  const trendStart = new Date(trendStartMs);
  const trendEnd = new Date(todayStartMs + DAY_IN_MS);
  const pipeline = buildStatsPipeline({ actorObjectId, trendStart, trendEnd });

  // All facets consume the same incidents even when new reports arrive.
  const [facets = {}] = await Incident.aggregate(pipeline);
  const { recentIncidents } = facets;
  const totals = Array.isArray(facets.totals) ? (facets.totals[0] ?? {}) : {};
  const createdCounts = mapDailyCounts(facets.createdTrend);
  const resolvedCounts = mapDailyCounts(facets.resolvedTrend);
  const trend = getTrendDateKeys(trendStartMs).map((date) => ({
    date,
    created: createdCounts.get(date) ?? 0,
    resolved: resolvedCounts.get(date) ?? 0,
  }));

  return {
    total: toCount(totals.total),
    active: toCount(totals.active),
    resolved: toCount(totals.resolved),
    activeP1: toCount(totals.activeP1),
    unassignedActive: toCount(totals.unassignedActive),
    activeAssignedToMe: toCount(totals.activeAssignedToMe),
    byStatus: fillEnumCounts(INCIDENT_STATUS_VALUES, facets.byStatus),
    byPriority: fillEnumCounts(INCIDENT_PRIORITY_VALUES, facets.byPriority),
    byCategory: fillEnumCounts(INCIDENT_CATEGORY_VALUES, facets.byCategory),
    trend,
    recentIncidents: Array.isArray(recentIncidents) ? recentIncidents : [],
  };
}

export default { getDashboardStats };
