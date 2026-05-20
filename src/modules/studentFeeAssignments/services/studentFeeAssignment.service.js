import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";

import AppError from "../../../common/errors/app.error.js";
import {
  getPagination,
  buildPaginationMeta,
} from "../../../common/utils/pagination.js";
import { buildSort, escapeRegex } from "../../../common/utils/query.js";
import {
  assignmentStatuses,
  assignmentComponentStatuses,
  installmentStatuses,
  studentFeeAssignmentSources,
  feeStructureApplicabilityTypes,
} from "../../../common/constants/enum.constants.js";

import {
  getStudentById,
  getStudentsRecords,
} from "../../students/repositories/student.repository.js";
import { getClassById } from "../../classes/repositories/class.repository.js";
import {
  getFeeStructureById,
  getFeeStructureComponents,
} from "../../feeStructures/repositories/feeStructure.repository.js";

import {
  createStudentFeeAssignment,
  createStudentFeeAssignmentComponents,
  getStudentFeeAssignmentById,
  getStudentFeeAssignmentByUniqueKey,
  getStudentFeeAssignments,
  getAssignmentComponents,
  getFeeAssignmentsByStudentAndSession,
  cancelAssignmentsByIds,
} from "../repositories/studentFeeAssignment.repository.js";
import { daysFromNow } from "../../../common/utils/daysFromNow.js";
import StudentFeeAssignment from "../models/studentFeeAssignment.model.js";
import { getAcademicSessionById } from "../../academicSessions/repositories/academicSession.repository.js";
import FeeStructure from "../../feeStructures/models/feeStructure.model.js";
import FeeStructureComponent from "../../feeStructures/models/feeStructureComponent.model.js";
import StudentFeeAssignmentComponent from "../models/studentFeeAssignmentComponent.model.js";
import { getActiveDiscountsForStudent } from "../../discounts/repositories/discount.repository.js";
import StudentDiscountApplication from "../../discounts/models/studentDiscountApplication.model.js";
import { getFeeStructureComponentsByStructureId } from "../../feeStructures/repositories/feeStructureComponent.repository.js";

function calculateAssignmentStatus({ amountDue, amountPaid, dueDate }) {
  if (amountDue <= 0) {
    return assignmentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
    if (dueDate && new Date(dueDate) < new Date()) {
      return assignmentStatuses.OVERDUE;
    }

    return assignmentStatuses.PARTIAL;
  }

  if (dueDate && new Date(dueDate) < new Date()) {
    return assignmentStatuses.OVERDUE;
  }

  return assignmentStatuses.PENDING;
}

function calculateHeaderStatus(amountDue, amountPaid, dueDate) {
  if (Number(amountDue) <= 0) return assignmentStatuses.PAID;

  if (Number(amountPaid) > 0 && Number(amountDue) > 0) {
    if (dueDate && new Date(dueDate) < new Date())
      return assignmentStatuses.OVERDUE;
    return assignmentStatuses.PARTIAL;
  }

  if (dueDate && new Date(dueDate) < new Date())
    return assignmentStatuses.OVERDUE;

  return assignmentStatuses.PENDING;
}

function calculateComponentStatus({ amountDue, amountPaid }) {
  if (amountDue <= 0) {
    return assignmentComponentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
    return assignmentComponentStatuses.PARTIAL;
  }

  return assignmentComponentStatuses.PENDING;
}

function calculateInstallmentStatus({ amountDue, amountPaid, dueDate }) {
  if (amountDue <= 0) {
    return installmentStatuses.PAID;
  }

  if (amountPaid > 0 && amountDue > 0) {
    if (dueDate && new Date(dueDate) < new Date()) {
      return installmentStatuses.OVERDUE;
    }

    return installmentStatuses.PARTIAL;
  }

  if (dueDate && new Date(dueDate) < new Date()) {
    return installmentStatuses.OVERDUE;
  }

  return installmentStatuses.PENDING;
}

function splitAmountIntoInstallments(totalAmount, installmentCount) {
  const normalizedTotal = Number(totalAmount || 0);
  const count = Number(installmentCount || 1);

  const baseAmount = Math.floor((normalizedTotal / count) * 100) / 100;
  const installments = [];
  let accumulated = 0;

  for (let i = 1; i <= count; i += 1) {
    let amount = baseAmount;

    if (i === count) {
      amount = Number((normalizedTotal - accumulated).toFixed(2));
    }

    accumulated = Number((accumulated + amount).toFixed(2));
    installments.push(amount);
  }

  return installments;
}

function addMonths(dateValue, months) {
  const date = new Date(dateValue);
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

async function buildAssignmentPayload({
  student,
  feeStructure,
  structureComponents,
  authUser,
  dueDate,
  assignmentSource,
}) {
  const grossAmount = structureComponents.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );
  const lastYearBalance = Number(student.lastYearBalance || 0);
  const discountAmount = 0;
  const fineAmount = 0;
  const netAmount = grossAmount + lastYearBalance - discountAmount + fineAmount;
  const amountPaid = 0;
  const amountDue = netAmount;
  const paymentProgressPercent = netAmount > 0 ? 0 : 100;

  const finalDueDate = dueDate || feeStructure.dueDate || null;

  const assignmentPayload = {
    academicSessionId: feeStructure.academicSessionId._id.toString(),
    studentId: student._id,
    classId: student.classId._id ? student.classId._id : student.classId,
    feeStructureId: feeStructure._id,
    assignmentSource,
    assignedOn: new Date(),
    dueDate: finalDueDate,
    lastYearBalance,
    grossAmount,
    discountAmount,
    fineAmount,
    netAmount,
    amountPaid,
    amountDue,
    paymentProgressPercent,
    status: calculateAssignmentStatus({
      amountDue,
      amountPaid,
      dueDate: finalDueDate,
    }),
    createdBy: authUser.userId,
  };

  const componentPayloads = structureComponents.map((item) => {
    const baseAmount = Number(item.amount || 0);
    const componentDiscountAmount = 0;
    const componentFineAmount = 0;
    const componentNetAmount =
      baseAmount - componentDiscountAmount + componentFineAmount;
    const componentAmountPaid = 0;
    const componentAmountDue = componentNetAmount;

    return {
      feeComponentId: item.feeComponentId._id
        ? item.feeComponentId._id
        : item.feeComponentId,
      componentName: item.componentName,
      baseAmount,
      discountAmount: componentDiscountAmount,
      fineAmount: componentFineAmount,
      netAmount: componentNetAmount,
      amountPaid: componentAmountPaid,
      amountDue: componentAmountDue,
      status: calculateComponentStatus({
        amountDue: componentAmountDue,
        amountPaid: componentAmountPaid,
      }),
    };
  });

  const installmentPayloads = [];

  if (feeStructure.installmentAllowed && feeStructure.installmentCount > 1) {
    const amounts = splitAmountIntoInstallments(
      netAmount,
      feeStructure.installmentCount,
    );
    const baseDueDate = finalDueDate ? new Date(finalDueDate) : new Date();

    amounts.forEach((amount, index) => {
      const installmentDueDate =
        feeStructure.frequency === "MONTHLY"
          ? addMonths(baseDueDate, index)
          : baseDueDate;

      installmentPayloads.push({
        installmentNo: index + 1,
        title: `Installment ${index + 1}`,
        dueDate: installmentDueDate,
        amount,
        amountPaid: 0,
        amountDue: amount,
        status: calculateInstallmentStatus({
          amountDue: amount,
          amountPaid: 0,
          dueDate: installmentDueDate,
        }),
      });
    });
  }

  return {
    assignmentPayload,
    componentPayloads,
    installmentPayloads,
  };
}

async function validateAssignmentCandidate({ student, feeStructure }) {
  if (!student || !student.isActive) {
    throw new AppError(
      "Student not found or inactive",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (!feeStructure) {
    throw new AppError("Fee structure not found", StatusCodes.BAD_REQUEST);
  }

  if (feeStructure.status !== "ACTIVE") {
    throw new AppError(
      "Only ACTIVE fee structures can be assigned",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (
    student.academicSessionId._id.toString() !==
    feeStructure.academicSessionId._id.toString()
  ) {
    throw new AppError(
      "Student and fee structure academic session mismatch",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (
    feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS &&
    feeStructure.classId &&
    student.classId._id.toString() !== feeStructure.classId._id.toString()
  ) {
    throw new AppError(
      "Student does not belong to the class mapped to fee structure",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (
    feeStructure.applicabilityType === feeStructureApplicabilityTypes.STUDENT &&
    feeStructure.studentId &&
    student._id.toString() !== feeStructure.studentId._id.toString()
  ) {
    throw new AppError(
      "This fee structure is mapped to a different student",
      StatusCodes.BAD_REQUEST,
    );
  }
}

export async function assignFeeStructureToStudent(
  { feeStructureId, studentId, dueDate },
  authUser,
) {
  const [student, feeStructure, structureComponents] = await Promise.all([
    getStudentById(studentId),
    getFeeStructureById(feeStructureId),
    getFeeStructureComponents(feeStructureId),
  ]);

  await validateAssignmentCandidate({ student, feeStructure });

  if (!structureComponents.length) {
    throw new AppError(
      "Fee structure has no components",
      StatusCodes.BAD_REQUEST,
    );
  }

  const existingAssignment = await getStudentFeeAssignmentByUniqueKey({
    academicSessionId: feeStructure.academicSessionId._id.toString(),
    studentId: student._id.toString(),
    feeStructureId: feeStructure._id.toString(),
  });

  if (existingAssignment) {
    throw new AppError(
      "Fee structure already assigned to this student",
      StatusCodes.CONFLICT,
    );
  }

  const built = await buildAssignmentPayload({
    student,
    feeStructure,
    structureComponents,
    authUser,
    dueDate,
    assignmentSource:
      feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS
        ? studentFeeAssignmentSources.CLASS_STRUCTURE
        : studentFeeAssignmentSources.STUDENT_STRUCTURE,
  });

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const assignment = await createStudentFeeAssignment(
      built.assignmentPayload,
      { session },
    );

    const componentDocs = built.componentPayloads.map((item) => ({
      assignmentId: assignment._id,
      ...item,
    }));

    await createStudentFeeAssignmentComponents(componentDocs, { session });

    if (built.installmentPayloads.length) {
      const installmentDocs = built.installmentPayloads.map((item) => ({
        assignmentId: assignment._id,
        ...item,
      }));
    }

    await session.commitTransaction();

    return getStudentFeeAssignmentDetail(assignment._id);
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function assignFeeStructureToClass(
  { feeStructureId, classId, dueDate },
  authUser,
) {
  const [classItem, feeStructure, structureComponents] = await Promise.all([
    getClassById(classId),
    getFeeStructureById(feeStructureId),
    getFeeStructureComponents(feeStructureId),
  ]);

  if (!classItem || !classItem.isActive) {
    throw new AppError("Class not found or inactive", StatusCodes.BAD_REQUEST);
  }

  if (!feeStructure) {
    throw new AppError("Fee structure not found", StatusCodes.BAD_REQUEST);
  }

  if (feeStructure.applicabilityType !== feeStructureApplicabilityTypes.CLASS) {
    throw new AppError(
      "Only CLASS fee structures can be assigned to a class",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (
    !feeStructure.classId ||
    feeStructure.classId._id.toString() !== classId
  ) {
    throw new AppError(
      "Fee structure does not belong to the selected class",
      StatusCodes.BAD_REQUEST,
    );
  }

  if (!structureComponents.length) {
    throw new AppError(
      "Fee structure has no components",
      StatusCodes.BAD_REQUEST,
    );
  }

  const { items: students } = await getStudentsRecords({
    filter: {
      academicSessionId: feeStructure.academicSessionId._id.toString(),
      classId,
      isActive: true,
    },
    sort: { fullName: 1 },
    skip: 0,
    limit: 5000,
  });

  if (!students.length) {
    throw new AppError(
      "No active students found in this class",
      StatusCodes.BAD_REQUEST,
    );
  }

  const assignmentsToInsert = [];
  const componentsToInsert = [];
  const installmentsToInsert = [];
  const createdAssignmentIds = [];

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    for (const student of students) {
      const existingAssignment = await getStudentFeeAssignmentByUniqueKey({
        academicSessionId: feeStructure.academicSessionId._id.toString(),
        studentId: student._id.toString(),
        feeStructureId: feeStructure._id.toString(),
      });

      if (existingAssignment) {
        continue;
      }

      const built = await buildAssignmentPayload({
        student,
        feeStructure,
        structureComponents,
        authUser,
        dueDate,
        assignmentSource: studentFeeAssignmentSources.CLASS_STRUCTURE,
      });

      const assignment = await createStudentFeeAssignment(
        built.assignmentPayload,
        { session },
      );
      createdAssignmentIds.push(assignment._id);

      built.componentPayloads.forEach((item) => {
        componentsToInsert.push({
          assignmentId: assignment._id,
          ...item,
        });
      });

      built.installmentPayloads.forEach((item) => {
        installmentsToInsert.push({
          assignmentId: assignment._id,
          ...item,
        });
      });

      assignmentsToInsert.push(assignment);
    }

    if (!assignmentsToInsert.length) {
      throw new AppError(
        "All eligible students already have this assignment",
        StatusCodes.CONFLICT,
      );
    }

    if (componentsToInsert.length) {
      await createStudentFeeAssignmentComponents(componentsToInsert, {
        session,
      });
    }

    await session.commitTransaction();

    return {
      createdCount: assignmentsToInsert.length,
      assignmentIds: createdAssignmentIds,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function getStudentFeeAssignmentDetail(assignmentId) {
  const assignment = await getStudentFeeAssignmentById(assignmentId);

  if (!assignment) {
    throw new AppError(
      "Student fee assignment not found",
      StatusCodes.NOT_FOUND,
    );
  }

  const components = await getAssignmentComponents(assignmentId);

  return {
    ...assignment.toObject(),
    components,
  };
}

export async function getStudentFeeAssignmentList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.academicSessionId) {
    filter.academicSessionId = new mongoose.Types.ObjectId(query.academicSessionId);
  }

  if (query.studentId) {
    filter.studentId = new mongoose.Types.ObjectId(query.studentId);
  }

  if (query.classId) {
    filter.classId = new mongoose.Types.ObjectId(query.classId);
  }




  if (query.feeStructureId) {
    filter.feeStructureId = new mongoose.Types.ObjectId(query.feeStructureId);
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.assignmentSource) {
    filter.assignmentSource = query.assignmentSource;
  }

  let transportOpted = undefined
  if (query.transport === 'Yes') transportOpted = true
  if (query.transport === 'No')  transportOpted = false

  

  const sort = buildSort(query.sortBy, query.sortOrder, [
    "assignedOn",
    "dueDate",
    "grossAmount",
    "netAmount",
    "amountPaid",
    "amountDue",
    "status",
    "createdAt",
    "updatedAt",
  ]);

  const { items, total, availableClasses } = await getStudentFeeAssignments({
    filter,
    sort,
    skip,
    limit,
    transportOpted,
     search: query.search || null
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
    availableClasses,
  };
}

export async function cancelStudentFeeAssignments(
  studentId,
  academicSessionId,
) {
  const assignments = await getFeeAssignmentsByStudentAndSession(
    studentId,
    academicSessionId,
  );

  if (!assignments.length) return;

  const assignmentIds = assignments.map((a) => a._id);

  await cancelAssignmentsByIds(assignmentIds);

  console.info(
    `[assignFees] Cancelled ${assignments.length} assignment(s) for student ${studentId}`,
  );
}

export async function assignFeesToNewStudent({
  student,
  classItem,
  academicSession,
}) {
  console.log("\n==================== ASSIGN FEES FLOW START ====================");
  console.log("[START] assignFeesToNewStudent called");
  console.log("[INPUT] Student:", {
    id: student?._id,
    studentId: student?.studentId,
    name: student?.name,
    lastYearBalance: student?.lastYearBalance,
  });

  console.log("[INPUT] Class:", {
    id: classItem?._id,
    name: classItem?.name,
  });

  console.log("[INPUT] Academic Session:", {
    id: academicSession?._id,
    name: academicSession?.name,
  });

  try {
    // ────────────────────────────────────────────────────────────────
    // STEP 1: Fetch Primary Structure + Discounts
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 1] Fetching CLASS fee structure + active discounts");

    const [primaryStructure, activeDiscounts] = await Promise.all([
      FeeStructure.findOne({
        academicSessionId: academicSession._id,
        applicabilityType: "CLASS",
        classId: classItem._id,
        status: "ACTIVE",
      }).lean(),

      getActiveDiscountsForStudent(
        academicSession._id,
        classItem._id,
        student._id,
      ),
    ]);

    console.log("[STEP 1 RESULT] Primary Structure Found:", !!primaryStructure);

    if (primaryStructure) {
      console.log("[PRIMARY STRUCTURE DATA]", {
        id: primaryStructure?._id,
        name: primaryStructure?.name,
        applicabilityType: primaryStructure?.applicabilityType,
        dueDate: primaryStructure?.dueDate,
        status: primaryStructure?.status,
      });
    }

    console.log(
      `[STEP 1 RESULT] Active Discounts Count: ${activeDiscounts.length}`,
    );

    if (activeDiscounts.length > 0) {
      console.log(
        "[ACTIVE DISCOUNTS]",
        activeDiscounts.map((d) => ({
          id: d._id,
          name: d.name,
          type: d.discountType,
          value: d.value,
          maxDiscountAmount: d.maxDiscountAmount,
        })),
      );
    }

    // ────────────────────────────────────────────────────────────────
    // STEP 2: Fetch Student Specific Structures
    // ────────────────────────────────────────────────────────────────
    console.log(
      "\n[STEP 2] Fetching STUDENT specific fee structures",
    );

    const additionalStructures = await FeeStructure.find({
      academicSessionId: academicSession._id,
      applicabilityType: "STUDENT",
      studentIds: student._id,
      status: "ACTIVE",
    }).lean();

    console.log(
      `[STEP 2 RESULT] Additional Structures Count: ${additionalStructures.length}`,
    );

    if (additionalStructures.length > 0) {
      console.log(
        "[ADDITIONAL STRUCTURES]",
        additionalStructures.map((s) => ({
          id: s._id,
          name: s.name,
          applicabilityType: s.applicabilityType,
        })),
      );
    }

    // ────────────────────────────────────────────────────────────────
    // GUARD CHECK
    // ────────────────────────────────────────────────────────────────
    console.log("\n[GUARD CHECK] Validating fee structures");

    if (!primaryStructure && additionalStructures.length === 0) {
      console.warn(
        `[assignFees] ❌ No active fee structure found for class "${classItem.name}" and session "${academicSession.name}". Student "${student.studentId}" skipped.`,
      );

      console.log("==================== ASSIGN FEES FLOW END ====================\n");

      return null;
    }

    console.log("[GUARD CHECK PASSED] Fee structure exists");

    // ────────────────────────────────────────────────────────────────
    // STEP 3: Fetch Components
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 3] Fetching fee structure components");

    const [primaryComponents, additionalComponents] = await Promise.all([
      primaryStructure
        ? FeeStructureComponent.find({
            feeStructureId: primaryStructure?._id,
          })
            .sort({ displayOrder: 1 })
            .lean()
        : Promise.resolve([]),

      additionalStructures.length > 0
        ? FeeStructureComponent.find({
            feeStructureId: { $in: additionalStructures.map((s) => s._id) },
          })
            .sort({ displayOrder: 1 })
            .lean()
        : Promise.resolve([]),
    ]);

    console.log(
      `[STEP 3 RESULT] Primary Components Count: ${primaryComponents.length}`,
    );

    console.log(
      `[STEP 3 RESULT] Additional Components Count: ${additionalComponents.length}`,
    );

    if (primaryComponents.length > 0) {
      console.log(
        "[PRIMARY COMPONENTS]",
        primaryComponents.map((c) => ({
          id: c._id,
          componentName: c.componentName,
          amount: c.amount,
          displayOrder: c.displayOrder,
        })),
      );
    }

    if (additionalComponents.length > 0) {
      console.log(
        "[ADDITIONAL COMPONENTS]",
        additionalComponents.map((c) => ({
          id: c._id,
          componentName: c.componentName,
          amount: c.amount,
          displayOrder: c.displayOrder,
        })),
      );
    }

    // ────────────────────────────────────────────────────────────────
    // STEP 4: Merge Components
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 4] Merging fee components");

    const seen = new Set();

    const mergedComponents = [
      ...primaryComponents,
      ...additionalComponents,
    ].filter((comp) => {
      const key = String(comp.feeComponentId);

      if (seen.has(key)) {
        console.log(
          `[DUPLICATE COMPONENT REMOVED] feeComponentId: ${key}`,
        );
        return false;
      }

      seen.add(key);
      return true;
    });

    console.log(
      `[STEP 4 RESULT] Final Merged Components Count: ${mergedComponents.length}`,
    );

    console.log(
      "[MERGED COMPONENTS]",
      mergedComponents.map((c) => ({
        feeComponentId: c.feeComponentId,
        componentName: c.componentName,
        amount: c.amount,
      })),
    );

    if (mergedComponents.length === 0) {
      console.warn(
        `[assignFees] ❌ No fee components found. Student ${student.studentId} skipped.`,
      );

      console.log("==================== ASSIGN FEES FLOW END ====================\n");

      return null;
    }

    // ────────────────────────────────────────────────────────────────
    // STEP 5-6: Calculate Amounts
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 5-6] Calculating fee amounts");

    const lastYearBalance = Number(student.lastYearBalance || 0);

    const baseAmount = mergedComponents.reduce(
      (sum, c) => sum + Number(c.amount || 0),
      0,
    );

    const grossAmount = baseAmount + lastYearBalance;

    console.log("[AMOUNT BREAKDOWN]", {
      baseAmount,
      lastYearBalance,
      grossAmount,
    });

    let discountAmount = 0;

    for (const discount of activeDiscounts) {
      console.log(
        `\n[DISCOUNT CALCULATION] Processing discount: ${discount.name}`,
      );

      let computed =
        discount.discountType === "PERCENTAGE"
          ? Math.round((discount.value / 100) * grossAmount)
          : discount.value;

      console.log("[DISCOUNT RAW VALUE]", computed);

      if (
        discount.maxDiscountAmount &&
        computed > discount.maxDiscountAmount
      ) {
        console.log(
          `[DISCOUNT CAPPED] ${computed} -> ${discount.maxDiscountAmount}`,
        );

        computed = discount.maxDiscountAmount;
      }

      discountAmount += computed;

      console.log("[DISCOUNT APPLIED]", {
        currentDiscount: computed,
        totalDiscountAmount: discountAmount,
      });
    }

    discountAmount = Math.min(discountAmount, grossAmount);

    const netAmount = grossAmount - discountAmount;
    const amountDue = netAmount;

    console.log("\n[FINAL AMOUNT SUMMARY]", {
      grossAmount,
      discountAmount,
      netAmount,
      amountDue,
    });

    // ────────────────────────────────────────────────────────────────
    // STEP 7: Assignment Upsert
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 7] Creating/Updating Student Fee Assignment");

    const primaryStr = primaryStructure;

    console.log("[SELECTED PRIMARY STRUCTURE]", {
      id: primaryStr?._id,
      name: primaryStr?.name,
      source: primaryStructure
        ? "CLASS_STRUCTURE"
        : "STUDENT_STRUCTURE",
    });

    const assignment = await StudentFeeAssignment.findOneAndUpdate(
      {
        studentId: student._id,
        academicSessionId: academicSession._id,
      },
      {
        $set: {
          academicSessionId: academicSession._id,
          studentId: student._id,
          classId: classItem._id,
          feeStructureId: primaryStr?._id,

          additionalFeeStructureIds: primaryStructure
            ? additionalStructures.map((s) => s._id)
            : additionalStructures.slice(1).map((s) => s._id),

          assignmentSource: primaryStructure
            ? "CLASS_STRUCTURE"
            : "STUDENT_STRUCTURE",

          assignedOn: new Date(),

          dueDate: primaryStr?.dueDate ?? daysFromNow(15),

          lastYearBalance,
          grossAmount,
          discountAmount,
          fineAmount: 0,
          netAmount,
          amountPaid: 0,
          amountDue,
          paymentProgressPercent: 0,
          status: assignmentStatuses.PENDING,
          lastPaymentDate: null,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      },
    );

    console.log("[STEP 7 RESULT] Assignment Saved", {
      assignmentId: assignment._id,
      status: assignment.status,
      amountDue: assignment.amountDue,
    });

    // ────────────────────────────────────────────────────────────────
    // STEP 8: Recreate Components
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 8] Recreating assignment components");

    const deletedComponents =
      await StudentFeeAssignmentComponent.deleteMany({
        assignmentId: assignment._id,
      });

    console.log(
      `[STEP 8] Old Components Deleted: ${deletedComponents.deletedCount}`,
    );

    const componentDocs = mergedComponents.map((comp, idx) => {
      const compBase = Number(comp.amount || 0);

      const compDiscount =
        grossAmount > 0
          ? Math.round((compBase / grossAmount) * discountAmount)
          : 0;

      const compNet = compBase - compDiscount;

      console.log("[COMPONENT CALCULATION]", {
        componentName: comp.componentName,
        baseAmount: compBase,
        discountAmount: compDiscount,
        netAmount: compNet,
      });

      return {
        assignmentId: assignment._id,
        feeComponentId: comp.feeComponentId,
        componentName: comp.componentName,
        baseAmount: compBase,
        discountAmount: compDiscount,
        fineAmount: 0,
        netAmount: compNet,
        amountPaid: 0,
        amountDue: compNet,
        status: assignmentStatuses.PENDING,
        displayOrder: comp.displayOrder ?? idx + 1,
      };
    });

    console.log(
      `[STEP 8] Inserting ${componentDocs.length} assignment components`,
    );

    const components =
      await StudentFeeAssignmentComponent.insertMany(componentDocs);

    console.log(
      `[STEP 8 RESULT] Components Inserted Successfully: ${components.length}`,
    );

    // ────────────────────────────────────────────────────────────────
    // STEP 9: Discount Audit Trail
    // ────────────────────────────────────────────────────────────────
    console.log("\n[STEP 9] Creating discount audit trail");

    if (activeDiscounts.length > 0) {
      const discountApplications = [];

      for (const discount of activeDiscounts) {
        console.log(
          `[AUDIT CHECK] Checking existing application for discount: ${discount.name}`,
        );

        const alreadyApplied =
          await StudentDiscountApplication.findOne({
            assignmentId: assignment._id,
            discountId: discount._id,
            feeComponentId: null,
          });

        if (alreadyApplied) {
          console.log(
            `[AUDIT SKIPPED] Discount already applied: ${discount.name}`,
          );
          continue;
        }

        let applied =
          discount.discountType === "PERCENTAGE"
            ? Math.round((discount.value / 100) * grossAmount)
            : discount.value;

        if (
          discount.maxDiscountAmount &&
          applied > discount.maxDiscountAmount
        ) {
          applied = discount.maxDiscountAmount;
        }

        console.log("[AUDIT ENTRY CREATED]", {
          discountName: discount.name,
          appliedAmount: applied,
        });

        discountApplications.push({
          academicSessionId: academicSession._id,
          studentId: student._id,
          assignmentId: assignment._id,
          discountId: discount._id,
          feeComponentId: null,
          appliedScope: "ASSIGNMENT",
          discountAmount: applied,
          appliedOn: new Date(),
          remarks: "Auto-applied on student creation",
          createdBy: discount.createdBy,
        });
      }

      if (discountApplications.length > 0) {
        console.log(
          `[STEP 9] Inserting ${discountApplications.length} discount audit records`,
        );

        await StudentDiscountApplication.insertMany(
          discountApplications,
        );

        console.log(
          "[STEP 9 RESULT] Discount audit trail inserted successfully",
        );
      } else {
        console.log(
          "[STEP 9 RESULT] No new discount audit records needed",
        );
      }
    } else {
      console.log("[STEP 9] No active discounts found");
    }

    // ────────────────────────────────────────────────────────────────
    // FINAL SUCCESS LOG
    // ────────────────────────────────────────────────────────────────
    console.info(
      `\n[assignFees] ✅ SUCCESS | Student: ${student.studentId} | Components: ${components.length} | Gross: ₹${grossAmount} | Net: ₹${netAmount}`,
    );

    console.log("==================== ASSIGN FEES FLOW END ====================\n");

    return { assignment, components };
  } catch (error) {
    console.error(
      "\n[assignFees] ❌ ERROR OCCURRED IN assignFeesToNewStudent",
    );

    console.error("[ERROR MESSAGE]", error.message);

    console.error("[ERROR STACK]", error.stack);

    console.log("==================== ASSIGN FEES FLOW FAILED ====================\n");

    throw error;
  }
}


export async function handleFeeReassignmentOnStudentUpdate(
  oldStudent,
  updatedStudent,
  payload,
) {
  const classChanged =
    payload.classId &&
    String(oldStudent.classId?._id ?? oldStudent.classId) !==
      String(updatedStudent.classId?._id ?? updatedStudent.classId);

  const sessionChanged =
    payload.academicSessionId &&
    String(
      oldStudent.academicSessionId?._id ?? oldStudent.academicSessionId,
    ) !==
      String(
        updatedStudent.academicSessionId?._id ??
          updatedStudent.academicSessionId,
      );

  const balanceChanged =
    payload.lastYearBalance !== undefined &&
    Number(payload.lastYearBalance) !== Number(oldStudent.lastYearBalance);

  // Kuch relevant change nahi hua toh return
  if (!classChanged && !sessionChanged && !balanceChanged) return;

  const academicSessionId =
    updatedStudent.academicSessionId?._id?.toString() ??
    String(updatedStudent.academicSessionId);

  const academicSession = await getAcademicSessionById(academicSessionId);
  if (!academicSession) {
    throw new AppError("Academic session not found", StatusCodes.BAD_REQUEST);
  }

  // ── Balance change — sirf recalculate karo, cancel mat karo ──
  if (balanceChanged && !classChanged && !sessionChanged) {
    const activeAssignments = await StudentFeeAssignment.find({
      studentId: new mongoose.Types.ObjectId(String(updatedStudent._id)),
      academicSessionId: new mongoose.Types.ObjectId(
        String(academicSession._id),
      ),
      status: { $nin: ["PAID", "CANCELLED"] },
    }).lean();

    if (activeAssignments.length === 0) {
      console.info(
        "[feeReassign] No active assignments to recalculate for balance change",
      );
      return;
    }

    for (const assignment of activeAssignments) {
      const structureComponents = await getFeeStructureComponentsByStructureId(
        assignment.feeStructureId,
      );

      if (!structureComponents?.length) continue;

      // lastYearBalance updated student se lo
      const lastYearBalance = Number(updatedStudent.lastYearBalance || 0);
      const baseAmount = structureComponents.reduce(
        (sum, c) => sum + Number(c.amount ?? c.baseAmount ?? 0),
        0,
      );
      const grossAmount = baseAmount + lastYearBalance;

      const existingApplications = await StudentDiscountApplication.find({
        assignmentId: assignment._id,
      }).lean();

      const discountAmount = Math.min(
        existingApplications.reduce(
          (sum, a) => sum + Number(a.discountAmount || 0),
          0,
        ),
        grossAmount,
      );

      const netAmount = grossAmount - discountAmount;
      const amountDue = Math.max(
        0,
        netAmount - Number(assignment.amountPaid || 0),
      );

      // Components recreate
      await StudentFeeAssignmentComponent.deleteMany({
        assignmentId: assignment._id,
      });

      const componentDocs = structureComponents.map((comp, idx) => {
        const compBase = Number(comp.amount ?? comp.baseAmount ?? 0);
        const compDiscount =
          grossAmount > 0
            ? Math.round((compBase / grossAmount) * discountAmount)
            : 0;
        const compNet = compBase - compDiscount;
        const compDue = Math.max(
          0,
          compNet - Number(assignment.amountPaid || 0),
        );

        return {
          assignmentId: assignment._id,
          feeComponentId: comp.feeComponentId?._id ?? comp.feeComponentId,
          componentName: comp.componentName,
          baseAmount: compBase,
          discountAmount: compDiscount,
          fineAmount: 0,
          netAmount: compNet,
          amountPaid: 0,
          amountDue: compDue,
          status: assignmentStatuses.PENDING,
          displayOrder: comp.displayOrder ?? idx + 1,
        };
      });

      await StudentFeeAssignmentComponent.insertMany(componentDocs);

      await StudentFeeAssignment.findByIdAndUpdate(assignment._id, {
        $set: {
          grossAmount,
          discountAmount,
          netAmount,
          amountDue,
          lastYearBalance,
          paymentProgressPercent:
            netAmount > 0
              ? Number(
                  Math.min(
                    100,
                    (Number(assignment.amountPaid || 0) / netAmount) * 100,
                  ).toFixed(2),
                )
              : 100,
          status: calculateHeaderStatus(
            amountDue,
            assignment.amountPaid,
            assignment.dueDate,
          ),
        },
      });

      console.info(
        `[feeReassign] ✅ Balance recalculated for assignment ${assignment._id} — gross: ${grossAmount}`,
      );
    }

    return; // balance change handle ho gaya
  }

  // ── Class/Session change — full cancel + reassign ─────────────
  const allOldAssignments = await StudentFeeAssignment.find({
    studentId: new mongoose.Types.ObjectId(String(oldStudent._id)),
    academicSessionId: new mongoose.Types.ObjectId(
      String(oldStudent.academicSessionId?._id ?? oldStudent.academicSessionId),
    ),
  }).lean();

  if (allOldAssignments.length > 0) {
    const nonPaidIds = allOldAssignments
      .filter((a) => a.status !== "PAID")
      .map((a) => a._id);

    if (nonPaidIds.length > 0) {
      await StudentFeeAssignment.updateMany(
        { _id: { $in: nonPaidIds } },
        { $set: { status: assignmentStatuses.CANCELLED } },
      );
      await StudentFeeAssignmentComponent.deleteMany({
        assignmentId: { $in: nonPaidIds },
      });
      await StudentDiscountApplication.deleteMany({
        assignmentId: { $in: nonPaidIds },
      });

      console.info(
        `[feeReassign] Cleaned ${nonPaidIds.length} old assignments`,
      );
    }
  }

  const newClassId =
    updatedStudent.classId?._id?.toString() ?? String(updatedStudent.classId);
  const classItem = await getClassById(newClassId);

  if (!classItem) {
    console.warn(
      `[feeReassign] Class not found for student ${updatedStudent.studentId}`,
    );
    return;
  }

  await assignFeesToNewStudent({
    student: updatedStudent,
    classItem,
    academicSession,
  });

  console.info(
    `[feeReassign] ✅ Reassigned fees for student ${updatedStudent.studentId} → ${classItem.name}`,
  );
}

/**
 * Called by deleteStudent cascade — cleans all assignments + their components.
 * Returns the list of deleted assignment IDs (for downstream use if needed).
 */
export async function deleteAssignmentsByStudentId(studentId, session) {
  const assignments = await StudentFeeAssignment.find({ studentId }, { _id: 1 })
    .lean()
    .session(session);

  const assignmentIds = assignments.map((a) => a._id);

  if (assignmentIds.length > 0) {
    await StudentFeeAssignmentComponent.deleteMany(
      { assignmentId: { $in: assignmentIds } },
      { session },
    );

    await StudentFeeAssignment.deleteMany(
      { _id: { $in: assignmentIds } },
      { session },
    );
  }

  return assignmentIds;
}
