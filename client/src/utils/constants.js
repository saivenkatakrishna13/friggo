export const INCIDENT_STATUSES = ['reported', 'investigating', 'monitoring', 'resolved'];

export const STATUS_LABELS = {
  reported: 'Reported',
  investigating: 'Investigating',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

export const INCIDENT_PRIORITIES = ['P1', 'P2', 'P3', 'P4'];

export const PRIORITY_LABELS = {
  P1: 'Critical',
  P2: 'High',
  P3: 'Medium',
  P4: 'Low',
};

export const INCIDENT_CATEGORIES = [
  'infrastructure',
  'application',
  'database',
  'network',
  'security',
  'other',
];

export const CATEGORY_LABELS = {
  infrastructure: 'Infrastructure',
  application: 'Application',
  database: 'Database',
  network: 'Network',
  security: 'Security',
  other: 'Other',
};

export const USER_ROLE_LABELS = {
  admin: 'Admin',
  engineer: 'Engineer',
};

export const INCIDENT_LIMITS = {
  TITLE_MIN: 5,
  TITLE_MAX: 150,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 5000,
  AFFECTED_SERVICE_MAX: 100,
};

export const DEFAULT_INCIDENT_PRIORITY = 'P3';
export const DEFAULT_INCIDENT_CATEGORY = '';
export const ACTIVITY_PAGE_LIMIT = 20;

export const LIST_SORT_FIELDS = ['createdAt', 'updatedAt', 'priority'];
export const LIST_SORT_ORDERS = ['asc', 'desc'];
export const LIST_PAGE_LIMITS = [10, 20, 50, 100];
export const DEFAULT_LIST_STATE = {
  page: 1,
  limit: 10,
  search: '',
  status: '',
  priority: '',
  category: '',
  assignedTo: '',
  reportedBy: '',
  from: '',
  to: '',
  sortBy: 'createdAt',
  order: 'desc',
};

export const LIST_SORT_LABELS = {
  createdAt: 'Created date',
  updatedAt: 'Updated date',
  priority: 'Priority',
};

export const LIST_ORDER_LABELS = {
  desc: 'Descending',
  asc: 'Ascending',
};

export const LIST_FILTER_KEYS = [
  'search',
  'status',
  'priority',
  'category',
  'assignedTo',
  'reportedBy',
  'from',
  'to',
];

export const ACTIVITY_ACTION_LABELS = {
  incident_created: 'Reported incident',
  incident_updated: 'Updated incident',
  status_changed: 'Changed status',
  priority_changed: 'Changed priority',
  assigned: 'Assigned incident',
  reassigned: 'Reassigned incident',
  unassigned: 'Unassigned incident',
  comment_added: 'Added comment',
  resolved: 'Resolved incident',
  reopened: 'Reopened incident',
};

export const CHANGE_FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  priority: 'Priority',
  status: 'Status',
  category: 'Category',
  affectedService: 'Affected service',
  assignedTo: 'Assigned to',
  resolutionNotes: 'Resolution notes',
  resolvedAt: 'Resolved at',
  resolvedBy: 'Resolved by',
};
