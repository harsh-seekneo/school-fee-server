/* eslint-disable no-console */
import dotenv from "dotenv";
import mongoose from "mongoose";
import { readFile } from "node:fs/promises";
import path from "node:path";

dotenv.config();

import connectDb from "../src/config/db.js";
import PaymentTransaction from "../src/modules/payments/models/paymentTransaction.model.js";
import PaymentAllocation from "../src/modules/payments/models/paymentAllocation.model.js";
import StudentFeeAssignment from "../src/modules/studentFeeAssignments/models/studentFeeAssignment.model.js";
import { paymentAllocationHeads } from "../src/common/constants/enum.constants.js";

const APPLY_FLAG = "--apply";
const CONFIRM_FLAG = "--confirm-recovery";
const FILE_PREFIX = "--file=";

const isApplyMode = process.argv.includes(APPLY_FLAG);
const isConfirmed = process.argv.includes(CONFIRM_FLAG);
const fileArg = process.argv
  .find((arg) => arg.startsWith(FILE_PREFIX))
  ?.slice(FILE_PREFIX.length)
  ?.trim();

function idOf(value) {
  return value?._id?.toString?.() || value?.toString?.() || "";
}

function normalizeSnapshotDoc(doc) {
  const next = { ...doc };
  delete next._id;
  delete next.createdAt;
  delete next.updatedAt;
  return next;
}

async function loadSnapshot() {
  if (!fileArg) {
    throw new Error('Missing --file="scripts/repair-backups/....json"');
  }

  const filePath = path.resolve(fileArg);
  const raw = await readFile(filePath, "utf8");
  const snapshot = JSON.parse(raw);

  if (
    snapshot.schemaVersion !== 1 ||
    snapshot.purpose !== "rollback-last-year-balance-repair" ||
    !Array.isArray(snapshot.paymentsBefore) ||
    !Array.isArray(snapshot.assignmentsBefore)
  ) {
    throw new Error("Invalid or unsupported recovery snapshot file");
  }

  return { filePath, snapshot };
}

async function buildRecoveryPlan(snapshot) {
  const paymentIds = snapshot.paymentsBefore.map((payment) => payment._id);
  const assignmentIds = snapshot.assignmentsBefore.map((assignment) => assignment._id);

  const [currentPayments, currentAssignments, repairAllocations] =
    await Promise.all([
      PaymentTransaction.find({ _id: { $in: paymentIds } }).lean(),
      StudentFeeAssignment.find({ _id: { $in: assignmentIds } }).lean(),
      PaymentAllocation.find({
        paymentTransactionId: { $in: paymentIds },
        allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
      }).lean(),
    ]);

  const currentPaymentIds = new Set(currentPayments.map((payment) => idOf(payment._id)));
  const currentAssignmentIds = new Set(
    currentAssignments.map((assignment) => idOf(assignment._id)),
  );
  const missingPayments = snapshot.paymentsBefore.filter(
    (payment) => !currentPaymentIds.has(idOf(payment._id)),
  );
  const missingAssignments = snapshot.assignmentsBefore.filter(
    (assignment) => !currentAssignmentIds.has(idOf(assignment._id)),
  );

  return {
    paymentIds,
    assignmentIds,
    repairAllocations,
    missingPayments,
    missingAssignments,
  };
}

function printPlan(snapshot, plan, filePath) {
  console.log("\nLast Year Balance Repair Recovery Plan");
  console.log(`Mode: ${isApplyMode ? "APPLY" : "DRY RUN"}`);
  console.log(`Snapshot: ${filePath}`);
  console.log(`Snapshot createdAt: ${snapshot.createdAt}`);
  console.log(`Payments to restore: ${snapshot.paymentsBefore.length}`);
  console.log(`Assignments to restore: ${snapshot.assignmentsBefore.length}`);
  console.log(`LAST_YEAR_BALANCE allocations to remove: ${plan.repairAllocations.length}`);

  if (snapshot.plannedRepairs?.length) {
    console.log("\nSnapshot planned repairs:");
    console.table(
      snapshot.plannedRepairs.map((item) => ({
        receiptNumber: item.receiptNumber,
        paymentId: item.paymentId,
        unallocatedBefore: item.unallocatedBefore,
        unallocatedAfter: item.unallocatedAfter,
        repairAmount: item.repairs.reduce(
          (sum, repair) => sum + Number(repair.repairAmount || 0),
          0,
        ),
      })),
    );
  }

  if (plan.missingPayments.length || plan.missingAssignments.length) {
    console.log("\nMissing records, recovery will not apply until reviewed:");
    console.table([
      ...plan.missingPayments.map((payment) => ({
        type: "payment",
        id: idOf(payment._id),
        receiptNumber: payment.receiptNumber || "",
      })),
      ...plan.missingAssignments.map((assignment) => ({
        type: "assignment",
        id: idOf(assignment._id),
        receiptNumber: "",
      })),
    ]);
  }
}

async function applyRecovery(snapshot, plan) {
  if (plan.missingPayments.length || plan.missingAssignments.length) {
    throw new Error("Recovery blocked because snapshot records are missing in DB");
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const paymentIds = snapshot.paymentsBefore.map((payment) => payment._id);

      const deleteResult = await PaymentAllocation.deleteMany(
        {
          paymentTransactionId: { $in: paymentIds },
          allocationHead: paymentAllocationHeads.LAST_YEAR_BALANCE,
        },
        { session },
      );

      for (const payment of snapshot.paymentsBefore) {
        await PaymentTransaction.findByIdAndUpdate(
          payment._id,
          normalizeSnapshotDoc(payment),
          { session, runValidators: true },
        );
      }

      for (const assignment of snapshot.assignmentsBefore) {
        await StudentFeeAssignment.findByIdAndUpdate(
          assignment._id,
          normalizeSnapshotDoc(assignment),
          { session, runValidators: true },
        );
      }

      result = {
        deletedAllocations: deleteResult.deletedCount || 0,
        restoredPayments: snapshot.paymentsBefore.length,
        restoredAssignments: snapshot.assignmentsBefore.length,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

async function main() {
  if (isApplyMode && !isConfirmed) {
    throw new Error(`Apply mode requires ${CONFIRM_FLAG}`);
  }

  const { filePath, snapshot } = await loadSnapshot();
  await connectDb();

  const plan = await buildRecoveryPlan(snapshot);
  printPlan(snapshot, plan, filePath);

  if (!isApplyMode) {
    console.log(
      `\nDry run only. To recover: node scripts/recoverLastYearBalanceRepair.js --file="${filePath}" ${APPLY_FLAG} ${CONFIRM_FLAG}`,
    );
    return;
  }

  const result = await applyRecovery(snapshot, plan);

  console.log("\nRecovery applied:");
  console.table([result]);
}

main()
  .catch((error) => {
    console.error("\nRecovery failed:");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
