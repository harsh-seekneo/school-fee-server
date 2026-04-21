import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import Student from '../../students/models/student.model.js';

function buildDateMatch(dateField, fromDate, toDate) {
  if (!fromDate && !toDate) {
    return {};
  }

  const condition = {};

  if (fromDate) {
    condition.$gte = new Date(fromDate);
  }

  if (toDate) {
    const endDate = new Date(toDate);
    endDate.setHours(23, 59, 59, 999);
    condition.$lte = endDate;
  }

  return {
    [dateField]: condition
  };
}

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

export async function getPaymentSummary(filter = {}) {
  const [summary] = await PaymentTransaction.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        totalCollectedAmount: { $sum: '$amountReceived' },
        totalAllocatedAmount: { $sum: '$amountAllocated' },
        totalUnallocatedAmount: { $sum: '$amountUnallocated' },
        totalTransactions: { $sum: 1 }
      }
    },
    {
      $project: {
        _id: 0,
        totalCollectedAmount: 1,
        totalAllocatedAmount: 1,
        totalUnallocatedAmount: 1,
        totalTransactions: 1
      }
    }
  ]);

  return summary || {
    totalCollectedAmount: 0,
    totalAllocatedAmount: 0,
    totalUnallocatedAmount: 0,
    totalTransactions: 0
  };
}

export async function getCollectionOverviewReport({
  matchFilter = {},
  chartView = 'monthly'
} = {}) {
  const groupId =
    chartView === 'weekly'
      ? {
          year: { $isoWeekYear: '$paymentDate' },
          week: { $isoWeek: '$paymentDate' }
        }
      : {
          year: { $year: '$paymentDate' },
          month: { $month: '$paymentDate' }
        };

  const [results] = await Promise.all([
    PaymentTransaction.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: groupId,
          amount: { $sum: '$amountReceived' }
        }
      },
      {
        $sort: {
          '_id.year': 1,
          ...(chartView === 'weekly' ? { '_id.week': 1 } : { '_id.month': 1 })
        }
      }
    ])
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

export async function getRecentTransactionsReport(matchFilter = {}, limit = 5) {
  return PaymentTransaction.aggregate([
    { $match: matchFilter },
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
        studentName: '$studentInfo.fullName',
        amount: '$amountReceived',
        paymentMode: '$paymentMode',
        paymentDate: '$paymentDate'
      }
    }
  ]);
}

export async function getPendingFeesReport(matchFilter = {}, limit = 5) {
  return StudentFeeAssignment.aggregate([
    { $match: matchFilter },
    {
      $match: {
        amountDue: { $gt: 0 }
      }
    },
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
      $unwind: {
        path: '$studentInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $unwind: {
        path: '$classInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        id: '$_id',
        studentName: '$studentInfo.fullName',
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


export async function getClassWiseCollectionReport(matchFilter = {}) {
  return PaymentTransaction.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$classId',
        totalCollectedAmount: { $sum: '$amountReceived' },
        totalAllocatedAmount: { $sum: '$amountAllocated' },
        totalUnallocatedAmount: { $sum: '$amountUnallocated' },
        totalTransactions: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'classes',
        localField: '_id',
        foreignField: '_id',
        as: 'classInfo'
      }
    },
    {
      $unwind: {
        path: '$classInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        classId: '$_id',
        className: '$classInfo.name',
        section: '$classInfo.section',
        totalCollectedAmount: 1,
        totalAllocatedAmount: 1,
        totalUnallocatedAmount: 1,
        totalTransactions: 1
      }
    },
    { $sort: { className: 1, section: 1 } }
  ]);
}

export async function getDefaulterReport(matchFilter = {}) {
  return StudentFeeAssignment.aggregate([
    { $match: matchFilter },
    {
      $match: {
        amountDue: { $gt: 0 }
      }
    },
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
      $unwind: {
        path: '$studentInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $unwind: {
        path: '$classInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        assignmentId: '$_id',
        studentId: '$studentInfo._id',
        studentName: '$studentInfo.fullName',
        admissionNumber: '$studentInfo.admissionNumber',
        className: '$classInfo.name',
        section: '$classInfo.section',
        dueDate: '$dueDate',
        netAmount: '$netAmount',
        amountPaid: '$amountPaid',
        amountDue: '$amountDue',
        status: '$status'
      }
    },
    { $sort: { amountDue: -1, dueDate: 1 } }
  ]);
}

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
    {
      $unwind: {
        path: '$sessionInfo',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        academicSessionId: '$_id',
        sessionName: '$sessionInfo.name',
        sessionCode: '$sessionInfo.code',
        totalCollectedAmount: 1,
        totalAllocatedAmount: 1,
        totalUnallocatedAmount: 1,
        totalTransactions: 1
      }
    },
    { $sort: { sessionName: 1 } }
  ]);
}