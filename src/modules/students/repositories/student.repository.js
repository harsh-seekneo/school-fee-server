import mongoose from 'mongoose';
import { getStudentFeeSnapshots } from '../../studentFeeAssignments/repositories/studentFeeAssignment.repository.js';
import Student from '../models/student.model.js';
import StudentSequence from '../models/studentSequence.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import PaymentTransaction from '../../payments/models/paymentTransaction.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';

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
  sort,
  skip,
  limit,
  prioritizedIds = [],
}) {
  // -------------------------------
  // 🔹 1. Fetch prioritized students
  // -------------------------------
  let prioritizedStudents = []

  if (prioritizedIds.length > 0) {
    const docs = await Student.find({
      _id: { $in: prioritizedIds },
      ...filter,
    })
      .select(
        'studentId fullName className section parentContact transportOpted profileStatus lastYearBalance classId'
      )
      .populate('classId', 'name section')
      .lean()

    // maintain order
    const map = new Map(docs.map((d) => [String(d._id), d]))
    prioritizedStudents = prioritizedIds
      .map((id) => map.get(id))
      .filter(Boolean)
  }

  const totalPriority = prioritizedStudents.length

  // -------------------------------
  // 🔹 2. Calculate slice for this page
  // -------------------------------
  const start = skip
  const end = skip + limit

  // priority ka slice
  const prioritySlice = prioritizedStudents.slice(start, end)

  // -------------------------------
  // 🔹 3. Remaining slots
  // -------------------------------
  const remainingSlots = limit - prioritySlice.length

  let normalItems = []

  if (remainingSlots > 0) {
    // normal list ka skip adjust karo
    const normalSkip = Math.max(0, skip - totalPriority)

    normalItems = await Student.find({
      ...filter,
      _id: { $nin: prioritizedIds },
    })
      .select(
        'studentId fullName className section parentContact transportOpted profileStatus lastYearBalance classId'
      )
      .populate('classId', 'name section')
      .sort(sort)
      .skip(normalSkip)
      .limit(remainingSlots)
      .lean()
  }

  // -------------------------------
  // 🔹 4. Total count (IMPORTANT)
  // -------------------------------
  const totalNormal = await Student.countDocuments({
    ...filter,
    _id: { $nin: prioritizedIds },
  })

  const total = totalPriority + totalNormal

  // -------------------------------
  // 🔹 5. Final merge
  // -------------------------------
  const finalItems = [...prioritySlice, ...normalItems]

  return {
    items: finalItems,
    total,
  }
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
    paymentStatus: { $in: ['SUCCESS', 'PARTIAL_ALLOCATED', 'UNALLOCATED'] },
  })
    .select('paymentDate amountReceived paymentMode receiptNumber')
    .sort({ paymentDate: -1 })
    .lean()

  return payments.map((item) => ({
    date: item.paymentDate || null,
    amount: Number(item.amountReceived || 0),
    mode: item.paymentMode || '',
    receiptNumber: item.receiptNumber || '',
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