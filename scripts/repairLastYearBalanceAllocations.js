/* eslint-disable no-console */
import dotenv from "dotenv";
import mongoose from "mongoose";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

dotenv.config();

import connectDb from "../src/config/db.js";
import PaymentTransaction from "../src/modules/payments/models/paymentTransaction.model.js";
import PaymentAllocation from "../src/modules/payments/models/paymentAllocation.model.js";
import StudentFeeAssignment from "../src/modules/studentFeeAssignments/models/studentFeeAssignment.model.js";
import StudentFeeAssignmentComponent from "../src/modules/studentFeeAssignments/models/studentFeeAssignmentComponent.model.js";
import {
  allocationTypes,
  assignmentStatuses,
  paymentAllocationHeads,
  paymentStatuses,
} from "../src/common/constants/enum.constants.js";

const APPLY_FLAG = "--apply";
const CONFIRM_FLAG = "--confirm-repair-last-year-balance";
const RECEIPT_PREFIX = "--receipt=";
const RECOVERY_DIR = path.resolve("scripts", "repair-backups");

const isApplyMode = process.argv.includes(APPLY_FLAG);
const isConfirmed = process.argv.includes(CONFIRM_FLAG);
const receiptFilter = process.argv
  .find((arg) => arg.startsWith(RECEIPT_PREFIX))
  ?.slice(RECEIPT_PREFIX.length)
  ?.trim();

function normalizeMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function idOf(value) {
  return value?._id?.toString?.() || value?.toString?.() || "";
}

function safeTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function getAssignmentStatus({ amountDue, amountPaid, dueDate }) {
  if (Number(amountDue) <= 0) {
    return assignmentStatuses.PAID;
  }

  if (Number(amountPaid) > 0) {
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

async function getLastYearBalancePaid(assignmentId, session = null) {
  const rows = await PaymentAllocation.find({
    assignmentId,
    allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
  })
    .lean()
    .session(session);

  return normalizeMoney(
    rows.reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0),
  );
}

async function buildReceiptSummary(payment, touchedAssignmentIds, session = null) {
  const assignments = await StudentFeeAssignment.find({
    _id: { $in: touchedAssignmentIds },
  })
    .lean()
    .session(session);

  const totalFee = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.grossAmount || 0), 0),
  );
  const lastYearBalance = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.lastYearBalance || 0), 0),
  );
  const totalDiscount = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0),
  );
  const netFee = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.netAmount || 0), 0),
  );
  const remainingAfterPayment = normalizeMoney(
    assignments.reduce((sum, item) => sum + Number(item.amountDue || 0), 0),
  );
  const amountReceived = normalizeMoney(payment.amountReceived || 0);
  const discountApplied = normalizeMoney(payment.discountAmount || 0);
  const amountSettled = normalizeMoney(amountReceived + discountApplied);

  return {
    totalFee,
    lastYearBalance,
    totalDiscount,
    netFee,
    remainingBeforePayment: normalizeMoney(remainingAfterPayment + amountSettled),
    amountReceived,
    discountApplied,
    amountSettled,
    remainingAfterPayment,
  };
}

async function recalculateAssignment(assignmentId, session = null) {
  const [assignment, components] = await Promise.all([
    StudentFeeAssignment.findById(assignmentId).session(session),
    StudentFeeAssignmentComponent.find({ assignmentId }).lean().session(session),
  ]);

  if (!assignment) {
    return null;
  }

  const grossAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.baseAmount || 0), 0),
  );
  const discountAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.discountAmount || 0), 0),
  );
  const fineAmount = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.fineAmount || 0), 0),
  );
  const componentNetTotal = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.netAmount || 0), 0),
  );
  const componentPaidTotal = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0),
  );
  const lastYearBalancePaid = await getLastYearBalancePaid(assignmentId, session);
  const netAmount = normalizeMoney(
    componentNetTotal + Number(assignment.lastYearBalance || 0),
  );
  const amountPaid = normalizeMoney(componentPaidTotal + lastYearBalancePaid);
  const amountDue = normalizeMoney(Math.max(0, netAmount - amountPaid));
  const paymentProgressPercent =
    netAmount > 0 ? normalizeMoney(Math.min(100, (amountPaid / netAmount) * 100)) : 100;
  const status = getAssignmentStatus({
    amountDue,
    amountPaid,
    dueDate: assignment.dueDate,
  });

  await StudentFeeAssignment.findByIdAndUpdate(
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
      lastPaymentDate: amountPaid > 0 ? assignment.lastPaymentDate || new Date() : null,
    },
    { session, runValidators: true },
  );

  return {
    assignmentId: idOf(assignment._id),
    amountPaid,
    amountDue,
    status,
  };
}

async function getCandidateAssignments(payment, allocations) {
  const fromAllocations = [
    ...new Map(
      allocations
        .map((item) => [idOf(item.assignmentId), item.assignmentId])
        .filter(([assignmentId]) => assignmentId),
    ).values(),
  ];

  if (fromAllocations.length > 0) {
    return StudentFeeAssignment.find({
      _id: { $in: fromAllocations },
      studentId: payment.studentId,
      status: { $ne: assignmentStatuses.CANCELLED },
    })
      .sort({ dueDate: 1, createdAt: 1 })
      .lean();
  }

  return StudentFeeAssignment.find({
    studentId: payment.studentId,
    academicSessionId: payment.academicSessionId,
    classId: payment.classId,
    lastYearBalance: { $gt: 0 },
    amountDue: { $gt: 0 },
    status: {
      $in: [
        assignmentStatuses.PENDING,
        assignmentStatuses.PARTIAL,
        assignmentStatuses.OVERDUE,
      ],
    },
  })
    .sort({ dueDate: 1, createdAt: 1 })
    .lean();
}

async function planPaymentRepair(payment) {
  const allocations = await PaymentAllocation.find({
    paymentTransactionId: payment._id,
  }).lean();

  const existingRepairForPayment = allocations.some(
    (item) => item.allocationHead === paymentAllocationHeads.LAST_YEAR_BALANCE,
  );

  if (existingRepairForPayment) {
    return {
      action: "skip",
      reason: "Payment already has LAST_YEAR_BALANCE allocation",
      payment,
      repairs: [],
    };
  }

  const candidates = await getCandidateAssignments(payment, allocations);

  if (allocations.length === 0 && candidates.length !== 1) {
    return {
      action: "skip",
      reason: `No existing allocation and ${candidates.length} possible assignments found`,
      payment,
      repairs: [],
    };
  }

  let remainingUnallocated = normalizeMoney(payment.amountUnallocated || 0);
  const repairs = [];

  for (const assignment of candidates) {
    if (remainingUnallocated <= 0) break;

    const lastYearBalance = normalizeMoney(assignment.lastYearBalance || 0);
    if (lastYearBalance <= 0) continue;

    const alreadyPaid = await getLastYearBalancePaid(assignment._id);
    const lastYearBalanceDue = normalizeMoney(Math.max(0, lastYearBalance - alreadyPaid));
    const assignmentDue = normalizeMoney(assignment.amountDue || 0);
    const repairAmount = normalizeMoney(
      Math.min(remainingUnallocated, lastYearBalanceDue, assignmentDue),
    );

    if (repairAmount <= 0) continue;

    repairs.push({
      assignmentId: assignment._id,
      assignmentIdText: idOf(assignment._id),
      lastYearBalance,
      alreadyPaid,
      lastYearBalanceDue,
      assignmentDue,
      repairAmount,
      allocationType:
        repairAmount >= lastYearBalanceDue
          ? allocationTypes.FULL
          : allocationTypes.PARTIAL,
    });

    remainingUnallocated = normalizeMoney(remainingUnallocated - repairAmount);
  }

  if (repairs.length === 0) {
    return {
      action: "skip",
      reason: "No unpaid lastYearBalance found for unallocated amount",
      payment,
      repairs: [],
    };
  }

  return {
    action: "repair",
    reason: "",
    payment,
    repairs,
    unallocatedBefore: normalizeMoney(payment.amountUnallocated || 0),
    unallocatedAfter: remainingUnallocated,
  };
}

async function applyPaymentRepair(plan) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const payment = await PaymentTransaction.findById(plan.payment._id).session(session);
      if (!payment) {
        throw new Error(`Payment not found: ${idOf(plan.payment._id)}`);
      }

      const currentUnallocated = normalizeMoney(payment.amountUnallocated || 0);
      const plannedTotal = normalizeMoney(
        plan.repairs.reduce((sum, item) => sum + item.repairAmount, 0),
      );

      if (currentUnallocated < plannedTotal) {
        throw new Error(
          `Payment ${payment.receiptNumber} changed during repair. Current unallocated ${currentUnallocated}, planned ${plannedTotal}`,
        );
      }

      const existingRepair = await PaymentAllocation.exists({
        paymentTransactionId: payment._id,
        allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
      }).session(session);

      if (existingRepair) {
        throw new Error(`Payment ${payment.receiptNumber} already repaired`);
      }

      const allocationDocs = plan.repairs.map((item) => ({
        paymentTransactionId: payment._id,
        assignmentId: item.assignmentId,
        allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
        allocatedAmount: item.repairAmount,
        discountAmount: 0,
        allocationType: item.allocationType,
        allocatedOn: payment.paymentDate,
        createdBy: payment.collectedBy,
      }));

      await PaymentAllocation.insertMany(allocationDocs, { session });

      const touchedAssignmentIds = plan.repairs.map((item) => item.assignmentId);
      const recalculatedAssignments = [];

      for (const assignmentId of touchedAssignmentIds) {
        recalculatedAssignments.push(await recalculateAssignment(assignmentId, session));
      }

      const amountAllocated = normalizeMoney(
        Number(payment.amountAllocated || 0) + plannedTotal,
      );
      const amountUnallocated = normalizeMoney(
        Number(payment.amountUnallocated || 0) - plannedTotal,
      );
      const paymentStatus =
        amountUnallocated > 0
          ? paymentStatuses.PARTIAL_ALLOCATED
          : paymentStatuses.SUCCESS;

      const refreshedAllocations = await PaymentAllocation.find({
        paymentTransactionId: payment._id,
      })
        .lean()
        .session(session);
      const receiptAssignmentIds = [
        ...new Set(
          refreshedAllocations
            .map((item) => idOf(item.assignmentId))
            .filter(Boolean),
        ),
      ];
      const receiptSummary = await buildReceiptSummary(
        payment,
        receiptAssignmentIds,
        session,
      );

      await PaymentTransaction.findByIdAndUpdate(
        payment._id,
        {
          amountAllocated,
          amountUnallocated,
          paymentStatus,
          receiptSummary,
        },
        { session, runValidators: true },
      );

      result = {
        paymentId: idOf(payment._id),
        receiptNumber: payment.receiptNumber,
        repairedAmount: plannedTotal,
        amountAllocated,
        amountUnallocated,
        paymentStatus,
        recalculatedAssignments,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

async function writeRecoverySnapshot(repairPlans) {
  if (!repairPlans.length) {
    return null;
  }

  const paymentIds = repairPlans.map((plan) => plan.payment._id);
  const assignmentIds = [
    ...new Set(
      repairPlans
        .flatMap((plan) => plan.repairs.map((repair) => idOf(repair.assignmentId)))
        .filter(Boolean),
    ),
  ];

  const [paymentsBefore, assignmentsBefore, existingLastYearAllocations] =
    await Promise.all([
      PaymentTransaction.find({ _id: { $in: paymentIds } }).lean(),
      StudentFeeAssignment.find({ _id: { $in: assignmentIds } }).lean(),
      PaymentAllocation.find({
        paymentTransactionId: { $in: paymentIds },
        allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
      }).lean(),
    ]);

  if (existingLastYearAllocations.length > 0) {
    throw new Error(
      "Recovery snapshot blocked: at least one planned payment already has LAST_YEAR_BALANCE allocations.",
    );
  }

  const snapshot = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    purpose: "rollback-last-year-balance-repair",
    repairScript: "repairLastYearBalanceAllocations.js",
    paymentIds: paymentIds.map(idOf),
    plannedRepairs: repairPlans.map((plan) => ({
      paymentId: idOf(plan.payment._id),
      receiptNumber: plan.payment.receiptNumber,
      unallocatedBefore: plan.unallocatedBefore,
      unallocatedAfter: plan.unallocatedAfter,
      repairs: plan.repairs.map((repair) => ({
        assignmentId: repair.assignmentIdText,
        repairAmount: repair.repairAmount,
        allocationType: repair.allocationType,
      })),
    })),
    paymentsBefore,
    assignmentsBefore,
  };

  await mkdir(RECOVERY_DIR, { recursive: true });
  const filePath = path.join(
    RECOVERY_DIR,
    `last-year-balance-recovery-${safeTimestamp()}.json`,
  );

  await writeFile(filePath, JSON.stringify(snapshot, null, 2));
  return filePath;
}

function printPlan(plans) {
  const repairPlans = plans.filter((item) => item.action === "repair");
  const skipped = plans.filter((item) => item.action === "skip");
  const totalRepairAmount = normalizeMoney(
    repairPlans.reduce(
      (sum, item) =>
        sum +
        item.repairs.reduce((innerSum, repair) => innerSum + repair.repairAmount, 0),
      0,
    ),
  );

  console.log("\nLast Year Balance Repair Plan");
  console.log(`Mode: ${isApplyMode ? "APPLY" : "DRY RUN"}`);
  console.log(`Candidate payments: ${plans.length}`);
  console.log(`Repairable payments: ${repairPlans.length}`);
  console.log(`Skipped payments: ${skipped.length}`);
  console.log(`Total amount to repair: ${totalRepairAmount}`);

  if (repairPlans.length) {
    console.log("\nRepairable:");
    console.table(
      repairPlans.map((item) => ({
        receiptNumber: item.payment.receiptNumber,
        paymentId: idOf(item.payment._id),
        unallocatedBefore: item.unallocatedBefore,
        repairAmount: item.repairs.reduce(
          (sum, repair) => normalizeMoney(sum + repair.repairAmount),
          0,
        ),
        unallocatedAfter: item.unallocatedAfter,
        assignments: item.repairs.map((repair) => repair.assignmentIdText).join(", "),
      })),
    );
  }

  if (skipped.length) {
    console.log("\nSkipped / manual review:");
    console.table(
      skipped.map((item) => ({
        receiptNumber: item.payment.receiptNumber,
        paymentId: idOf(item.payment._id),
        unallocated: item.payment.amountUnallocated,
        reason: item.reason,
      })),
    );
  }
}

async function main() {
  if (isApplyMode && !isConfirmed) {
    throw new Error(
      `Apply mode requires ${CONFIRM_FLAG}. Run dry-run first, review output, then apply intentionally.`,
    );
  }

  await connectDb();

  const filter = {
    amountUnallocated: { $gt: 0 },
    paymentStatus: { $ne: paymentStatuses.REVERSED },
  };

  if (receiptFilter) {
    filter.receiptNumber = receiptFilter;
  }

  const payments = await PaymentTransaction.find(filter)
    .sort({ paymentDate: 1, createdAt: 1 })
    .lean();

  const plans = [];

  for (const payment of payments) {
    plans.push(await planPaymentRepair(payment));
  }

  printPlan(plans);

  if (!isApplyMode) {
    console.log(
      `\nDry run only. To apply: node scripts/repairLastYearBalanceAllocations.js ${APPLY_FLAG} ${CONFIRM_FLAG}`,
    );
    return;
  }

  const repairPlans = plans.filter((item) => item.action === "repair");
  const results = [];

  const recoveryFile = await writeRecoverySnapshot(repairPlans);
  if (recoveryFile) {
    console.log(`\nRecovery snapshot written before apply: ${recoveryFile}`);
    console.log(
      `Rollback command: node scripts/recoverLastYearBalanceRepair.js --file="${recoveryFile}" --apply --confirm-recovery`,
    );
  }

  for (const plan of repairPlans) {
    results.push(await applyPaymentRepair(plan));
  }

  console.log("\nApplied repairs:");
  console.table(
    results.map((item) => ({
      receiptNumber: item.receiptNumber,
      paymentId: item.paymentId,
      repairedAmount: item.repairedAmount,
      amountAllocated: item.amountAllocated,
      amountUnallocated: item.amountUnallocated,
      paymentStatus: item.paymentStatus,
    })),
  );
}

main()
  .catch((error) => {
    console.error("\nRepair failed:");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
