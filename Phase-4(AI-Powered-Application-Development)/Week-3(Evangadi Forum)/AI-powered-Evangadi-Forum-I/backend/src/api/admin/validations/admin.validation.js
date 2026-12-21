import { body, param } from 'express-validator';
import { ROLES, isRole } from '../../../config/roles.js';
import { validationErrorHandler } from '../../../middleware/validation-handler.js';

// PATCH /api/admin/users/:userId/role  { "role": "instructor" }
export const changeUserRoleValidation = [
  param('userId')
    .isInt({ min: 1, max: 2147483647 })
    .withMessage('userId must be a positive whole number')
    .toInt(),
  body('role')
    .isString()
    .withMessage('role must be a string')
    .bail()
    .custom((value) => isRole(value))
    .withMessage(`role must be one of: ${ROLES.join(', ')}`),

  validationErrorHandler,
];
