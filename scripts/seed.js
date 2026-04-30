/* eslint-disable no-console */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

import connectDb from '../src/config/db.js';

import User from '../src/modules/users/models/user.model.js';
import Role from '../src/modules/roles/models/role.model.js';
import AcademicSession from '../src/modules/academicSessions/models/academicSession.model.js';
import ClassModel from '../src/modules/classes/models/class.model.js';
import Student from '../src/modules/students/models/student.model.js';
import StudentSequence from '../src/modules/students/models/studentSequence.model.js';
import FeeComponent from '../src/modules/feeComponents/models/feeComponent.model.js';
import FeeStructure from '../src/modules/feeStructures/models/feeStructure.model.js';
import FeeStructureComponent from '../src/modules/feeStructures/models/feeStructureComponent.model.js';
import StudentFeeAssignment from '../src/modules/studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../src/modules/studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import Discount from '../src/modules/discounts/models/discount.model.js';
import StudentDiscountApplication from '../src/modules/discounts/models/studentDiscountApplication.model.js';
import PaymentTransaction from '../src/modules/payments/models/paymentTransaction.model.js';
import PaymentAllocation from '../src/modules/payments/models/paymentAllocation.model.js';
import Installment from '../src/modules/studentFeeAssignments/models/installment.model.js';
import SchoolSetting from '../src/modules/settings/models/schoolSetting.model.js';
import { permissions } from '../src/common/constants/permission.constants.js';

const shouldDrop = process.argv.includes('--drop');

const seedMeta = {
  adminPassword: 'Admin@12345',
  accountantPassword: 'Accountant@12345',
  staffPassword: 'Staff@12345'
};

function ensureNonProduction() {
  const dbUri = process.env.MONGODB_URI || '';
  const nodeEnv = process.env.NODE_ENV || 'development';

  const looksLikeProd =
    nodeEnv === 'production' ||
    /prod/i.test(dbUri) ||
    /mongodb\\+srv/i.test(dbUri);

  if (looksLikeProd && !process.env.ALLOW_SEED_IN_PRODUCTION) {
    throw new Error(
      'Seeding blocked: production-like environment detected. Set ALLOW_SEED_IN_PRODUCTION=true only if intentional.'
    );
  }
}

function nowPlusDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function receiptNumber(index) {
  const year = new Date().getFullYear();
  return `RCPT-${year}-${String(index + 1).padStart(6, '0')}`;
}

async function resetCollections() {
  const collections = [
    PaymentAllocation,
    PaymentTransaction,
    StudentDiscountApplication,
    Discount,
    Installment,
    StudentFeeAssignmentComponent,
    StudentFeeAssignment,
    FeeStructureComponent,
    FeeStructure,
    FeeComponent,
    Student,
    StudentSequence,
    ClassModel,
    AcademicSession,
    User,
    Role,
    SchoolSetting
  ];

  for (const model of collections) {
    await model.deleteMany({});
  }
}

async function seedRoles() {
  const roleDocs = [
    {
      name: 'ADMIN',
      permissions: ['*'],
      isActive: true
    },
    {
      name: 'ACCOUNTANT',
      permissions: [
        permissions.students.read,
        permissions.classes.read,
        permissions.academicSessions.read,
        permissions.feeComponents.read,
        permissions.feeStructures.read,
        permissions.payments.create,
        permissions.payments.read,
        permissions.payments.reverse,
        permissions.reports.read,
        permissions.settings.read
      ],
      isActive: true
    },
    {
      name: 'STAFF',
      permissions: [
        permissions.students.read,
        permissions.reports.read
      ],
      isActive: true
    }
  ];

  const result = {};

  for (const role of roleDocs) {
    const doc = await Role.findOneAndUpdate(
      { name: role.name },
      { $set: role },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    result[role.name] = doc;
  }

  return result;
}

async function seedUsers(roles) {
  const users = [
    {
      fullName: 'Admin User',
      email: 'admin@school.com',
      phone: '9999999991',
      password: seedMeta.adminPassword,
      roleId: roles.ADMIN._id
    },
    {
      fullName: 'Accounts Manager',
      email: 'accountant@school.com',
      phone: '9999999992',
      password: seedMeta.accountantPassword,
      roleId: roles.ACCOUNTANT._id
    },
    {
      fullName: 'School Staff',
      email: 'staff@school.com',
      phone: '9999999993',
      password: seedMeta.staffPassword,
      roleId: roles.STAFF._id
    }
  ];

  const result = {};

  for (const item of users) {
    const passwordHash = await bcrypt.hash(item.password, 12);

    const doc = await User.findOneAndUpdate(
      { email: item.email },
      {
        $set: {
          fullName: item.fullName,
          email: item.email,
          phone: item.phone,
          passwordHash,
          roleId: item.roleId,
          isActive: true,
          lastLoginAt: null
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    result[item.email] = doc;
  }

  return result;
}

async function seedAcademicSessions() {
  const currentYear = new Date().getFullYear();

  const sessionDocs = [
    {
      name: `${currentYear}-${currentYear + 1}`,
      code: `AY${currentYear}${currentYear + 1}`,
      startDate: new Date(`${currentYear}-04-01`),
      endDate: new Date(`${currentYear + 1}-03-31`),
      isCurrent: true,
      status: 'ACTIVE'
    },
    {
      name: `${currentYear - 1}-${currentYear}`,
      code: `AY${currentYear - 1}${currentYear}`,
      startDate: new Date(`${currentYear - 1}-04-01`),
      endDate: new Date(`${currentYear}-03-31`),
      isCurrent: false,
      status: 'CLOSED'
    }
  ];

  const result = {};

  for (const item of sessionDocs) {
    const doc = await AcademicSession.findOneAndUpdate(
      { code: item.code },
      { $set: item },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    result[item.code] = doc;
  }

  return result;
}

async function seedClasses(currentSessionId) {
  const classSeed = [
    { name: 'Class 6', sections: ['A', 'B', 'C'] },
    { name: 'Class 7', sections: ['A', 'B', 'C'] },
    { name: 'Class 8', sections: ['A', 'B', 'C'] },
    { name: 'Class 9', sections: ['A', 'B', 'C'] },
    { name: 'Class 10', sections: ['A', 'B', 'C'] },
    { name: 'Class 11', sections: ['A', 'B'] }
  ];

  const docs = [];

  for (let i = 0; i < classSeed.length; i += 1) {
    const item = classSeed[i];

    const sections = item.sections.map((sec, index) => ({
      name: sec,
      displayOrder: index + 1,
      isActive: true
    }));

    const doc = await ClassModel.findOneAndUpdate(
      { name: item.name, academicSessionId: currentSessionId },
      {
        $set: {
          name: item.name,
          sections,
          displayOrder: i + 1,
          academicSessionId: currentSessionId,
          isActive: true
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    docs.push(doc);
  }

  return docs;
}

async function seedStudents(currentSession, classDocs) {
  const maleFirstNames = [
    'Aarav', 'Vihaan', 'Arjun', 'Kabir', 'Reyansh', 'Aditya', 'Ishaan',
    'Rohan', 'Vivaan', 'Siddharth', 'Pranav', 'Dhruv', 'Karan', 'Nikhil',
    'Ansh', 'Yash', 'Ritesh', 'Mohit', 'Shubham', 'Akash'
  ];

  const femaleFirstNames = [
    'Diya', 'Ananya', 'Myra', 'Sara', 'Priya', 'Sneha', 'Pooja', 'Riya',
    'Kavya', 'Nisha', 'Shreya', 'Tanvi', 'Khushi', 'Aisha', 'Divya',
    'Meera', 'Swati', 'Anjali', 'Neha', 'Ruhi'
  ];

  const lastNames = [
    'Sharma', 'Patel', 'Kumar', 'Singh', 'Reddy', 'Nair', 'Joshi',
    'Mehta', 'Verma', 'Gupta', 'Mishra', 'Tiwari', 'Yadav', 'Pandey',
    'Srivastava', 'Chaudhary', 'Agarwal', 'Dubey', 'Shukla', 'Tripathi'
  ];

  const parentFirstNames = [
    'Rajesh', 'Suresh', 'Mahesh', 'Ramesh', 'Dinesh', 'Naresh', 'Mukesh',
    'Ganesh', 'Umesh', 'Lokesh', 'Vikas', 'Sanjay', 'Ajay', 'Vijay',
    'Ravi', 'Anil', 'Sunil', 'Kapil', 'Deepak', 'Manoj'
  ];

  const motherFirstNames = [
    'Sunita', 'Anita', 'Kavita', 'Savita', 'Geeta', 'Seema', 'Rekha',
    'Usha', 'Asha', 'Nisha', 'Poonam', 'Shobha', 'Lata', 'Manju',
    'Saroj', 'Pushpa', 'Kiran', 'Meena', 'Kamla', 'Radha'
  ];

  const cities = ['Varanasi', 'Prayagraj', 'Lucknow', 'Agra', 'Kanpur', 'Meerut'];
  const states = ['Uttar Pradesh'];

  const students = [];

  for (let i = 1; i <= 40; i += 1) {
    const classDoc = classDocs[(i - 1) % classDocs.length];
    const gender = i % 2 === 0 ? 'FEMALE' : 'MALE';
    const firstName = gender === 'MALE'
      ? maleFirstNames[(i - 1) % maleFirstNames.length]
      : femaleFirstNames[(i - 1) % femaleFirstNames.length];
    const lastName = lastNames[(i - 1) % lastNames.length];
    const fullName = `${firstName} ${lastName}`;

    const parentFirstName = parentFirstNames[(i - 1) % parentFirstNames.length];
    const motherFirstName = motherFirstNames[(i - 1) % motherFirstNames.length];
    const parentName = `${parentFirstName} ${lastName}`;
    const motherName = `${motherFirstName} ${lastName}`;

    const studentId = `STU${String(i).padStart(4, '0')}`;
    const admissionNumber = `ADM${String(1000 + i)}`;
    const rollNumber = `${i}`;
    const section = randomFrom(classDoc.sections);

    const doc = await Student.findOneAndUpdate(
      { studentId },
      {
        $set: {
          studentId,
          admissionNumber,
          rollNumber,
          fullName,
          gender,
          dateOfBirth: new Date(2010, (i % 12), (i % 28) + 1),
          admissionDate: new Date(currentSession.startDate),
          academicSessionId: currentSession._id,
          classId: classDoc._id,
          className: classDoc.name,
          section: section.name,
          batchYear: new Date().getFullYear(),
          transportRouteCode: i % 3 === 0 ? `R-${i}` : '',
          transportOpted: i % 3 === 0,
          lastYearBalance: i % 4 === 0 ? 2000 : 0,
          profileStatus: 'ACTIVE',
          parentName,
          motherName,
          parentContact: `98${String(10000000 + i).slice(-8)}`,
          motherContact: `97${String(10000000 + i).slice(-8)}`,
          addressLine: `Street ${i}`,
          city: randomFrom(cities),
          state: randomFrom(states),
          postalCode: `221${String(100 + i).slice(-3)}`,
          isActive: true
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    students.push(doc);
  }

  return students;
}

async function seedFeeComponents() {
  const components = [
    {
      code: 'TUITION',
      name: 'Tuition Fee',
      defaultAmount: 25000,
      category: 'TUITION',
      recurrenceType: 'MONTHLY',
      isOptional: false,
      isActive: true
    },
    {
      code: 'ADMISSION',
      name: 'Admission Fee',
      defaultAmount: 5000,
      category: 'ADMISSION',
      recurrenceType: 'ONE_TIME',
      isOptional: false,
      isActive: true
    },
    {
      code: 'EXAM',
      name: 'Exam Fee',
      defaultAmount: 3000,
      category: 'EXAM',
      recurrenceType: 'QUARTERLY',
      isOptional: false,
      isActive: true
    },
    {
      code: 'TRANSPORT',
      name: 'Transport Fee',
      defaultAmount: 4000,
      category: 'TRANSPORT',
      recurrenceType: 'MONTHLY',
      isOptional: true,
      isActive: true
    },
    {
      code: 'FINE',
      name: 'Fine',
      defaultAmount: 0,
      category: 'FINE',
      recurrenceType: 'ONE_TIME',
      isOptional: true,
      isActive: true
    },
    {
      code: 'SPORTS',
      name: 'Sports Fee',
      defaultAmount: 2000,
      category: 'SPORTS',
      recurrenceType: 'ONE_TIME',
      isOptional: true,
      isActive: true
    }
  ];

  const result = {};

  for (const item of components) {
    const doc = await FeeComponent.findOneAndUpdate(
      { code: item.code },
      { $set: item },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    console.log(doc);

    result[item.code] = doc;
  }

  return result;
}

async function seedFeeStructures(currentSession, classDocs, feeComponents, adminUserId) {
  const structures = [];

  for (const classDoc of classDocs) {
    // ✅ One fee structure per class, not per section
    const code = `${classDoc.name.replace(/\\s+/g, '').toUpperCase()}-${currentSession.code}`;

    const baseItems = [
      {
        feeComponentId: feeComponents.TUITION._id,
        componentName: 'Tuition Fee',
        amount: 25000
      },
      {
        feeComponentId: feeComponents.ADMISSION._id,
        componentName: 'Admission Fee',
        amount: 5000
      },
      {
        feeComponentId: feeComponents.EXAM._id,
        componentName: 'Exam Fee',
        amount: 3000
      }
    ];

    const totalAmount = baseItems.reduce((sum, item) => sum + item.amount, 0);

    const structureDoc = await FeeStructure.findOneAndUpdate(
      { code },
      {
        $set: {
          name: `${classDoc.name} Fee Structure`, // ✅ No section in name
          code,
          academicSessionId: currentSession._id,
          applicabilityType: 'CLASS',
          classId: classDoc._id,
          studentIds: [],
          frequency: 'MONTHLY',
          installmentAllowed: true,
          installmentCount: 3,
          dueDate: nowPlusDays(15),
          totalAmount,
          status: 'ACTIVE',
          notes: 'Seeded fee structure',
          createdBy: adminUserId
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await FeeStructureComponent.deleteMany({ feeStructureId: structureDoc._id });

    const componentPayloads = baseItems.map((item, index) => ({
      feeStructureId: structureDoc._id,
      feeComponentId: item.feeComponentId,
      componentName: item.componentName,
      amount: item.amount,
      displayOrder: index + 1,
      isOptional: false
    }));

    await FeeStructureComponent.insertMany(componentPayloads);

    structures.push(structureDoc);
  }

  return structures;
}

async function seedAssignments(
  currentSession,
  students,
  classDocs,
  feeStructures,
  feeComponents,
  adminUserId
) {
  const assignments = [];
  const assignmentComponents = [];
  const installments = [];

  for (let i = 0; i < students.length; i += 1) {
    const student = students[i];
    const classDoc = classDocs.find((item) => String(item._id) === String(student.classId));
    const feeStructure = feeStructures.find(item =>
      item.applicabilityType === 'STUDENT'
        ? item.studentIds?.some(id => String(id) === String(student._id))
        : String(item.classId) === String(classDoc._id)
    );

    const baseTuition = 25000;
    const baseAdmission = 5000;
    const baseExam = 3000;
    const lastYearBalance = student.lastYearBalance || 0;
    const grossAmount = baseTuition + baseAdmission + baseExam + lastYearBalance;
    const discountAmount = i % 5 === 0 ? 2000 : 0;
    const fineAmount = i % 6 === 0 ? 500 : 0;
    const netAmount = grossAmount - discountAmount + fineAmount;
    const amountPaid = i % 4 === 0 ? netAmount : i % 3 === 0 ? Math.floor(netAmount * 0.5) : 0;
    const amountDue = netAmount - amountPaid;

    const status =
      amountDue <= 0
        ? 'PAID'
        : amountPaid > 0
          ? 'PARTIAL'
          : 'PENDING';

    const assignmentDoc = await StudentFeeAssignment.findOneAndUpdate(
      {
        studentId: student._id,
        academicSessionId: currentSession._id,
        feeStructureId: feeStructure._id
      },
      {
        $set: {
          academicSessionId: currentSession._id,
          studentId: student._id,
          classId: classDoc._id,
          feeStructureId: feeStructure._id,
          assignmentSource: 'CLASS_STRUCTURE',
          assignedOn: new Date(),
          dueDate: nowPlusDays(20),
          lastYearBalance,
          grossAmount,
          discountAmount,
          fineAmount,
          netAmount,
          amountPaid,
          amountDue,
          paymentProgressPercent: netAmount > 0 ? Math.round((amountPaid / netAmount) * 100) : 0,
          status,
          lastPaymentDate: amountPaid > 0 ? new Date() : null,
          createdBy: adminUserId
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await StudentFeeAssignmentComponent.deleteMany({ assignmentId: assignmentDoc._id });
    await Installment.deleteMany({ assignmentId: assignmentDoc._id });

    const componentSeed = [
      {
        feeComponentId: feeComponents.TUITION._id,
        feeComponentCode: 'TUITION',
        componentName: 'Tuition Fee',
        baseAmount: baseTuition,
        discountAmount: discountAmount > 0 ? 1500 : 0,
        fineAmount: 0
      },
      {
        feeComponentId: feeComponents.ADMISSION._id,
        feeComponentCode: 'ADMISSION',
        componentName: 'Admission Fee',
        baseAmount: baseAdmission,
        discountAmount: discountAmount > 0 ? 500 : 0,
        fineAmount: 0
      },
      {
        feeComponentId: feeComponents.EXAM._id,
        feeComponentCode: 'EXAM',
        componentName: 'Exam Fee',
        baseAmount: baseExam,
        discountAmount: 0,
        fineAmount
      }
    ];

    const createdComponents = [];

    for (const item of componentSeed) {
      const componentDiscount = item.discountAmount || 0;
      const componentFine = item.fineAmount || 0;
      const componentNet = item.baseAmount - componentDiscount + componentFine;

      let componentPaid = 0;
      if (amountPaid >= componentNet) {
        componentPaid = componentNet;
      } else if (amountPaid > 0) {
        componentPaid = Math.min(componentNet, Math.floor(amountPaid / componentSeed.length));
      }

      const componentDue = componentNet - componentPaid;
      const componentStatus =
        componentDue <= 0
          ? 'PAID'
          : componentPaid > 0
            ? 'PARTIAL'
            : 'PENDING';

      const componentDoc = await StudentFeeAssignmentComponent.create({
        assignmentId: assignmentDoc._id,
        feeComponentId: item.feeComponentId,
        componentName: item.componentName,
        baseAmount: item.baseAmount,
        discountAmount: componentDiscount,
        fineAmount: componentFine,
        netAmount: componentNet,
        amountPaid: componentPaid,
        amountDue: componentDue,
        status: componentStatus
      });

      createdComponents.push(componentDoc);
      assignmentComponents.push(componentDoc);
    }

    const installmentAmount = Math.round(netAmount / 3);

    for (let installmentNo = 1; installmentNo <= 3; installmentNo += 1) {
      const paidPerInstallment =
        amountPaid >= installmentAmount * installmentNo
          ? installmentAmount
          : amountPaid > installmentAmount * (installmentNo - 1)
            ? amountPaid - installmentAmount * (installmentNo - 1)
            : 0;

      const amountDueInstallment = Math.max(installmentAmount - paidPerInstallment, 0);

      const installmentStatus =
        amountDueInstallment <= 0
          ? 'PAID'
          : paidPerInstallment > 0
            ? 'PARTIAL'
            : 'PENDING';

      const installmentDoc = await Installment.create({
        assignmentId: assignmentDoc._id,
        installmentNo,
        title: `Installment ${installmentNo}`,
        dueDate: nowPlusDays(installmentNo * 30),
        amount: installmentAmount,
        amountPaid: Math.max(paidPerInstallment, 0),
        amountDue: amountDueInstallment,
        status: installmentStatus
      });

      installments.push(installmentDoc);
    }

    assignments.push({
      assignment: assignmentDoc,
      components: createdComponents
    });
  }

  return { assignments, assignmentComponents, installments };
}

async function seedDiscounts(currentSession, classDocs, students, adminUserId) {
  const classDiscount = await Discount.findOneAndUpdate(
    { code: 'CLASS9A-DISC-10' },
    {
      $set: {
        name: 'Class 9-A Merit Discount',
        code: 'CLASS9A-DISC-10',
        academicSessionId: currentSession._id,
        targetType: 'CLASS',
        classId: classDocs[2]?._id || null,
        studentId: null,
        scopeType: 'FULL_ASSIGNMENT',
        feeComponentId: null,
        discountType: 'PERCENTAGE',
        value: 10,
        maxDiscountAmount: 3000,
        priority: 1,
        startDate: new Date(),
        endDate: nowPlusDays(120),
        isActive: true,
        status: 'ACTIVE',
        createdBy: adminUserId
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const studentDiscount = await Discount.findOneAndUpdate(
    { code: 'STUDENT-SPECIAL-2000' },
    {
      $set: {
        name: 'Special Student Discount',
        code: 'STUDENT-SPECIAL-2000',
        academicSessionId: currentSession._id,
        targetType: 'STUDENT',
        classId: null,
        studentId: students[0]?._id || null,
        scopeType: 'FULL_ASSIGNMENT',
        feeComponentId: null,
        discountType: 'FLAT',
        value: 2000,
        maxDiscountAmount: 2000,
        priority: 1,
        startDate: new Date(),
        endDate: nowPlusDays(60),
        isActive: true,
        status: 'ACTIVE',
        createdBy: adminUserId
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return { classDiscount, studentDiscount };
}

async function seedDiscountApplications(currentSession, seededAssignments, discounts, adminUserId) {
  const firstAssignment = seededAssignments[0]?.assignment;

  if (!firstAssignment) {
    return [];
  }

  await StudentDiscountApplication.deleteMany({
    assignmentId: firstAssignment._id
  });

  const application = await StudentDiscountApplication.create({
    academicSessionId: currentSession._id,
    studentId: firstAssignment.studentId,
    assignmentId: firstAssignment._id,
    discountId: discounts.studentDiscount._id,
    feeComponentId: null,
    appliedScope: 'ASSIGNMENT',
    discountAmount: 2000,
    appliedOn: new Date(),
    remarks: 'Seeded discount application',
    createdBy: adminUserId
  });

  return [application];
}

async function seedPayments(currentSession, students, accountantUserId, seededAssignments) {
  await PaymentAllocation.deleteMany({});
  await PaymentTransaction.deleteMany({});

  const payments = [];
  let receiptIndex = 0;

  for (let i = 0; i < Math.min(20, seededAssignments.length); i += 1) {
    const seeded = seededAssignments[i];
    const assignment = seeded.assignment;
    const student = students.find((item) => String(item._id) === String(assignment.studentId));

    if (!student) {
      continue;
    }

    const amountReceived = assignment.amountPaid > 0 ? assignment.amountPaid : 0;
    if (amountReceived <= 0) {
      continue;
    }

    const amountAllocated = amountReceived;
    const amountUnallocated = 0;

    const paymentStatus =
      amountUnallocated > 0
        ? 'PARTIAL_ALLOCATED'
        : 'SUCCESS';

    const payment = await PaymentTransaction.create({
      receiptNumber: receiptNumber(receiptIndex),
      academicSessionId: currentSession._id,
      studentId: student._id,
      classId: student.classId,
      paymentDate: nowPlusDays(-(i + 1)),
      paymentMode: i % 2 === 0 ? 'UPI' : 'CASH',
      transactionId: `TXN${Date.now()}${i}`,
      referenceNumber: `REF${1000 + i}`,
      amountReceived,
      amountAllocated,
      amountUnallocated,
      paymentStatus,
      collectedBy: accountantUserId,
      notes: 'Seeded payment transaction'
    });

    receiptIndex += 1;
    payments.push(payment);

    const components = seeded.components || [];
    let remaining = amountAllocated;

    for (const component of components) {
      if (remaining <= 0) break;

      const allocatable = Math.min(component.netAmount, remaining);

      await PaymentAllocation.create({
        paymentTransactionId: payment._id,
        assignmentId: assignment._id,
        assignmentComponentId: component._id,
        allocatedAmount: allocatable,
        allocationType: allocatable === component.netAmount ? 'FULL' : 'PARTIAL',
        allocatedOn: payment.paymentDate,
        createdBy: accountantUserId
      });

      remaining -= allocatable;
    }
  }

  return payments;
}

async function seedSchoolSettings() {
  return SchoolSetting.findOneAndUpdate(
    { schoolCode: 'APS001' },
    {
      $set: {
        schoolName: 'Akshara Public School',
        schoolCode: 'APS001',
        logoUrl: '',
        contactEmail: 'accounts@akshara.edu.in',
        contactPhone: '9876543210',
        address: 'Lucknow, Uttar Pradesh, India',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        receiptPrefix: 'APS-RCPT',

        // ✅ STAFF add karo
        permissions: [
          {
            role: 'ADMIN',
            access: {
              feeStructure: 'full',
              studentManagement: 'full',
              feeCollection: 'full',
              reports: 'full'
            }
          },
          {
            role: 'ACCOUNTANT',
            access: {
              feeStructure: 'none',
              studentManagement: 'full',
              feeCollection: 'full',
              reports: 'view'
            }
          },
          {
            role: 'STAFF',
            access: {
              feeStructure: 'none',
              studentManagement: 'view',
              feeCollection: 'none',
              reports: 'view'
            }
          }
        ]
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function printSummary(summary) {
  console.log('\\n✅ Seeding completed successfully\\n');
  console.table(summary);
  console.log('\\n🔐 Seeded login users');
  console.table([
    { email: 'admin@school.com', password: seedMeta.adminPassword, role: 'ADMIN' },
    { email: 'accountant@school.com', password: seedMeta.accountantPassword, role: 'ACCOUNTANT' },
    { email: 'staff@school.com', password: seedMeta.staffPassword, role: 'STAFF' }
  ]);
}

async function seed() {
  ensureNonProduction();
  await connectDb();

  if (shouldDrop) {
    console.log('⚠ Dropping seeded collections...');
    await resetCollections();
  }

  const roles = await seedRoles();
  const users = await seedUsers(roles);
  const sessions = await seedAcademicSessions();
  const currentSession = Object.values(sessions).find((item) => item.isCurrent);
  const classDocs = await seedClasses(currentSession._id);
  const students = await seedStudents(currentSession, classDocs);
  const feeComponents = await seedFeeComponents();
  const feeStructures = await seedFeeStructures(
    currentSession,
    classDocs,
    feeComponents,
    users['admin@school.com']._id
  );
  const { assignments } = await seedAssignments(
    currentSession,
    students,
    classDocs,
    feeStructures,
    feeComponents,
    users['admin@school.com']._id
  );
  const discounts = await seedDiscounts(
    currentSession,
    classDocs,
    students,
    users['admin@school.com']._id
  );
  await seedDiscountApplications(
    currentSession,
    assignments,
    discounts,
    users['admin@school.com']._id
  );
  const payments = await seedPayments(
    currentSession,
    students,
    users['accountant@school.com']._id,
    assignments
  );
  await seedSchoolSettings();

  await printSummary({
    roles: await Role.countDocuments(),
    users: await User.countDocuments(),
    academicSessions: await AcademicSession.countDocuments(),
    classes: await ClassModel.countDocuments(),
    students: await Student.countDocuments(),
    feeComponents: await FeeComponent.countDocuments(),
    feeStructures: await FeeStructure.countDocuments(),
    feeStructureComponents: await FeeStructureComponent.countDocuments(),
    studentFeeAssignments: await StudentFeeAssignment.countDocuments(),
    assignmentComponents: await StudentFeeAssignmentComponent.countDocuments(),
    installments: await Installment.countDocuments(),
    discounts: await Discount.countDocuments(),
    discountApplications: await StudentDiscountApplication.countDocuments(),
    paymentTransactions: payments.length,
    paymentAllocations: await PaymentAllocation.countDocuments(),
    schoolSettings: await SchoolSetting.countDocuments()
  });

  await mongoose.connection.close();
  console.log("complete seeding");

  process.exit(0);
}

seed().catch(async (error) => {
  console.error('\\n❌ Seeding failed');
  console.error(error);
  await mongoose.connection.close();
  process.exit(1);
});