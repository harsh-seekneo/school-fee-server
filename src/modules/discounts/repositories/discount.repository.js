import Discount from '../models/discount.model.js';
import StudentDiscountApplication from '../models/studentDiscountApplication.model.js';

export async function createDiscount(payload) {
  return Discount.create(payload);
}

export async function getDiscountById(discountId) {
  return Discount.findById(discountId)
    .populate('academicSessionId')
    .populate('classId')
    .populate('studentId')
    .populate('feeComponentId')
    .populate('createdBy');
}

export async function getDiscountByCode(code) {
  return Discount.findOne({ code });
}

export async function getDiscounts({ filter, sort, skip, limit }) {
  const result = await Discount.aggregate([
    { $match: filter },

    {
      $facet: {
        items: [
          { $sort: sort },
          { $skip: skip },
          { $limit: limit },

          // ===== EXISTING POPULATES =====

          {
            $lookup: {
              from: 'academicsessions',
              localField: 'academicSessionId',
              foreignField: '_id',
              as: 'academicSessionId'
            }
          },
          { $unwind: { path: '$academicSessionId', preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: 'classes',
              localField: 'classId',
              foreignField: '_id',
              as: 'classId'
            }
          },
          { $unwind: { path: '$classId', preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: 'students',
              localField: 'studentId',
              foreignField: '_id',
              as: 'studentId'
            }
          },
          { $unwind: { path: '$studentId', preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: 'feecomponents',
              localField: 'feeComponentId',
              foreignField: '_id',
              as: 'feeComponentId'
            }
          },
          { $unwind: { path: '$feeComponentId', preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: 'users',
              localField: 'createdBy',
              foreignField: '_id',
              as: 'createdBy'
            }
          },
          { $unwind: { path: '$createdBy', preserveNullAndEmptyArrays: true } },

          // ===== NEW LOGIC (MERGED) =====

          {
            $lookup: {
              from: 'studentdiscountapplications',
              localField: '_id',
              foreignField: 'discountId',
              as: 'detail'
            }
          },
          { $unwind: { path: '$detail', preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: 'studentfeeassignments',
              localField: 'detail.assignmentId',
              foreignField: '_id',
              as: 'result'
            }
          },
          { $unwind: { path: '$result', preserveNullAndEmptyArrays: true } },

          {
            $addFields: {
              before: '$result.grossAmount',
              after: '$result.amountDue'
            }
          }
        ],

        total: [{ $count: 'count' }]
      }
    },

    {
      $project: {
        items: 1,
        total: { $ifNull: [{ $arrayElemAt: ['$total.count', 0] }, 0] }
      }
    }
  ]);
 
  console.log(result);

  return result[0] || { items: [], total: 0 };
}

export async function updateDiscountById(discountId, payload) {
  return Discount.findByIdAndUpdate(discountId, payload, {
    new: true,
    runValidators: true
  })
    .populate('academicSessionId')
    .populate('classId')
    .populate('studentId')
    .populate('feeComponentId')
    .populate('createdBy');
}

export async function deleteDiscountById(discountId) {
  return Discount.findByIdAndUpdate(
    discountId,
    { isActive: false, status: 'INACTIVE' },
    { new: true, runValidators: true }
  )
    .populate('academicSessionId')
    .populate('classId')
    .populate('studentId')
    .populate('feeComponentId')
    .populate('createdBy');
}

export async function createStudentDiscountApplication(payload, options = {}) {
  return StudentDiscountApplication.create([payload], options).then((docs) => docs[0]);
}

export async function getStudentDiscountApplications(filter) {
  return StudentDiscountApplication.find(filter)
    .populate('discountId')
    .populate('feeComponentId')
    .populate('createdBy')
    .sort({ createdAt: 1 });
}

export async function getStudentDiscountApplicationByUniqueKey({ assignmentId, discountId, feeComponentId = null }) {
  return StudentDiscountApplication.findOne({
    assignmentId,
    discountId,
    feeComponentId
  });
}


export async function getActiveDiscountsForStudent(academicSessionId, classId, studentId) {
  return Discount.find({
    academicSessionId,
    isActive: true,
    status: 'ACTIVE',
    $or: [
      { targetType: 'CLASS',   classId  },
      { targetType: 'STUDENT', studentId },
    ],
  }).lean();
}