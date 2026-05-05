/* eslint-disable no-console */
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:8080/api/v1';

const client = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
  'Content-Type': 'application/json'
  }
});

function getData(response) {
  return response?.data?.data || response?.data || {};
}

async function login() {
  const response = await client.post('/auth/login', {
    email: process.env.SEED_ADMIN_EMAIL || 'admin@school.com',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'
  });

  const data = getData(response);
  const accessToken =
    data.accessToken ||
    data.token ||
    response?.data?.accessToken ||
    null;

  if (!accessToken) {
    throw new Error('Login succeeded but access token not found in response.');
  }

  client.defaults.headers.Authorization = `Bearer ${accessToken}`;
  return accessToken;
}

function assertStatus(response, expectedStatus, label) {
  if (response.status !== expectedStatus) {
    throw new Error(`${label} failed. Expected ${expectedStatus}, got ${response.status}`);
  }
}

async function getDashboardSeedData() {
  const settings = await client.get('/settings');
  const settingsData = getData(settings);

  const reports = await client.get('/reports/dashboard-summary');
  const reportData = getData(reports);

  return {
    settings: settingsData,
    dashboard: reportData
  };
}

async function fetchOne(path) {
  const response = await client.get(path);
  return getData(response);
}

async function run() {
  console.log(`\n🔌 Verifying API against ${API_BASE_URL}\n`);

  await login();
  console.log('✅ Login successful');

  const rolesList = await fetchOne('/roles?page=1&limit=10');
  const usersList = await fetchOne('/users?page=1&limit=10');
  const sessionsList = await fetchOne('/academic-sessions?page=1&limit=10');
  const classesList = await fetchOne('/classes?page=1&limit=20');
  const studentsList = await fetchOne('/students?page=1&limit=20');
  const feeComponentsList = await fetchOne('/fee-components?page=1&limit=20');
  const feeStructuresList = await fetchOne('/fee-structures?page=1&limit=20');

  const role = rolesList.items?.[0] || rolesList.data?.[0] || rolesList.docs?.[0];
  const session = sessionsList.items?.[0] || sessionsList.data?.[0] || sessionsList.docs?.[0];
  const classItem = classesList.items?.[0] || classesList.data?.[0] || classesList.docs?.[0];
  const student = studentsList.items?.[0] || studentsList.data?.[0] || studentsList.docs?.[0];
  const feeComponent = feeComponentsList.items?.[0] || feeComponentsList.data?.[0] || feeComponentsList.docs?.[0];
  const feeStructure = feeStructuresList.items?.[0] || feeStructuresList.data?.[0] || feeStructuresList.docs?.[0];
  const user = usersList.items?.find?.((item) => item.email !== 'admin@school.com') || usersList.items?.[0];

  if (!role || !session || !classItem || !student || !feeComponent || !feeStructure || !user) {
    throw new Error('Missing seed dependencies. Ensure seed.js ran successfully and list endpoints are correct.');
  }

  const createdUserEmail = `qa-user-${Date.now()}@school.com`;

  const createUserResponse = await client.post('/users', {
    fullName: 'QA User',
    email: createdUserEmail,
    password: 'QaUser@12345',
    phone: '9123456789',
    roleId: role._id || role.id,
    isActive: true
  });
  assertStatus(createUserResponse, 201, 'Create user');
  const createdUser = getData(createUserResponse);

  const updateUserResponse = await client.put(`/users/${createdUser._id || createdUser.id}`, {
    fullName: 'QA User Updated',
    phone: '9876501234',
    roleId: role._id || role.id,
    isActive: true
  });
  assertStatus(updateUserResponse, 200, 'Update user');

  const createComponentCode = `LAB-${Date.now()}`;
  const createFeeComponentResponse = await client.post('/fee-components', {
    code: createComponentCode,
    name: 'Lab Fee',
    category: 'OTHER',
    recurrenceType: 'MONTHLY',
    isOptional: false,
    isActive: true
  });
  assertStatus(createFeeComponentResponse, 201, 'Create fee component');
  const createdFeeComponent = getData(createFeeComponentResponse);

  const updateFeeComponentResponse = await client.put(
    `/fee-components/${createdFeeComponent._id || createdFeeComponent.id}`,
    {
      code: createComponentCode,
      name: 'Lab Fee Updated',
      category: 'OTHER',
      recurrenceType: 'MONTHLY',
      isOptional: true,
      isActive: true
    }
  );
  assertStatus(updateFeeComponentResponse, 200, 'Update fee component');

  const structureCode = `QA-STRUCT-${Date.now()}`;
  const createFeeStructureResponse = await client.post('/fee-structures', {
    name: 'QA Structure',
    code: structureCode,
    academicSessionId: session._id || session.id,
    applicabilityType: 'CLASS',
    classId: classItem._id || classItem.id,
    frequency: 'MONTHLY',
    installmentAllowed: true,
    installmentCount: 3,
    dueDate: new Date().toISOString(),
    status: 'ACTIVE',
    notes: 'QA test structure',
    components: [
      {
        feeComponentId: feeComponent._id || feeComponent.id,
        amount: 2500,
        displayOrder: 1,
        isOptional: false
      }
    ]
  });
  assertStatus(createFeeStructureResponse, 201, 'Create fee structure');
  const createdFeeStructure = getData(createFeeStructureResponse);

  const updateFeeStructureResponse = await client.put(
    `/fee-structures/${createdFeeStructure._id || createdFeeStructure.id}`,
    {
      name: 'QA Structure Updated',
      code: structureCode,
      academicSessionId: session._id || session.id,
      applicabilityType: 'CLASS',
      classId: classItem._id || classItem.id,
      frequency: 'MONTHLY',
      installmentAllowed: true,
      installmentCount: 4,
      dueDate: new Date().toISOString(),
      status: 'ACTIVE',
      notes: 'QA updated structure',
      components: [
        {
          feeComponentId: feeComponent._id || feeComponent.id,
          amount: 3000,
          displayOrder: 1,
          isOptional: false
        }
      ]
    }
  );
  assertStatus(updateFeeStructureResponse, 200, 'Update fee structure');

  const createDiscountResponse = await client.post('/discounts', {
    name: 'QA Discount',
    code: `QADISC-${Date.now()}`,
    academicSessionId: session._id || session.id,
    targetType: 'STUDENT',
    studentId: student._id || student.id,
    scopeType: 'FULL_ASSIGNMENT',
    discountType: 'FLAT',
    value: 1000,
    maxDiscountAmount: 1000,
    priority: 1,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    status: 'ACTIVE'
  });
  assertStatus(createDiscountResponse, 201, 'Create discount');
  const createdDiscount = getData(createDiscountResponse);

  const updateDiscountResponse = await client.put(`/discounts/${createdDiscount._id || createdDiscount.id}`, {
    name: 'QA Discount Updated',
    code: createdDiscount.code || `QADISC-${Date.now()}`,
    academicSessionId: session._id || session.id,
    targetType: 'STUDENT',
    studentId: student._id || student.id,
    scopeType: 'FULL_ASSIGNMENT',
    discountType: 'FLAT',
    value: 1500,
    maxDiscountAmount: 1500,
    priority: 1,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    status: 'ACTIVE'
  });
  assertStatus(updateDiscountResponse, 200, 'Update discount');

  const settingsResponse = await client.get('/settings');
  const currentSettings = getData(settingsResponse);

  const updateSettingsResponse = await client.put('/settings', {
    schoolName: currentSettings.schoolName || 'Sunrise Public School',
    schoolCode: currentSettings.schoolCode || 'SPS001',
    logoUrl: currentSettings.logoUrl || '',
    contactEmail: currentSettings.contactEmail || 'accounts@sunrise.edu',
    contactPhone: currentSettings.contactPhone || '9876543210',
    address: currentSettings.address || 'Varanasi, Uttar Pradesh, India',
    currency: currentSettings.currency || 'INR',
    timezone: currentSettings.timezone || 'Asia/Kolkata',
    receiptPrefix: currentSettings.receiptPrefix || 'SPS-RCPT'
  });
  assertStatus(updateSettingsResponse, 200, 'Update school settings');

  console.log('\n✅ POST and PUT API verification completed successfully');
}

run().catch((error) => {
  console.error('\n❌ API verification failed');
  if (error.response) {
    console.error('Status:', error.response.status);
    console.error('Data:', error.response.data);
  } else {
    console.error(error.message);
  }
  process.exit(1);
});

