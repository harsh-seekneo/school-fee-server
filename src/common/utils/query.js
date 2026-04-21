export function parseBoolean(value) {
  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  return undefined;
}

export function buildSort(sortBy = 'createdAt', sortOrder = 'desc', allowedSortFields = []) {
  const normalizedSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
  const normalizedSortOrder = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  return {
    [normalizedSortBy]: normalizedSortOrder
  };
}

export function escapeRegex(value = '') {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}