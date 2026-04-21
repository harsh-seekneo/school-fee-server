import ClassModel from '../models/class.model.js';

export async function createClass(payload) {
  return ClassModel.create(payload);
}

export async function getClassById(classId) {
  return ClassModel.findById(classId).populate('academicSessionId');
}

export async function getClassBySessionNameSection({ academicSessionId, name, section }) {
  return ClassModel.findOne({
    academicSessionId,
    name,
    section
  });
}

export async function getClasses({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    ClassModel.find(filter)
      .populate('academicSessionId')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    ClassModel.countDocuments(filter)
  ]);

  return { items, total };
}

export async function updateClassById(classId, payload) {
  return ClassModel.findByIdAndUpdate(classId, payload, {
    new: true,
    runValidators: true
  }).populate('academicSessionId');
}