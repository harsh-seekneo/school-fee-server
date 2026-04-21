import mongoose from 'mongoose';
import { getStudentFeeSnapshots } from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import Student from '../models/student.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';

export async function createStudent(payload) {
  return Student.create(payload);
}

export async function getStudentById(studentId) {
  return Student.findById(studentId)
    .populate('academicSessionId')
    .populate('classId');
}

export async function getStudentByStudentId(studentId) {
  return Student.findOne({ studentId });
}

export async function getStudentByAdmissionNumber(admissionNumber) {
  return Student.findOne({ admissionNumber });
}

export async function getStudentsRecords({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    Student.find(filter)
      .select(
        'studentId fullName className section parentContact transportOpted profileStatus lastYearBalance classId'
      )
      .populate('classId', 'name section')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Student.countDocuments(filter),
  ])

  return { items, total }
}

export async function updateStudentById(studentId, payload) {
  return Student.findByIdAndUpdate(studentId, payload, {
    new: true,
    runValidators: true
  })
    .populate('academicSessionId')
    .populate('classId');
}

export async function getStudentIdsByFeeStatus(baseFilter, feeStatus) {
  const students = await Student.find(baseFilter).select('_id')
  const studentIds = students.map((student) => student._id)

  if (!studentIds.length) {
    return []
  }

  const feeSnapshots = await getStudentFeeSnapshots(studentIds)

  return studentIds.filter((studentId) => {
    const snapshot = feeSnapshots.get(String(studentId))
    const currentFeeStatus = snapshot?.feeStatus || 'PENDING'
    return currentFeeStatus === feeStatus
  })
}


export async function getStudentByIdRecord(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return null
  }

  return Student.findById(studentId)
    .populate('classId', 'name section')
    .populate('academicSessionId', 'name code')
    .lean()
}

export async function getStudentAssignmentsSummary(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return {
      totalFee: 0,
      paidAmount: 0,
      discountAmount: 0,
      pendingAmount: 0,
    }
  }

  const result = await StudentFeeAssignment.aggregate([
    {
      $match: {
        studentId: new mongoose.Types.ObjectId(studentId),
        status: { $ne: 'CANCELLED' },
      },
    },
    {
      $group: {
        _id: null,
        totalFee: { $sum: { $ifNull: ['$netAmount', 0] } },
        paidAmount: { $sum: { $ifNull: ['$amountPaid', 0] } },
        discountAmount: { $sum: { $ifNull: ['$discountAmount', 0] } },
        pendingAmount: { $sum: { $ifNull: ['$amountDue', 0] } },
      },
    },
  ])

  return (
    result[0] || {
      totalFee: 0,
      paidAmount: 0,
      discountAmount: 0,
      pendingAmount: 0,
    }
  )
}

export async function getStudentPaymentHistory(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return []
  }

  const payments = await PaymentTransaction.find({
    studentId: new mongoose.Types.ObjectId(studentId),
    paymentStatus: { $in: ['SUCCESS', 'PARTIAL_ALLOCATED', 'UNALLOCATED'] },
  })
    .select('paymentDate amountReceived paymentMode receiptNumber')
    .sort({ paymentDate: -1 })
    .lean()

  return payments.map((item) => ({
    date: item.paymentDate || null,
    amount: Number(item.amountReceived || 0),
    mode: item.paymentMode || '',
    receiptNumber: item.receiptNumber || '',
  }))
}

export async function getStudentDiscounts(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return []
  }

  const discounts = await StudentDiscountApplication.find({
    studentId: new mongoose.Types.ObjectId(studentId),
  })
    .populate('discountId', 'discountType value name')
    .populate('createdBy', 'fullName')
    .sort({ appliedOn: -1 })
    .lean()

  return discounts.map((item) => ({
    appliedTo: item.feeComponentId ? 'Specific Component' : 'Full Assignment',
    appliedDate: item.appliedOn || null,
    discountType: item.discountId?.discountType || '',
    discountValue: Number(item.discountId?.value || item.discountAmount || 0),
    appliedBy: item.createdBy?.fullName || 'System',
  }))
}

export async function getStudentFeeComponents(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return []
  }

  const assignments = await StudentFeeAssignment.find({
    studentId: new mongoose.Types.ObjectId(studentId),
  })
    .select('_id')
    .lean()

  const assignmentIds = assignments.map((item) => item._id)

  if (!assignmentIds.length) {
    return []
  }

  const components = await StudentFeeAssignmentComponent.find({
    assignmentId: { $in: assignmentIds },
  })
    .select('componentName netAmount')
    .sort({ createdAt: 1 })
    .lean()

  return components.map((item) => ({
    name: item.componentName || '',
    amount: Number(item.netAmount || 0),
    notes: '',
  }))
}