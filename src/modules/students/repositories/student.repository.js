import mongoose from 'mongoose';
import { getStudentFeeSnapshots } from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import Student from '../models/student.model.js';
import StudentSequence from '../models/studentSequence.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';
import { buildPaginationMeta } from '../../../common/utils/pagination.js';

export async function createStudent(payload) {
  return Student.create(payload);
}

export async function getStudentById(studentId) {
  return Student.findById(studentId)
    .populate('academicSessionId')
    .populate('classId');
}

export async function getStudentByStudentId(studentId) {
  return Student.findOne({ studentId });
}



export async function getNextStudentSequence(sequenceKey) {
  return StudentSequence.findOneAndUpdate(
    { key: sequenceKey },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
}

export async function getStudentSequence(sequenceKey) {
  return StudentSequence.findOne({ key: sequenceKey }).lean();
}

export async function getHighestFormattedStudentSequence() {
  const [result] = await Student.aggregate([
    {
      $match: {
        studentId: /^STU\d+$/
      }
    },
    {
      $project: {
        sequenceNumber: {
          $toInt: {
            $substrCP: ['$studentId', 3, { $subtract: [{ $strLenCP: '$studentId' }, 3] }]
          }
        }
      }
    },
    {
      $sort: {
        sequenceNumber: -1
      }
    },
    {
      $limit: 1
    }
  ]);

  return result?.sequenceNumber || 0;
}

export async function getStudentsRecords({
  filter,
  page,
  sort,
  skip,
  limit,
  prioritizedIds = [],
}) {
  const { _id: idFilter, ...restFilter } = filter;

  const buildIdCondition = (baseIdFilter, excludeIds) => {
    const hasIn = baseIdFilter?.$in;
    if (hasIn && excludeIds.length > 0) return { $in: baseIdFilter.$in, $nin: excludeIds };
    if (hasIn) return baseIdFilter;
    if (excludeIds.length > 0) return { $nin: excludeIds };
    return null;
  };

  // Sort stage convert karo aggregation $sort format mein
  const sortStage = sort && Object.keys(sort).length > 0
    ? { $sort: sort }
    : { $sort: { fullName: 1 } };

  // Normal students ki id condition
  const normalIdCondition = buildIdCondition(idFilter, prioritizedIds);

  // ── Aggregation Pipeline ─────────────────────────────────────────────────────
  const pipeline = [
    // 1. Match
    {
      $match: {
        ...restFilter,
        ...(normalIdCondition ? { _id: normalIdCondition } : {}),
      },
    },

    // 2. classId populate
    {
      $lookup: {
        from: "classes",
        localField: "classId",
        foreignField: "_id",
        as: "classData",
        pipeline: [{ $project: { name: 1, section: 1 } }],
      },
    },
    {
      $addFields: {
        classData: { $arrayElemAt: ["$classData", 0] },
      },
    },

    // 3. Fee Snapshot lookup
    {
      $lookup: {
        from: "studentfeeassignments",  // apna collection name verify karo
        localField: "_id",
        foreignField: "studentId",
        as: "feeAssignment",
        pipeline: [
          { $project: { feeStatus: 1, amountPaid: 1, amountDue: 1, paymentProgressPercent: 1 } },
        ],
      },
    },
    {
      $addFields: {
        feeSnapshot: { $arrayElemAt: ["$feeAssignment", 0] },
      },
    },

    // 4. Fee Structure lookup — student-specific pehle, class-based fallback
    {
      $lookup: {
        from: "feestructures",  // apna collection name verify karo
        let: { sid: "$_id", cid: "$classId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$status", "ACTIVE"] },
                  {
                    $or: [
                      {
                        $and: [
                          { $eq: ["$applicabilityType", "SELECTED_STUDENTS"] },
                          { $eq: ["$studentId", "$$sid"] },
                        ],
                      },
                      {
                        $and: [
                          { $eq: ["$applicabilityType", "CLASS"] },
                          { $eq: ["$classId", "$$cid"] },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          },
          { $project: { applicabilityType: 1, totalAmount: 1 } },
        ],
        as: "feeStructures",
      },
    },

    // 5. totalFees calculate karo (student-specific priority > class-based)
    {
      $addFields: {
        _studentSpecificFee: {
          $arrayElemAt: [
            {
              $filter: {
                input: "$feeStructures",
                as: "fs",
                cond: { $eq: ["$$fs.applicabilityType", "SELECTED_STUDENTS"] },
              },
            },
            0,
          ],
        },
        _classFeeTotal: {
          $sum: {
            $map: {
              input: {
                $filter: {
                  input: "$feeStructures",
                  as: "fs",
                  cond: { $eq: ["$$fs.applicabilityType", "CLASS"] },
                },
              },
              as: "cf",
              in: "$$cf.totalAmount",
            },
          },
        },
      },
    },

    // 6. $facet — count + paginated data ek saath
    {
      $facet: {
        totalCount: [{ $count: "total" }],
        items: [
          sortStage,
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 1,
              studentId: 1,
              fullName: 1,
              classId: { $ifNull: ["$classData._id", "$classId"] },
              className: { $ifNull: ["$classData.name", "$className"] },
              section: { $ifNull: ["$classData.section", "$section"] },
              parentContact: 1,
              transportOpted: 1,
              profileStatus: 1,
              lastYearBalance: { $ifNull: ["$lastYearBalance", 0] },
              parentName: { $ifNull: ["$parentName", ""] },
              feeStatus: { $ifNull: ["$feeSnapshot.feeStatus", "PENDING"] },
              amountPaid: { $ifNull: ["$feeSnapshot.amountPaid", 0] },
              amountDue: { $ifNull: ["$feeSnapshot.amountDue", 0] },
              paymentProgressPercent: { $ifNull: ["$feeSnapshot.paymentProgressPercent", 0] },
              totalFees: {
                $ifNull: [
                  "$_studentSpecificFee.totalAmount",
                  { $ifNull: ["$_classFeeTotal", 0] },
                ],
              },
            },
          },
        ],
      },
    },
  ];

  const [result] = await Student.aggregate(pipeline);

  const total = result.totalCount[0]?.total ?? 0;
  const items = result.items ?? [];

  // ── Prioritized Students (separate — order maintain karna zaroori) ───────────
  if (prioritizedIds.length > 0) {
    const prioFilter = {
      ...restFilter,
      _id: {
        ...(idFilter ?? {}),
        $in: prioritizedIds,
      },
    };

    const prioritizedDocs = await Student.find(prioFilter)
      .select("studentId fullName className section parentContact parentName transportOpted profileStatus lastYearBalance classId")
      .populate("classId", "name section")
      .lean();

    // order maintain karo
    const map = new Map(prioritizedDocs.map((d) => [String(d._id), d]));
    const orderedPriority = prioritizedIds.map((id) => map.get(String(id))).filter(Boolean);

    // Prioritized ko slice karo + normal items ke saath merge karo
    const prioritySlice = orderedPriority.slice(skip, skip + limit);
    const remainingSlots = limit - prioritySlice.length;
    const mergedItems = [...prioritySlice, ...items.slice(0, remainingSlots)];

    return {
      items: mergedItems,
      meta: buildPaginationMeta({ page, limit, total: orderedPriority.length + total }),
    };
  }

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function updateStudentById(studentId, payload) {
  return Student.findByIdAndUpdate(studentId, payload, {
    new: true,
    runValidators: true
  })
    .populate('academicSessionId')
    .populate('classId');
}

export async function deleteStudentById(studentId) {
  return Student.findByIdAndDelete(studentId)
    .populate('academicSessionId')
    .populate('classId');
}

export async function getStudentIdsByFeeStatus(baseFilter, feeStatus) {
  const students = await Student.find(baseFilter).select('_id')
  const studentIds = students.map((student) => student._id)

  if (!studentIds.length) {
    return []
  }

  const feeSnapshots = await getStudentFeeSnapshots(studentIds)

  return studentIds.filter((studentId) => {
    const snapshot = feeSnapshots.get(String(studentId))
    const currentFeeStatus = snapshot?.feeStatus || 'PENDING'
    return currentFeeStatus === feeStatus
  })
}


export async function getStudentByIdRecord(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return null
  }

  return Student.findById(studentId)
    .populate('classId', 'name section')
    .populate('academicSessionId', 'name code')
    .lean()
}

export async function getStudentAssignmentsSummary(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return {
      totalFee:       0,
      paidAmount:     0,
      discountAmount: 0,
      pendingAmount:  0,
    };
  }

  const result = await StudentFeeAssignment.aggregate([
    {
      $match: {
        studentId: new mongoose.Types.ObjectId(studentId),
        status:    { $ne: 'CANCELLED' },
      },
    },
    {
      $group: {
        _id:            null,
        totalFee:       { $sum: { $ifNull: ['$grossAmount', 0] } },  // ← $netAmount था, $grossAmount होना चाहिए
        paidAmount:     { $sum: { $ifNull: ['$amountPaid', 0] } },
        discountAmount: { $sum: { $ifNull: ['$discountAmount', 0] } },
        pendingAmount:  { $sum: { $ifNull: ['$amountDue', 0] } },
      },
    },
  ]);

  return (
    result[0] || {
      totalFee:       0,
      paidAmount:     0,
      discountAmount: 0,
      pendingAmount:  0,
    }
  );
}

export async function getStudentPaymentHistory(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return []
  }

  const payments = await PaymentTransaction.find({
    studentId: new mongoose.Types.ObjectId(studentId),
    paymentStatus: { $in: ['SUCCESS', 'PARTIAL_ALLOCATED', 'UNALLOCATED', 'REVERSED'] },
  })
    .select('paymentDate amountReceived paymentMode receiptNumber paymentStatus reversalReason reversedAt _id')
    .sort({ paymentDate: -1 })
    .lean()

  return payments.map((item) => ({
    date: item.paymentDate || null,
    amount: Number(item.amountReceived || 0),
    mode: item.paymentMode || '',
    receiptNumber: item.receiptNumber || '',
    paymentStatus: item.paymentStatus || '',
    reversalReason: item.reversalReason || '',
    reversedAt: item.reversedAt || null,
    id: item._id,
  }))
}

export async function getStudentDiscounts(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return []
  }

  const discounts = await StudentDiscountApplication.find({
    studentId: new mongoose.Types.ObjectId(studentId),
  })
    .populate('discountId', 'discountType value name')
    .populate('createdBy', 'fullName')
    .sort({ appliedOn: -1 })
    .lean()

  return discounts.map((item) => ({
    appliedTo: item.feeComponentId ? 'Specific Component' : 'Full Assignment',
    appliedDate: item.appliedOn || null,
    discountType: item.discountId?.discountType || '',
    discountValue: Number(item.discountId?.value || item.discountAmount || 0),
    appliedBy: item.createdBy?.fullName || 'System',
  }))
}

export async function getStudentFeeComponents(studentId) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    return [];
  }

  const assignments = await StudentFeeAssignment.find({
    studentId: new mongoose.Types.ObjectId(studentId),
    status:    { $ne: 'CANCELLED' },  // ← cancelled wale mat dikhao
  })
    .select('_id')
    .lean();

  const assignmentIds = assignments.map((item) => item._id);

  if (!assignmentIds.length) {
    return [];
  }

  const components = await StudentFeeAssignmentComponent.find({
    assignmentId: { $in: assignmentIds },
  })
    .select('componentName baseAmount discountAmount netAmount amountDue displayOrder')
    .sort({ displayOrder: 1 })
    .lean();

  return components.map((item) => ({
    name:           item.componentName  || '',
    baseAmount:     Number(item.baseAmount     || 0),  // ← original amount
    discountAmount: Number(item.discountAmount || 0),  // ← discount
    netAmount:      Number(item.netAmount      || 0),  // ← base - discount
    amountDue:      Number(item.amountDue      || 0),  // ← abhi baaki
    notes: '',
  }));
}


export async function getNextStudentSequenceForClass(classNumber) {
  const key = `STUDENT_SEQ_C${classNumber}`
  return StudentSequence.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean()
}

export async function getStudentSequenceForClass(classNumber) {
  const key = `STUDENT_SEQ_C${classNumber}`
  return StudentSequence.findOne({ key }).lean()
}

// ✅ Class-wise highest existing sequence nikalo
export async function getHighestSequenceForClass(prefix) {
// prefix = "LKG", "NUR", "UKG", "C05", "C10" etc.
  const prefixLen = prefix.length + 1  // +1 for the "-"

  const [result] = await Student.aggregate([
    {
      $match: {
        studentId: { $regex: `^${prefix}-\\d+$` }  // e.g. "^LKG-\d+$"
      }
    },
    {
      $project: {
        sequenceNumber: {
          $toInt: {
            $substrCP: [
              '$studentId',
              prefixLen,
              { $subtract: [{ $strLenCP: '$studentId' }, prefixLen] }
            ]
          }
        }
      }
    },
    { $sort: { sequenceNumber: -1 } },
    { $limit: 1 }
  ])

  return result?.sequenceNumber || 0
}


export async function getStudentIdsByFilter({
  search        = '',
  classId       = '',
  transport     = '',
  gender        = '',
  batch         = '',
  academicSessionId = '',
  admissionYear = '', 
  excludedStudentIds = [],
} = {}) {
  const filter = { isActive: true };

  if (academicSessionId) filter.academicSessionId = academicSessionId;
  if (classId)           filter.classId           = classId;
  if (transport)         filter.transportRouteCode = transport;
  if (gender)            filter.gender             = gender;
  if (batch)             filter.batch              = batch;
   if (admissionYear) {
    const year = parseInt(admissionYear, 10);
    if (!isNaN(year)) {
      filter.admissionDate = {
        $gte: new Date(`${year}-01-01T00:00:00.000Z`),
        $lte: new Date(`${year}-12-31T23:59:59.999Z`),
      };
    }
  }

  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [
      { fullName:      searchRegex },
      { studentId:     searchRegex },
      { rollNumber:    searchRegex },
      { parentName:    searchRegex },
      { parentContact: searchRegex },
    ];
  }

  // Excluded IDs hain to unhe skip karo
  if (excludedStudentIds.length > 0) {
    filter._id = { $nin: excludedStudentIds };
  }

  const students = await Student.find(filter).select('_id').lean();
  return students.map((s) => s._id);
}

export async function getDistinctAdmissionYears() {
  const results = await Student.aggregate([
    {
      $match: {
        admissionDate: { $ne: null },
        isActive: true,
      },
    },
    {
      $group: {
        _id: { $year: '$admissionDate' },
      },
    },
    {
      $sort: { _id: -1 }, // latest year pehle
    },
    {
      $project: {
        _id: 0,
        year: '$_id',
      },
    },
  ]);

  return results.map((r) => r.year);
}





export async function getStudentIdsByFeeComponent(feeComponentId) {
  const components = await StudentFeeAssignmentComponent.find({
    feeComponentId: new mongoose.Types.ObjectId(feeComponentId),
  })
    .select('assignmentId')
    .lean();

  if (!components.length) return [];

  const assignmentIds = components.map((c) => c.assignmentId);

  const assignments = await StudentFeeAssignment.find({
    _id: { $in: assignmentIds },
  })
    .select('studentId')
    .lean();

  // Unique student IDs return karo
  const uniqueIds = [...new Map(
    assignments.map((a) => [String(a.studentId), a.studentId])
  ).values()];

  return uniqueIds;
}
