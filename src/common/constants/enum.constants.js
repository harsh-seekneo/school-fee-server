export const academicSessionStatuses = {
  PLANNED: 'PLANNED',
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
  ARCHIVED: 'ARCHIVED'
};

export const studentGenders = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  OTHER: 'OTHER'
};

export const studentProfileStatuses = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  TRANSFERRED: 'TRANSFERRED',
  ALUMNI: 'ALUMNI'
};


export const feeComponentCategories = {
  TUITION: 'TUITION',
  ADMISSION: 'ADMISSION',
  EXAM: 'EXAM',
  TRANSPORT: 'TRANSPORT',
  FINE: 'FINE',
  OTHER: 'OTHER'
};

export const recurrenceTypes = {
  ONE_TIME: 'ONE_TIME',
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  YEARLY: 'YEARLY'
};

export const feeStructureApplicabilityTypes = {
  CLASS: 'CLASS',
  STUDENT: 'STUDENT'
  
};

export const feeStructureFrequencies = {
  ONE_TIME: 'ONE_TIME',
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  YEARLY: 'YEARLY',
  ANNUAL: 'ANNUAL',
  CUSTOM: 'CUSTOM'
};

export const feeStructureStatuses = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  ARCHIVED: 'ARCHIVED'
};

export const studentFeeAssignmentSources = {
  CLASS_STRUCTURE: 'CLASS_STRUCTURE',
  STUDENT_STRUCTURE: 'STUDENT_STRUCTURE',
  MANUAL: 'MANUAL'
};

export const assignmentStatuses = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
  CANCELLED: 'CANCELLED'
};

export const assignmentComponentStatuses = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  WAIVED: 'WAIVED'
};

export const installmentStatuses = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE'
};


export const discountTargetTypes = {
  CLASS: 'CLASS',
  STUDENT: 'STUDENT'
};

export const discountScopeTypes = {
  FULL_ASSIGNMENT: 'FULL_ASSIGNMENT',
  COMPONENT_ONLY: 'COMPONENT_ONLY'
};

export const discountTypes = {
  PERCENTAGE: 'PERCENTAGE',
  FLAT: 'FLAT'
};

export const discountStatuses = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  EXPIRED: 'EXPIRED'
};

export const discountAppliedScopes = {
  ASSIGNMENT: 'ASSIGNMENT',
  COMPONENT: 'COMPONENT'
};

export const paymentModes = {
  CASH: 'CASH',
  UPI: 'UPI',
  CARD: 'CARD',
  BANK_TRANSFER: 'BANK_TRANSFER',
  CHEQUE: 'CHEQUE'
};

export const paymentStatuses = {
  SUCCESS: 'SUCCESS',
  PARTIAL_ALLOCATED: 'PARTIAL_ALLOCATED',
  UNALLOCATED: 'UNALLOCATED',
  FAILED: 'FAILED',
  REVERSED: 'REVERSED'
};

export const allocationTypes = {
  FULL: 'FULL',
  PARTIAL: 'PARTIAL'
};

export const paymentAllocationHeads = {
  COMPONENT: 'COMPONENT',
  LAST_YEAR_BALANCE: 'LAST_YEAR_BALANCE'
};

