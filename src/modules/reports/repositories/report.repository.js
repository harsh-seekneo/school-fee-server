import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import Student from '../../students/models/student.model.js';
import { paymentStatuses } from '../../../common/constants/enum.constants.js';

// ─────────────────────────────────────────────────────────────────────────────
// buildDateMatch (utility — same as before)
// ─────────────────────────────────────────────────────────────────────────────

function buildDateMatch(dateField, fromDate, toDate) {
  if (!fromDate && !toDate) return {};

  const condition = {};
  if (fromDate) condition.$gte = new Date(fromDate);
  if (toDate) {
    const endDate = new Date(toDate);
    endDate.setHours(23, 59, 59, 999);
    condition.$lte = endDate;
  }

  return { [dateField]: condition };
}

// ─────────────────────────────────────────────────────────────────────────────
// getAssignmentDashboardSummary — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getAssignmentDashboardSummary(filter = {}) {
  const [summary] = await StudentFeeAssignment.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        totalStudentsWithAssignments: { $addToSet: '$studentId' },
        totalGrossAmount: { $sum: '$grossAmount' },
        totalDiscountAmount: { $sum: '$discountAmount' },
        totalFineAmount: { $sum: '$fineAmount' },
        totalNetAmount: { $sum: '$netAmount' },
        totalPaidAmount: { $sum: '$amountPaid' },
        totalDueAmount: { $sum: '$amountDue' }
      }
    },
    {
      $project: {
        _id: 0,
        totalStudentsWithAssignments: { $size: '$totalStudentsWithAssignments' },
        totalGrossAmount: 1,
        totalDiscountAmount: 1,
        totalFineAmount: 1,
        totalNetAmount: 1,
        totalPaidAmount: 1,
        totalDueAmount: 1
      }
    }
  ]);

  return summary || {
    totalStudentsWithAssignments: 0,
    totalGrossAmount: 0,
    totalDiscountAmount: 0,
    totalFineAmount: 0,
    totalNetAmount: 0,
    totalPaidAmount: 0,
    totalDueAmount: 0
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// getPaymentSummary — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getPaymentSummary(filter = {}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const [result] = await PaymentTransaction.aggregate([
    { $match: filter },
    {
      $facet: {
        overall: [
          {
            $group: {
              _id: null,
              totalCollectedAmount:   { $sum: '$amountReceived' },
              totalAllocatedAmount:   { $sum: '$amountAllocated' },
              totalUnallocatedAmount: { $sum: '$amountUnallocated' },
              totalTransactions:      { $sum: 1 }
            }
          }
        ],
        today: [
          {
            $match: {
              createdAt: { $gte: today, $lt: tomorrow }
            }
          },
          {
            $group: {
              _id: null,
              todayCollection: { $sum: '$amountReceived' }
            }
          }
        ]
      }
    }
  ]);

  const overall = result?.overall?.[0] ?? {};
  const todayData = result?.today?.[0] ?? {};

  return {
    totalCollectedAmount:   overall.totalCollectedAmount   ?? 0,
    totalAllocatedAmount:   overall.totalAllocatedAmount   ?? 0,
    totalUnallocatedAmount: overall.totalUnallocatedAmount ?? 0,
    totalTransactions:      overall.totalTransactions      ?? 0,
    todayCollection:        todayData.todayCollection      ?? 0,
  };
}


// ─────────────────────────────────────────────────────────────────────────────
// getCollectionOverviewReport — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getCollectionOverviewReport({
  matchFilter = {},
  chartView = 'monthly'
} = {}) {
  const groupId =
    chartView === 'weekly'
      ? { year: { $isoWeekYear: '$paymentDate' }, week: { $isoWeek: '$paymentDate' } }
      : { year: { $year: '$paymentDate' }, month: { $month: '$paymentDate' } };

  const results = await PaymentTransaction.aggregate([
    { $match: matchFilter },
    { $group: { _id: groupId, amount: { $sum: '$amountReceived' } } },
    {
      $sort: {
        '_id.year': 1,
        ...(chartView === 'weekly' ? { '_id.week': 1 } : { '_id.month': 1 })
      }
    }
  ]);

  if (chartView === 'weekly') {
    return results.map((item) => ({
      label: `W${item._id.week}`,
      amount: item.amount || 0
    }));
  }

  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return results.map((item) => ({
    label: monthLabels[(item._id.month || 1) - 1],
    amount: item.amount || 0
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// ✅ FIX 1: getRecentTransactionsReport — className add kiya
// Student mein className aur section already stored hai — direct use karo
// ─────────────────────────────────────────────────────────────────────────────

export async function getRecentTransactionsReport(matchFilter = {}, limit = 5) {
  return PaymentTransaction.aggregate([
    { $match: {...matchFilter, paymentStatus: { $ne: paymentStatuses.REVERSED } } },
    { $sort: { paymentDate: -1, createdAt: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'students',
        localField: 'studentId',
        foreignField: '_id',
        as: 'studentInfo'
      }
    },
    {
      $unwind: {
        path: '$studentInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        id: '$_id',
        studentName: { $ifNull: ['$studentInfo.fullName', 'Unknown Student'] },
        parentName: { $ifNull: ['$studentInfo.parentName', ''] },
        parentContact: { $ifNull: ['$studentInfo.parentContact', ''] },
        // ✅ Student schema mein className aur section already store hain
        className: {
          $trim: {
            input: {
              $concat: [
                { $ifNull: ['$studentInfo.className', ''] },
                {
                  $cond: [
                    { $gt: [{ $strLenCP: { $ifNull: ['$studentInfo.section', ''] } }, 0] },
                    { $concat: ['-', '$studentInfo.section'] },
                    ''
                  ]
                }
              ]
            }
          }
        },
        amount: '$amountReceived',
        paymentMode: '$paymentMode',
        paymentDate: '$paymentDate'
      }
    }
  ]);
}

// ─────────────────────────────────────────────────────────────────────────────
// getPendingFeesReport — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getPendingFeesReport(matchFilter = {}, limit = 5) {
  return StudentFeeAssignment.aggregate([
    { $match: matchFilter },
    { $match: { amountDue: { $gt: 0 } } },
    { $sort: { amountDue: -1, dueDate: 1, createdAt: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'students',
        localField: 'studentId',
        foreignField: '_id',
        as: 'studentInfo'
      }
    },
    {
      $lookup: {
        from: 'classes',
        localField: 'classId',
        foreignField: '_id',
        as: 'classInfo'
      }
    },
    {
      $unwind: { path: '$studentInfo', preserveNullAndEmptyArrays: true }
    },
    {
      $unwind: { path: '$classInfo', preserveNullAndEmptyArrays: true }
    },
    {
      $project: {
        _id: 0,
        id: '$_id',
        studentName: { $ifNull: ['$studentInfo.fullName', 'Unknown Student'] },
        className: {
          $trim: {
            input: {
              $concat: [
                { $ifNull: ['$classInfo.name', ''] },
                ' ',
                { $ifNull: ['$classInfo.section', ''] }
              ]
            }
          }
        },
        amountDue: '$amountDue'
      }
    }
  ]);
}

export async function getPartialPaymentReminderReport({
  matchFilter = {},
  cutoffDate,
  limit = 10
} = {}) {
  return StudentFeeAssignment.aggregate([
    {
      $match: {
        ...matchFilter,
        status: 'PARTIAL',
        amountPaid: { $gt: 0 },
        amountDue: { $gt: 0 },
        lastPaymentDate: { $ne: null, $lte: cutoffDate }
      }
    },
    { $sort: { lastPaymentDate: 1, amountDue: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'students',
        localField: 'studentId',
        foreignField: '_id',
        as: 'studentInfo'
      }
    },
    {
      $lookup: {
        from: 'classes',
        localField: 'classId',
        foreignField: '_id',
        as: 'classInfo'
      }
    },
    { $unwind: { path: '$studentInfo', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$classInfo', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        daysSinceLastPayment: {
          $dateDiff: {
            startDate: '$lastPaymentDate',
            endDate: '$$NOW',
            unit: 'day'
          }
        }
      }
    },
    {
      $project: {
        _id: 0,
        assignmentId: '$_id',
        studentId: '$studentInfo._id',
        studentName: { $ifNull: ['$studentInfo.fullName', 'Unknown Student'] },
        admissionNumber: { $ifNull: ['$studentInfo.studentId', ''] },
        className: { $ifNull: ['$studentInfo.className', '$classInfo.name'] },
        section: { $ifNull: ['$studentInfo.section', ''] },
        netAmount: '$netAmount',
        amountPaid: '$amountPaid',
        amountDue: '$amountDue',
        paymentProgressPercent: '$paymentProgressPercent',
        lastPaymentDate: '$lastPaymentDate',
        daysSinceLastPayment: '$daysSinceLastPayment'
      }
    }
  ]);
}

export async function getPartialPaymentReminderCount({
  matchFilter = {},
  cutoffDate
} = {}) {
  return StudentFeeAssignment.countDocuments({
    ...matchFilter,
    status: 'PARTIAL',
    amountPaid: { $gt: 0 },
    amountDue: { $gt: 0 },
    lastPaymentDate: { $ne: null, $lte: cutoffDate }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// ✅ FIX 2: getClassWiseCollectionReport
// Ab PaymentTransaction + StudentFeeAssignment dono aggregate ho rahe hain
// ─────────────────────────────────────────────────────────────────────────────

export async function getClassWiseCollectionReport(matchFilter = {}) {
  // Step 1: PaymentTransaction se collected data — per class
  const collectedData = await PaymentTransaction.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$classId',
        totalCollectedAmount: { $sum: '$amountReceived' },
        totalAllocatedAmount: { $sum: '$amountAllocated' },
        totalUnallocatedAmount: { $sum: '$amountUnallocated' },
        totalTransactions: { $sum: 1 }
      }
    }
  ]);

  // Step 2: StudentFeeAssignment se expected + pending + student count — per class
  // Assignment filter mein date nahi hota, sirf classId/sessionId hota hai
  const assignmentMatchFilter = {};
  if (matchFilter.classId) assignmentMatchFilter.classId = matchFilter.classId;
  if (matchFilter.academicSessionId) assignmentMatchFilter.academicSessionId = matchFilter.academicSessionId;

  const assignmentData = await StudentFeeAssignment.aggregate([
    { $match: assignmentMatchFilter },
    {
      $group: {
        _id: '$classId',
        totalStudents: { $addToSet: '$studentId' },
        totalExpected: { $sum: '$netAmount' },
        totalPending: { $sum: '$amountDue' }
      }
    },
    {
      $project: {
        _id: 1,
        totalStudents: { $size: '$totalStudents' },
        totalExpected: 1,
        totalPending: 1
      }
    }
  ]);

  // Step 3: Map ban jao classId → assignmentData
  const assignmentMap = {};
  for (const item of assignmentData) {
    assignmentMap[item._id.toString()] = item;
  }

  // Step 4: Classes ka naam lookup — unique classIds nikalo
  const allClassIds = [
    ...new Set([
      ...collectedData.map((c) => c._id?.toString()).filter(Boolean),
      ...assignmentData.map((a) => a._id?.toString()).filter(Boolean)
    ])
  ];

  // Mongoose ObjectId import
  const { Types } = await import('mongoose');

  const classObjectIds = allClassIds
    .filter(Boolean)
    .map((id) => {
      try { return new Types.ObjectId(id); } catch { return null; }
    })
    .filter(Boolean);

  const classDocuments = await (await import('../../classes/models/class.model.js')).default.find(
    { _id: { $in: classObjectIds } },
    { _id: 1, name: 1, sections: 1 }
  ).lean();

  const classMap = {};
  for (const cls of classDocuments) {
    classMap[cls._id.toString()] = cls;
  }

  // Step 5: collectedData ko base bana ke merge karo
  const collectedMap = {};
  for (const item of collectedData) {
    collectedMap[item._id?.toString()] = item;
  }

  // Step 6: Sab classes ka union — chahe payment ho ya na ho
  const allKeys = new Set([
    ...Object.keys(collectedMap),
    ...Object.keys(assignmentMap)
  ]);

  const result = [];

  for (const classIdStr of allKeys) {
    if (!classIdStr || classIdStr === 'null' || classIdStr === 'undefined') continue;

    const collected = collectedMap[classIdStr];
    const assignment = assignmentMap[classIdStr];
    const classDoc = classMap[classIdStr];

    const totalCollected = collected?.totalCollectedAmount ?? 0;
    const totalExpected = assignment?.totalExpected ?? null;
    const totalPending = assignment?.totalPending ?? null;
    const totalStudents = assignment?.totalStudents ?? null;

    result.push({
      classId: classIdStr,
      className: classDoc?.name ?? 'Unknown',
      section: classDoc?.sections?.[0]?.name ?? '',
      totalStudents,
      totalExpected,
      totalCollectedAmount: totalCollected,
      totalPending,
      totalAllocatedAmount: collected?.totalAllocatedAmount ?? 0,
      totalUnallocatedAmount: collected?.totalUnallocatedAmount ?? 0,
      totalTransactions: collected?.totalTransactions ?? 0
    });
  }

  // Sort by className
  result.sort((a, b) => a.className.localeCompare(b.className));

  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// getDefaulterReport — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getDefaulterReport(matchFilter = {}, studentName = '') {
  // Build a case-insensitive regex if name provided
  const studentNameStage = studentName
    ? [{ $match: { studentName: { $regex: studentName, $options: 'i' } } }]
    : []

  return StudentFeeAssignment.aggregate([
    { $match: matchFilter },

    {
      $facet: {
        defaulters: [
          { $match: { amountDue: { $gt: 0 } } },

          {
            $lookup: {
              from: 'students',
              localField: 'studentId',
              foreignField: '_id',
              as: 'studentInfo'
            }
          },
          {
            $lookup: {
              from: 'classes',
              localField: 'classId',
              foreignField: '_id',
              as: 'classInfo'
            }
          },
          { $unwind: { path: '$studentInfo', preserveNullAndEmptyArrays: true } },
          { $unwind: { path: '$classInfo', preserveNullAndEmptyArrays: true } },

          {
            $project: {
              _id: 0,
              assignmentId: '$_id',
              studentId: '$studentInfo._id',
              studentName: { $ifNull: ['$studentInfo.fullName', 'Unknown Student'] },
              parentName: { $ifNull: ['$studentInfo.parentName', ''] },
              parentContact: { $ifNull: ['$studentInfo.parentContact', ''] },
              className: { $ifNull: ['$classInfo.name', 'Unknown'] },
              section: { $ifNull: ['$classInfo.section', ''] },
              dueDate: '$dueDate',
              netAmount: '$netAmount',
              amountPaid: '$amountPaid',
              amountDue: '$amountDue',
              status: '$status'
            }
          },

          // 👇 inject name filter AFTER $project so 'studentName' field exists
          ...studentNameStage,

          { $sort: { amountDue: -1, dueDate: 1 } }
        ],

        counts: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              defaulters: {
                $sum: { $cond: [{ $gt: ['$amountDue', 0] }, 1, 0] }
              },
              fullyPaid: {
                $sum: { $cond: [{ $eq: ['$amountDue', 0] }, 1, 0] }
              }
            }
          }
        ]
      }
    }
  ]);
}

// ─────────────────────────────────────────────────────────────────────────────
// getSessionWiseCollectionReport — same as before
// ─────────────────────────────────────────────────────────────────────────────

export async function getSessionWiseCollectionReport(matchFilter = {}) {
  return PaymentTransaction.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$academicSessionId',
        totalCollectedAmount: { $sum: '$amountReceived' },
        totalAllocatedAmount: { $sum: '$amountAllocated' },
        totalUnallocatedAmount: { $sum: '$amountUnallocated' },
        totalTransactions: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'academicsessions',
        localField: '_id',
        foreignField: '_id',
        as: 'sessionInfo'
      }
    },
    { $unwind: { path: '$sessionInfo', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        academicSessionId: '$_id',
        sessionName: { $ifNull: ['$sessionInfo.name', 'Unknown Session'] },
        sessionCode: { $ifNull: ['$sessionInfo.code', ''] },
        totalCollectedAmount: 1,
        totalAllocatedAmount: 1,
        totalUnallocatedAmount: 1,
        totalTransactions: 1
      }
    },
    { $sort: { sessionName: 1 } }
  ]);
}
