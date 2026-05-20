import { daysFromNow } from "../../../common/utils/daysFromNow.js";
import FeeStructure from "../../feeStructures/models/feeStructure.model.js";
import FeeStructureComponent from "../../feeStructures/models/feeStructureComponent.model.js";
import StudentFeeAssignment from "../models/studentFeeAssignment.model.js";
import StudentFeeAssignmentComponent from "../models/studentFeeAssignmentComponent.model.js";

export async function createStudentFeeAssignment(payload, options = {}) {
  return StudentFeeAssignment.create([payload], options).then(
    (docs) => docs[0],
  );
}

export async function createStudentFeeAssignmentComponents(
  payloads,
  options = {},
) {
  return StudentFeeAssignmentComponent.insertMany(payloads, options);
}

export async function getStudentFeeAssignmentById(assignmentId) {
  return StudentFeeAssignment.findById(assignmentId)
    .populate("academicSessionId")
    .populate("studentId")
    .populate("classId")
    .populate("feeStructureId")
    .populate("createdBy");
}

export async function getStudentFeeAssignmentByUniqueKey({
  academicSessionId,
  studentId,
  feeStructureId,
}) {
  return StudentFeeAssignment.findOne({
    academicSessionId,
    studentId,
    feeStructureId,
  });
}

export async function getStudentFeeAssignments({ filter, sort, skip, limit }) {
  const pipeline = [
    { $match: filter },

    // Populate academicSessionId
    {
      $lookup: {
        from: "academicsessions",
        localField: "academicSessionId",
        foreignField: "_id",
        as: "academicSessionId",
      },
    },
    { $unwind: { path: "$academicSessionId", preserveNullAndEmptyArrays: true } },

    // Populate studentId
    {
      $lookup: {
        from: "students",
        localField: "studentId",
        foreignField: "_id",
        as: "studentId",
      },
    },
    { $unwind: { path: "$studentId", preserveNullAndEmptyArrays: true } },

    // Populate classId
    {
      $lookup: {
        from: "classes",
        localField: "classId",
        foreignField: "_id",
        as: "classId",
      },
    },
    { $unwind: { path: "$classId", preserveNullAndEmptyArrays: true } },

    // Populate feeStructureId
    {
      $lookup: {
        from: "feestructures",
        localField: "feeStructureId",
        foreignField: "_id",
        as: "feeStructureId",
      },
    },
    { $unwind: { path: "$feeStructureId", preserveNullAndEmptyArrays: true } },

    // Populate createdBy
    {
      $lookup: {
        from: "users",
        localField: "createdBy",
        foreignField: "_id",
        as: "createdBy",
      },
    },
    { $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true } },

    // Now split into 3 parallel pipelines using $facet
    {
      $facet: {
        // Paginated items — same format as before
        items: [
          { $sort: sort },
          { $skip: skip },
          { $limit: limit },
        ],

        // Total count for pagination
        total: [
          { $count: "count" },
        ],

        // ALL distinct classes from the FILTERED dataset (not just current page)
        availableClasses: [
          {
            $group: {
              _id: "$classId._id",
              classId: { $first: "$classId" },
            },
          },
          { $replaceRoot: { newRoot: "$classId" } },
          { $sort: { name: 1 } }, // ya jo bhi class ka sort field ho
        ],
      },
    },
  ];

  const [result] = await StudentFeeAssignment.aggregate(pipeline);

  return {
    items: result.items,
    total: result.total[0]?.count ?? 0,
    availableClasses: result.availableClasses,
  };
}

export async function updateStudentFeeAssignmentById(
  assignmentId,
  payload,
  options = {},
) {
  return StudentFeeAssignment.findByIdAndUpdate(assignmentId, payload, {
    new: true,
    runValidators: true,
    ...options,
  })
    .populate("academicSessionId")
    .populate("studentId")
    .populate("classId")
    .populate("feeStructureId")
    .populate("createdBy");
}

export async function getAssignmentComponents(assignmentId) {
  return StudentFeeAssignmentComponent.find({ assignmentId })
    .populate("feeComponentId")
    .sort({ createdAt: 1 });
}

export async function deleteAssignmentComponents(assignmentId, options = {}) {
  return StudentFeeAssignmentComponent.deleteMany({ assignmentId }, options);
}

export async function getStudentFeeSnapshots(studentIds = []) {
  if (!studentIds.length) {
    return new Map();
  }

  const assignments = await StudentFeeAssignment.find({
    studentId: { $in: studentIds },
    status: { $ne: "CANCELLED" },
  }).select("studentId amountPaid amountDue netAmount dueDate status");

  const today = new Date();
  const snapshotMap = new Map();

  for (const assignment of assignments) {
    const studentId = String(assignment.studentId);
    const existing = snapshotMap.get(studentId) || {
      amountPaid: 0,
      amountDue: 0,
      netAmount: 0,
      overdueAmount: 0,
    };

    existing.amountPaid += Number(assignment.amountPaid || 0);
    existing.amountDue += Number(assignment.amountDue || 0);
    existing.netAmount += Number(assignment.netAmount || 0);

    const isOverdue =
      Number(assignment.amountDue || 0) > 0 &&
      assignment.dueDate &&
      new Date(assignment.dueDate) < today;

    if (isOverdue) {
      existing.overdueAmount += Number(assignment.amountDue || 0);
    }

    snapshotMap.set(studentId, existing);
  }

  for (const [studentId, snapshot] of snapshotMap.entries()) {
    let feeStatus = "PENDING";

    if (snapshot.overdueAmount > 0) {
      feeStatus = "OVERDUE";
    } else if (snapshot.amountPaid > 0 && snapshot.amountDue > 0) {
      feeStatus = "PARTIAL";
    } else if (snapshot.amountPaid > 0 && snapshot.amountDue <= 0) {
      feeStatus = "PAID";
    } else if (snapshot.amountDue > 0) {
      feeStatus = "PENDING";
    }

    snapshot.paymentProgressPercent =
      snapshot.netAmount > 0
        ? Math.round((snapshot.amountPaid / snapshot.netAmount) * 100)
        : 0;

    snapshot.feeStatus = feeStatus;
    snapshotMap.set(studentId, snapshot);
  }

  return snapshotMap;
}

export async function getFeeAssignmentsByStudentAndSession(
  studentId,
  academicSessionId,
) {
  return StudentFeeAssignment.find({ studentId, academicSessionId }).lean();
}

export async function cancelAssignmentsByIds(assignmentIds) {
  await StudentFeeAssignmentComponent.updateMany(
    { assignmentId: { $in: assignmentIds } },
    { $set: { status: "CANCELLED" } },
  );

  await StudentFeeAssignment.updateMany(
    { _id: { $in: assignmentIds } },
    { $set: { status: "CANCELLED" } },
  );
}
