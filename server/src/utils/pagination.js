/**
 * Calculate the number of documents to skip for a one-based page.
 */
export function getPaginationSkip(page, limit) {
  return (page - 1) * limit;
}

/**
 * Build the standard pagination block used by list responses.
 */
export function buildPagination({ page, limit, totalItems }) {
  const safeTotal = Number.isInteger(totalItems) && totalItems > 0 ? totalItems : 0;
  const totalPages = safeTotal > 0 ? Math.ceil(safeTotal / limit) : 0;

  return {
    page,
    limit,
    totalItems: safeTotal,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && safeTotal > 0,
  };
}

export default { getPaginationSkip, buildPagination };
