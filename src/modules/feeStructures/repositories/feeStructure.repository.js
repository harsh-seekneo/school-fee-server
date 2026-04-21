import FeeStructure from '../models/feeStructure.model.js';
import FeeStructureComponent from '../models/feeStructureComponent.model.js';

export async function createFeeStructure(payload, options = {}) {
  return FeeStructure.create([payload], options).then((docs) => docs[0]);
}

export async function getFeeStructureById(feeStructureId) {
  return FeeStructure.findById(feeStructureId)
    .populate('academicSessionId')
    .populate('classId')
    .populate('studentId')
    .populate('createdBy');
}

export async function getFeeStructureByCode(code) {
  return FeeStructure.findOne({ code });
}

export async function getFeeStructures({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    FeeStructure.find(filter)
      .populate('academicSessionId')
      .populate('classId')
      .populate('studentId')
      .populate('createdBy')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    FeeStructure.countDocuments(filter)
  ]);

  return { items, total };
}

export async function updateFeeStructureById(feeStructureId, payload, options = {}) {
  return FeeStructure.findByIdAndUpdate(feeStructureId, payload, {
    new: true,
    runValidators: true,
    ...options
  })
    .populate('academicSessionId')
    .populate('classId')
    .populate('studentId')
    .populate('createdBy');
}

export async function createFeeStructureComponents(payloads, options = {}) {
  return FeeStructureComponent.insertMany(payloads, options);
}

export async function getFeeStructureComponents(feeStructureId) {
  return FeeStructureComponent.find({ feeStructureId })
    .populate('feeComponentId')
    .sort({ displayOrder: 1, createdAt: 1 });
}

export async function deleteFeeStructureComponents(feeStructureId, options = {}) {
  return FeeStructureComponent.deleteMany({ feeStructureId }, options);
}