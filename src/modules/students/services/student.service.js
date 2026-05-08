import { StatusCodes } from "http-status-codes";

import AppError from "../../../common/errors/app.error.js";
import {
  getPagination,
  buildPaginationMeta,
} from "../../../common/utils/pagination.js";
import {
  buildSort,
  parseBoolean,
  escapeRegex,
} from "../../../common/utils/query.js";

import { getAcademicSessionById } from "../../academicSessions/repositories/academicSession.repository.js";
import { getClassById } from "../../classes/repositories/class.repository.js";

import {
  createStudent as createStudentRecord,
  getStudentById as getStudentByIdRecord,
  getStudentByStudentId,
  getNextStudentSequence,
  getStudentSequence,
  getHighestFormattedStudentSequence,
  getStudentsRecords,
  updateStudentById,
  deleteStudentById,
  getStudentIdsByFeeStatus,
  getStudentAssignmentsSummary,
  getStudentPaymentHistory,
  getStudentDiscounts,
  getStudentFeeComponents,
  getHighestSequenceForClass,
  getNextStudentSequenceForClass,
  getDistinctAdmissionYears,
} from "../repositories/student.repository.js";
import { normalizeFeeStatusFilter } from "../validators/student.validator.js";
import FeeStructure from "../../feeStructures/models/feeStructure.model.js";
import {
  assignFeesToNewStudent,
  deleteAssignmentsByStudentId,
  handleFeeReassignmentOnStudentUpdate,
} from "../../studentFeeAssignments/services/studentFeeAssignment.service.js";
import { getStudentFeeSnapshots } from "../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js";
import { deleteDiscountDataByStudentId } from "../../discounts/services/discount.service.js";
import { deletePaymentDataByStudentId } from "../../payments/services/payment.service.js";
import { removeStudentFromFeeStructures } from "../../feeStructures/services/feeStructure.service.js";
import Student from "../models/student.model.js";
import mongoose from "mongoose";
import StudentFeeAssignment from "../../studentFeeAssignments/models/studentFeeAssignment.model.js";
import StudentFeeAssignmentComponent from "../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js";
import StudentDiscountApplication from "../../discounts/models/studentDiscountApplication.model.js";
import Discount from "../../discounts/models/discount.model.js";
import PaymentTransaction from "../../payments/models/paymentTransaction.model.js";
import PaymentAllocation from "../../payments/models/paymentAllocation.model.js";
import { archiveTrashRecord } from "../../trash/services/trash.service.js";

const STUDENT_ID_PREFIX = "STU";
const STUDENT_ID_SEQUENCE_KEY = "STUDENT";
const STUDENT_ID_SEQUENCE_WIDTH = 3;

function formatGeneratedStudentId(sequenceNumber) {
  return `${STUDENT_ID_PREFIX}${String(sequenceNumber).padStart(
    STUDENT_ID_SEQUENCE_WIDTH,
    "0",
  )}`;
}

async function generateStudentIdForClass(classNumber) {
  // ✅ Yahan bhi pad karo
  const paddedClassNum = String(classNumber).padStart(2, "0");

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const sequence = await getNextStudentSequenceForClass(paddedClassNum);
    const paddedSeq = String(sequence.seq).padStart(3, "0");
    const studentId = `C${paddedClassNum}-${paddedSeq}`; // ✅ C05-001

    const existingStudent = await getStudentByStudentId(studentId);
    if (!existingStudent) {
      return studentId;
    }
  }

  throw new AppError(
    "Unable to generate a unique student ID",
    StatusCodes.INTERNAL_SERVER_ERROR,
  );
}

async function generateStudentId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const sequence = await getNextStudentSequence(STUDENT_ID_SEQUENCE_KEY);
    const studentId = formatGeneratedStudentId(sequence.seq);
    const existingStudent = await getStudentByStudentId(studentId);

    if (!existingStudent) {
      return studentId;
    }
  }

  throw new AppError(
    "Unable to generate a unique student ID",
    StatusCodes.INTERNAL_SERVER_ERROR,
  );
}

export async function getNextStudentIdPreview(classKey) {
  if (!classKey) throw new Error("classKey is required to generate student ID");

  let sequenceKey, prefix;

  if (classKey.type === "named") {
    // LKG → key: "STUDENT_SEQ_LKG", prefix: "LKG"
    sequenceKey = `STUDENT_SEQ_${classKey.key}`;
    prefix = classKey.key;
  } else {
    // Numeric → key: "STUDENT_SEQ_C05", prefix: "C05"
    const paddedClassNum = String(classKey.key).padStart(2, "0");
    sequenceKey = `STUDENT_SEQ_C${paddedClassNum}`;
    prefix = `C${paddedClassNum}`;
  }

  const [sequence, highestExistingSequence] = await Promise.all([
    getStudentSequence(sequenceKey),
    getHighestSequenceForClass(prefix),
  ]);

  const nextSequence =
    Math.max(sequence?.seq || 0, highestExistingSequence) + 1;
  const paddedSeq = String(nextSequence).padStart(3, "0");
  const studentId = `${prefix}-${paddedSeq}`; // e.g. LKG-001, C05-001

  return {
    studentId,
    format: `${prefix}-001`,
  };
}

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
      studentId: student.studentId || "",
      fullName: student.fullName || "",
      className: student.className || student.classId?.name || "",
      classId: student.classId?._id ?? student.classId,
      gender: student.gender || "",
      section: student.section || student.classId?.section || "",
      academicSessionId:
        student.academicSessionId?._id ?? student.academicSessionId,
      lastYearBalance: student.lastYearBalance || 0,
      batchYear: student.batchYear,
      rollNumber: student.rollNumber,
      transportRouteCode: student.transportRouteCode,
      section: student.section || student.classId?.section || "",
      feeStatus: feeSummary.feeStatus,
      dateOfBirth: student.dateOfBirth || null,
      admissionDate: student.admissionDate || null,
      transportRouteCode: student.transportRouteCode || "",
      parentName: student.parentName || "",
      motherName: student.motherName || "",
      parentContact: student.parentContact || "",
      motherContact: student.motherContact || "",
      addressLine: student.addressLine || "",
      city: student.city || "",
      state: student.state || "",
      postalCode: student.postalCode || "",
    },
    feeSummary: {
      lastYearBalance: feeSummary.lastYearBalance,
      grossAmount: feeSummary.grossAmount, // ← original fee
      discountAmount: feeSummary.discountAmount, // ← total discount
      totalFee: feeSummary.totalFee, // ← net (gross - discount)
      paidAmount: feeSummary.paidAmount,
      pendingAmount: feeSummary.pendingAmount,
      paymentProgressPercent: feeSummary.paymentProgressPercent,
      feeStatus: feeSummary.feeStatus,
    },
    paymentHistory,
    discounts,
    components,
  };
}

export async function createStudent(payload) {
  const academicSession = await getAcademicSessionById(
    payload.academicSessionId,
  );
  if (!academicSession) {
    throw new AppError("Academic session not found", StatusCodes.BAD_REQUEST);
  }

  const classItem = await getClassById(payload.classId);
  if (!classItem) {
    throw new AppError("Class not found", StatusCodes.BAD_REQUEST);
  }

  if (
    classItem.academicSessionId._id.toString() !== payload.academicSessionId
  ) {
    throw new AppError(
      "Class does not belong to the selected academic session",
      StatusCodes.BAD_REQUEST,
    );
  }

  // ── Create student record ────────────────────────────────────
  const student = await createStudentRecord({
    ...payload,
    className: classItem.name,
    section: classItem.section || payload.section || "",
  });

  // ── Auto-assign fee structure ────────────────────────────────
  // Non-fatal: if no active fee structure exists for this class,
  // returns null and logs a warning. Student is still created.
  await assignFeesToNewStudent({ student, classItem, academicSession });

  return student;
}

export async function getStudents(query) {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  // ── Base Filters ────────────────────────────────────────────────────────────

  const prioritizedIds = query.ids ? query.ids.split(",").filter(Boolean) : [];

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.profileStatus) {
    filter.profileStatus = query.profileStatus;
  }

  if (query.admissionYear) {
  const year = parseInt(query.admissionYear, 10);
  if (!isNaN(year)) {
    filter.admissionDate = {
      $gte: new Date(`${year}-01-01T00:00:00.000Z`),
      $lte: new Date(`${year}-12-31T23:59:59.999Z`),
    };
  }
}

  const transportOpted = parseBoolean(query.transportOpted);
  if (typeof transportOpted === "boolean") {
    filter.transportOpted = transportOpted;
  }

  if (query.transport) {
    filter.transportRouteCode = query.transport; // ya field name jo aapke Student model mein hai
  }

  if (query.gender) {
    filter.gender = query.gender; // ya field name jo aapke Student model mein hai
  }

  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === "boolean") {
    filter.isActive = isActive;
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { fullName: searchRegex },
      { studentId: searchRegex },
      { rollNumber: searchRegex },
      { parentName: searchRegex },
      { parentContact: searchRegex },
    ];
  }

  // ── Fee Status Filter ────────────────────────────────────────────────────────
  const normalizedFeeStatus = normalizeFeeStatusFilter(query.feeStatus);

  if (normalizedFeeStatus) {
    const matchedStudentIds = await getStudentIdsByFeeStatus(
      filter,
      normalizedFeeStatus,
    );

    if (!matchedStudentIds.length) {
      return {
        items: [],
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      };
    }

    filter._id = { $in: matchedStudentIds };
  }

  // ── Sort ────────────────────────────────────────────────────────────────────
  const sort = buildSort(query.sortBy, query.sortOrder, [
    "fullName",
    "studentId",
    "rollNumber",
    "createdAt",
    "updatedAt",
    "admissionDate",
  ]);

  // ── Fetch Students ──────────────────────────────────────────────────────────
  const { items, total } = await getStudentsRecords({
    filter,
    sort,
    skip,
    limit,
    prioritizedIds,
  });

  if (!items.length) {
    return {
      items: [],
      meta: buildPaginationMeta({ page, limit, total: 0 }),
    };
  }

  // ── Parallel Data Fetch — Fee Snapshots + Fee Structures ────────────────────
  const studentIds = items.map((s) => s._id);
  const classIds = [
    ...new Set(
      items
        .map((s) => s.classId?._id ?? s.classId)
        .filter(Boolean)
        .map(String),
    ),
  ];

  // Dono queries parallel chalao — wait mat karo ek ke baad ek
  const [feeSnapshots, feeStructures] = await Promise.all([
    // 1. Existing fee snapshot (amountPaid, amountDue, feeStatus)
    getStudentFeeSnapshots(studentIds),

    // 2. Assigned fee structures — sirf 3 fields, lean for speed
    FeeStructure.find({
      $or: [
        // Student-specific fee structure
        {
          applicabilityType: "SELECTED_STUDENTS",
          studentId: { $in: studentIds },
          status: "ACTIVE",
        },
        // Class-based fee structure
        {
          applicabilityType: "CLASS",
          classId: { $in: classIds },
          status: "ACTIVE",
        },
      ],
    })
      .select("studentId classId applicabilityType totalAmount")
      .lean(),
  ]);

  // ── Build Fast Lookup Maps ───────────────────────────────────────────────────
  // studentId  → totalAmount  (SELECTED_STUDENTS — higher priority)
  const feeByStudentId = new Map();
  // classId    → totalAmount  (CLASS — fallback)
  const feeByClassId = new Map();

  for (const fs of feeStructures) {
    if (fs.applicabilityType === "SELECTED_STUDENTS" && fs.studentId) {
      feeByStudentId.set(String(fs.studentId), fs.totalAmount ?? 0);
    } else if (fs.applicabilityType === "CLASS" && fs.classId) {
      // Ek class ke multiple fee structures ho sakte hain (different frequencies)
      // Sabka sum karo — ya sirf latest/active ek lo (business logic pe depend)
      const existing = feeByClassId.get(String(fs.classId)) ?? 0;
      // console.log(`Adding fee structure amount ${fs.totalAmount ?? 0} to classId ${fs.classId} (existing total: ${existing})`)
      feeByClassId.set(String(fs.classId), existing + (fs.totalAmount ?? 0));
    }
  }

  // ── Map Items ────────────────────────────────────────────────────────────────
  const itemsWithFeeData = items.map((student) => {
    const snapshot = feeSnapshots.get(String(student._id));
    const classId = String(student.classId?._id ?? student.classId ?? "");
    const studentId = String(student._id);

    // Priority: Student-specific → Class-based → 0
    const totalFees =
      feeByStudentId.get(studentId) ?? feeByClassId.get(classId) ?? 0;

    return {
      _id: student._id,
      studentId: student.studentId,
      fullName: student.fullName,
      classId: student.classId?._id ?? student.classId,
      className: student.className || student.classId?.name || "",
      section: student.section || student.classId?.section || "",
      parentContact: student.parentContact,
      transportOpted: student.transportOpted,
      profileStatus: student.profileStatus,
      lastYearBalance: student.lastYearBalance || 0,

      // Fee snapshot data
      feeStatus: snapshot?.feeStatus || "PENDING",
      amountPaid: snapshot?.amountPaid || 0,
      amountDue: snapshot?.amountDue || 0,
      paymentProgressPercent: snapshot?.paymentProgressPercent || 0,

      // ✅ Assigned fee structure ka total
      totalFees,
    };
  });

  return {
    items: itemsWithFeeData,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getStudentById(studentId) {
  const student = await getStudentByIdRecord(studentId);

  if (!student) {
    throw new AppError("Student not found", StatusCodes.NOT_FOUND);
  }

  return student;
}

export async function getStudentDetails(studentId) {
  const student = await getStudentByIdRecord(studentId);

  if (!student) {
    throw new AppError("Student not found", StatusCodes.NOT_FOUND);
  }

  const [assignmentSummary, paymentHistory, discounts, components] =
    await Promise.all([
      getStudentAssignmentsSummary(studentId),
      getStudentPaymentHistory(studentId),
      getStudentDiscounts(studentId),
      getStudentFeeComponents(studentId),
    ]);

  const grossAmount = Number(assignmentSummary.totalFee || 0); // ← grossAmount
  const paidAmount = Number(assignmentSummary.paidAmount || 0);
  const discountAmount = Number(assignmentSummary.discountAmount || 0);
  const pendingAmount = Number(assignmentSummary.pendingAmount || 0);
  const lastYearBalance = Number(student.lastYearBalance || 0);

  // netAmount = gross - discount
  const netAmount = grossAmount - discountAmount;

  let feeStatus = "PENDING";
  if (pendingAmount <= 0 && paidAmount > 0) feeStatus = "PAID";
  else if (paidAmount > 0 && pendingAmount > 0) feeStatus = "PARTIAL";
  else if (pendingAmount > 0) feeStatus = "PENDING";

  // Progress gross ke basis pe — ya net ke basis pe (business logic)
  const paymentProgressPercent =
    netAmount > 0
      ? Math.min(100, Math.round((paidAmount / netAmount) * 100))
      : 0;

  return formatStudentDetailsResponse({
    student,
    feeSummary: {
      lastYearBalance,
      grossAmount, // ← original full fee
      discountAmount, // ← total discount
      netAmount, // ← gross - discount
      totalFee: netAmount, // ← jo student ko actually dena hai
      paidAmount,
      pendingAmount,
      paymentProgressPercent,
      feeStatus,
    },
    paymentHistory,
    discounts,
    components,
  });
}

export async function updateStudent(studentId, payload) {
  const [student, classItem] = await Promise.all([
    getStudentByIdRecord(studentId), // ← yeh .lean() return karta hai — SAHI ✅
    payload.classId ? getClassById(payload.classId) : Promise.resolve(null),
  ]);

  if (!student) throw new AppError("Student not found", StatusCodes.NOT_FOUND);

  if (payload.classId && !classItem) {
    throw new AppError("Class not found", StatusCodes.BAD_REQUEST);
  }

  if (classItem) {
    payload.className = classItem.name;
    payload.section =
      classItem.section || payload.section || student.section || "";
  }

  const updatedStudent = await updateStudentById(studentId, payload);

  // updatedStudent Mongoose document hai — plain object banao
  const updatedStudentPlain = updatedStudent.toObject
    ? updatedStudent.toObject()
    : updatedStudent;

  await handleFeeReassignmentOnStudentUpdate(
    student,
    updatedStudentPlain,
    payload,
  );

  return updatedStudent;
}

export async function deleteStudent(studentId, authUser) {
  const existingStudent = await Student.findById(studentId).lean();

  if (!existingStudent) {
    throw new AppError("Student not found", StatusCodes.NOT_FOUND);
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const assignments = await StudentFeeAssignment.find({ studentId }).lean().session(session);
      const assignmentIds = assignments.map((item) => item._id);
      const assignmentComponents = assignmentIds.length
        ? await StudentFeeAssignmentComponent.find({ assignmentId: { $in: assignmentIds } }).lean().session(session)
        : [];
      const discountApplications = await StudentDiscountApplication.find({
        $or: [
          { studentId },
          ...(assignmentIds.length ? [{ assignmentId: { $in: assignmentIds } }] : []),
        ],
      }).lean().session(session);
      const studentDiscounts = await Discount.find({ targetType: "STUDENT", studentId }).lean().session(session);
      const paymentTransactions = await PaymentTransaction.find({ studentId }).lean().session(session);
      const paymentTransactionIds = paymentTransactions.map((item) => item._id);
      const paymentAllocationFilters = [
        ...(assignmentIds.length ? [{ assignmentId: { $in: assignmentIds } }] : []),
        ...(paymentTransactionIds.length ? [{ paymentTransactionId: { $in: paymentTransactionIds } }] : []),
      ];
      const paymentAllocations = paymentAllocationFilters.length
        ? await PaymentAllocation.find({ $or: paymentAllocationFilters }).lean().session(session)
        : [];
      const linkedFeeStructures = await FeeStructure.find({
        applicabilityType: "STUDENT",
        studentIds: studentId,
      }).lean().session(session);

      await archiveTrashRecord(
        {
          entityType: "STUDENT",
          entity: existingStudent,
          displayName: existingStudent.fullName,
          academicSessionId: existingStudent.academicSessionId,
          classId: existingStudent.classId,
          className: existingStudent.className,
          section: existingStudent.section,
          deletedBy: authUser?.userId ?? null,
          relatedSnapshots: {
            assignments,
            assignmentComponents,
            discountApplications,
            studentDiscounts,
            paymentTransactions,
            paymentAllocations,
            linkedFeeStructures,
          },
        },
        { session },
      );
      // Each module cleans its own data — respects module boundaries
      await deleteAssignmentsByStudentId(studentId, session);
      await deleteDiscountDataByStudentId(studentId, session);
      await deletePaymentDataByStudentId(studentId, session);
      await removeStudentFromFeeStructures(studentId, session);

      // Student deleted last — after all references are gone
      await Student.findByIdAndDelete(studentId, { session });
    });
  } finally {
    await session.endSession();
  }

  return existingStudent;
}


export async function getAdmissionYears() {
  return await getDistinctAdmissionYears();
}
