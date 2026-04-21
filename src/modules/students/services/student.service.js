import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, parseBoolean, escapeRegex } from '../../../common/utils/query.js';

import { getAcademicSessionById } from '../../academicSessions/repositories/academicSession.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';

import {
  createStudent as createStudentRecord,
  getStudentById as getStudentByIdRecord,
  getStudentByStudentId,
  getStudentByAdmissionNumber,
 getStudentsRecords,
  updateStudentById,
  getStudentIdsByFeeStatus,
  getStudentAssignmentsSummary,
  getStudentPaymentHistory,
  getStudentDiscounts,
  getStudentFeeComponents
} from '../repositories/student.repository.js';
import { getStudentFeeSnapshots } from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import { normalizeFeeStatusFilter } from '../validators/student.validator.js';

function formatStudentDetailsResponse({
  student,
  feeSummary,
  paymentHistory,
  discounts,
  components,
}) {
  return {
    student: {
      _id: String(student._id),
      studentId: student.studentId || '',
      fullName: student.fullName || '',
      className: student.className || student.classId?.name || '',
      section: student.section || student.classId?.section || '',
      feeStatus: feeSummary.feeStatus,
      dateOfBirth: student.dateOfBirth || null,
      admissionDate: student.admissionDate || null,
      transportRouteCode: student.transportRouteCode || '',
      parentName: student.parentName || '',
      motherName: student.motherName || '',
      parentContact: student.parentContact || '',
      motherContact: student.motherContact || '',
      addressLine: student.addressLine || '',
      city: student.city || '',
      state: student.state || '',
      postalCode: student.postalCode || '',
    },
    feeSummary: {
      lastYearBalance: feeSummary.lastYearBalance,
      totalFee: feeSummary.totalFee,
      discountAmount: feeSummary.discountAmount,
      paidAmount: feeSummary.paidAmount,
      pendingAmount: feeSummary.pendingAmount,
      paymentProgressPercent: feeSummary.paymentProgressPercent,
    },
    paymentHistory,
    discounts,
    components,
  }
}

export async function createStudent(payload) {
  const existingStudentId = await getStudentByStudentId(payload.studentId.toUpperCase());
  if (existingStudentId) {
    throw new AppError('studentId already exists', StatusCodes.CONFLICT);
  }

  const existingAdmissionNumber = await getStudentByAdmissionNumber(payload.admissionNumber.toUpperCase());
  if (existingAdmissionNumber) {
    throw new AppError('admissionNumber already exists', StatusCodes.CONFLICT);
  }

  const academicSession = await getAcademicSessionById(payload.academicSessionId);
  if (!academicSession) {
    throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  }

  const classItem = await getClassById(payload.classId);
  if (!classItem) {
    throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
  }

  if (classItem.academicSessionId._id.toString() !== payload.academicSessionId) {
    throw new AppError('Class does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
  }

  return createStudentRecord({
    ...payload,
    studentId: payload.studentId.toUpperCase(),
    admissionNumber: payload.admissionNumber.toUpperCase(),
    className: classItem.name,
    section: classItem.section
  });
}

export async function getStudents(query) {
  const { page, limit, skip } = getPagination(query)
  const filter = {}

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId
  }

  if (query.classId) {
    filter.classId = query.classId
  }

  if (query.profileStatus) {
    filter.profileStatus = query.profileStatus
  }

  const transportOpted = parseBoolean(query.transportOpted)
  if (typeof transportOpted === 'boolean') {
    filter.transportOpted = transportOpted
  }

  const isActive = parseBoolean(query.isActive)
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i')
    filter.$or = [
      { fullName: searchRegex },
      { studentId: searchRegex },
      { admissionNumber: searchRegex },
      { rollNumber: searchRegex },
      { parentName: searchRegex },
      { parentContact: searchRegex },
    ]
  }

  const normalizedFeeStatus = normalizeFeeStatusFilter(query.feeStatus)

  if (normalizedFeeStatus) {
  const matchedStudentIds = await getStudentIdsByFeeStatus(filter, normalizedFeeStatus)

  if (!matchedStudentIds.length) {
    return {
      items: [],
      meta: buildPaginationMeta({ page, limit, total: 0 }),
    }
  }

  filter._id = { $in: matchedStudentIds }
}

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'fullName',
    'studentId',
    'admissionNumber',
    'rollNumber',
    'createdAt',
    'updatedAt',
    'admissionDate',
  ])

  const { items, total } = await getStudentsRecords({
    filter,
    sort,
    skip,
    limit,
  })

  const studentIds = items.map((student) => student._id)
  const feeSnapshots = await getStudentFeeSnapshots(studentIds)

  const itemsWithFeeStatus = items.map((student) => {
    const snapshot = feeSnapshots.get(String(student._id))

    return {
      _id: student._id,
      studentId: student.studentId,
      fullName: student.fullName,
      className: student.className || student.classId?.name || '',
      section: student.section || student.classId?.section || '',
      parentContact: student.parentContact,
      transportOpted: student.transportOpted,
      profileStatus: student.profileStatus,
      lastYearBalance: student.lastYearBalance || 0,
      feeStatus: snapshot?.feeStatus || 'PENDING',
      amountPaid: snapshot?.amountPaid || 0,
      amountDue: snapshot?.amountDue || 0,
      paymentProgressPercent: snapshot?.paymentProgressPercent || 0,
    }
  })

  return {
    items: itemsWithFeeStatus,
    meta: buildPaginationMeta({ page, limit, total }),
  }
}

export async function getStudentById(studentId) {
  const student = await getStudentByIdRecord(studentId);

  if (!student) {
    throw new AppError('Student not found', StatusCodes.NOT_FOUND);
  }

  return student;
}

export async function getStudentDetails(studentId) {
  const student = await getStudentByIdRecord(studentId)

  if (!student) {
    throw new AppError('Student not found', StatusCodes.NOT_FOUND)
  }

  const [assignmentSummary, paymentHistory, discounts, components] = await Promise.all([
    getStudentAssignmentsSummary(studentId),
    getStudentPaymentHistory(studentId),
    getStudentDiscounts(studentId),
    getStudentFeeComponents(studentId),
  ])

  const totalFee = assignmentSummary.totalFee || 0
  const paidAmount = assignmentSummary.paidAmount || 0
  const discountAmount = assignmentSummary.discountAmount || 0
  const pendingAmount = assignmentSummary.pendingAmount || 0
  const lastYearBalance = Number(student.lastYearBalance || 0)

  let feeStatus = 'PENDING'

  if (pendingAmount <= 0 && paidAmount > 0) {
    feeStatus = 'PAID'
  } else if (paidAmount > 0 && pendingAmount > 0) {
    feeStatus = 'PARTIAL'
  } else if (pendingAmount > 0) {
    feeStatus = 'PENDING'
  }

  const paymentProgressPercent =
    totalFee > 0 ? Math.min(100, Math.round((paidAmount / totalFee) * 100)) : 0

  return formatStudentDetailsResponse({
    student,
    feeSummary: {
      lastYearBalance,
      totalFee,
      discountAmount,
      paidAmount,
      pendingAmount,
      paymentProgressPercent,
      feeStatus,
    },
    paymentHistory,
    discounts,
    components,
  })
}

export async function updateStudent(studentId, payload) {
  const existingStudent = await getStudentByIdRecord(studentId);

  if (!existingStudent) {
    throw new AppError('Student not found', StatusCodes.NOT_FOUND);
  }

  if (payload.academicSessionId) {
    const academicSession = await getAcademicSessionById(payload.academicSessionId);

    if (!academicSession) {
      throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
    }
  }

  let classItem = existingStudent.classId;

  if (payload.classId) {
    const fetchedClass = await getClassById(payload.classId);

    if (!fetchedClass) {
      throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    }

    classItem = fetchedClass;
  }

  const targetAcademicSessionId = payload.academicSessionId || existingStudent.academicSessionId._id.toString();

  if (classItem.academicSessionId._id.toString() !== targetAcademicSessionId) {
    throw new AppError('Class does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
  }

  return updateStudentById(studentId, {
    ...payload,
    className: classItem.name,
    section: classItem.section
  });
}