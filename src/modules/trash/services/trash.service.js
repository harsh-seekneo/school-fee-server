import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort } from '../../../common/utils/query.js';
import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';
import AppError from '../../../common/errors/app.error.js';
import Student from '../../students/models/student.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';
import Discount from '../../discounts/models/discount.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import PaymentAllocation from '../../payments/models/paymentAllocation.model.js';
import FeeStructure from '../../feeStructures/models/feeStructure.model.js';
import { createTrashRecord, getTrashRecordById, getTrashRecords, markTrashRecordRestored } from '../repositories/trash.repository.js';

function toPlain(value) {
  if (!value) return value;
  if (typeof value.toObject === 'function') return value.toObject();
  return value;
}

export function normalizeDeletionRemark(value) {
  const remark = typeof value === 'string' ? value.trim() : '';
  if (!remark) {
    throw new AppError('Deletion remark is required', StatusCodes.BAD_REQUEST);
  }
  if (remark.length > 500) {
    throw new AppError('Deletion remark must be at most 500 characters', StatusCodes.BAD_REQUEST);
  }
  return remark;
}

function restoreDoc(Model, doc, session) {
  if (!doc?._id) return Promise.resolve(null);

  const plainDoc = toPlain(doc);

  const {
    createdAt,
    updatedAt,
    __v,
    ...restoredData
  } = plainDoc;

  return Model.updateOne(
    { _id: restoredData._id },
    { $setOnInsert: restoredData },
    {
      upsert: true,
      session
    }
  );
}

async function restoreMany(Model, docs = [], session) {
  for (const doc of docs || []) {
    await restoreDoc(Model, doc, session);
  }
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
    deletionRemark,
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
      deletionRemark: normalizeDeletionRemark(deletionRemark),
      snapshot,
      relatedSnapshots
    },
    options
  );
}

async function restoreStudentTrashRecord(trashRecord, authUser, session) {
  const studentSnapshot = trashRecord.snapshot;
  const related = trashRecord.relatedSnapshots || {};

  if (!studentSnapshot?._id) {
    throw new AppError('Student snapshot is incomplete', StatusCodes.CONFLICT);
  }

  const existingStudentById = await Student.findById(studentSnapshot._id).session(session);
  if (existingStudentById) {
    throw new AppError('Student is already restored', StatusCodes.CONFLICT);
  }

  const conflictingStudentCode = await Student.findOne({
    studentId: studentSnapshot.studentId,
    _id: { $ne: studentSnapshot._id }
  }).session(session);

  if (conflictingStudentCode) {
    throw new AppError(
      'Cannot restore student because the same student ID is already in use',
      StatusCodes.CONFLICT
    );
  }

  await restoreDoc(Student, studentSnapshot, session);
  await restoreMany(StudentFeeAssignment, related.assignments, session);
  await restoreMany(StudentFeeAssignmentComponent, related.assignmentComponents, session);
  await restoreMany(StudentDiscountApplication, related.discountApplications, session);
  await restoreMany(Discount, related.studentDiscounts, session);
  await restoreMany(PaymentTransaction, related.paymentTransactions, session);
  await restoreMany(PaymentAllocation, related.paymentAllocations, session);

  for (const structure of related.linkedFeeStructures || []) {
    const existingStructure = await FeeStructure.findById(structure._id).session(session);
    if (existingStructure) {
      await FeeStructure.updateOne(
        { _id: structure._id },
        { $addToSet: { studentIds: studentSnapshot._id } },
        { session }
      );
    } else {
      await restoreDoc(FeeStructure, structure, session);
    }
  }

  return markTrashRecordRestored(
    trashRecord._id,
    {
      restoredBy: authUser?.userId ?? null,
      restoredAt: new Date()
    },
    { session }
  );
}

export async function restoreTrashRecord(trashRecordId, authUser) {
  const session = await mongoose.startSession();
  let restoredRecord = null;

  try {
    await session.withTransaction(async () => {
      const trashRecord = await getTrashRecordById(trashRecordId, { session });

      if (!trashRecord) {
        throw new AppError('Trash record not found', StatusCodes.NOT_FOUND);
      }

      if (trashRecord.restoredAt) {
        throw new AppError('Trash record is already restored', StatusCodes.CONFLICT);
      }

      if (trashRecord.entityType !== 'STUDENT') {
        throw new AppError('Restore is currently available only for students', StatusCodes.BAD_REQUEST);
      }

      restoredRecord = await restoreStudentTrashRecord(trashRecord, authUser, session);
    });
  } finally {
    await session.endSession();
  }

  return restoredRecord;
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
