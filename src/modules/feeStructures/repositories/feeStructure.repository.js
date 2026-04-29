import FeeStructure from "../models/feeStructure.model.js";

export async function createFeeStructure(payload, options = {}) {
  return FeeStructure.create([payload], options).then((docs) => docs[0]);
}

export async function getFeeStructureById(feeStructureId) {
  return FeeStructure.findById(feeStructureId)
    .populate("academicSessionId")
    .populate("classId")
    .populate("studentIds")
    .populate("createdBy");
}

export async function getFeeStructureByCode(code) {
  return FeeStructure.findOne({ code });
}

import mongoose from "mongoose";

export async function getFeeStructures({ filter, sort, skip, limit }) {
  const pipeline = [
    { $match: filter },

    // ===== SAME POPULATE LIKE LOOKUPS =====
    {
      $lookup: {
        from: "academicsessions",
        localField: "academicSessionId",
        foreignField: "_id",
        as: "academicSessionId",
      },
    },
    {
      $unwind: { path: "$academicSessionId", preserveNullAndEmptyArrays: true },
    },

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
        localField: "studentIds", // array field
        foreignField: "_id",
        as: "studentIds", // keep same name (important)
      },
    },

    {
      $lookup: {
        from: "users",
        localField: "createdBy",
        foreignField: "_id",
        as: "createdBy",
      },
    },
    { $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true } },

    // ===== EXISTING NESTED POPULATE =====

    // map back to nested structure (VERY IMPORTANT for same format)
    {
      $addFields: {
        sections: {
          $map: {
            input: "$sections",
            as: "section",
            in: {
              $mergeObjects: [
                "$$section",
                {
                  components: {
                    $map: {
                      input: "$$section.components",
                      as: "comp",
                      in: {
                        $mergeObjects: [
                          "$$comp",
                          {
                            feeComponentId: {
                              $arrayElemAt: [
                                {
                                  $filter: {
                                    input: "$feeComponentDocs",
                                    as: "fc",
                                    cond: {
                                      $eq: [
                                        "$$fc._id",
                                        "$$comp.feeComponentId",
                                      ],
                                    },
                                  },
                                },
                                0,
                              ],
                            },
                          },
                        ],
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    },

    // ===== NEW FIELD (YOUR REQUIREMENT) =====
    {
      $lookup: {
        from: "feestructurecomponents",
        localField: "_id",
        foreignField: "feeStructureId",
        as: "components",
      },
    },

    // ===== CLEANUP =====
    {
      $project: {
        feeComponentDocs: 0,
      },
    },

    { $sort: sort },

    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
    {
      $project: {
        items: 1,
        total: { $ifNull: [{ $arrayElemAt: ["$total.count", 0] }, 0] },
      },
    },
  ];

  const result = await FeeStructure.aggregate(pipeline);

  console.log(result[0].items.length);

  return {
    items: result[0]?.items || [],
    total: result[0]?.total || 0,
  };
}

export async function updateFeeStructureById(
  feeStructureId,
  payload,
  options = {},
) {
  return FeeStructure.findByIdAndUpdate(feeStructureId, payload, {
    new: true,
    runValidators: true,
    ...options,
  })
    .populate("academicSessionId")
    .populate("classId")
    .populate("studentIds")
    .populate("createdBy");
}

export async function deleteFeeStructureById(feeStructureId) {
  return FeeStructure.findByIdAndUpdate(
    feeStructureId,
    { status: "ARCHIVED" },
    { new: true, runValidators: true },
  )
    .populate("academicSessionId")
    .populate("classId")
    .populate("studentIds")
    .populate("createdBy");
}

export const getFeeStructureComponents = async (feeStructureId) => {
  const feeStructure = await FeeStructure.findById(feeStructureId).populate(
    "sections.components.feeComponentId",
  );
  return feeStructure
    ? feeStructure.sections.flatMap((section) => section.components)
    : [];
};
