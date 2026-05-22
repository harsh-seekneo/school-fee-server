import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';
import { archiveTrashRecord } from '../../trash/services/trash.service.js';
import FeeComponent from '../models/feeComponent.model.js';
import FeeStructure from '../../feeStructures/models/feeStructure.model.js';
import FeeStructureComponent from '../../feeStructures/models/feeStructureComponent.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import PaymentAllocation from '../../payments/models/paymentAllocation.model.js';
import Discount from '../../discounts/models/discount.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';

import {
  createFeeComponent as createFeeComponentRecord,
  getFeeComponentById as getFeeComponentByIdRecord,
  getFeeComponentByCode,
  getFeeComponents as getFeeComponentRecords,
  updateFeeComponentById,
  deleteFeeComponentById,
  getStudentsByFeeComponentRecord
} from '../repositories/feeComponent.repository.js';


// Generates a unique code from name, e.g. "Tuition Fee" → "TUITION-FEE"
async function generateUniqueCode(name) {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')  // non-alphanumeric → dash
    .replace(/^-+|-+$/g, '');      // trim leading/trailing dashes

  let code = base;
  let suffix = 1;

  while (await getFeeComponentByCode(code)) {
    code = `${base}-${suffix}`;
    suffix++;
  }

  return code;
}


export async function createFeeComponent(payload) {
  const code = await generateUniqueCode(payload.name);

  return createFeeComponentRecord({
    code,
    name: payload.name.trim(),
    defaultAmount: payload.defaultAmount,
    description: payload.description?.trim() ?? '',
  });
}

export async function getFeeComponents(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.name = searchRegex;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'defaultAmount',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getFeeComponentRecords({
    filter,
    sort,
    skip,
    limit
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total })
  };
}


export async function getFeeComponentById(feeComponentId) {
  const feeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!feeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return feeComponent;
}


export async function getStudentsByFeeComponentId(feeComponentId, query) {
  const {
    search   = '',
    classId  = 'ALL',
    feeStatus = 'ALL',
    page     = 1,
    limit    = 10
  } = query;

  const result = await getStudentsByFeeComponentRecord(feeComponentId, {
    search,
    classId,
    feeStatus,
    page: Number(page),
    limit: Number(limit)
  });

  if (!result) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  return result;
}




export async function updateFeeComponent(feeComponentId, payload) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  const updateData = {};

  if (payload.name !== undefined) {
    updateData.name = payload.name.trim();

    // Regenerate code only if name changed
    if (payload.name.trim() !== existingFeeComponent.name) {
      updateData.code = await generateUniqueCode(payload.name);
    }
  }

  if (payload.defaultAmount !== undefined) {
    updateData.defaultAmount = payload.defaultAmount;
  }

  if (payload.description !== undefined) {
    updateData.description = payload.description.trim();
  }

  return updateFeeComponentById(feeComponentId, updateData);
}


export async function deleteFeeComponent(feeComponentId, authUser, deletionRemark) {
  const existingFeeComponent = await getFeeComponentByIdRecord(feeComponentId);

  if (!existingFeeComponent) {
    throw new AppError('Fee component not found', StatusCodes.NOT_FOUND);
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const feeStructureComponents = await FeeStructureComponent.find({ feeComponentId }).lean().session(session);
      const assignmentComponents = await StudentFeeAssignmentComponent.find({ feeComponentId }).lean().session(session);
      const discounts = await Discount.find({ feeComponentId }).lean().session(session);
      const discountApplications = await StudentDiscountApplication.find({ feeComponentId }).lean().session(session);
      const paidAssignmentComponentIds = assignmentComponents
        .filter((item) => Number(item.amountPaid || 0) > 0)
        .map((item) => item._id);
      const allocatedPaymentCount = assignmentComponents.length
        ? await PaymentAllocation.countDocuments({
            assignmentComponentId: { $in: assignmentComponents.map((item) => item._id) },
          }).session(session)
        : 0;

      if (paidAssignmentComponentIds.length || allocatedPaymentCount > 0) {
        throw new AppError(
          'Cannot delete this fee component because payments are already recorded against it. Reverse the related payments or use an adjustment flow first.',
          StatusCodes.CONFLICT
        );
      }

      await archiveTrashRecord(
        {
          entityType: 'FEE_COMPONENT',
          entity: existingFeeComponent,
          displayName: existingFeeComponent.name,
          deletedBy: authUser?.userId ?? null,
          deletionRemark,
          relatedSnapshots: {
            feeStructureComponents,
            assignmentComponents,
            discounts,
            discountApplications
          }
        },
        { session }
      );

      const feeStructureIds = feeStructureComponents.map((item) => item.feeStructureId).filter(Boolean);
      const assignmentComponentIds = assignmentComponents.map((item) => item._id);
      const assignmentIds = [...new Set(assignmentComponents.map((item) => item.assignmentId?.toString()).filter(Boolean))];

      await StudentDiscountApplication.deleteMany({ feeComponentId }, { session });
      await Discount.updateMany({ feeComponentId }, { $unset: { feeComponentId: '' } }, { session });
      await FeeStructureComponent.deleteMany({ feeComponentId }, { session });
      await StudentFeeAssignmentComponent.deleteMany({ feeComponentId }, { session });

      if (feeStructureIds.length) {
        const affectedStructureIds = [...new Set(feeStructureIds.map(String))];
        for (const structureId of affectedStructureIds) {
          const components = await FeeStructureComponent.find({ feeStructureId: structureId }).lean().session(session);
          const totalAmount = components.reduce((sum, item) => sum + Number(item.amount || 0), 0);
          await FeeStructure.findByIdAndUpdate(structureId, { totalAmount }, { session });
        }
      }

      if (assignmentIds.length) {
        for (const assignmentId of assignmentIds) {
          const components = await StudentFeeAssignmentComponent.find({ assignmentId }).lean().session(session);
          const grossAmount = components.reduce((sum, item) => sum + Number(item.baseAmount || 0), 0);
          const discountAmount = components.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0);
          const fineAmount = components.reduce((sum, item) => sum + Number(item.fineAmount || 0), 0);
          const netAmount = components.reduce((sum, item) => sum + Number(item.netAmount || 0), 0);
          const amountPaid = components.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0);
          const amountDue = components.reduce((sum, item) => sum + Number(item.amountDue || 0), 0);

          await StudentFeeAssignment.findByIdAndUpdate(
            assignmentId,
            {
              grossAmount,
              discountAmount,
              fineAmount,
              netAmount,
              amountPaid,
              amountDue,
              paymentProgressPercent: netAmount > 0
                ? Number(Math.min(100, (amountPaid / netAmount) * 100).toFixed(2))
                : 100
            },
            { session }
          );
        }
      }

      await FeeComponent.findByIdAndDelete(feeComponentId, { session });
    });
  } finally {
    await session.endSession();
  }

  return existingFeeComponent;
}
