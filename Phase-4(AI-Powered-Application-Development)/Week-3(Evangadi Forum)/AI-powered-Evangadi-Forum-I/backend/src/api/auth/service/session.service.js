// Server-side sessions. A token names one row of `sessions`; ending the row
// ends the token. Every query is limited to one user, so a person can only
// list or end their own sessions.
import crypto from 'node:crypto';
import { safeExecute } from '../../../../db/config.js';
import { NotFoundError } from '../../../utils/errors/index.js';

export const SESSION_ID_PATTERN = /^[a-f0-9]{32}$/;

/** The most sign-ins a user can hold at once; the oldest end first. */
export const MAX_ACTIVE_SESSIONS = 20;

const USER_AGENT_LIMIT = 255;

/** A fresh, unguessable id. Always made here, never taken from a request. */
export const newSessionId = () => crypto.randomBytes(16).toString('hex');

/**
 * Starts a session that ends at `expiresAtUnix` (seconds), and ends the oldest
 * ones when the user holds too many. Old, finished sessions are also removed.
 *
 * @param {{ sessionId: string, userId: number, expiresAtUnix: number, userAgent?: string }} session
 */
export const createSession = async ({ sessionId, userId, expiresAtUnix, userAgent }) => {
  await safeExecute(
    'INSERT INTO sessions (session_id, user_id, expires_at, user_agent) VALUES (?, ?, FROM_UNIXTIME(?), ?)',
    [
      sessionId,
      userId,
      expiresAtUnix,
      userAgent ? Array.from(String(userAgent)).slice(0, USER_AGENT_LIMIT).join('') : null,
    ],
  );

  // Housekeeping for this user only; a failure must not fail the sign-in.
  try {
    await safeExecute(
      `DELETE FROM sessions
       WHERE user_id = ?
         AND (expires_at < NOW() - INTERVAL 7 DAY OR revoked_at < NOW() - INTERVAL 7 DAY)`,
      [userId],
    );
    // The session just created is always kept, plus the newest others.
    await safeExecute(
      `UPDATE sessions SET revoked_at = NOW()
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
         AND session_id <> ?
         AND session_id NOT IN (
           SELECT session_id FROM (
             SELECT session_id FROM sessions
             WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
               AND session_id <> ?
             ORDER BY created_at DESC, session_id DESC
             LIMIT ${MAX_ACTIVE_SESSIONS - 1}
           ) AS newest
         )`,
      [userId, sessionId, userId, sessionId],
    );
  } catch (error) {
    console.error('Session housekeeping failed:', error?.code ?? error?.message);
  }
};

/**
 * The account behind a session that is still valid: not ended, not expired.
 * Any other session id returns undefined. The status is returned, not judged.
 *
 * @param {string} sessionId
 * @returns {Promise<{ sessionId: string, userId: number, firstName: string,
 *   lastName: string, email: string, role: string, status: string } | undefined>}
 */
export const loadSessionAccount = async (sessionId) => {
  if (!SESSION_ID_PATTERN.test(String(sessionId))) return undefined;
  const rows = await safeExecute(
    `SELECT s.session_id, u.user_id, u.first_name, u.last_name, u.email, u.role, u.status
     FROM sessions s
     JOIN users u ON u.user_id = s.user_id
     WHERE s.session_id = ? AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
    [sessionId],
  );
  const row = rows[0];
  if (!row) return undefined;
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    role: row.role,
    status: row.status,
  };
};

/** The user's sessions that are still valid, newest first. */
export const listSessions = async (userId, currentSessionId) => {
  const rows = await safeExecute(
    `SELECT session_id, created_at, expires_at, user_agent FROM sessions
     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC, session_id DESC`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.session_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    userAgent: row.user_agent,
    current: row.session_id === currentSessionId,
  }));
};

/**
 * Ends one of the user's own sessions. Someone else's session, an unknown one
 * and one that already ended all answer the same: not found.
 */
export const revokeSession = async (userId, sessionId) => {
  const result = await safeExecute(
    `UPDATE sessions SET revoked_at = NOW()
     WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > NOW()`,
    [sessionId, userId],
  );
  if (result.affectedRows !== 1) throw new NotFoundError('Session not found');
};

/** Ends every session the user still holds, this one included. */
export const revokeAllSessions = async (userId) => {
  const result = await safeExecute(
    'UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()',
    [userId],
  );
  return result.affectedRows;
};
