import express from 'express';

import authRoutes from '../modules/auth/routes/auth.routes.js';
import userRoutes from '../modules/users/routes/user.routes.js';
import roleRoutes from '../modules/roles/routes/role.routes.js';
import academicSessionRoutes from '../modules/academicSessions/routes/academicSession.routes.js';
import classRoutes from '../modules/classes/routes/class.routes.js';
import studentRoutes from '../modules/students/routes/student.routes.js';
import feeComponentRoutes from '../modules/feeComponents/routes/feeComponent.routes.js';
import feeStructureRoutes from '../modules/feeStructures/routes/feeStructure.routes.js';
import studentFeeAssignmentRoutes from '../modules/studentFeeAssignments/routes/studentFeeAssignment.routes.js';
import discountRoutes from '../modules/discounts/routes/discount.routes.js';
import paymentRoutes from '../modules/payments/routes/payment.routes.js';
import schoolSettingRoutes from '../modules/settings/routes/schoolSetting.routes.js';
import reportRoutes from '../modules/reports/routes/report.routes.js';

const router = express.Router();

// ==========================
// 🔐 AUTH
// ==========================
router.use('/auth', authRoutes);

// ==========================
// 👤 USERS / ROLES
// ==========================
router.use('/users', userRoutes);
router.use('/roles', roleRoutes);

// ==========================
// 🎓 ACADEMIC
// ==========================
router.use('/academic-sessions', academicSessionRoutes);
router.use('/classes', classRoutes);
router.use('/students', studentRoutes);

// ==========================
// 💰 FEES
// ==========================
router.use('/fee-components', feeComponentRoutes);
router.use('/fee-structures', feeStructureRoutes);
router.use('/student-fee-assignments', studentFeeAssignmentRoutes);
router.use('/discounts', discountRoutes);
router.use('/payments', paymentRoutes);

// ==========================
// ⚙️ SETTINGS (FIXED - ONLY ONCE)
// ==========================
router.use('/settings', schoolSettingRoutes);

// ==========================
// 📊 REPORTS
// ==========================
router.use('/reports', reportRoutes);


export default router;