// Changing a user's role: the only place roles are written. The API and the
// local first-administrator script both come through here, so the same rules
// and the same audit record apply to both.
import { db } from '../../../../db/config.js';
import { ROLES, isRole } from '../../../config/roles.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../../utils/errors/index.js';

// One role change at a time, so two administrators cannot demote each other
// at the same moment and leave none.
const LOCK_NAME = 'evangadi-forum:role-changes';
const LOCK_WAIT_SECONDS = 5;

/**
 * @param {object} change
 * @param {number|null} change.actorUserId the administrator making the change;
 *   null when the local script makes it
 * @param {number} change.targetUserId
 * @param {string} change.newRole one of ROLES
 * @param {'api'|'script'} [change.source]
 * @returns {Promise<{ id: number, role: string, previousRole: string, changed: boolean }>}
 */
export async function changeUserRole({
  actorUserId = null,
  targetUserId,
  newRole,
  source = 'api',
}) {
  if (!isRole(newRole)) {
    throw new BadRequestError(`role must be one of: ${ROLES.join(', ')}`);
  }
  if (actorUserId !== null && Number(actorUserId) === Number(targetUserId)) {
    throw new ForbiddenError('You cannot change your own role.');
  }

  const connection = await db.getConnection();
  let hasLock = false;
  let inTransaction = false;
  try {
    const [[lock]] = await connection.query('SELECT GET_LOCK(?, ?) AS acquired', [
      LOCK_NAME,
      LOCK_WAIT_SECONDS,
    ]);
    if (lock.acquired !== 1) {
      throw new ServiceUnavailableError('Role changes are busy. Please try again.');
    }
    hasLock = true;

    await connection.beginTransaction();
    inTransaction = true;

    const [targets] = await connection.execute(
      'SELECT user_id, role, status FROM users WHERE user_id = ? FOR UPDATE',
      [targetUserId],
    );
    const target = targets[0];
    if (!target) {
      throw new NotFoundError('User not found');
    }

    if (target.role === newRole) {
      await connection.rollback();
      inTransaction = false;
      return { id: target.user_id, role: target.role, previousRole: target.role, changed: false };
    }

    // An active administrator may only stop being one while another active
    // administrator remains.
    if (target.role === 'admin' && target.status === 'active') {
      const [others] = await connection.execute(
        "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active' AND user_id <> ?",
        [target.user_id],
      );
      if (Number(others[0].n) === 0) {
        throw new ConflictError(
          'The last administrator cannot be demoted. Make another user an administrator first.',
        );
      }
    }

    await connection.execute('UPDATE users SET role = ? WHERE user_id = ?', [
      newRole,
      target.user_id,
    ]);
    await connection.execute(
      `INSERT INTO audit_log (actor_user_id, source, action, target_user_id, old_value, new_value)
       VALUES (?, ?, 'user.role_changed', ?, ?, ?)`,
      [actorUserId, source, target.user_id, target.role, newRole],
    );
    await connection.commit();
    inTransaction = false;

    return { id: target.user_id, role: newRole, previousRole: target.role, changed: true };
  } catch (error) {
    if (inTransaction) await connection.rollback().catch(() => {});
    throw error;
  } finally {
    if (hasLock) {
      await connection.query('SELECT RELEASE_LOCK(?)', [LOCK_NAME]).catch(() => {});
    }
    connection.release();
  }
}
