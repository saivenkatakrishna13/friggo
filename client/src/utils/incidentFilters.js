import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from './constants.js';
import { formatUtcShortDate } from './format.js';

/**
 * Build chip descriptors from the effective list state and engineer options.
 */
export function buildFilterChips(listState, engineers = [], user = null) {
  if (!listState) {
    return [];
  }
  const chips = [];
  const engineerName = (value) => {
    if (value === 'me') {
      return 'Assigned to me';
    }
    const found = engineers.find((engineer) => String(engineer.id) === String(value));
    if (found) {
      return found.name;
    }
    if (user && String(user.id) === String(value)) {
      return user.name || 'You';
    }
    return 'Selected engineer';
  };

  if (listState.search) {
    chips.push({ key: 'search', label: 'Search', value: listState.search });
  }
  if (listState.status) {
    chips.push({
      key: 'status',
      label: 'Status',
      value: STATUS_LABELS[listState.status] ?? listState.status,
    });
  }
  if (listState.priority) {
    chips.push({
      key: 'priority',
      label: 'Priority',
      value: `${listState.priority} · ${PRIORITY_LABELS[listState.priority] ?? ''}`.trim(),
    });
  }
  if (listState.category) {
    chips.push({
      key: 'category',
      label: 'Category',
      value: CATEGORY_LABELS[listState.category] ?? listState.category,
    });
  }
  if (listState.assignedTo) {
    chips.push({
      key: 'assignedTo',
      label: 'Assigned to',
      value:
        listState.assignedTo === 'unassigned' ? 'Unassigned' : engineerName(listState.assignedTo),
    });
  }
  if (listState.reportedBy) {
    chips.push({
      key: 'reportedBy',
      label: 'Reported by',
      value: listState.reportedBy === 'me' ? 'Reported by me' : engineerName(listState.reportedBy),
    });
  }
  if (listState.from) {
    chips.push({ key: 'from', label: 'From', value: formatUtcShortDate(listState.from) });
  }
  if (listState.to) {
    chips.push({ key: 'to', label: 'To', value: formatUtcShortDate(listState.to) });
  }
  return chips;
}
