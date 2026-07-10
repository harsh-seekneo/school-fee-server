import mongoose from 'mongoose';
import { StatusCodes } from 'http-status-codes';

import AppError from '../../../common/errors/app.error.js';
import { getPagination, buildPaginationMeta } from '../../../common/utils/pagination.js';
import { buildSort, escapeRegex } from '../../../common/utils/query.js';
import {
  assignmentStatuses,
  feeStructureApplicabilityTypes,
  feeStructureStatuses
} from '../../../common/constants/enum.constants.js';

import { getAcademicSessionById, getCurrentAcademicSession } from '../../academicSessions/repositories/academicSession.repository.js';
import { getClassById } from '../../classes/repositories/class.repository.js';
import { getStudentById, getStudentIdsByFilter } from '../../students/repositories/student.repository.js';
import { getFeeComponentById } from '../../feeComponents/repositories/feeComponent.repository.js';
import { getFeeStructureComponentsByStructureId } from '../repositories/feeStructureComponent.repository.js';

import {
  createFeeStructure as createFeeStructureRecord,
  getFeeStructureById as getFeeStructureByIdRecord,
  getFeeStructureByCode,
  getFeeStructures as getFeeStructureRecords,
  updateFeeStructureById,
  deleteFeeStructureById
} from '../repositories/feeStructure.repository.js';
import { createFeeStructureComponents, deleteFeeStructureComponentsByStructureId } from '../repositories/feeStructureComponent.repository.js';
import {
  assignFeesToNewStudent,
  syncAssignmentComponentsWithStructure
} from '../../studentFeeAssignments/services/studentFeeAssignment.service.js';
import Student from '../../students/models/student.model.js';
import FeeComponent from '../../feeComponents/models/feeComponent.model.js';
import StudentFeeAssignment from '../../studentFeeAssignments/models/studentFeeAssignment.model.js';
import StudentFeeAssignmentComponent from '../../studentFeeAssignments/models/studentFeeAssignmentComponent.model.js';
import StudentDiscountApplication from '../../discounts/models/studentDiscountApplication.model.js';
import { getActiveDiscountsForStudent, getStudentDiscountApplications } from '../../discounts/repositories/discount.repository.js';
import FeeStructure from '../models/feeStructure.model.js';
import FeeStructureComponent from '../models/feeStructureComponent.model.js';
import PaymentAllocation from '../../payments/models/paymentAllocation.model.js';
import { archiveTrashRecord } from '../../trash/services/trash.service.js';

async function validateApplicability(payload) {
  if (payload.applicabilityType === feeStructureApplicabilityTypes.CLASS) {
    if (!payload.classId) {
      throw new AppError('classId is required for CLASS applicability', StatusCodes.BAD_REQUEST);
    }

    if (payload.studentId) {
      throw new AppError('studentId must be empty for CLASS applicability', StatusCodes.BAD_REQUEST);
    }
  }

  if (payload.applicabilityType === feeStructureApplicabilityTypes.STUDENT) {
    if (!payload.studentId) {
      throw new AppError('studentId is required for STUDENT applicability', StatusCodes.BAD_REQUEST);
    }
  }
}

async function resolveStudentIds(payload, currentSession) {
  // CLASS type me studentIds irrelevant hain
  if (payload.applicabilityType !== feeStructureApplicabilityTypes.STUDENT) {
    return [];
  }

  const selection = payload.studentSelection;

  // ── Backward compatibility: agar purana format aa gaya (plain studentIds array)
  if (!selection) {
    return Array.isArray(payload.studentIds) ? payload.studentIds : [];
  }

  // ── IDS mode — direct array
  if (selection.mode === 'IDS') {
    return Array.isArray(selection.studentIds) ? selection.studentIds : [];
  }

  // ── FILTER mode — DB se fetch karo
  if (selection.mode === 'FILTER') {
  const filters = selection.filters ?? {};

  const ids = await getStudentIdsByFilter({
    search:             filters.search        ?? '',
    classId:            filters.classId       ?? '',
    transport:          filters.transport     ?? '',
    gender:             filters.gender        ?? '',
    batch:              filters.batch         ?? '',
    admissionYear:      filters.admissionYear ?? '',   // ← ADD
    academicSessionId:  String(currentSession._id),
    excludedStudentIds: selection.excludedStudentIds ?? [],
  });

    if (ids.length === 0) {
      throw new AppError(
        'No matching students found for the given filters.',
        StatusCodes.BAD_REQUEST
      );
    }

    return ids;
  }

  // Unknown mode — safe fallback
  return [];
}

function normalizeStudentSelection(selection, resolvedStudentIds = []) {
  if (!selection) return null;

  const filters = selection.filters ?? {};

  return {
    mode: 'IDS',
    filters: {
      search: filters.search ?? '',
      classId: filters.classId ?? '',
      transport: filters.transport ?? '',
      gender: filters.gender ?? '',
      batch: filters.batch ?? '',
      admissionYear: filters.admissionYear ?? '',
    },
    excludedStudentIds: [],
    selectedCount: resolvedStudentIds.length,
  };
}

async function validateRelations(payload) {
  const academicSession = await getAcademicSessionById(payload.academicSessionId);

  // if (!academicSession) {
  //   throw new AppError('Academic session not found', StatusCodes.BAD_REQUEST);
  // }

  if (payload.classId) {
    const classItem = await getClassById(payload.classId);

    if (!classItem) {
      throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
    }

    // if (classItem.academicSessionId._id.toString() !== payload.academicSessionId) {
    //   throw new AppError('Class does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
    // }
  }

  if (payload.studentId) {
    const student = await getStudentById(payload.studentId);

    if (!student) {
      throw new AppError('Student not found', StatusCodes.BAD_REQUEST);
    }

    if (student.academicSessionId._id.toString() !== payload.academicSessionId) {
      throw new AppError('Student does not belong to the selected academic session', StatusCodes.BAD_REQUEST);
    }

    if (payload.classId && student.classId._id.toString() !== payload.classId) {
      throw new AppError('studentId and classId mismatch', StatusCodes.BAD_REQUEST);
    }
  }
}

async function buildSectionsWithComponents(sectionsData) {
  const sections = [];

  for (const [sectionIndex, section] of sectionsData?.entries()) {
    const builtComponents = [];

    for (const [componentIndex, item] of section.components?.entries()) {
      const feeComponent = await getFeeComponentById(item.feeComponentId);

      if (!feeComponent || !feeComponent.isActive) {
        throw new AppError(
          `Fee component not found or inactive in section ${section.name} at item ${componentIndex + 1}`,
          StatusCodes.BAD_REQUEST
        );
      }

      builtComponents.push({
        feeComponentId: feeComponent._id,
        componentName: feeComponent.name,
        amount: Number(item.amount),
        displayOrder: typeof item.displayOrder === 'number' ? item.displayOrder : componentIndex,
        isOptional: typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional
      });
    }

    sections.push({
      name: section.name,
      displayOrder: typeof section.displayOrder === 'number' ? section.displayOrder : sectionIndex,
      components: builtComponents
    });
  }

  return sections;
}

function calculateTotalAmount(sections) {
  return sections.reduce((total, section) => {
    const sectionTotal = section.components.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return total + sectionTotal;
  }, 0);
}

async function autoAssignFeeStructureToStudents(feeStructure, academicSession, authUser, resolvedStudentIds = []) {

  // CLASS type — us class ke saare active students
  if (feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS) {
    const students = await Student.find({
      classId:          feeStructure.classId,
      academicSessionId: academicSession._id,
      isActive:         true,
    }).lean();

    if (students.length === 0) {
      console.info(`[autoAssign] No students found for class ${feeStructure.classId}`);
      return;
    }

    const classItem = await getClassById(feeStructure.classId);

    for (const student of students) {
      try {
        await assignFeesToNewStudent({ student, classItem, academicSession });
      } catch (err) {
        console.error(`[autoAssign] Failed for student ${student.studentId}:`, err.message);
      }
    }

    console.info(`[autoAssign] ✅ CLASS structure assigned to ${students.length} students`);
  }

  // STUDENT type — sirf woh specific students
   if (feeStructure.applicabilityType === feeStructureApplicabilityTypes.STUDENT) {
   if (!resolvedStudentIds.length) {
      console.info('[autoAssign] No student IDs to assign.');
      return;
    }
    let successCount = 0;
    let failCount    = 0;

  for (const studentId of resolvedStudentIds) {
    try {
      const student = await getStudentById(studentId);
      if (!student || !student.isActive) continue;

      // ✅ classId properly extract karo — populated ya raw dono handle
      const rawClassId = student.classId?._id ?? student.classId;
      const classItem  = await getClassById(rawClassId);
      if (!classItem) continue;

      // ✅ assignFeesToNewStudent — ab yeh STUDENT structure bhi
      //    additionalStructures mein dhundh ke merge karega automatically
      await assignFeesToNewStudent({ student, classItem, academicSession });

    } catch (err) {
      console.error(`[autoAssign] Failed for student ${studentId}:`, err.message);
    }
  }

  console.info(`[autoAssign] ✅ STUDENT structure assigned to ${feeStructure.studentIds.length} students`);
}
}

async function handleFeeStructureUpdateImpact({
  existingFeeStructure,
  updatedFeeStructure,
  newComponents,
  payload,
  authUser,
}) {
  const sessionId =
    existingFeeStructure.academicSessionId?._id?.toString()
    ?? existingFeeStructure.academicSessionId?.toString();

  const academicSession = await getAcademicSessionById(sessionId);

  // ── Case 1: Status INACTIVE/ARCHIVED → assignments cancel ────
  const wasActive     = existingFeeStructure.status === feeStructureStatuses.ACTIVE;
  const isNowInactive = ['INACTIVE', 'ARCHIVED'].includes(updatedFeeStructure.status);

  if (wasActive && isNowInactive) {
    const assignmentsToCancel = await StudentFeeAssignment.find({
      feeStructureId: existingFeeStructure._id,
      status:         { $nin: ['PAID', 'CANCELLED'] },
    }).lean();

    if (assignmentsToCancel.length > 0) {
      const ids = assignmentsToCancel.map((a) => a._id);

      await Promise.all([
        StudentFeeAssignment.updateMany(
          { _id: { $in: ids } },
          { $set: { status: assignmentStatuses.CANCELLED } }
        ),
        StudentFeeAssignmentComponent.deleteMany({ assignmentId: { $in: ids } }),
        StudentDiscountApplication.deleteMany({ assignmentId: { $in: ids } }),
      ]);

      console.info(`[feeStructureUpdate] Cancelled ${ids.length} assignments`);
    }
    return;
  }

  // ── Case 2: STUDENT type — studentIds change ──────────────────
  if (updatedFeeStructure.applicabilityType === feeStructureApplicabilityTypes.STUDENT) {
    if (payload.studentIds !== undefined) {
      const oldIds = (existingFeeStructure.studentIds ?? []).map(s => String(s?._id ?? s));
      const newIds = (updatedFeeStructure.studentIds  ?? []).map(String);

      const removedIds = oldIds.filter((id) => !newIds.includes(id));
      const addedIds   = newIds.filter((id) => !oldIds.includes(id));

    

      // Removed students → cancel
      if (removedIds.length) {
        const removedAssignments = await StudentFeeAssignment.find({
          feeStructureId: existingFeeStructure._id,
          studentId:      { $in: removedIds },
          status:         { $nin: ['PAID', 'CANCELLED'] },
        }).lean();

        if (removedAssignments.length) {
          const ids = removedAssignments.map((a) => a._id);
          await Promise.all([
            StudentFeeAssignment.updateMany(
              { _id: { $in: ids } },
              { $set: { status: assignmentStatuses.CANCELLED } }
            ),
            StudentFeeAssignmentComponent.deleteMany({ assignmentId: { $in: ids } }),
            StudentDiscountApplication.deleteMany({ assignmentId: { $in: ids } }),
          ]);
          console.info(`[feeStructureUpdate] Cancelled ${ids.length} assignments for removed students`);
        }
      }


      // Added students → assign
      for (const studentId of addedIds) {
        try {
          const student   = await getStudentById(studentId);
          const classItem = await getClassById(student?.classId);
          if (!student?.isActive || !classItem) continue;
          await assignFeesToNewStudent({ student, classItem, academicSession });
        } catch (err) {
          console.error(`[feeStructureUpdate] Assign failed for student ${studentId}:`, err.message);
        }
      }
    }
  }

  // ── Case 3: Components/amount/dueDate change → recalculate ───
  const componentsChanged = !!newComponents;
  const dueDateChanged    = payload.dueDate !== undefined;

  if (componentsChanged || dueDateChanged) {
    const impactedAssignments = await getImpactedAssignmentsForFeeStructure(
      updatedFeeStructure,
      null,
    );
    const affectedAssignments = impactedAssignments.filter(
      (assignment) => !['PAID', 'CANCELLED'].includes(assignment.status),
    );

    if (affectedAssignments.length === 0) return;

    // Parallel recalculate — ek ek sequential nahi
    await Promise.all(
      affectedAssignments.map((assignment) =>
        getMergedComponentsForAssignment(assignment)
          .then((structureComponents) =>
            recalculateAssignmentFromStructure({
              assignment,
              structureComponents,
              updatedFeeStructure,
            })
          )
          .catch((err) =>
            console.error(`[feeStructureUpdate] Recalc failed for ${assignment._id}:`, err.message)
          )
      )
    );

    console.info(`[feeStructureUpdate] Recalculated ${affectedAssignments.length} assignments`);
  }
}

function calculateHeaderStatus(amountDue, amountPaid, dueDate) {
  if (Number(amountDue) <= 0) return assignmentStatuses.PAID;
  if (Number(amountPaid) > 0 && Number(amountDue) > 0) {
    if (dueDate && new Date(dueDate) < new Date()) return assignmentStatuses.OVERDUE;
    return assignmentStatuses.PARTIAL;
  }
  if (dueDate && new Date(dueDate) < new Date()) return assignmentStatuses.OVERDUE;
  return assignmentStatuses.PENDING;
}

function mergeStructureComponents(...componentGroups) {
  const mergedMap = new Map();

  for (const comp of componentGroups.flat()) {
    const key = String(comp.feeComponentId?._id ?? comp.feeComponentId);
    if (!mergedMap.has(key)) {
      mergedMap.set(key, comp);
    }
  }

  return [...mergedMap.values()];
}

async function getRemainingStructuresForAssignment({
  assignment,
  deletedFeeStructureId,
  session,
}) {
  const deletedId = String(deletedFeeStructureId);
  const academicSessionId =
    assignment.academicSessionId?._id?.toString()
    ?? assignment.academicSessionId?.toString();
  const classId =
    assignment.classId?._id?.toString()
    ?? assignment.classId?.toString();
  const studentId =
    assignment.studentId?._id?.toString()
    ?? assignment.studentId?.toString();

  const primaryStructure = classId
    ? await FeeStructure.findOne({
        _id: { $ne: deletedFeeStructureId },
        academicSessionId,
        classId,
        applicabilityType: feeStructureApplicabilityTypes.CLASS,
        status: feeStructureStatuses.ACTIVE,
      })
        .lean()
        .session(session)
    : null;

  const additionalStructures = studentId
    ? await FeeStructure.find({
        _id: { $ne: deletedFeeStructureId },
        academicSessionId,
        applicabilityType: feeStructureApplicabilityTypes.STUDENT,
        studentIds: studentId,
        status: feeStructureStatuses.ACTIVE,
      })
        .sort({ createdAt: 1 })
        .lean()
        .session(session)
    : [];

  return {
    primaryStructure:
      primaryStructure && String(primaryStructure._id) !== deletedId
        ? primaryStructure
        : null,
    additionalStructures: additionalStructures.filter(
      (structure) => String(structure._id) !== deletedId,
    ),
  };
}

async function getMergedComponentsForAssignment(assignment, session = null) {
  const { primaryStructure, additionalStructures } =
    await getRemainingStructuresForAssignment({
      assignment,
      deletedFeeStructureId: null,
      session,
    });

  const [primaryComponents, additionalComponents] = await Promise.all([
    primaryStructure
      ? FeeStructureComponent.find({ feeStructureId: primaryStructure._id })
          .sort({ displayOrder: 1 })
          .lean()
          .session(session)
      : Promise.resolve([]),
    additionalStructures.length
      ? FeeStructureComponent.find({
          feeStructureId: { $in: additionalStructures.map((structure) => structure._id) },
        })
          .sort({ displayOrder: 1 })
          .lean()
          .session(session)
      : Promise.resolve([]),
  ]);

  return mergeStructureComponents(primaryComponents, additionalComponents);
}

async function getImpactedAssignmentsForFeeStructure(feeStructure, session) {
  const feeStructureId = feeStructure._id;
  const directConditions = [
    { feeStructureId },
    { additionalFeeStructureIds: feeStructureId },
  ];

  const fallbackConditions = [];
  if (feeStructure.applicabilityType === feeStructureApplicabilityTypes.STUDENT) {
    const studentIds = (feeStructure.studentIds ?? []).map(
      (student) => student?._id ?? student,
    );

    if (studentIds.length) {
      fallbackConditions.push({
        academicSessionId: feeStructure.academicSessionId?._id ?? feeStructure.academicSessionId,
        studentId: { $in: studentIds },
      });
    }
  }

  if (
    feeStructure.applicabilityType === feeStructureApplicabilityTypes.CLASS &&
    feeStructure.classId
  ) {
    fallbackConditions.push({
      academicSessionId: feeStructure.academicSessionId?._id ?? feeStructure.academicSessionId,
      classId: feeStructure.classId?._id ?? feeStructure.classId,
    });
  }

  const assignments = await StudentFeeAssignment.find({
    $or: [...directConditions, ...fallbackConditions],
  }).session(session);

  const uniqueById = new Map();
  for (const assignment of assignments) {
    uniqueById.set(String(assignment._id), assignment);
  }

  return [...uniqueById.values()];
}

async function recalculateAssignmentFromStructure({
  assignment,
  structureComponents,
  updatedFeeStructure,
}) {
  const safeApplications = await StudentDiscountApplication.find({
    assignmentId: assignment._id,
  }).lean();

  const safeDiscountAmount = safeApplications.reduce(
    (sum, application) => sum + Number(application.discountAmount || 0),
    0
  );

  return syncAssignmentComponentsWithStructure({
    assignment,
    structureComponents,
    discountAmount: safeDiscountAmount,
    dueDate: updatedFeeStructure.dueDate ?? assignment.dueDate,
  });

  // ← Direct query — function pe depend mat karo
  const existingApplications = await StudentDiscountApplication.find({
    assignmentId: assignment._id,
  }).lean();


  const lastYearBalance = Number(assignment.lastYearBalance) || 0;

  const baseAmount = structureComponents.reduce(
    (sum, c) => sum + Number(c.amount ?? c.baseAmount ?? 0), 0
  );
  const grossAmount = baseAmount + lastYearBalance;

  const totalDiscount = existingApplications.reduce(
    (sum, a) => sum + Number(a.discountAmount || 0), 0
  );
  const discountAmount = Math.min(totalDiscount, grossAmount);

  const netAmount = grossAmount - discountAmount;
  const amountDue = Math.max(0, netAmount - Number(assignment.amountPaid || 0));

  // Components recreate
  await StudentFeeAssignmentComponent.deleteMany({ assignmentId: assignment._id });

  const componentDocs = structureComponents.map((comp, idx) => {
    const compBase     = Number(comp.amount ?? comp.baseAmount ?? 0);
    const compDiscount = grossAmount > 0
      ? Math.round((compBase / grossAmount) * discountAmount)
      : 0;
    const compNet = compBase - compDiscount;
    const compDue = Math.max(0, compNet - Number(assignment.amountPaid || 0));

    return {
      assignmentId:   assignment._id,
      feeComponentId: comp.feeComponentId?._id ?? comp.feeComponentId,
      componentName:  comp.componentName,
      baseAmount:     compBase,
      discountAmount: compDiscount,
      fineAmount:     0,
      netAmount:      compNet,
      amountPaid:     0,
      amountDue:      compDue,
      status:         assignmentStatuses.PENDING,
      displayOrder:   comp.displayOrder ?? idx + 1,
    };
  });

  await StudentFeeAssignmentComponent.insertMany(componentDocs);

  await StudentFeeAssignment.findByIdAndUpdate(
    assignment._id,
    {
      $set: {
        grossAmount,
        discountAmount,
        netAmount,
        amountDue,
        paymentProgressPercent: netAmount > 0
          ? Number(Math.min(100, (Number(assignment.amountPaid || 0) / netAmount) * 100).toFixed(2))
          : 100,
        ...(updatedFeeStructure.dueDate && { dueDate: updatedFeeStructure.dueDate }),
        status: calculateHeaderStatus(amountDue, assignment.amountPaid, assignment.dueDate),
      },
    }
  );

  
}

export async function createFeeStructure(payload, authUser) {

  // ── 1. Current session + class — PARALLEL fetch ──────────────
  const [currentSession, classItem] = await Promise.all([
    getCurrentAcademicSession(),
    payload.classId ? getClassById(payload.classId) : Promise.resolve(null),
  ]);

  if (!currentSession) {
    throw new AppError('No active academic session found', StatusCodes.BAD_REQUEST);
  }

  if (payload.classId && !classItem) {
    throw new AppError('Class not found', StatusCodes.BAD_REQUEST);
  }

  const className = classItem?.name ?? '';
  const classCode = classItem?._id ?? '';


  // ── 2. StudentIds resolve karo (IDS ya FILTER dono handle) ───────────────
  const resolvedStudentIds = await resolveStudentIds(payload, currentSession);

  // STUDENT type me koi match nahi mila
  if (
    payload.applicabilityType === feeStructureApplicabilityTypes.STUDENT &&
    resolvedStudentIds.length === 0
  ) {
    throw new AppError(
      'At least one student must be selected.',
      StatusCodes.BAD_REQUEST
    );
  }

  // ── 3. Code + name generate karo ─────────────────────────────
  const getRandomString = (length = 5) =>
    Math.random().toString(36).substring(2, 2 + length);

  const generatedName =
    payload.applicabilityType === 'STUDENT'
      ? `${getRandomString()}_${payload.applicabilityType}_${currentSession.name}`
      : `${className}_${payload.applicabilityType}_${currentSession.name}`;

  const generatedCode =
    payload.applicabilityType === 'STUDENT'
      ? `${classCode}_${payload.applicabilityType}_${currentSession.code}_${getRandomString()}`
      : `${classCode}_${payload.applicabilityType}_${currentSession.code}`;

  const finalCode = generatedCode.trim().toUpperCase().replace(/\s+/g, '_');

  // ── 3. Duplicate check + relations validate — PARALLEL ───────
  const [existing] = await Promise.all([
    getFeeStructureByCode(finalCode),
    validateRelations({ ...payload, academicSessionId: currentSession._id }),
  ]);

  if (existing) {
    throw new AppError(`Fee structure already exists: ${finalCode}`, StatusCodes.CONFLICT);
  }

  // ── 4. Components — EK saath fetch karo (loop nahi) ──────────
  const componentIds = payload.components.map((c) => c.feeComponentId);

  const feeComponentDocs = await FeeComponent.find({
    _id:      { $in: componentIds },
    isActive: true,
  }).lean();

  // Map banao — O(1) lookup
  const feeComponentMap = Object.fromEntries(
    feeComponentDocs.map((fc) => [String(fc._id), fc])
  );

  // Validate + build
  const builtComponents = [];
  for (const [index, item] of payload.components.entries()) {
    const feeComponent = feeComponentMap[String(item.feeComponentId)];

    if (!feeComponent) {
      throw new AppError(
        `Fee component not found or inactive at index ${index + 1}`,
        StatusCodes.BAD_REQUEST
      );
    }

    builtComponents.push({
      feeComponentId: feeComponent._id,
      componentName:  feeComponent.name,
      amount:         Number(item.amount),
      displayOrder:   typeof item.displayOrder === 'number' ? item.displayOrder : index,
      isOptional:     typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional,
    });
  }

  const totalAmount = builtComponents.reduce((sum, c) => sum + c.amount, 0);

  // ── 5. FeeStructure save karo ─────────────────────────────────
  const feeStructure = await createFeeStructureRecord({
    name:               generatedName,
    code:               generatedCode,
    academicSessionId:  currentSession._id,
    applicabilityType:  payload.applicabilityType,
    classId:            payload.classId    || null,
    studentIds:         resolvedStudentIds,
    studentSelection:   payload.applicabilityType === feeStructureApplicabilityTypes.STUDENT
      ? normalizeStudentSelection(payload.studentSelection, resolvedStudentIds)
      : null,
    frequency:          payload.frequency,
    installmentAllowed: payload.installmentAllowed ?? false,
    installmentCount:   payload.installmentAllowed ? payload.installmentCount || 1 : 1,
    dueDate:            payload.dueDate || null,
    totalAmount,
    status:             feeStructureStatuses.ACTIVE,
    notes:              payload.notes?.trim() || '',
    createdBy:          authUser.userId,
  });

  // ── 6. Components + auto-assign — PARALLEL ───────────────────
 await createFeeStructureComponents(
    builtComponents.map((c) => ({ ...c, feeStructureId: feeStructure._id }))
  );

  // ── Step 7: Sirf ACTIVE status pe auto-assign karo ──
  // ✅ FIX: PARALLEL nahi — pehle components save, PHIR assign
  // ✅ FIX: Status ACTIVE ho tabhi assign karo
  if (feeStructure.status === feeStructureStatuses.ACTIVE) {
    await autoAssignFeeStructureToStudents(feeStructure, currentSession, authUser, resolvedStudentIds);
  } else {
    console.info(`[createFeeStructure] Status is ${feeStructure.status} — auto-assign skipped`);
  }

  return feeStructure;
}

export async function getFeeStructures(query) {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { name: searchRegex },
      { code: searchRegex }
    ];
  }

  if (query.academicSessionId) {
    filter.academicSessionId = query.academicSessionId;
  }

  if (query.classId) {
    filter.classId = query.classId;
  }

  if (query.studentId) {
    filter.studentId = query.studentId;
  }

  if (query.applicabilityType) {
    filter.applicabilityType = query.applicabilityType;
  }

  if (query.frequency) {
    filter.frequency = query.frequency;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const sort = buildSort(query.sortBy, query.sortOrder, [
    'name',
    'code',
    'totalAmount',
    'frequency',
    'status',
    'createdAt',
    'updatedAt'
  ]);

  const { items, total } = await getFeeStructureRecords({
    filter,
    sort,
    skip,
    limit
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total })
  };
}



export async function getFeeStructureById(feeStructureId) {
  const feeStructure = await getFeeStructureByIdRecord(feeStructureId);

  if (!feeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  // ✅ Separate collection se components fetch karo
  const components = await getFeeStructureComponentsByStructureId(feeStructureId);

  return {
    ...feeStructure.toObject(),
    components, // flat array
  };
}

export async function updateFeeStructure(feeStructureId, payload, authUser) {

  // ── 1. Existing record fetch ──────────────────────────────────
  const existingFeeStructure = await getFeeStructureByIdRecord(feeStructureId);
  if (!existingFeeStructure) {
    throw new AppError('Fee structure not found', StatusCodes.NOT_FOUND);
  }

  const existingAcademicSessionId = existingFeeStructure.academicSessionId?._id?.toString()
    ?? existingFeeStructure.academicSessionId?.toString();
  const nextApplicabilityType = payload.applicabilityType ?? existingFeeStructure.applicabilityType;

  if (nextApplicabilityType === feeStructureApplicabilityTypes.STUDENT && payload.studentSelection) {
    const currentSession = await getAcademicSessionById(existingAcademicSessionId);
    payload.studentIds = await resolveStudentIds(
      {
        ...payload,
        applicabilityType: nextApplicabilityType,
      },
      currentSession,
    );
  }

  // ── 2. Validate relations ─────────────────────────────────────
  const mergedPayload = {
    academicSessionId: existingAcademicSessionId,
    applicabilityType: payload.applicabilityType
      ?? existingFeeStructure.applicabilityType,
    classId: payload.classId !== undefined
      ? payload.classId
      : existingFeeStructure.classId?._id?.toString() ?? null,
    studentIds: payload.studentIds !== undefined
      ? payload.studentIds
      : existingFeeStructure.studentIds ?? null,
  };

  await validateRelations(mergedPayload);

  // ── 3. Update payload build karo ─────────────────────────────
  const updatePayload = {
    ...(payload.applicabilityType  !== undefined && { applicabilityType: payload.applicabilityType }),
    ...(payload.classId            !== undefined && { classId: payload.classId ?? null }),
    ...(payload.studentIds         !== undefined && { studentIds: payload.studentIds ?? null }),
    ...(payload.studentIds         !== undefined && {
      studentSelection: nextApplicabilityType === feeStructureApplicabilityTypes.STUDENT
        ? normalizeStudentSelection(payload.studentSelection, payload.studentIds)
        : null,
    }),
    ...(payload.frequency          !== undefined && { frequency: payload.frequency }),
    ...(payload.installmentAllowed !== undefined && { installmentAllowed: payload.installmentAllowed }),
    ...(payload.installmentCount   !== undefined && { installmentCount: payload.installmentCount }),
    ...(payload.dueDate            !== undefined && { dueDate: payload.dueDate ?? null }),
    ...(payload.status             !== undefined && { status: payload.status }),
    ...(payload.notes              !== undefined && { notes: payload.notes?.trim() ?? '' }),
  };

  // ── 4. Components update — $in se ek call mein ───────────────
  let newComponents = null;

  if (payload.components?.length) {

    // Loop nahi — ek saath sab fetch karo
    const componentIds = payload.components.map((c) => c.feeComponentId);

    const feeComponentDocs = await FeeComponent.find({
      _id:      { $in: componentIds },
      isActive: true,
    }).lean();

    const feeComponentMap = Object.fromEntries(
      feeComponentDocs.map((fc) => [String(fc._id), fc])
    );

    const builtComponents = [];
    for (const [index, item] of payload.components.entries()) {
      const feeComponent = feeComponentMap[String(item.feeComponentId)];

      if (!feeComponent) {
        throw new AppError(
          `Fee component not found or inactive at index ${index + 1}`,
          StatusCodes.BAD_REQUEST
        );
      }

      builtComponents.push({
        feeComponentId: feeComponent._id,
        componentName:  feeComponent.name,
        amount:         Number(item.amount),
        displayOrder:   typeof item.displayOrder === 'number' ? item.displayOrder : index,
        isOptional:     typeof item.isOptional === 'boolean' ? item.isOptional : feeComponent.isOptional,
      });
    }

    const totalAmount = builtComponents.reduce((sum, c) => sum + c.amount, 0);
    updatePayload.totalAmount = totalAmount;

    const existingComponents = await FeeStructureComponent.find({
      feeStructureId,
    }).lean();
    const nextComponentIds = new Set(
      builtComponents.map((component) => String(component.feeComponentId)),
    );
    const removedComponentIds = existingComponents
      .filter((component) => !nextComponentIds.has(String(component.feeComponentId)))
      .map((component) => component.feeComponentId);

    if (removedComponentIds.length) {
      const removedAssignmentComponents = await StudentFeeAssignmentComponent.find({
        feeComponentId: { $in: removedComponentIds },
      }).lean();
      const paidAssignmentComponents = removedAssignmentComponents.filter(
        (component) => Number(component.amountPaid || 0) > 0,
      );
      const allocatedPaymentCount = await PaymentAllocation.countDocuments({
        assignmentComponentId: {
          $in: removedAssignmentComponents.map((component) => component._id),
        },
      });

      if (paidAssignmentComponents.length || allocatedPaymentCount > 0) {
        throw new AppError(
          'Cannot remove a fee component that already has payments. Reverse the related payments or create an adjustment first.',
          StatusCodes.CONFLICT
        );
      }
    }

    for (const component of builtComponents) {
      const overpaidComponent = await StudentFeeAssignmentComponent.findOne({
        feeComponentId: component.feeComponentId,
        amountPaid: { $gt: Number(component.amount) },
      }).lean();

      if (overpaidComponent) {
        throw new AppError(
          `Cannot reduce "${component.componentName}" below an amount already paid by a student.`,
          StatusCodes.CONFLICT
        );
      }
    }

    await deleteFeeStructureComponentsByStructureId(feeStructureId);
    await createFeeStructureComponents(
      builtComponents.map((c) => ({ ...c, feeStructureId }))
    );

    newComponents = builtComponents;
  }

  // ── 5. FeeStructure save + impact handle — PARALLEL ──────────
  const updatedFeeStructure = await updateFeeStructureById(feeStructureId, updatePayload);

  await handleFeeStructureUpdateImpact({
    existingFeeStructure,
    updatedFeeStructure,
    newComponents,
    payload,
    authUser,
  });

  return updatedFeeStructure;
}

export async function deleteFeeStructure(feeStructureId, authUser, deletionRemark) {

  const existingFeeStructure =
    await getFeeStructureByIdRecord(feeStructureId);

  if (!existingFeeStructure) {
    throw new AppError(
      'Fee structure not found',
      StatusCodes.NOT_FOUND
    );
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {

      // =========================================================
      // STEP 1: FETCH STRUCTURE COMPONENTS
      // =========================================================

      const feeStructureComponents =
        await FeeStructureComponent.find({
          feeStructureId
        })
          .lean()
          .session(session);

      // =========================================================
      // STEP 2: FIND IMPACTED ASSIGNMENTS
      // =========================================================

      const impactedAssignments =
        await getImpactedAssignmentsForFeeStructure(existingFeeStructure, session);

      // =========================================================
      // STEP 3: ARCHIVE
      // =========================================================

      await archiveTrashRecord(
        {
          entityType: 'FEE_STRUCTURE',
          entity: existingFeeStructure,
          displayName: existingFeeStructure.name,
          academicSessionId:
            existingFeeStructure.academicSessionId,
          classId:
            existingFeeStructure.classId || null,
          deletedBy: authUser?.userId || null,
          deletionRemark,
          relatedSnapshots: {
            feeStructureComponents,
            impactedAssignments
          }
        },
        { session }
      );

      // =========================================================
      // STEP 4: PROCESS EACH ASSIGNMENT
      // =========================================================

      for (const assignment of impactedAssignments) {
        const {
          primaryStructure,
          additionalStructures,
        } = await getRemainingStructuresForAssignment({
          assignment,
          deletedFeeStructureId: feeStructureId,
          session,
        });

        // -------------------------------------------------------
        // NO STRUCTURES LEFT
        // -------------------------------------------------------

        if (
          !primaryStructure &&
          additionalStructures.length === 0
        ) {
          const allocationCount = await PaymentAllocation.countDocuments({
            assignmentId: assignment._id,
          }).session(session);

          if (Number(assignment.amountPaid || 0) > 0 || allocationCount > 0) {
            const allocations = await PaymentAllocation.find({
              assignmentId: assignment._id,
            })
              .lean()
              .session(session);

            const allocatedAmountByComponentId = new Map();
            for (const allocation of allocations) {
              const key = String(allocation.assignmentComponentId);
              allocatedAmountByComponentId.set(
                key,
                Number(allocatedAmountByComponentId.get(key) || 0) +
                  Number(allocation.allocatedAmount || 0),
              );
            }

            const allocatedComponentIds = [...allocatedAmountByComponentId.keys()];

            await StudentFeeAssignmentComponent.deleteMany(
              {
                assignmentId: assignment._id,
                amountPaid: { $lte: 0 },
                ...(allocatedComponentIds.length && {
                  _id: { $nin: allocatedComponentIds },
                }),
              },
              { session }
            );

            const paidOrAllocatedComponents =
              await StudentFeeAssignmentComponent.find({
                assignmentId: assignment._id,
                $or: [
                  { amountPaid: { $gt: 0 } },
                  ...(allocatedComponentIds.length
                    ? [{ _id: { $in: allocatedComponentIds } }]
                    : []),
                ],
              }).session(session);

            for (const component of paidOrAllocatedComponents) {
              const allocatedAmount = Number(
                allocatedAmountByComponentId.get(String(component._id)) || 0,
              );
              const paidAmount = Math.max(
                Number(component.amountPaid || 0),
                allocatedAmount,
              );

              await StudentFeeAssignmentComponent.findByIdAndUpdate(
                component._id,
                {
                  $set: {
                    baseAmount: paidAmount,
                    discountAmount: 0,
                    fineAmount: 0,
                    netAmount: paidAmount,
                    amountPaid: paidAmount,
                    amountDue: 0,
                    status: assignmentStatuses.PAID,
                  },
                },
                { new: true, runValidators: true, session },
              );
            }

            await StudentDiscountApplication.deleteMany(
              { assignmentId: assignment._id },
              { session }
            );

            const paidComponents = await StudentFeeAssignmentComponent.find({
              assignmentId: assignment._id,
            }).session(session);

            const paidTotal = paidComponents.reduce(
              (sum, component) => sum + Number(component.amountPaid || 0),
              0
            );

            await StudentFeeAssignment.findByIdAndUpdate(
              assignment._id,
              {
                $set: {
                  feeStructureId: null,
                  additionalFeeStructureIds: [],
                  grossAmount: paidTotal,
                  discountAmount: 0,
                  fineAmount: 0,
                  netAmount: paidTotal,
                  amountPaid: paidTotal,
                  amountDue: 0,
                  paymentProgressPercent: paidTotal > 0 ? 100 : 0,
                  status: paidTotal > 0 ? assignmentStatuses.PAID : assignmentStatuses.CANCELLED,
                },
              },
              { new: true, runValidators: true, session }
            );

            continue;
          }

          await StudentDiscountApplication.deleteMany(
            { assignmentId: assignment._id },
            { session }
          );

          await StudentFeeAssignmentComponent.deleteMany(
            {
              assignmentId: assignment._id
            },
            { session }
          );

          await StudentFeeAssignment.deleteOne(
            {
              _id: assignment._id
            },
            { session }
          );

          continue;
        }

        // -------------------------------------------------------
        // FETCH + MERGE REMAINING COMPONENTS
        // -------------------------------------------------------

        const [primaryComponents, additionalComponents] = await Promise.all([
          primaryStructure
            ? FeeStructureComponent.find({
                feeStructureId: primaryStructure._id
              })
                .sort({ displayOrder: 1 })
                .lean()
                .session(session)
            : Promise.resolve([]),
          additionalStructures.length
            ? FeeStructureComponent.find({
                feeStructureId: {
                  $in: additionalStructures.map((s) => s._id)
                }
              })
                .sort({ displayOrder: 1 })
                .lean()
                .session(session)
            : Promise.resolve([]),
        ]);

        const mergedComponents = mergeStructureComponents(
          primaryComponents,
          additionalComponents,
        );

        // -------------------------------------------------------
        // RECALCULATE DISCOUNTS + REFERENCES
        // -------------------------------------------------------

        const lastYearBalance = Number(
          assignment.lastYearBalance || 0
        );

        const baseAmount =
          mergedComponents.reduce(
            (sum, item) =>
              sum + Number(item.amount || 0),
            0
          );

        const grossAmount =
          baseAmount + lastYearBalance;

        // -------------------------------------------------------
        // FETCH ACTIVE DISCOUNTS
        // -------------------------------------------------------

        const activeDiscounts =
          await getActiveDiscountsForStudent(
            assignment.academicSessionId,
            assignment.classId,
            assignment.studentId
          );

        let discountAmount = 0;

        for (const discount of activeDiscounts) {

          let computed =
            discount.discountType === 'PERCENTAGE'
              ? Math.round(
                  (discount.value / 100) *
                    grossAmount
                )
              : Number(discount.value);

          if (
            discount.maxDiscountAmount &&
            computed >
              discount.maxDiscountAmount
          ) {
            computed =
              discount.maxDiscountAmount;
          }

          discountAmount += computed;
        }

        discountAmount = Math.min(
          discountAmount,
          grossAmount
        );

        const primaryAssignmentStructure =
          primaryStructure || additionalStructures[0] || null;

        const nextAdditionalStructures =
          primaryStructure
            ? additionalStructures
            : additionalStructures.slice(1);

        const dueDate =
          primaryStructure?.dueDate ||
          additionalStructures[0]?.dueDate ||
          assignment.dueDate ||
          null;

        // -------------------------------------------------------
        // UPDATE ASSIGNMENT REFERENCES, THEN SYNC COMPONENTS
        // -------------------------------------------------------

        await StudentFeeAssignment.updateOne(
          {
            _id: assignment._id
          },
          {
            $set: {
              feeStructureId:
                primaryAssignmentStructure?._id || null,
              additionalFeeStructureIds:
                nextAdditionalStructures.map(
                  (s) => s._id
                ),
              assignmentSource:
                primaryStructure
                  ? 'CLASS_STRUCTURE'
                  : 'STUDENT_STRUCTURE',
              dueDate
            }
          },
          { session }
        );

        const refreshedAssignment = await StudentFeeAssignment.findById(
          assignment._id
        ).session(session);

        await syncAssignmentComponentsWithStructure({
          assignment: refreshedAssignment,
          structureComponents: mergedComponents,
          discountAmount,
          dueDate,
          session,
          preservePaidRemovedComponents: true,
        });
      }

      // =========================================================
      // STEP 5: DELETE STRUCTURE COMPONENTS
      // =========================================================

      await FeeStructureComponent.deleteMany(
        {
          feeStructureId
        },
        { session }
      );

      // =========================================================
      // STEP 6: DELETE STRUCTURE
      // =========================================================

      await FeeStructure.deleteOne(
        {
          _id: feeStructureId
        },
        { session }
      );

      
    });

  } catch (error) {

    

    console.error(error);

    throw error;

  } finally {

    await session.endSession();

  
  }

  return existingFeeStructure;
}



export async function removeStudentFromFeeStructures(studentId, session) {
  await FeeStructure.updateMany(
    { applicabilityType: 'STUDENT', studentIds: studentId },
    { $pull: { studentIds: studentId } },
    { session }
  );
}
