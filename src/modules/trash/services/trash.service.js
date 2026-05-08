import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort } from '../../../common/utils/query.js';
import { createTrashRecord, getTrashRecords } from '../repositories/trash.repository.js';

function toPlain(value) {
  if (!value) return value;
  if (typeof value.toObject === 'function') return value.toObject();
  return value;
}

export async function archiveTrashRecord(
  {
    entityType,
    entity,
    displayName = '',
    academicSessionId = null,
    classId = null,
    className = '',
    section = '',
    deletedBy = null,
    relatedSnapshots = {}
  },
  options = {}
) {
  const snapshot = toPlain(entity);

  return createTrashRecord(
    {
      entityType,
      entityId: snapshot._id,
      displayName,
      academicSessionId,
      classId,
      className,
      section,
      deletedBy,
      snapshot,
      relatedSnapshots
    },
    options
  );
}

export async function getTrashReport(query = {}) {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  if (query.entityType) {
    filter.entityType = String(query.entityType).toUpperCase();
  }

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.fromDate || query.toDate) {
    filter.deletedAt = {};
    if (query.fromDate) filter.deletedAt.$gte = new Date(query.fromDate);
    if (query.toDate) {
      const toDate = new Date(query.toDate);
      toDate.setHours(23, 59, 59, 999);
      filter.deletedAt.$lte = toDate;
    }
  }

  const sort = buildSort(query.sortBy, query.sortOrder, ['deletedAt', 'entityType', 'displayName']);
  const { items, total } = await getTrashRecords({ filter, sort, skip, limit });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total })
  };
}
