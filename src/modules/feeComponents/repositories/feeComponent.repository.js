import mongoose from 'mongoose';
import FeeComponent from '../models/feeComponent.model.js';
import FeeStructureComponent from '../../feeStructures/models/feeStructureComponent.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';

export async function createFeeComponent(payload) {
  return FeeComponent.create(payload);
}

export async function getFeeComponentById(feeComponentId) {
  return FeeComponent.findById(feeComponentId);
}

export async function getFeeComponentByCode(code) {
  return FeeComponent.findOne({ code });
}

export async function getFeeComponents({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    FeeComponent.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit),
    FeeComponent.countDocuments(filter)
  ]);
  

  return { items, total };
}

export async function getStudentsByFeeComponentRecord(
  feeComponentId,
  { search, classId, feeStatus, page, limit }
) {
  const skip = (page - 1) * limit;

  // Path: studentfeeassignmentcomponents → studentfeeassignments → students
  const basePipeline = [
    {
      $match: {
        feeComponentId: new mongoose.Types.ObjectId(feeComponentId)
      }
    },
    {
      // Component → Assignment (parent)
      $lookup: {
        from: 'studentfeeassignments',
        localField: 'assignmentId',
        foreignField: '_id',
        as: 'assignment'
      }
    },
    { $unwind: '$assignment' },
    {
      // Assignment → Student
      $lookup: {
        from: 'students',
        localField: 'assignment.studentId',
        foreignField: '_id',
        as: 'student'
      }
    },
    { $unwind: '$student' }
  ];

  // Dynamic filters
  const filterConditions = {};

  if (search?.trim()) {
    filterConditions.$or = [
      { 'student.fullName': { $regex: search.trim(), $options: 'i' } },
      { 'student.studentId': { $regex: search.trim(), $options: 'i' } },
      { 'student.parentContact': { $regex: search.trim(), $options: 'i' } }
    ];
  }

  if (classId && classId !== 'ALL') {
    filterConditions['student.classId'] = new mongoose.Types.ObjectId(classId);
  }

  if (feeStatus && feeStatus !== 'ALL') {
    // Status assignment level pe hai ya component level pe — verify karo
    filterConditions['assignment.status'] = feeStatus;
  }

  const filterStage = Object.keys(filterConditions).length > 0
    ? [{ $match: filterConditions }]
    : [];

  // Count
  const countResult = await StudentFeeAssignmentComponent.aggregate([
    ...basePipeline,
    ...filterStage,
    { $count: 'total' }
  ]);

  const totalItems = countResult[0]?.total ?? 0;
  const totalPages = Math.ceil(totalItems / limit);

  // Data with pagination
  const items = await StudentFeeAssignmentComponent.aggregate([
    ...basePipeline,
    ...filterStage,
    {
      $project: {
        _id: 0,
        studentMongoId: '$student._id',
        studentId: '$student.studentId',
        fullName: '$student.fullName',
        className: '$student.className',
        section: '$student.section',
        contactNumber: '$student.parentContact',
        totalFees: '$assignment.netAmount',
        // Component-level fields (more accurate for this specific fee component)
        amountPaid: '$paidAmount',            // agar component-level tracking hai
        amountDue: '$dueAmount',
        feeStatus: '$assignment.status',      // assignment level
        feeSource: '$assignment.assignmentSource'
      }
    },
    { $sort: { 'className': 1, 'studentId': 1 } },
    { $skip: skip },
    { $limit: limit }
  ]);

  return {
    items,
    meta: { totalItems, totalPages, page, limit }
  };
}

export async function updateFeeComponentById(feeComponentId, payload) {
  return FeeComponent.findByIdAndUpdate(feeComponentId, payload, {
    new: true,
    runValidators: true
  });
}

export async function deleteFeeComponentById(feeComponentId) {
  const deleted = await FeeComponent.findByIdAndDelete(feeComponentId);

  if (!deleted) {
    throw new Error('Fee Component not found');
  }

  return deleted;
}
