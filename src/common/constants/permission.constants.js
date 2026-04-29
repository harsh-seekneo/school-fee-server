export const permissions = {
  users: {
    create: 'users:create',
    read: 'users:read',
    update: 'users:update',
    delete: 'users:delete'
  },

  roles: {
    create: 'roles:create',
    read: 'roles:read',
    update: 'roles:update',
    delete: 'roles:delete'
  },

  academicSessions: {
    create: 'academic-sessions:create',
    read: 'academic-sessions:read',
    update: 'academic-sessions:update',
    delete: 'academic-sessions:delete'
  },

  classes: {
    create: 'classes:create',
    read: 'classes:read',
    update: 'classes:update',
    delete: 'classes:delete'
  },

  students: {
    create: 'students:create',
    read: 'students:read',
    update: 'students:update',
    delete: 'students:delete'
  },

  feeComponents: {
    create: 'fee-components:create',
    read: 'fee-components:read',
    update: 'fee-components:update',
    delete: 'fee-components:delete'
  },

  feeStructures: {
    create: 'fee-structures:create',
    read: 'fee-structures:read',
    update: 'fee-structures:update',
    delete: 'fee-structures:delete',
    assign: 'fee-structures:assign'
  },

  discounts: {
    create: 'discounts:create',
    read: 'discounts:read',
    update: 'discounts:update',
    delete: 'discounts:delete',
    apply: 'discounts:apply'
  },

  payments: {
    create: 'payments:create',
    read: 'payments:read',
    update: 'payments:update',
    reverse: 'payments:reverse',
    allocate: 'payments:allocate'
  },

  settings: {
    read: 'settings:read',
    update: 'settings:update'
  },

  permissions: {
    read: 'permissions:read',
    update: 'permissions:update'
  },

  reports: {
    read: 'reports:read'
  }
};

export const allPermissions = Object.values(permissions)
  .flatMap((group) => Object.values(group));

const legacyPermissionMap = {
  'users.create': permissions.users.create,
  'users.read': permissions.users.read,
  'users.update': permissions.users.update,
  'users.delete': permissions.users.delete,
  'roles.create': permissions.roles.create,
  'roles.read': permissions.roles.read,
  'roles.update': permissions.roles.update,
  'roles.delete': permissions.roles.delete,
  'academicSessions.create': permissions.academicSessions.create,
  'academicSessions.read': permissions.academicSessions.read,
  'academicSessions.update': permissions.academicSessions.update,
  'academicSessions.delete': permissions.academicSessions.delete,
  'classes.create': permissions.classes.create,
  'classes.read': permissions.classes.read,
  'classes.update': permissions.classes.update,
  'classes.delete': permissions.classes.delete,
  'students.create': permissions.students.create,
  'students.read': permissions.students.read,
  'students.update': permissions.students.update,
  'students.delete': permissions.students.delete,
  'feeComponents.create': permissions.feeComponents.create,
  'feeComponents.read': permissions.feeComponents.read,
  'feeComponents.update': permissions.feeComponents.update,
  'feeComponents.delete': permissions.feeComponents.delete,
  'feeStructures.create': permissions.feeStructures.create,
  'feeStructures.read': permissions.feeStructures.read,
  'feeStructures.update': permissions.feeStructures.update,
  'feeStructures.delete': permissions.feeStructures.delete,
  'feeStructures.assign': permissions.feeStructures.assign,
  'discounts.create': permissions.discounts.create,
  'discounts.read': permissions.discounts.read,
  'discounts.update': permissions.discounts.update,
  'discounts.delete': permissions.discounts.delete,
  'discounts.apply': permissions.discounts.apply,
  'payments.create': permissions.payments.create,
  'payments.read': permissions.payments.read,
  'payments.update': permissions.payments.update,
  'payments.reverse': permissions.payments.reverse,
  'payments.allocate': permissions.payments.allocate,
  'settings.read': permissions.settings.read,
  'settings.update': permissions.settings.update,
  'permissions.read': permissions.permissions.read,
  'permissions.update': permissions.permissions.update,
  'reports.read': permissions.reports.read
};

export function normalizePermission(permission) {
  return legacyPermissionMap[permission] || permission;
}

export function normalizePermissionList(permissionList) {
  if (!Array.isArray(permissionList)) {
    return [];
  }

  return permissionList
    .filter((permission) => typeof permission === 'string')
    .map(normalizePermission);
}

function addAll(target, values) {
  values.forEach((value) => target.add(value));
}

export function normalizeRoleName(roleName) {
  if (roleName === 'ACCOUNTS') {
    return 'ACCOUNTANT';
  }

  return roleName;
}

export function accessToPermissions(roleName, access = {}) {
  const normalizedRoleName = normalizeRoleName(roleName);

  if (normalizedRoleName === 'ADMIN') {
    return ['*'];
  }

  const result = new Set();

  if (access.feeStructure === 'full') {
    addAll(result, [
      permissions.academicSessions.read,
      permissions.classes.read,
      permissions.feeComponents.create,
      permissions.feeComponents.read,
      permissions.feeComponents.update,
      permissions.feeComponents.delete,
      permissions.feeStructures.create,
      permissions.feeStructures.read,
      permissions.feeStructures.update,
      permissions.feeStructures.delete,
      permissions.feeStructures.assign
    ]);
  }

  if (access.studentManagement === 'view') {
    addAll(result, [
      permissions.academicSessions.read,
      permissions.classes.read,
      permissions.students.read,
      permissions.feeStructures.read
    ]);
  }

  if (access.studentManagement === 'full') {
    addAll(result, [
      permissions.academicSessions.read,
      permissions.classes.read,
      permissions.students.create,
      permissions.students.read,
      permissions.students.update,
      permissions.students.delete,
      permissions.feeStructures.read
    ]);
  }

  if (access.feeCollection === 'full') {
    addAll(result, [
      permissions.students.read,
      permissions.feeStructures.read,
      permissions.payments.create,
      permissions.payments.read,
      permissions.payments.reverse
    ]);
  }

  if (access.reports === 'view' || access.reports === 'full') {
    result.add(permissions.reports.read);
  }

  if (normalizedRoleName === 'ACCOUNTANT') {
    result.add(permissions.settings.read);
  }

  return [...result];
}

export function permissionsToAccess(roleName, permissionList = []) {
  const normalizedRoleName = normalizeRoleName(roleName);
  const normalizedPermissions = normalizePermissionList(permissionList);
  const has = (permission) =>
    normalizedRoleName === 'ADMIN' ||
    normalizedPermissions.includes('*') ||
    normalizedPermissions.includes(permission);

  return {
    role: normalizedRoleName,
    access: {
      feeStructure:
        has(permissions.feeComponents.read) ||
        has(permissions.feeStructures.read)
          ? 'full'
          : 'none',
      studentManagement:
        has(permissions.students.create) ||
        has(permissions.students.update) ||
        has(permissions.students.delete)
          ? 'full'
          : has(permissions.students.read)
            ? 'view'
            : 'none',
      feeCollection:
        has(permissions.payments.create) || has(permissions.payments.read)
          ? 'full'
          : 'none',
      reports: has(permissions.reports.read) ? 'view' : 'none'
    }
  };
}

