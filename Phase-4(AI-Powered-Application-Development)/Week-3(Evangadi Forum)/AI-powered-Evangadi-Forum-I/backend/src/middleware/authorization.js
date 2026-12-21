import { ForbiddenError, UnauthenticatedError } from '../utils/errors/index.js';
import { isPermission, roleHasPermission } from '../config/roles.js';

/**
 * Lets a request through only when the signed-in user's role holds the
 * permission. Put it after authenticateUser:
 *
 *   router.get('/x', authenticateUser, requirePermission('users.manage'), handler)
 *
 * No user: 401. Not allowed: 403. A permission name that does not exist is a
 * mistake in the code and fails when the route is defined, not when it is used.
 *
 * @param {string} permission a key of PERMISSIONS in config/roles.js
 */
export const requirePermission = (permission) => {
  if (!isPermission(permission)) {
    throw new Error(`Unknown permission "${permission}"`);
  }
  return (req, res, next) => {
    if (!req.user) {
      throw new UnauthenticatedError('Authentication invalid');
    }
    if (!roleHasPermission(req.user.role, permission)) {
      throw new ForbiddenError('You do not have permission to do that.');
    }
    next();
  };
};
