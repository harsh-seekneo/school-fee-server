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
  const [items, total] = await Promise.all([
    Discount.find(filter)
      .populate('academicSessionId')
      .populate('classId')
      .populate('studentId')
      .populate('feeComponentId')
      .populate('createdBy')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Discount.countDocuments(filter)
  ]);

  return { items, total };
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