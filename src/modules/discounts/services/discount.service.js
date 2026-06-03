import mongoose from "mongoose";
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
import {
  discountTargetTypes,
  discountTypes,
  discountStatuses,
  discountAppliedScopes,
  assignmentStatuses,
  assignmentComponentStatuses,
  paymentAllocationHeads,
} from "../../../common/constants/enum.constants.js";

import { getAcademicSessionById } from "../../academicSessions/repositories/academicSession.repository.js";
import { getClassById } from "../../classes/repositories/class.repository.js";
import { getStudentById } from "../../students/repositories/student.repository.js";
import {
  getStudentFeeAssignmentById,
  getAssignmentComponents,
  updateStudentFeeAssignmentById,
} from "../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js";
import StudentFeeAssignmentComponent from "../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js";

import {
  createDiscount,
  getDiscountById,
  getDiscountByCode,
  getDiscounts,
  updateDiscountById,
  deleteDiscountById,
  createStudentDiscountApplication,
  getStudentDiscountApplications,
  getStudentDiscountApplicationByUniqueKey,
} from "../repositories/discount.repository.js";
import StudentDiscountApplication from "../models/studentDiscountApplication.model.js";
import Discount from "../models/discount.model.js";
import StudentFeeAssignment from "../../studentFeeAssignments/models/studentFeeAssignment.model.js";
import { archiveTrashRecord } from "../../trash/services/trash.service.js";
import PaymentAllocation from "../../payments/models/paymentAllocation.model.js";

async function getLastYearBalancePaid(assignmentId, session = null) {
  const rows = await PaymentAllocation.find({
    assignmentId,
    allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
  }).session(session);

  return Number(
    rows
      .reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0)
      .toFixed(2),
  );
}

// ─── Auto-generate unique code from name ───────────────────────────────────────
async function generateUniqueCode(name) {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  let code = base;
  let suffix = 1;

  while (await getDiscountByCode(code)) {
    code = `${base}-${suffix}`;
    suffix++;
  }

  return code;
}

// ─── Validate relations (no scopeType/feeComponentId/dates needed) ────────────
async function validateDiscountRelations(payload) {
  const academicSession = await getAcademicSessionById(
    payload.academicSessionId,
  );

  if (!academicSession) {
    throw new AppError("Academic session not found", StatusCodes.BAD_REQUEST);
  }

  if (payload.targetType === discountTargetTypes.CLASS) {
    if (!payload.classId) {
      throw new AppError(
        "classId is required for CLASS targetType",
        StatusCodes.BAD_REQUEST,
      );
    }

    if (payload.studentId) {
      throw new AppError(
        "studentId must be empty for CLASS targetType",
        StatusCodes.BAD_REQUEST,
      );
    }

    const classItem = await getClassById(payload.classId);

    if (!classItem) {
      throw new AppError("Class not found", StatusCodes.BAD_REQUEST);
    }

    const classSessionId =
      classItem.academicSessionId?._id?.toString?.() ||
      classItem.academicSessionId?.toString?.();

    if (classSessionId !== payload.academicSessionId.toString()) {
      throw new AppError(
        "Class does not belong to selected academic session",
        StatusCodes.BAD_REQUEST,
      );
    }
  }

  if (payload.targetType === discountTargetTypes.STUDENT) {
    if (!payload.studentId) {
      throw new AppError(
        "studentId is required for STUDENT targetType",
        StatusCodes.BAD_REQUEST,
      );
    }

    const student = await getStudentById(payload.studentId);

    if (!student) {
      throw new AppError("Student not found", StatusCodes.BAD_REQUEST);
    }

    const studentSessionId =
      student.academicSessionId?._id?.toString?.() ||
      student.academicSessionId?.toString?.();

    if (studentSessionId !== payload.academicSessionId.toString()) {
      throw new AppError(
        "Student does not belong to selected academic session",
        StatusCodes.BAD_REQUEST,
      );
    }
  }

  if (
    payload.discountType === discountTypes.PERCENTAGE &&
    Number(payload.value) > 100
  ) {
    throw new AppError(
      "Percentage discount cannot exceed 100",
      StatusCodes.BAD_REQUEST,
    );
  }

  return academicSession; // return so we can use startDate/endDate
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function calculateDiscountAmount({ discountType, value, baseAmount }) {
  let amount = 0;

  if (discountType === discountTypes.PERCENTAGE) {
    amount = Number(((Number(baseAmount) * Number(value)) / 100).toFixed(2));
  }

  if (discountType === discountTypes.FLAT) {
    amount = Number(Number(value).toFixed(2));
  }

  amount = Math.min(amount, Number(baseAmount));
  amount = Math.max(0, Number(amount.toFixed(2)));

  return amount;
}

export function calculateHeaderStatus({ amountDue, amountPaid, dueDate }) {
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
  if (Number(amountDue) <= 0) return assignmentComponentStatuses.PAID;
  if (Number(amountPaid) > 0 && Number(amountDue) > 0)
    return assignmentComponentStatuses.PARTIAL;
  return assignmentComponentStatuses.PENDING;
}

async function autoApplyDiscountToExistingAssignments(discount, authUser) {
  // Sirf ACTIVE discount pe apply karo
  if (!discount.isActive || discount.status !== discountStatuses.ACTIVE) return;

  let assignments = [];

  // CLASS discount — us class ke saare assignments
  if (discount.targetType === discountTargetTypes.CLASS) {
    assignments = await StudentFeeAssignment.find({
      academicSessionId: discount.academicSessionId,
      classId: discount.classId,
      status: { $nin: ["PAID", "CANCELLED"] },
    }).lean();
  }

  

  // STUDENT discount — sirf us student ka assignment
  if (discount.targetType === discountTargetTypes.STUDENT) {
    assignments = await StudentFeeAssignment.find({
      academicSessionId: discount.academicSessionId,
      studentId: discount.studentId,
      status: { $nin: ["PAID", "CANCELLED"] },
    }).lean();
  }

  if (assignments.length === 0) {
    console.info(
      `[autoDiscount] No eligible assignments found for discount ${discount.code}`,
    );
    return;
  }

  let applied = 0;
  let skipped = 0;

  for (const assignment of assignments) {
    try {
      // Duplicate check — pehle se apply hai toh skip karo
      const alreadyApplied = await getStudentDiscountApplicationByUniqueKey(
        assignment._id,
        discount._id,
        null,
      );

      if (alreadyApplied) {
        skipped++;
        continue;
      }

      // applyDiscountToAssignment already exist karta hai — reuse karo
      await applyDiscountToAssignment(
  {
    assignmentId: assignment._id,
    discountId: discount._id,
    remarks: "Auto-applied on discount creation",
  },
  authUser,
);

      applied++;
    } catch (err) {
      console.error(
        `[autoDiscount] Failed for assignment ${assignment._id}:`,
        err.message,
      );
    }
  }

  console.info(
    `[autoDiscount] ✅ Discount "${discount.code}" — applied: ${applied}, skipped (already applied): ${skipped}`,
  );
}

// ─── CREATE ───────────────────────────────────────────────────────────────────
export async function createDiscountRule(payload, authUser) {
  const code = await generateUniqueCode(payload.name);

  // Validate and get academic session (for startDate/endDate)
  const academicSession = await validateDiscountRelations(payload);

  // Use academic session's dates as discount window
  const startDate = academicSession.startDate ?? new Date();
  const endDate = academicSession.endDate ?? new Date("2099-12-31");

  const discount = await createDiscount({
    name: payload.name.trim(),
    code,
    academicSessionId: payload.academicSessionId,
    targetType: payload.targetType,
    classId: payload.classId ?? null,
    studentId: payload.studentId ?? null,
    scopeType: "FULL_ASSIGNMENT", // always FULL_ASSIGNMENT
    feeComponentId: null, // not needed
    discountType: payload.discountType,
    value: Number(payload.value),
    maxDiscountAmount: null, // not needed
    priority: 1,
    startDate,
    endDate,
    isActive: payload.isActive ?? true,
    status: payload.status ?? discountStatuses.ACTIVE,
    remark: payload.remark?.trim() ?? "",
    createdBy: authUser.userId,
  });

  await autoApplyDiscountToExistingAssignments(discount, authUser);

  return discount;
}

// ─── LIST ─────────────────────────────────────────────────────────────────────
export async function getDiscountRuleList(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ code: searchRegex }, { name: searchRegex }];
  }

 
  if (query.classId) filter.classId = new mongoose.Types.ObjectId(query.classId);
  if (query.studentId) filter.studentId = query.studentId;
  if (query.targetType) filter.targetType = query.targetType;
  if (query.discountType) filter.discountType = query.discountType;
  if (query.status) filter.status = query.status;

  const isActive = parseBoolean(query.isActive);
  if (typeof isActive === "boolean") filter.isActive = isActive;

  const sort = buildSort(query.sortBy, query.sortOrder, [
    "name",
    "code",
    "value",
    "createdAt",
    "updatedAt",
  ]);

  const { items, total } = await getDiscounts({ filter, sort, skip, limit });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

// ─── GET BY ID ────────────────────────────────────────────────────────────────
export async function getDiscountRuleById(discountId) {
  const discount = await getDiscountById(discountId);

  if (!discount) {
    throw new AppError("Discount not found", StatusCodes.NOT_FOUND);
  }

  return discount;
}

// ─── UPDATE ───────────────────────────────────────────────────────────────────
export async function updateDiscountRule(discountId, payload) {
  const existingDiscount = await getDiscountById(discountId);

  if (!existingDiscount) {
    throw new AppError("Discount not found", StatusCodes.NOT_FOUND);
  }

  const updateData = {};

  if (payload.name !== undefined) {
    updateData.name = payload.name.trim();
  }

  if (payload.discountType !== undefined) {
    updateData.discountType = payload.discountType;
  }

  if (payload.value !== undefined) {
    if (
      payload.discountType === discountTypes.PERCENTAGE ||
      existingDiscount.discountType === discountTypes.PERCENTAGE
    ) {
      if (Number(payload.value) > 100) {
        throw new AppError(
          "Percentage discount cannot exceed 100",
          StatusCodes.BAD_REQUEST,
        );
      }
    }
    updateData.value = Number(payload.value);
  }

  if (payload.isActive !== undefined) updateData.isActive = payload.isActive;
  if (payload.status !== undefined) updateData.status = payload.status;
  if (payload.remark !== undefined) updateData.remark = payload.remark.trim();

  return updateDiscountById(discountId, updateData);
}

// ─── DELETE ───────────────────────────────────────────────────────────────────
export async function deleteDiscountRule(discountId, authUser, deletionRemark) {
  const existingDiscount = await getDiscountById(discountId);

  if (!existingDiscount) {
    throw new AppError("Discount not found", StatusCodes.NOT_FOUND);
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const applications = await StudentDiscountApplication.find({ discountId }).lean().session(session);

      await archiveTrashRecord(
        {
          entityType: "DISCOUNT",
          entity: existingDiscount,
          displayName: existingDiscount.name,
          academicSessionId: existingDiscount.academicSessionId?._id ?? existingDiscount.academicSessionId,
          classId: existingDiscount.classId?._id ?? existingDiscount.classId ?? null,
          deletedBy: authUser?.userId ?? null,
          deletionRemark,
          relatedSnapshots: {
            applications,
          },
        },
        { session },
      );

      await StudentDiscountApplication.deleteMany({ discountId }, { session });
      await Discount.findByIdAndDelete(discountId, { session });
    });
  } finally {
    await session.endSession();
  }

  return existingDiscount;
}

// ─── APPLY DISCOUNT ───────────────────────────────────────────────────────────
async function recalculateAssignmentHeader(assignmentId, session) {
  const components = await StudentFeeAssignmentComponent.find({
    assignmentId,
  }).session(session);
  const assignment = await getStudentFeeAssignmentById(assignmentId);

  if (!assignment) {
    throw new AppError(
      "Assignment not found while recalculating",
      StatusCodes.NOT_FOUND,
    );
  }

  const grossAmount = Number(
    components
      .reduce((sum, item) => sum + Number(item.baseAmount || 0), 0)
      .toFixed(2),
  );
  const discountAmount = Number(
    components
      .reduce((sum, item) => sum + Number(item.discountAmount || 0), 0)
      .toFixed(2),
  );
  const fineAmount = Number(
    components
      .reduce((sum, item) => sum + Number(item.fineAmount || 0), 0)
      .toFixed(2),
  );
  const componentNetTotal = Number(
    components
      .reduce((sum, item) => sum + Number(item.netAmount || 0), 0)
      .toFixed(2),
  );
  const componentPaidTotal = Number(
    components
      .reduce((sum, item) => sum + Number(item.amountPaid || 0), 0)
      .toFixed(2),
  );

  const lastYearBalance = Number(assignment.lastYearBalance || 0);
  const lastYearBalancePaid = await getLastYearBalancePaid(assignmentId, session);
  const netAmount = Number((componentNetTotal + lastYearBalance).toFixed(2));
  const amountPaid = Number((componentPaidTotal + lastYearBalancePaid).toFixed(2));
  const amountDue = Number(Math.max(0, netAmount - amountPaid).toFixed(2));
  const paymentProgressPercent =
    netAmount > 0
      ? Number(Math.min(100, ((amountPaid / netAmount) * 100).toFixed(2)))
      : 100;

  const status = calculateHeaderStatus({
    amountDue,
    amountPaid,
    dueDate: assignment.dueDate,
  });

  return updateStudentFeeAssignmentById(
    assignmentId,
    {
      grossAmount,
      discountAmount,
      fineAmount,
      netAmount,
      amountPaid,
      amountDue,
      paymentProgressPercent,
      status,
    },
    { session },
  );
}

export async function applyDiscountToAssignment(
  { assignmentId, discountId, remarks = "" },
  authUser,
) {
  const [assignment, discount, assignmentComponents] = await Promise.all([
    getStudentFeeAssignmentById(assignmentId),
    getDiscountById(discountId),
    getAssignmentComponents(assignmentId),
  ]);

  if (!assignment)
    throw new AppError("Assignment not found", StatusCodes.BAD_REQUEST);
  if (!discount)
    throw new AppError("Discount not found", StatusCodes.BAD_REQUEST);

  if (!discount.isActive || discount.status !== discountStatuses.ACTIVE) {
    throw new AppError("Discount is not active", StatusCodes.BAD_REQUEST);
  }

  // Session mismatch check
  const assignmentSessionId =
    assignment.academicSessionId?._id?.toString?.() ||
    assignment.academicSessionId?.toString?.();
  const discountSessionId =
    discount.academicSessionId?._id?.toString?.() ||
    discount.academicSessionId?.toString?.();

  if (assignmentSessionId !== discountSessionId) {
    throw new AppError(
      "Assignment and discount academic session mismatch",
      StatusCodes.BAD_REQUEST,
    );
  }

  // Target match check
  if (discount.targetType === discountTargetTypes.CLASS) {
    const assignmentClassId =
      assignment.classId?._id?.toString?.() || assignment.classId?.toString?.();
    const discountClassId =
      discount.classId?._id?.toString?.() || discount.classId?.toString?.();

    if (!discountClassId || assignmentClassId !== discountClassId) {
      throw new AppError(
        "Discount does not belong to assignment class",
        StatusCodes.BAD_REQUEST,
      );
    }
  }

  if (discount.targetType === discountTargetTypes.STUDENT) {
    const assignmentStudentId =
      assignment.studentId?._id?.toString?.() ||
      assignment.studentId?.toString?.();
    const discountStudentId =
      discount.studentId?._id?.toString?.() || discount.studentId?.toString?.();

    if (!discountStudentId || assignmentStudentId !== discountStudentId) {
      throw new AppError(
        "Discount does not belong to assignment student",
        StatusCodes.BAD_REQUEST,
      );
    }
  }

  // Duplicate application check
  const existingApplication = await getStudentDiscountApplicationByUniqueKey({
    assignmentId,
    discountId,
    feeComponentId: null,
  });

  if (existingApplication) {
    throw new AppError(
      "This discount is already applied to this assignment",
      StatusCodes.CONFLICT,
    );
  }

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const eligibleBaseAmount = Number(
      assignmentComponents
        .reduce((sum, item) => sum + Number(item.baseAmount || 0), 0)
        .toFixed(2),
    );

    const totalDiscountAmount = calculateDiscountAmount({
      discountType: discount.discountType,
      value: discount.value,
      baseAmount: eligibleBaseAmount,
    });

    if (totalDiscountAmount <= 0) {
      throw new AppError(
        "Calculated discount amount is zero",
        StatusCodes.BAD_REQUEST,
      );
    }

    // Distribute discount proportionally across components
    let distributedDiscount = 0;

    for (let index = 0; index < assignmentComponents.length; index += 1) {
      const component = assignmentComponents[index];
      const isLast = index === assignmentComponents.length - 1;
      const currentBaseAmount = Number(component.baseAmount || 0);
      const currentDiscountAmount = Number(component.discountAmount || 0);

      let componentDiscount = 0;

      if (isLast) {
        componentDiscount = Number(
          (totalDiscountAmount - distributedDiscount).toFixed(2),
        );
      } else {
        const proportionalShare =
          eligibleBaseAmount > 0
            ? (currentBaseAmount / eligibleBaseAmount) * totalDiscountAmount
            : 0;

        componentDiscount = Number(proportionalShare.toFixed(2));
        componentDiscount = Math.min(
          componentDiscount,
          Math.max(0, currentBaseAmount - currentDiscountAmount),
        );
      }

      distributedDiscount = Number(
        (distributedDiscount + componentDiscount).toFixed(2),
      );

      const updatedDiscountAmount = Number(
        (currentDiscountAmount + componentDiscount).toFixed(2),
      );
      const updatedNetAmount = Number(
        Math.max(
          0,
          currentBaseAmount -
            updatedDiscountAmount +
            Number(component.fineAmount || 0),
        ).toFixed(2),
      );
      const updatedAmountDue = Number(
        Math.max(
          0,
          updatedNetAmount - Number(component.amountPaid || 0),
        ).toFixed(2),
      );

      await StudentFeeAssignmentComponent.findByIdAndUpdate(
        component._id,
        {
          discountAmount: updatedDiscountAmount,
          netAmount: updatedNetAmount,
          amountDue: updatedAmountDue,
          status: calculateComponentStatus({
            amountDue: updatedAmountDue,
            amountPaid: component.amountPaid || 0,
          }),
        },
        { new: true, runValidators: true, session },
      );
    }

    await createStudentDiscountApplication(
      {
        academicSessionId:
          assignment.academicSessionId?._id || assignment.academicSessionId,
        studentId: assignment.studentId?._id || assignment.studentId,
        assignmentId: assignment._id,
        discountId: discount._id,
        feeComponentId: null,
        appliedScope: discountAppliedScopes.ASSIGNMENT,
        discountAmount: totalDiscountAmount,
        appliedOn: new Date(),
        remarks: remarks?.trim() || "",
        createdBy: authUser.userId,
      },
      { session },
    );

    const updatedAssignment = await recalculateAssignmentHeader(
      assignmentId,
      session,
    );

    await session.commitTransaction();

    const applications = await getStudentDiscountApplications({ assignmentId });

    return { assignment: updatedAssignment, applications };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function deleteDiscountDataByStudentId(studentId, session) {
  await StudentDiscountApplication.deleteMany({ studentId }, { session });

  await Discount.deleteMany(
    { targetType: 'STUDENT', studentId },
    { session }
  );
}
