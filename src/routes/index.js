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
import settingsRoutes from "../modules/settings/routes/schoolSetting.routes.js";


const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/roles', roleRoutes);
router.use('/academic-sessions', academicSessionRoutes);
router.use('/classes', classRoutes);
router.use('/students', studentRoutes);
router.use('/fee-components', feeComponentRoutes);
router.use('/fee-structures', feeStructureRoutes);
router.use('/student-fee-assignments', studentFeeAssignmentRoutes);
router.use('/discounts', discountRoutes);
router.use('/payments', paymentRoutes);
router.use('/settings', schoolSettingRoutes);
router.use('/reports', reportRoutes);
router.use("/settings", settingsRoutes);

export default router;