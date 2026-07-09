/* eslint-disable no-console */
import dotenv from "dotenv";
import mongoose from "mongoose";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

dotenv.config();

import PaymentAllocation from "../src/modules/payments/models/paymentAllocation.model.js";
import PaymentTransaction from "../src/modules/payments/models/paymentTransaction.model.js";
import Student from "../src/modules/students/models/student.model.js";
import StudentFeeAssignment from "../src/modules/studentFeeAssignments/models/studentFeeAssignment.model.js";
import StudentFeeAssignmentComponent from "../src/modules/studentFeeAssignments/models/studentFeeAssignmentComponent.model.js";
import {
  allocationTypes,
  assignmentComponentStatuses,
  assignmentStatuses,
  paymentAllocationHeads,
  paymentStatuses,
} from "../src/common/constants/enum.constants.js";

const APPLY_FLAG = "--apply";
const CONFIRM_FLAG = "--confirm-repair-dangling-component-allocations";
const DB_PREFIX = "--db=";
const STUDENT_PREFIX = "--student=";
const ASSIGNMENT_PREFIX = "--assignment=";
const RECOVERY_DIR = path.resolve("scripts", "repair-backups");
const DEFAULT_DB = "prod_client_test";

const isApplyMode = process.argv.includes(APPLY_FLAG);
const isConfirmed = process.argv.includes(CONFIRM_FLAG);
const dbName =
  process.argv.find((arg) => arg.startsWith(DB_PREFIX))?.slice(DB_PREFIX.length) ||
  DEFAULT_DB;
const studentFilter = process.argv
  .find((arg) => arg.startsWith(STUDENT_PREFIX))
  ?.slice(STUDENT_PREFIX.length);
const assignmentFilter = process.argv
  .find((arg) => arg.startsWith(ASSIGNMENT_PREFIX))
  ?.slice(ASSIGNMENT_PREFIX.length);

function normalizeMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function idOf(value) {
  return value?._id?.toString?.() || value?.toString?.() || "";
}

function safeTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function getComponentStatus({ amountDue, amountPaid }) {
  if (Number(amountDue) <= 0) return assignmentComponentStatuses.PAID;
  if (Number(amountPaid) > 0) return assignmentComponentStatuses.PARTIAL;
  return assignmentComponentStatuses.PENDING;
}

function getAssignmentStatus({ amountDue, amountPaid, dueDate }) {
  if (Number(amountDue) <= 0) return assignmentStatuses.PAID;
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

function getAllocationHead(allocation) {
  return allocation.allocationHead || paymentAllocationHeads.COMPONENT;
}

function sortByTimeline(left, right) {
  const leftPayment = left.payment || {};
  const rightPayment = right.payment || {};
  const leftTime = new Date(
    leftPayment.paymentDate || leftPayment.createdAt || left.createdAt || 0,
  ).getTime();
  const rightTime = new Date(
    rightPayment.paymentDate || rightPayment.createdAt || right.createdAt || 0,
  ).getTime();

  if (leftTime !== rightTime) return leftTime - rightTime;

  const leftCreated = new Date(left.createdAt || left.allocatedOn || 0).getTime();
  const rightCreated = new Date(right.createdAt || right.allocatedOn || 0).getTime();
  if (leftCreated !== rightCreated) return leftCreated - rightCreated;

  return idOf(left._id).localeCompare(idOf(right._id));
}

function buildSequentialPlan({
  assignment,
  components,
  allocationRows,
  lastYearBalancePaid,
}) {
  const componentStates = components
    .slice()
    .sort((left, right) => {
      const leftCreated = new Date(left.createdAt || 0).getTime();
      const rightCreated = new Date(right.createdAt || 0).getTime();
      if (leftCreated !== rightCreated) return leftCreated - rightCreated;
      return idOf(left._id).localeCompare(idOf(right._id));
    })
    .map((component) => ({
      component,
      remaining: normalizeMoney(component.netAmount || 0),
      paid: 0,
    }));

  const rewrittenAllocations = [];
  const sortedRows = allocationRows.slice().sort(sortByTimeline);

  for (const source of sortedRows) {
    let remainingAmount = normalizeMoney(source.allocatedAmount || 0);

    if (remainingAmount <= 0) {
      return {
        ok: false,
        reason: `Allocation ${idOf(source._id)} has non-positive amount`,
      };
    }

    for (const state of componentStates) {
      if (remainingAmount <= 0) break;
      if (state.remaining <= 0) continue;

      const allocatedAmount = normalizeMoney(
        Math.min(remainingAmount, state.remaining),
      );
      const allocationType =
        allocatedAmount >= state.remaining
          ? allocationTypes.FULL
          : allocationTypes.PARTIAL;

      rewrittenAllocations.push({
        sourceAllocationId: idOf(source._id),
        paymentTransactionId: source.paymentTransactionId,
        assignmentId: source.assignmentId,
        assignmentComponentId: state.component._id,
        allocationHead: paymentAllocationHeads.COMPONENT,
        allocatedAmount,
        discountAmount: normalizeMoney(source.discountAmount || 0),
        allocationType,
        allocatedOn: source.allocatedOn || source.payment?.paymentDate || new Date(),
        createdBy: source.createdBy || source.payment?.collectedBy || null,
        sourceCreatedAt: source.createdAt,
      });

      state.remaining = normalizeMoney(state.remaining - allocatedAmount);
      state.paid = normalizeMoney(state.paid + allocatedAmount);
      remainingAmount = normalizeMoney(remainingAmount - allocatedAmount);
    }

    if (remainingAmount > 0) {
      return {
        ok: false,
        reason: `Allocation ${idOf(source._id)} exceeds available component due by ${remainingAmount}`,
      };
    }
  }

  const componentUpdates = componentStates.map((state) => {
    const amountPaid = normalizeMoney(state.paid);
    const amountDue = normalizeMoney(
      Math.max(0, Number(state.component.netAmount || 0) - amountPaid),
    );

    return {
      componentId: state.component._id,
      componentIdText: idOf(state.component._id),
      componentName: state.component.componentName,
      before: {
        amountPaid: normalizeMoney(state.component.amountPaid || 0),
        amountDue: normalizeMoney(state.component.amountDue || 0),
        status: state.component.status,
      },
      after: {
        amountPaid,
        amountDue,
        status: getComponentStatus({ amountDue, amountPaid }),
      },
    };
  });

  const componentPaidTotal = normalizeMoney(
    componentUpdates.reduce((sum, item) => sum + item.after.amountPaid, 0),
  );
  const netAmount = normalizeMoney(assignment.netAmount || 0);
  const amountPaid = normalizeMoney(componentPaidTotal + lastYearBalancePaid);
  const amountDue = normalizeMoney(Math.max(0, netAmount - amountPaid));
  const paymentProgressPercent =
    netAmount > 0 ? normalizeMoney(Math.min(100, (amountPaid / netAmount) * 100)) : 100;

  return {
    ok: true,
    rewrittenAllocations,
    componentUpdates,
    assignmentUpdate: {
      assignmentId: assignment._id,
      before: {
        amountPaid: normalizeMoney(assignment.amountPaid || 0),
        amountDue: normalizeMoney(assignment.amountDue || 0),
        paymentProgressPercent: normalizeMoney(assignment.paymentProgressPercent || 0),
        status: assignment.status,
      },
      after: {
        amountPaid,
        amountDue,
        paymentProgressPercent,
        status: getAssignmentStatus({
          amountDue,
          amountPaid,
          dueDate: assignment.dueDate,
        }),
        lastPaymentDate: amountPaid > 0 ? assignment.lastPaymentDate || new Date() : null,
      },
    },
  };
}

async function buildAssignmentPlan(assignment, context) {
  const assignmentId = idOf(assignment._id);
  const components = context.componentsByAssignment.get(assignmentId) || [];
  const allocationRows = context.allocationsByAssignment.get(assignmentId) || [];
  const danglingRows = allocationRows.filter((allocation) => {
    const componentId = idOf(allocation.assignmentComponentId);
    return componentId && !context.componentById.has(componentId);
  });

  if (!danglingRows.length) return null;

  const student = context.studentById.get(idOf(assignment.studentId));
  const componentNetTotal = normalizeMoney(
    components.reduce((sum, item) => sum + Number(item.netAmount || 0), 0),
  );
  const lastYearBalance = normalizeMoney(assignment.lastYearBalance || 0);
  const lastYearBalancePaid = normalizeMoney(
    context.lastYearBalancePaidByAssignment.get(assignmentId) || 0,
  );
  const expectedNet = normalizeMoney(componentNetTotal + lastYearBalance);
  const assignmentNet = normalizeMoney(assignment.netAmount || 0);
  const allocationTotal = normalizeMoney(
    allocationRows.reduce((sum, item) => sum + Number(item.allocatedAmount || 0), 0),
  );

  const basePlan = {
    action: "skip",
    reason: "",
    assignment,
    student,
    componentNetTotal,
    assignmentNet,
    allocationTotal,
    danglingRows,
    plan: null,
  };

  if (!components.length) {
    return { ...basePlan, reason: "No current components found" };
  }

  if (expectedNet !== assignmentNet) {
    return {
      ...basePlan,
      reason: `Current component net ${expectedNet} does not match assignment net ${assignmentNet}`,
    };
  }

  if (lastYearBalancePaid > lastYearBalance) {
    return {
      ...basePlan,
      reason: `Last year balance paid ${lastYearBalancePaid} exceeds balance ${lastYearBalance}`,
    };
  }

  if (allocationTotal > componentNetTotal) {
    return {
      ...basePlan,
      reason: `Component allocated total ${allocationTotal} exceeds component net ${componentNetTotal}`,
    };
  }

  const plan = buildSequentialPlan({
    assignment,
    components,
    allocationRows,
    lastYearBalancePaid,
  });
  if (!plan.ok) {
    return { ...basePlan, reason: plan.reason };
  }

  const paidDelta = normalizeMoney(
    plan.assignmentUpdate.after.amountPaid - Number(assignment.amountPaid || 0),
  );
  const dueDelta = normalizeMoney(
    Number(assignment.amountDue || 0) - plan.assignmentUpdate.after.amountDue,
  );

  return {
    action: "repair",
    reason: "",
    assignment,
    student,
    componentNetTotal,
    assignmentNet,
    allocationTotal,
    danglingRows,
    paidDelta,
    dueDelta,
    plan,
  };
}

async function loadContext() {
  const assignmentFilterObject = {
    status: { $ne: assignmentStatuses.CANCELLED },
  };

  if (assignmentFilter) {
    assignmentFilterObject._id = new mongoose.Types.ObjectId(assignmentFilter);
  }

  if (studentFilter) {
    assignmentFilterObject.studentId = new mongoose.Types.ObjectId(studentFilter);
  }

  const [assignments, components, allocations, payments, students] = await Promise.all([
    StudentFeeAssignment.find(assignmentFilterObject).lean(),
    StudentFeeAssignmentComponent.find({}).lean(),
    PaymentAllocation.find({}).lean(),
    PaymentTransaction.find({ paymentStatus: { $ne: paymentStatuses.REVERSED } }).lean(),
    Student.find({})
      .select("studentId fullName className section parentContact isActive")
      .lean(),
  ]);

  const assignmentIds = new Set(assignments.map((item) => idOf(item._id)));
  const paymentById = new Map(payments.map((item) => [idOf(item._id), item]));
  const componentById = new Map(components.map((item) => [idOf(item._id), item]));
  const componentsByAssignment = new Map();
  const allocationsByAssignment = new Map();
  const lastYearBalancePaidByAssignment = new Map();

  for (const component of components) {
    const assignmentId = idOf(component.assignmentId);
    if (!componentsByAssignment.has(assignmentId)) {
      componentsByAssignment.set(assignmentId, []);
    }
    componentsByAssignment.get(assignmentId).push(component);
  }

  for (const allocation of allocations) {
    const assignmentId = idOf(allocation.assignmentId);
    if (!assignmentIds.has(assignmentId)) continue;

    const payment = paymentById.get(idOf(allocation.paymentTransactionId));
    if (!payment) continue;

    if (getAllocationHead(allocation) === paymentAllocationHeads.LAST_YEAR_BALANCE) {
      lastYearBalancePaidByAssignment.set(
        assignmentId,
        normalizeMoney(
          Number(lastYearBalancePaidByAssignment.get(assignmentId) || 0) +
            Number(allocation.allocatedAmount || 0),
        ),
      );
      continue;
    }

    if (getAllocationHead(allocation) !== paymentAllocationHeads.COMPONENT) continue;

    allocation.payment = payment;

    if (!allocationsByAssignment.has(assignmentId)) {
      allocationsByAssignment.set(assignmentId, []);
    }
    allocationsByAssignment.get(assignmentId).push(allocation);
  }

  return {
    assignments,
    componentById,
    componentsByAssignment,
    allocationsByAssignment,
    lastYearBalancePaidByAssignment,
    paymentById,
    studentById: new Map(students.map((item) => [idOf(item._id), item])),
  };
}

function printPlans(plans) {
  const repairPlans = plans.filter((item) => item.action === "repair");
  const skipped = plans.filter((item) => item.action === "skip");

  console.log("\nDangling Component Allocation Repair");
  console.log(`Database: ${dbName}`);
  console.log(`Mode: ${isApplyMode ? "APPLY" : "DRY RUN"}`);
  console.log(`Repairable assignments: ${repairPlans.length}`);
  console.log(`Skipped assignments: ${skipped.length}`);
  console.log(
    `Repairable paid delta: ${normalizeMoney(
      repairPlans.reduce((sum, item) => sum + Number(item.paidDelta || 0), 0),
    )}`,
  );

  if (repairPlans.length) {
    console.log("\nRepairable:");
    console.table(
      repairPlans.map((item) => ({
        studentId: item.student?.studentId || idOf(item.assignment.studentId),
        name: item.student?.fullName || "",
        class: `${item.student?.className || ""}${item.student?.section ? `-${item.student.section}` : ""}`,
        assignmentId: idOf(item.assignment._id),
        storedPaid: item.plan.assignmentUpdate.before.amountPaid,
        nextPaid: item.plan.assignmentUpdate.after.amountPaid,
        storedDue: item.plan.assignmentUpdate.before.amountDue,
        nextDue: item.plan.assignmentUpdate.after.amountDue,
        danglingRows: item.danglingRows.length,
      })),
    );
  }

  if (skipped.length) {
    console.log("\nSkipped / manual review:");
    console.table(
      skipped.map((item) => ({
        studentId: item.student?.studentId || idOf(item.assignment.studentId),
        name: item.student?.fullName || "",
        assignmentId: idOf(item.assignment._id),
        assignmentNet: item.assignmentNet,
        componentNet: item.componentNetTotal,
        danglingRows: item.danglingRows.length,
        reason: item.reason,
      })),
    );
  }
}

async function writeRecoverySnapshot(repairPlans) {
  if (!repairPlans.length) return null;

  const assignmentIds = repairPlans.map((item) => item.assignment._id);
  const allocationIds = repairPlans.flatMap((item) =>
    item.plan.rewrittenAllocations.map((allocation) => allocation.sourceAllocationId),
  );
  const componentIds = repairPlans.flatMap((item) =>
    item.plan.componentUpdates.map((component) => component.componentId),
  );

  const [assignmentsBefore, componentsBefore, allocationsBefore] =
    await Promise.all([
      StudentFeeAssignment.find({ _id: { $in: assignmentIds } }).lean(),
      StudentFeeAssignmentComponent.find({ _id: { $in: componentIds } }).lean(),
      PaymentAllocation.find({ _id: { $in: allocationIds } }).lean(),
    ]);

  const snapshot = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    purpose: "rollback-dangling-component-allocation-repair",
    dbName,
    repairScript: "repairDanglingComponentAllocations.js",
    plannedAssignments: repairPlans.map((item) => ({
      assignmentId: idOf(item.assignment._id),
      studentId: item.student?.studentId || "",
      studentName: item.student?.fullName || "",
      paidDelta: item.paidDelta,
      dueDelta: item.dueDelta,
    })),
    assignmentsBefore,
    componentsBefore,
    allocationsBefore,
  };

  await mkdir(RECOVERY_DIR, { recursive: true });
  const filePath = path.join(
    RECOVERY_DIR,
    `dangling-component-allocation-recovery-${safeTimestamp()}.json`,
  );
  await writeFile(filePath, JSON.stringify(snapshot, null, 2));
  return filePath;
}

async function applyPlan(planItem, session) {
  const {
    rewrittenAllocations,
    componentUpdates,
    assignmentUpdate,
  } = planItem.plan;

  const groupedBySource = new Map();
  for (const allocation of rewrittenAllocations) {
    if (!groupedBySource.has(allocation.sourceAllocationId)) {
      groupedBySource.set(allocation.sourceAllocationId, []);
    }
    groupedBySource.get(allocation.sourceAllocationId).push(allocation);
  }

  for (const [sourceAllocationId, replacements] of groupedBySource.entries()) {
    const [first, ...rest] = replacements;
    await PaymentAllocation.findByIdAndUpdate(
      sourceAllocationId,
      {
        assignmentComponentId: first.assignmentComponentId,
        allocationHead: paymentAllocationHeads.COMPONENT,
        allocatedAmount: first.allocatedAmount,
        discountAmount: first.discountAmount,
        allocationType: first.allocationType,
      },
      { session, runValidators: true },
    );

    if (rest.length) {
      await PaymentAllocation.insertMany(
        rest.map((item) => ({
          paymentTransactionId: item.paymentTransactionId,
          assignmentId: item.assignmentId,
          assignmentComponentId: item.assignmentComponentId,
          allocationHead: paymentAllocationHeads.COMPONENT,
          allocatedAmount: item.allocatedAmount,
          discountAmount: item.discountAmount,
          allocationType: item.allocationType,
          allocatedOn: item.allocatedOn,
          createdBy: item.createdBy,
        })),
        { session },
      );
    }
  }

  for (const componentUpdate of componentUpdates) {
    await StudentFeeAssignmentComponent.findByIdAndUpdate(
      componentUpdate.componentId,
      componentUpdate.after,
      { session, runValidators: true },
    );
  }

  await StudentFeeAssignment.findByIdAndUpdate(
    assignmentUpdate.assignmentId,
    assignmentUpdate.after,
    { session, runValidators: true },
  );
}

async function main() {
  if (dbName !== DEFAULT_DB) {
    throw new Error(
      `Refusing to run on ${dbName}. This script is guarded for ${DEFAULT_DB}.`,
    );
  }

  if (isApplyMode && !isConfirmed) {
    throw new Error(
      `Apply mode requires ${CONFIRM_FLAG}. Run dry-run first and review output.`,
    );
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName,
    autoIndex: false,
    serverSelectionTimeoutMS: 10000,
  });

  const actualDbName = mongoose.connection.db.databaseName;
  if (actualDbName !== dbName) {
    throw new Error(`Connected to ${actualDbName}, expected ${dbName}`);
  }

  const context = await loadContext();
  const plans = [];

  for (const assignment of context.assignments) {
    const plan = await buildAssignmentPlan(assignment, context);
    if (plan) plans.push(plan);
  }

  printPlans(plans);

  if (!isApplyMode) {
    console.log(
      `\nDry run only. To apply: node scripts/repairDanglingComponentAllocations.js --db=${dbName} ${APPLY_FLAG} ${CONFIRM_FLAG}`,
    );
    return;
  }

  const repairPlans = plans.filter((item) => item.action === "repair");
  const recoveryFile = await writeRecoverySnapshot(repairPlans);
  if (recoveryFile) {
    console.log(`\nRecovery snapshot written before apply: ${recoveryFile}`);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      for (const plan of repairPlans) {
        await applyPlan(plan, session);
      }
    });
  } finally {
    await session.endSession();
  }

  console.log(`\nApplied ${repairPlans.length} assignment repairs.`);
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
