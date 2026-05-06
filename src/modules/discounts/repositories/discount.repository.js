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

          // ===== POPULATES =====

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

          // ===== STUDENT-LEVEL: assignment via studentdiscountapplications =====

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
              as: 'studentResult'
            }
          },
          { $unwind: { path: '$studentResult', preserveNullAndEmptyArrays: true } },

          // ===== CLASS-LEVEL: ek bhi assignment from classId =====

          {
            $lookup: {
              from: 'studentfeeassignments',
              let: { cid: '$classId._id' },
              pipeline: [
                {
                  $match: {
                    $expr: { $eq: ['$classId', '$$cid'] }
                  }
                },
                { $limit: 1 }
              ],
              as: 'classResult'
            }
          },
          { $unwind: { path: '$classResult', preserveNullAndEmptyArrays: true } },

          // ===== before = grossAmount, after = netAmount =====
          // student-level pehle check, fallback class-level

          {
            $addFields: {
              before: {
                $ifNull: ['$studentResult.grossAmount', '$classResult.grossAmount']
              },
              after: {
                $ifNull: ['$studentResult.netAmount', '$classResult.netAmount']
              }
            }
          },

          { $unset: ['detail', 'studentResult', 'classResult'] }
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
  return Discount.findByIdAndDelete(discountId);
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