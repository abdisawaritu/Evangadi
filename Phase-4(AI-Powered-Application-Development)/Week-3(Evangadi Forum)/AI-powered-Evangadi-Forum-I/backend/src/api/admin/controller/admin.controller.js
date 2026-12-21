import { StatusCodes } from 'http-status-codes';
import { changeUserRole } from '../service/user-role.service.js';

/** PATCH /api/admin/users/:userId/role */
export const changeUserRoleController = async (req, res, next) => {
  try {
    const data = await changeUserRole({
      actorUserId: req.user.id,
      targetUserId: req.params.userId,
      newRole: req.body.role,
      source: 'api',
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
