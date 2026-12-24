/**
 * Helpers for engineer option labels. The API exposes display names and IDs
 * only. When two active users share a display name, the short safe ID suffix
 * tells them apart. The current user is marked "You".
 */

export function getEngineerId(engineer) {
  if (!engineer) {
    return null;
  }
  if (typeof engineer === 'object') {
    const id = engineer.id ?? engineer._id ?? null;
    return id === null || id === undefined ? null : String(id);
  }
  return String(engineer);
}

export function getSafeIdSuffix(id, length = 4) {
  const text = String(id ?? '').replace(/[^a-zA-Z0-9]/g, '');
  if (text.length === 0) {
    return '';
  }
  return text.slice(-Math.max(1, length)).toUpperCase();
}

export function buildEngineerLabels(engineers = [], currentUserId = null) {
  const list = Array.isArray(engineers) ? engineers.filter(Boolean) : [];
  const nameCounts = new Map();

  for (const engineer of list) {
    const name = String(engineer.name ?? '').trim();
    if (!name) {
      continue;
    }
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  const labels = new Map();
  const currentId =
    currentUserId === null || currentUserId === undefined ? null : String(currentUserId);

  for (const engineer of list) {
    const id = getEngineerId(engineer);
    if (!id) {
      continue;
    }
    const name = String(engineer.name ?? '').trim() || 'Unknown user';
    const duplicate = (nameCounts.get(name) ?? 0) > 1;
    const isYou = currentId !== null && id === currentId;
    const suffix = duplicate ? getSafeIdSuffix(id) : '';
    const label = `${name}${isYou ? ' (You)' : ''}${suffix ? ` · #${suffix}` : ''}`;
    labels.set(id, { id, name, label, isYou, suffix });
  }

  return labels;
}

/**
 * Label for one engineer, using the same duplicate and "You" rules.
 */
export function getEngineerLabel(engineer, engineers = [], currentUserId = null) {
  const id = getEngineerId(engineer);
  if (!id) {
    return 'Unknown user';
  }
  const labels = buildEngineerLabels(engineers.length > 0 ? engineers : [engineer], currentUserId);
  return labels.get(id)?.label ?? String(engineer?.name ?? 'Unknown user');
}
