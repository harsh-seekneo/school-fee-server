import PaymentTransaction from '../models/paymentTransaction.model.js';
import PaymentAllocation from '../models/paymentAllocation.model.js';

export async function createPaymentTransaction(payload, options = {}) {
  return PaymentTransaction.create([payload], options).then((docs) => docs[0]);
}

export async function createPaymentAllocations(payloads, options = {}) {
  if (!payloads.length) {
    return [];
  }

  return PaymentAllocation.insertMany(payloads, options);
}

export async function getPaymentTransactionById(paymentTransactionId) {
  return PaymentTransaction.findById(paymentTransactionId)
    .populate('academicSessionId')
    .populate('studentId')
    .populate('classId')
    .populate('collectedBy')
    .populate('reversedBy');
}

export async function getPayments({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    PaymentTransaction.find(filter)
      .populate('academicSessionId')
      .populate('studentId')
      .populate('classId')
      .populate('collectedBy')
      .populate('reversedBy')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    PaymentTransaction.countDocuments(filter)
  ]);

  return { items, total };
}

export async function updatePaymentTransactionById(paymentTransactionId, payload, options = {}) {
  return PaymentTransaction.findByIdAndUpdate(paymentTransactionId, payload, {
    new: true,
    runValidators: true,
    ...options
  })
    .populate('academicSessionId')
    .populate('studentId')
    .populate('classId')
    .populate('collectedBy')
    .populate('reversedBy');
}

export async function getPaymentAllocations(filter) {
  return PaymentAllocation.find(filter)
    .populate('paymentTransactionId')
    .populate('assignmentId')
    .populate('assignmentComponentId')
    .populate('createdBy')
    .sort({ allocatedOn: 1, createdAt: 1 });
}

export async function deletePaymentAllocations(filter, options = {}) {
  return PaymentAllocation.deleteMany(filter, options);
}

export async function getLatestReceiptLike(prefix) {
  return PaymentTransaction.findOne({
    receiptNumber: new RegExp(`^${prefix}`)
  }).sort({ createdAt: -1 });
}
