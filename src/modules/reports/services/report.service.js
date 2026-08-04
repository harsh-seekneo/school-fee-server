import {
  getAssignmentDashboardSummary,
  getPaymentSummary,
  getCollectionOverviewReport,
  getRecentTransactionsReport,
  getPendingFeesReport,
  getClassWiseCollectionReport,
  getSessionWiseCollectionReport,
  getDefaulterReport,
  getPartialPaymentReminderReport,
  getPartialPaymentReminderCount
} from '../repositories/report.repository.js';
import env from '../../../config/env.js';

function getReminderDays(query) {
  const rawValue = Number(query.reminderDays ?? env.partialPaymentReminderDays);
  if (!Number.isFinite(rawValue) || rawValue < 1) {
    return 30;
  }

  return Math.min(Math.floor(rawValue), 365);
}

function getReminderCutoffDate(days) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  return cutoffDate;
}

function getLimit(value, fallback = 10) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(Math.floor(parsed), 100);
}

function buildAssignmentFilter(query) {
  const filter = {};

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  return filter;
}

function buildPaymentFilter(query) {
  const filter = {};

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  if (query.fromDate || query.toDate) {
    filter.paymentDate = {};
  }

  if (query.fromDate) {
    filter.paymentDate.$gte = new Date(query.fromDate);
  }

  if (query.toDate) {
    const toDate = new Date(query.toDate);
    toDate.setHours(23, 59, 59, 999);
    filter.paymentDate.$lte = toDate;
  }

  return filter;
}

function getTodayDateRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date();
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function getCurrentMonthDateRange() {
  const now = new Date();

  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  start.setHours(0, 0, 0, 0);

  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function applyPeriodFilter(query, filter) {
  const nextFilter = { ...filter };
  const period = query.period || '';

  if (period === 'today') {
    const { start, end } = getTodayDateRange();
    nextFilter.paymentDate = { $gte: start, $lte: end };
    return nextFilter;
  }

  if (period === 'thisMonth') {
    const { start, end } = getCurrentMonthDateRange();
    nextFilter.paymentDate = { $gte: start, $lte: end };
    return nextFilter;
  }

  if (query.fromDate || query.toDate) {
    nextFilter.paymentDate = nextFilter.paymentDate || {};

    if (query.fromDate) {
      nextFilter.paymentDate.$gte = new Date(query.fromDate);
    }

    if (query.toDate) {
      const toDate = new Date(query.toDate);
      toDate.setHours(23, 59, 59, 999);
      nextFilter.paymentDate.$lte = toDate;
    }
  }

  return nextFilter;
}

function buildRelativeTimeLabel(value) {
  if (!value) {
    return 'Recent';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Recent';
  }

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMinutes < 1) {
    return 'Just now';
  }

  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }

  if (diffHours < 24) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  }

  if (diffDays === 1) {
    return 'Yesterday';
  }

  return `${diffDays} days ago`;
}

export async function getDashboardSummary(query) {
  const assignmentFilter = buildAssignmentFilter(query);
  const paymentBaseFilter = buildPaymentFilter(query);
  const paymentFilter = applyPeriodFilter(query, paymentBaseFilter);
  const chartView = query.chartView === 'weekly' ? 'weekly' : 'monthly';
  const reminderDays = getReminderDays(query);
  const reminderCutoffDate = getReminderCutoffDate(reminderDays);

  const [
    assignmentSummary,
    paymentSummary,
    collectionOverview,
    recentTransactionsRaw,
    pendingFeesRaw,
    partialPaymentReminders,
    partialPaymentReminderCount
  ] = await Promise.all([
    getAssignmentDashboardSummary(assignmentFilter),
    getPaymentSummary(paymentFilter),
    getCollectionOverviewReport({
      matchFilter: paymentFilter,
      chartView
    }),
    getRecentTransactionsReport(paymentFilter, 5),
   
    getPendingFeesReport(assignmentFilter, 5),
    getPartialPaymentReminderReport({
      matchFilter: assignmentFilter,
      cutoffDate: reminderCutoffDate,
      limit: 5
    }),
    getPartialPaymentReminderCount({
      matchFilter: assignmentFilter,
      cutoffDate: reminderCutoffDate
    })
  ]);

   

  const recentTransactions = recentTransactionsRaw.map((item) => ({
    id: item.id,
    studentName: item.studentName || 'Unknown Student',
    parentName: item.parentName || '',
    parentContact: item.parentContact || '',
    amount: item.amount || 0,
    className: item.className || 'N/A',
    paymentMode: item.paymentMode || 'N/A',
    paidAtLabel: buildRelativeTimeLabel(item.paymentDate)
  }));

  const pendingFees = pendingFeesRaw.map((item) => ({
    id: item.id,
    studentName: item.studentName || 'Unknown Student',
    className: item.className || 'N/A',
    amountDue: item.amountDue || 0
  }));

  return {
    assignmentSummary,
    paymentSummary,
    collectionOverview,
    recentTransactions,
    pendingFees,
    partialPaymentReminders,
    partialPaymentReminderCount,
    partialPaymentReminderDays: reminderDays
  };
}

export async function getDashboardSummaryLegacy(query) {
  const assignmentFilter = buildAssignmentFilter(query);
  const paymentFilter = buildPaymentFilter(query);

  const [assignmentSummary, paymentSummary] = await Promise.all([
    getAssignmentDashboardSummary(assignmentFilter),
    getPaymentSummary(paymentFilter)
  ]);

  return {
    assignmentSummary,
    paymentSummary
  };
}

export async function getClassWiseCollection(query) {
  const filter = buildPaymentFilter(query);
  return getClassWiseCollectionReport(filter);
}

export async function getSessionWiseCollection(query) {
  const filter = buildPaymentFilter(query);
  return getSessionWiseCollectionReport(filter);
}

export async function getDefaulters(query) {
  const filter = buildAssignmentFilter(query);

  if (query.status) {
    filter.status = query.status;
  }

  return getDefaulterReport(filter, query.studentName?.trim());
}

export async function getPartialPaymentReminders(query) {
  const filter = buildAssignmentFilter(query);
  const reminderDays = getReminderDays(query);
  const cutoffDate = getReminderCutoffDate(reminderDays);
  const limit = getLimit(query.limit, 25);
  const [items, count] = await Promise.all([
    getPartialPaymentReminderReport({
      matchFilter: filter,
      cutoffDate,
      limit
    }),
    getPartialPaymentReminderCount({
      matchFilter: filter,
      cutoffDate
    })
  ]);

  return {
    items,
    count,
    reminderDays
  };
}
