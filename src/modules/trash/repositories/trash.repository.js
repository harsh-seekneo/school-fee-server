import TrashRecord from '../models/trashRecord.model.js';

export async function createTrashRecord(payload, options = {}) {
  const [record] = await TrashRecord.create([payload], options);
  return record;
}

export async function getTrashRecords({ filter = {}, sort = { deletedAt: -1 }, skip = 0, limit = 50 }) {
  const [items, total] = await Promise.all([
    TrashRecord.find(filter)
      .populate('deletedBy', 'fullName email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    TrashRecord.countDocuments(filter)
  ]);

  return { items, total };
}
