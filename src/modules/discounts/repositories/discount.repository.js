import Discount from "../models/discount.model.js";
import StudentDiscountApplication from "../models/studentDiscountApplication.model.js";

export async function createDiscount(payload) {
  return Discount.create(payload);
}

export async function getDiscountById(discountId) {
  return Discount.findById(discountId)
    .populate("academicSessionId")
    .populate("classId")
    .populate("studentId")
    .populate("feeComponentId")
    .populate("createdBy");
}

export async function getDiscountByCode(code) {
  return Discount.findOne({ code });
}

export async function getDiscounts({ filter, sort, skip, limit }) {
  const result = await Discount.aggregate([
    { $match: filter },

    {
      $facet: {
        items: [
          { $sort: sort },
          { $skip: skip },
          { $limit: limit },

          // ===== POPULATES =====

          {
            $lookup: {
              from: "academicsessions",
              localField: "academicSessionId",
              foreignField: "_id",
              as: "academicSessionId",
            },
          },
          { $unwind: { path: "$academicSessionId", preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: "classes",
              localField: "classId",
              foreignField: "_id",
              as: "classId",
            },
          },
          { $unwind: { path: "$classId", preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: "students",
              localField: "studentId",
              foreignField: "_id",
              as: "studentId",
            },
          },
          { $unwind: { path: "$studentId", preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: "feecomponents",
              localField: "feeComponentId",
              foreignField: "_id",
              as: "feeComponentId",
            },
          },
          { $unwind: { path: "$feeComponentId", preserveNullAndEmptyArrays: true } },

          {
            $lookup: {
              from: "users",
              localField: "createdBy",
              foreignField: "_id",
              as: "createdBy",
            },
          },
          { $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true } },

          // ===== APPLICATION SUMMARY =====
          // $unwind NAHI karo — group inside pipeline karo
          // Isse ek discount = ek row rahega, chahe N applications ho
          {
            $lookup: {
              from: "studentdiscountapplications",
              let: { did: "$_id" },
              pipeline: [
                { $match: { $expr: { $eq: ["$discountId", "$$did"] } } },
                {
                  $group: {
                    _id: null,
                    appliedCount: { $sum: 1 },
                    totalDiscountGiven: { $sum: "$discountAmount" },
                    // STUDENT discount ke liye pehli application ki assignmentId
                    firstAssignmentId: { $first: "$assignmentId" },
                  },
                },
              ],
              as: "appSummary",
            },
          },
          { $unwind: { path: "$appSummary", preserveNullAndEmptyArrays: true } },

          // ===== STUDENT-LEVEL before/after =====
          // Sirf STUDENT targetType ke liye:
          // appSummary.firstAssignmentId se us assignment ka grossAmount/netAmount
          {
            $lookup: {
              from: "studentfeeassignments",
              let: { aid: "$appSummary.firstAssignmentId" },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $ne: ["$$aid", null] },
                        { $eq: ["$_id", "$$aid"] },
                      ],
                    },
                  },
                },
                { $project: { grossAmount: 1, netAmount: 1 } },
              ],
              as: "studentAssignment",
            },
          },
          { $unwind: { path: "$studentAssignment", preserveNullAndEmptyArrays: true } },

          // ===== CLASS-LEVEL before/after =====
          // Sirf CLASS targetType ke liye:
          // classId lookup ke baad classId ek object ban chuka hai — isliye classId._id use karo
          // Poori class ke saare assignments ka $sum karo (single random assignment nahi)
          {
            $lookup: {
              from: "studentfeeassignments",
              let: { cid: "$classId._id" },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $ne: ["$$cid", null] },
                        { $eq: ["$classId", "$$cid"] },
                      ],
                    },
                  },
                },
                {
                  $group: {
                    _id: null,
                    totalGrossAmount: { $sum: "$grossAmount" },
                    totalNetAmount: { $sum: "$netAmount" },
                  },
                },
              ],
              as: "classStats",
            },
          },
          { $unwind: { path: "$classStats", preserveNullAndEmptyArrays: true } },

          // ===== FINAL FIELDS =====
          {
            $addFields: {
              // Kitne students pe ye discount apply hua
              appliedCount: { $ifNull: ["$appSummary.appliedCount", 0] },
              // Total discount diya gaya (saari applications ka sum)
              totalDiscountGiven: { $ifNull: ["$appSummary.totalDiscountGiven", 0] },
              // STUDENT: us student ki assignment ka original amount
              // CLASS: poori class ka combined gross amount
              before: {
                $ifNull: [
                  "$studentAssignment.grossAmount",
                  "$classStats.totalGrossAmount",
                ],
              },
              // STUDENT: discount ke baad us student ka net amount
              // CLASS: poori class ka combined net amount (discount ke baad)
              after: {
                $ifNull: [
                  "$studentAssignment.netAmount",
                  "$classStats.totalNetAmount",
                ],
              },
            },
          },

          { $unset: ["appSummary", "studentAssignment", "classStats"] },
        ],

        total: [{ $count: "count" }],
      },
    },

    {
      $project: {
        items: 1,
        total: { $ifNull: [{ $arrayElemAt: ["$total.count", 0] }, 0] },
      },
    },
  ]);

  return result[0] || { items: [], total: 0 };
}

export async function updateDiscountById(discountId, payload) {
  return Discount.findByIdAndUpdate(discountId, payload, {
    new: true,
    runValidators: true,
  })
    .populate("academicSessionId")
    .populate("classId")
    .populate("studentId")
    .populate("feeComponentId")
    .populate("createdBy");
}

export async function deleteDiscountById(discountId) {
  return Discount.findByIdAndDelete(discountId);
}

export async function createStudentDiscountApplication(payload, options = {}) {
  return StudentDiscountApplication.create([payload], options).then(
    (docs) => docs[0],
  );
}

export async function getStudentDiscountApplications(filter) {
  return StudentDiscountApplication.find(filter)
    .populate("discountId")
    .populate("feeComponentId")
    .populate("createdBy")
    .sort({ createdAt: 1 });
}

export async function getStudentDiscountApplicationByUniqueKey({
  assignmentId,
  discountId,
  feeComponentId = null,
}) {
  return StudentDiscountApplication.findOne({
    assignmentId,
    discountId,
    feeComponentId,
  });
}

export async function getActiveDiscountsForStudent(
  academicSessionId,
  classId,
  studentId,
) {
  return Discount.find({
    academicSessionId,
    isActive: true,
    status: "ACTIVE",
    $or: [
      { targetType: "CLASS", classId },
      { targetType: "STUDENT", studentId },
    ],
  }).lean();
}
