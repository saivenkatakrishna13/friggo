import { INCIDENT_CATEGORIES, INCIDENT_LIMITS, INCIDENT_PRIORITIES } from '@/utils/constants';

const EMAIL_MAX_LENGTH = 254;
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 60;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function utf8ByteLength(value) {
  if (typeof value !== 'string') {
    return 0;
  }
  return new TextEncoder().encode(value).length;
}

export function isValidEmail(value) {
  const email = typeof value === 'string' ? value.trim() : '';
  return email.length > 0 && email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

export function isValidObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_PATTERN.test(value);
}

export function isValidUtcCalendarDate(value) {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  if (!trimmedEmail) {
    errors.email = 'Email is required';
  } else if (trimmedEmail.length > EMAIL_MAX_LENGTH) {
    errors.email = 'Email must be at most 254 characters';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address';
  }

  if (!rawPassword) {
    errors.password = 'Password is required';
  } else if (utf8ByteLength(rawPassword) > PASSWORD_MAX_BYTES) {
    errors.password = 'Password must not exceed 72 bytes';
  }

  return errors;
}

export function validateRegisterForm({ name, email, password }) {
  const errors = {};
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  if (!trimmedName) {
    errors.name = 'Name is required';
  } else if (trimmedName.length < NAME_MIN_LENGTH) {
    errors.name = 'Name must be at least 2 characters';
  } else if (trimmedName.length > NAME_MAX_LENGTH) {
    errors.name = 'Name must be at most 60 characters';
  }

  if (!trimmedEmail) {
    errors.email = 'Email is required';
  } else if (trimmedEmail.length > EMAIL_MAX_LENGTH) {
    errors.email = 'Email must be at most 254 characters';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address';
  }

  if (!rawPassword) {
    errors.password = 'Password is required';
  } else if (rawPassword.length < PASSWORD_MIN_LENGTH) {
    errors.password = 'Password must be at least 8 characters';
  } else if (utf8ByteLength(rawPassword) > PASSWORD_MAX_BYTES) {
    errors.password = 'Password must not exceed 72 bytes';
  }

  return errors;
}

export function validateIncidentForm(values) {
  const errors = {};
  const title = typeof values.title === 'string' ? values.title.trim() : '';
  const description = typeof values.description === 'string' ? values.description.trim() : '';
  const affectedService =
    typeof values.affectedService === 'string' ? values.affectedService.trim() : '';
  const category = typeof values.category === 'string' ? values.category : '';
  const priority = typeof values.priority === 'string' ? values.priority : '';
  const assignedTo = typeof values.assignedTo === 'string' ? values.assignedTo : '';

  if (!title) {
    errors.title = 'Title is required';
  } else if (title.length < INCIDENT_LIMITS.TITLE_MIN) {
    errors.title = `Title must be at least ${INCIDENT_LIMITS.TITLE_MIN} characters`;
  } else if (title.length > INCIDENT_LIMITS.TITLE_MAX) {
    errors.title = `Title must be at most ${INCIDENT_LIMITS.TITLE_MAX} characters`;
  }

  if (!description) {
    errors.description = 'Description is required';
  } else if (description.length < INCIDENT_LIMITS.DESCRIPTION_MIN) {
    errors.description = `Description must be at least ${INCIDENT_LIMITS.DESCRIPTION_MIN} characters`;
  } else if (description.length > INCIDENT_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be at most ${INCIDENT_LIMITS.DESCRIPTION_MAX} characters`;
  }

  if (!category) {
    errors.category = 'Category is required';
  } else if (!INCIDENT_CATEGORIES.includes(category)) {
    errors.category = 'Select a valid category';
  }

  if (!affectedService) {
    errors.affectedService = 'Affected service is required';
  } else if (affectedService.length > INCIDENT_LIMITS.AFFECTED_SERVICE_MAX) {
    errors.affectedService = `Affected service must be at most ${INCIDENT_LIMITS.AFFECTED_SERVICE_MAX} characters`;
  }

  if (!priority) {
    errors.priority = 'Priority is required';
  } else if (!INCIDENT_PRIORITIES.includes(priority)) {
    errors.priority = 'Select a valid priority';
  }

  if (assignedTo && !isValidObjectId(assignedTo)) {
    errors.assignedTo = 'Select a valid engineer';
  }

  return errors;
}

export function validateDateRange(from, to) {
  const errors = {};
  const start = typeof from === 'string' ? from : '';
  const end = typeof to === 'string' ? to : '';

  if (start && !isValidUtcCalendarDate(start)) {
    errors.from = 'Use a real date in YYYY-MM-DD format';
  }

  if (end && !isValidUtcCalendarDate(end)) {
    errors.to = 'Use a real date in YYYY-MM-DD format';
  }

  if (!errors.from && !errors.to && start && end && start > end) {
    errors.to = 'End date must not be earlier than start date';
  }

  return errors;
}

/**
 * Accept only internal return paths that cannot leave this application or
 * redirect back to an authentication page.
 */
export function getSafeReturnPath(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return fallback;
  }

  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback;
  }

  try {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const url = new URL(candidate, origin);

    if (url.origin !== origin) {
      return fallback;
    }

    if (url.pathname === '/login' || url.pathname === '/register') {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function getAuthQueryForReturnTo(rawReturnTo) {
  if (typeof rawReturnTo !== 'string' || rawReturnTo.length === 0) {
    return '';
  }

  const safePath = getSafeReturnPath(rawReturnTo, '');
  if (!safePath) {
    return '';
  }

  return `?returnTo=${encodeURIComponent(safePath)}`;
}
