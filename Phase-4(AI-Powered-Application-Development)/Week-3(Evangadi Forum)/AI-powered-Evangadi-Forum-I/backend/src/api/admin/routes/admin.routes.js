import express from 'express';
import { authenticateUser } from '../../../middleware/authentication.js';
import { requirePermission } from '../../../middleware/authorization.js';
import { changeUserRoleController } from '../controller/admin.controller.js';
import { changeUserRoleValidation } from '../validations/admin.validation.js';

const router = express.Router();

/**
 * @route PATCH /api/admin/users/:userId/role
 * @desc Change a user's role. Administrators only; never your own; the last
 *       administrator cannot be demoted. Every change is written to audit_log.
 * @access Private (permission users.manage)
 */
router.patch(
  '/users/:userId/role',
  authenticateUser,
  requirePermission('users.manage'),
  changeUserRoleValidation,
  changeUserRoleController,
);

export default router;
