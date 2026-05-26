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

export async function getStudentFeeAssignmentById(assignmentId, options = {}) {
  return StudentFeeAssignment.findById(assignmentId)
    .populate("academicSessionId")
    .populate("studentId")
    .populate("classId")
    .populate("feeStructureId")
    .populate("createdBy")
    .session(options.session || null);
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

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getStudentFeeAssignments({
  filter,
  sort,
  skip,
  limit,
  transportOpted,
  search,           // ✅ new param
}) {
  // search regex ek baar banao
  const searchRegex = search
    ? new RegExp(escapeRegex(search), "i")
    : null

  // ── Main pipeline ──
  const mainPipeline = [
    { $match: filter },

    { $lookup: { from: "academicsessions", localField: "academicSessionId", foreignField: "_id", as: "academicSessionId" } },
    { $unwind: { path: "$academicSessionId", preserveNullAndEmptyArrays: true } },

    { $lookup: { from: "students", localField: "studentId", foreignField: "_id", as: "studentId" } },
    { $unwind: { path: "$studentId", preserveNullAndEmptyArrays: true } },

    { $lookup: { from: "classes", localField: "classId", foreignField: "_id", as: "classId" } },
    { $unwind: { path: "$classId", preserveNullAndEmptyArrays: true } },

    { $lookup: { from: "feestructures", localField: "feeStructureId", foreignField: "_id", as: "feeStructureId" } },
    { $unwind: { path: "$feeStructureId", preserveNullAndEmptyArrays: true } },

    { $lookup: { from: "users", localField: "createdBy", foreignField: "_id", as: "createdBy" } },
    { $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true } },

    // ✅ transport filter — lookup ke baad
    ...(transportOpted !== undefined
      ? [{ $match: { "studentId.transportOpted": transportOpted } }]
      : []),

    // ✅ search filter — student populate ke baad
    // fullName aur studentId (display ID e.g. STU002) dono pe search
    ...(searchRegex
      ? [{
          $match: {
            $or: [
              { "studentId.fullName":  searchRegex },
              { "studentId.studentId": searchRegex },
            ],
          },
        }]
      : []),

    {
      $facet: {
        items: [{ $sort: sort }, { $skip: skip }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
  ]

  // ── Classes pipeline — classId filter ignore, search + transport apply ──
  const classesFilter = { ...filter }
  delete classesFilter.classId

  const classesPipeline = [
    { $match: classesFilter },

    ...(transportOpted !== undefined || searchRegex
      ? [
          { $lookup: { from: "students", localField: "studentId", foreignField: "_id", as: "studentId" } },
          { $unwind: { path: "$studentId", preserveNullAndEmptyArrays: true } },
          // transport
          ...(transportOpted !== undefined
            ? [{ $match: { "studentId.transportOpted": transportOpted } }]
            : []),
          // search
          ...(searchRegex
            ? [{
                $match: {
                  $or: [
                    { "studentId.fullName":  searchRegex },
                    { "studentId.studentId": searchRegex },
                  ],
                },
              }]
            : []),
        ]
      : []),

    { $lookup: { from: "classes", localField: "classId", foreignField: "_id", as: "classId" } },
    { $unwind: { path: "$classId", preserveNullAndEmptyArrays: true } },
    { $group: { _id: "$classId._id", classId: { $first: "$classId" } } },
    { $replaceRoot: { newRoot: "$classId" } },
    { $sort: { name: 1 } },
  ]

  const [[mainResult], availableClasses] = await Promise.all([
    StudentFeeAssignment.aggregate(mainPipeline),
    StudentFeeAssignment.aggregate(classesPipeline),
  ])

  return {
    items: mainResult.items,
    total: mainResult.total[0]?.count ?? 0,
    availableClasses,
  }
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

export async function getAssignmentComponents(assignmentId, options = {}) {
  return StudentFeeAssignmentComponent.find({ assignmentId })
    .populate("feeComponentId")
    .sort({ createdAt: 1 })
    .session(options.session || null);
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


export const fetchOnlyRemainingAmount = async (studentId) => {
  try{
    const {amountDue} = await   StudentFeeAssignment.findOne(
      { studentId },
      { amountDue: 1 }
    );
    return amountDue || 0;
  } catch (error) {
    console.error("Error fetching remaining amount:", error);
    return 0;
  }
}
