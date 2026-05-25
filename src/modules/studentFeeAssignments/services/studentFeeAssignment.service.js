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
import PaymentAllocation from "../../payments/models/paymentAllocation.model.js";

function normalizeMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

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

export async function syncAssignmentComponentsWithStructure({
  assignment,
  structureComponents,
  discountAmount = null,
  dueDate = undefined,
  session = null,
  preservePaidRemovedComponents = false,
}) {
  const existingComponents = await StudentFeeAssignmentComponent.find({
    assignmentId: assignment._id,
  }).session(session);

  const existingByFeeComponentId = new Map(
    existingComponents.map((component) => [
      String(component.feeComponentId?._id ?? component.feeComponentId),
      component,
    ]),
  );

  const targetByFeeComponentId = new Map();
  for (const component of structureComponents) {
    const feeComponentId = String(
      component.feeComponentId?._id ?? component.feeComponentId,
    );
    if (!targetByFeeComponentId.has(feeComponentId)) {
      targetByFeeComponentId.set(feeComponentId, component);
    }
  }

  const lastYearBalance = normalizeMoney(assignment.lastYearBalance || 0);
  const baseAmount = normalizeMoney(
    [...targetByFeeComponentId.values()].reduce(
      (sum, component) => sum + Number(component.amount ?? component.baseAmount ?? 0),
      0,
    ),
  );
  const grossAmount = normalizeMoney(baseAmount + lastYearBalance);

  const resolvedDiscountAmount =
    discountAmount === null
      ? normalizeMoney(assignment.discountAmount || 0)
      : normalizeMoney(discountAmount);
  const safeDiscountAmount = normalizeMoney(
    Math.min(resolvedDiscountAmount, grossAmount),
  );

  let distributedDiscount = 0;
  const targetComponents = [...targetByFeeComponentId.values()];

  for (let index = 0; index < targetComponents.length; index += 1) {
    const component = targetComponents[index];
    const feeComponentId = String(
      component.feeComponentId?._id ?? component.feeComponentId,
    );
    const existing = existingByFeeComponentId.get(feeComponentId);
    const componentBase = normalizeMoney(component.amount ?? component.baseAmount ?? 0);
    const isLast = index === targetComponents.length - 1;
    const componentDiscount = isLast
      ? normalizeMoney(safeDiscountAmount - distributedDiscount)
      : normalizeMoney(
          grossAmount > 0 ? (componentBase / grossAmount) * safeDiscountAmount : 0,
        );

    distributedDiscount = normalizeMoney(distributedDiscount + componentDiscount);

    const componentNet = normalizeMoney(
      Math.max(0, componentBase - componentDiscount + Number(component.fineAmount || 0)),
    );
    const amountPaid = normalizeMoney(existing?.amountPaid || 0);

    if (amountPaid > componentNet) {
      throw new AppError(
        `Cannot reduce ${component.componentName || "fee component"} below already paid amount`,
        StatusCodes.CONFLICT,
      );
    }

    const amountDue = normalizeMoney(Math.max(0, componentNet - amountPaid));
    const payload = {
      assignmentId: assignment._id,
      feeComponentId: component.feeComponentId?._id ?? component.feeComponentId,
      componentName: component.componentName,
      baseAmount: componentBase,
      discountAmount: componentDiscount,
      fineAmount: normalizeMoney(component.fineAmount || 0),
      netAmount: componentNet,
      amountPaid,
      amountDue,
      status: calculateComponentStatus({ amountDue, amountPaid }),
    };

    if (existing) {
      await StudentFeeAssignmentComponent.findByIdAndUpdate(existing._id, payload, {
        new: true,
        runValidators: true,
        session,
      });
    } else {
      await StudentFeeAssignmentComponent.create([payload], { session });
    }
  }

  const removedComponents = existingComponents.filter(
    (component) =>
      !targetByFeeComponentId.has(
        String(component.feeComponentId?._id ?? component.feeComponentId),
      ),
  );

  for (const component of removedComponents) {
    const hasPayment =
      normalizeMoney(component.amountPaid || 0) > 0 ||
      (await PaymentAllocation.exists({
        assignmentComponentId: component._id,
      }).session(session));

    if (hasPayment) {
      if (preservePaidRemovedComponents) {
        const allocations = await PaymentAllocation.find({
          assignmentComponentId: component._id,
        })
          .lean()
          .session(session);
        const allocatedAmount = normalizeMoney(
          allocations.reduce(
            (sum, allocation) => sum + Number(allocation.allocatedAmount || 0),
            0,
          ),
        );
        const paidAmount = normalizeMoney(
          Math.max(Number(component.amountPaid || 0), allocatedAmount),
        );
        await StudentFeeAssignmentComponent.findByIdAndUpdate(
          component._id,
          {
            $set: {
              baseAmount: paidAmount,
              discountAmount: 0,
              fineAmount: 0,
              netAmount: paidAmount,
              amountDue: 0,
              status: assignmentComponentStatuses.PAID,
            },
          },
          { new: true, runValidators: true, session },
        );
        continue;
      }

      throw new AppError(
        `Cannot remove paid fee component "${component.componentName}". Reverse the payment or create an adjustment first.`,
        StatusCodes.CONFLICT,
      );
    }

    await StudentFeeAssignmentComponent.deleteOne(
      { _id: component._id },
      { session },
    );
  }

  const syncedComponents = await StudentFeeAssignmentComponent.find({
    assignmentId: assignment._id,
  }).session(session);

  const componentNetTotal = normalizeMoney(
    syncedComponents.reduce((sum, item) => sum + Number(item.netAmount || 0), 0),
  );
  const componentPaidTotal = normalizeMoney(
    syncedComponents.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0),
  );
  const componentDueTotal = normalizeMoney(
    syncedComponents.reduce((sum, item) => sum + Number(item.amountDue || 0), 0),
  );
  const fineAmount = normalizeMoney(
    syncedComponents.reduce((sum, item) => sum + Number(item.fineAmount || 0), 0),
  );
  const netAmount = normalizeMoney(componentNetTotal + lastYearBalance);
  const amountDue = normalizeMoney(Math.max(0, netAmount - componentPaidTotal));
  const paymentProgressPercent =
    netAmount > 0
      ? normalizeMoney(Math.min(100, (componentPaidTotal / netAmount) * 100))
      : 100;

  return StudentFeeAssignment.findByIdAndUpdate(
    assignment._id,
    {
      $set: {
        grossAmount,
        discountAmount: safeDiscountAmount,
        fineAmount,
        netAmount,
        amountPaid: componentPaidTotal,
        amountDue: Math.max(amountDue, componentDueTotal),
        paymentProgressPercent,
        ...(dueDate !== undefined && { dueDate }),
        status: calculateHeaderStatus(
          Math.max(amountDue, componentDueTotal),
          componentPaidTotal,
          dueDate !== undefined ? dueDate : assignment.dueDate,
        ),
        lastPaymentDate:
          componentPaidTotal > 0 ? assignment.lastPaymentDate || new Date() : null,
      },
    },
    { new: true, runValidators: true, session },
  );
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
  

  

  try {
    // ────────────────────────────────────────────────────────────────
    // STEP 1: Fetch Primary Structure + Discounts
    // ────────────────────────────────────────────────────────────────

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

    

    

    // ────────────────────────────────────────────────────────────────
    // STEP 2: Fetch Student Specific Structures
    // ────────────────────────────────────────────────────────────────
    

    const additionalStructures = await FeeStructure.find({
      academicSessionId: academicSession._id,
      applicabilityType: "STUDENT",
      studentIds: student._id,
      status: "ACTIVE",
    }).lean();

    

    

    // ────────────────────────────────────────────────────────────────
    // GUARD CHECK
    // ────────────────────────────────────────────────────────────────

    if (!primaryStructure && additionalStructures.length === 0) {
      console.warn(
        `[assignFees] ❌ No active fee structure found for class "${classItem.name}" and session "${academicSession.name}". Student "${student.studentId}" skipped.`,
      );

      return null;
    }

    // ────────────────────────────────────────────────────────────────
    // STEP 3: Fetch Components
    // ────────────────────────────────────────────────────────────────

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

    

    

    // ────────────────────────────────────────────────────────────────
    // STEP 4: Merge Components
    // ────────────────────────────────────────────────────────────────

    const seen = new Set();

    const mergedComponents = [
      ...primaryComponents,
      ...additionalComponents,
    ].filter((comp) => {
      const key = String(comp.feeComponentId);

      if (seen.has(key)) {
       
        return false;
      }

      seen.add(key);
      return true;
    });

    

    if (mergedComponents.length === 0) {
      console.warn(
        `[assignFees] ❌ No fee components found. Student ${student.studentId} skipped.`,
      );


      return null;
    }

    // ────────────────────────────────────────────────────────────────
    // STEP 5-6: Calculate Amounts
    // ────────────────────────────────────────────────────────────────

    const lastYearBalance = Number(student.lastYearBalance || 0);

    const baseAmount = mergedComponents.reduce(
      (sum, c) => sum + Number(c.amount || 0),
      0,
    );

    const grossAmount = baseAmount + lastYearBalance;

    

    let discountAmount = 0;

    for (const discount of activeDiscounts) {
     

      let computed =
        discount.discountType === "PERCENTAGE"
          ? Math.round((discount.value / 100) * grossAmount)
          : discount.value;


      if (
        discount.maxDiscountAmount &&
        computed > discount.maxDiscountAmount
      ) {
       

        computed = discount.maxDiscountAmount;
      }

      discountAmount += computed;

    
    }

    discountAmount = Math.min(discountAmount, grossAmount);

    const netAmount = grossAmount - discountAmount;
    const dueDate = primaryStructure?.dueDate ?? daysFromNow(15);

   

    // ────────────────────────────────────────────────────────────────
    // STEP 7: Assignment Upsert
    // ────────────────────────────────────────────────────────────────

    let assignment = await StudentFeeAssignment.findOne({
      studentId: student._id,
      academicSessionId: academicSession._id,
    });

    const assignmentFields = {
      classId: classItem._id,
      feeStructureId: primaryStructure?._id,
      additionalFeeStructureIds: primaryStructure
        ? additionalStructures.map((s) => s._id)
        : additionalStructures.slice(1).map((s) => s._id),
      assignmentSource: primaryStructure
        ? "CLASS_STRUCTURE"
        : "STUDENT_STRUCTURE",
      dueDate,
      lastYearBalance,
    };

    if (assignment) {
      assignment = await StudentFeeAssignment.findByIdAndUpdate(
        assignment._id,
        { $set: assignmentFields },
        { new: true, runValidators: true },
      );
    } else {
      assignment = await StudentFeeAssignment.create({
        academicSessionId: academicSession._id,
        studentId: student._id,
        ...assignmentFields,
        assignedOn: new Date(),
        grossAmount,
        discountAmount,
        fineAmount: 0,
        netAmount,
        amountPaid: 0,
        amountDue: netAmount,
        paymentProgressPercent: netAmount > 0 ? 0 : 100,
        status: calculateHeaderStatus(netAmount, 0, dueDate),
        lastPaymentDate: null,
        createdBy: primaryStructure?.createdBy ?? additionalStructures[0]?.createdBy,
      });
    }


    // ────────────────────────────────────────────────────────────────
    // STEP 8: Recreate Components
    // ────────────────────────────────────────────────────────────────
    

    await syncAssignmentComponentsWithStructure({
      assignment,
      structureComponents: mergedComponents,
      discountAmount,
      dueDate,
    });

    const components = await StudentFeeAssignmentComponent.find({
      assignmentId: assignment._id,
    });

    

    // ────────────────────────────────────────────────────────────────
    // STEP 9: Discount Audit Trail
    // ────────────────────────────────────────────────────────────────

    if (activeDiscounts.length > 0) {
      const discountApplications = [];

      for (const discount of activeDiscounts) {
        

        const alreadyApplied =
          await StudentDiscountApplication.findOne({
            assignmentId: assignment._id,
            discountId: discount._id,
            feeComponentId: null,
          });

        if (alreadyApplied) {
         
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
        

        await StudentDiscountApplication.insertMany(
          discountApplications,
        );

        
      } else {
        
      }
    } 

    // ────────────────────────────────────────────────────────────────
    // FINAL SUCCESS LOG
    // ────────────────────────────────────────────────────────────────
    console.info(
      `\n[assignFees] ✅ SUCCESS | Student: ${student.studentId} | Components: ${components.length} | Gross: ₹${grossAmount} | Net: ₹${netAmount}`,
    );


    return { assignment, components };
  } catch (error) {
    console.error(
      "\n[assignFees] ❌ ERROR OCCURRED IN assignFeesToNewStudent",
    );

    console.error("[ERROR MESSAGE]", error.message);

    console.error("[ERROR STACK]", error.stack);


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
