import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthenticatedError } from '../utils/errors/index.js';
import { loadSession } from './session-loader.js';

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

const INVALID = 'Authentication invalid';
const SESSION_ID_LIMIT = 64;

/**
 * Signs the request in. The token must be genuine and unexpired, and name a
 * session that is still valid; the user's current role and status always come
 * from the database, never from the token. Every failure to prove a session is
 * the same 401, so the response does not say which part was wrong. A database
 * failure stays a 500 and never lets a request through.
 */
export const authenticateUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthenticatedError(INVALID);
  }

  const token = authHeader.split(' ')[1];

  let payload;
  try {
    // Only the algorithm this server signs with is accepted.
    payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new UnauthenticatedError(INVALID);
  }

  const sessionId = payload?.sid;
  if (
    typeof sessionId !== 'string' ||
    sessionId.length === 0 ||
    sessionId.length > SESSION_ID_LIMIT
  ) {
    // Tokens issued before sessions existed carry no session id.
    throw new UnauthenticatedError(INVALID);
  }

  const account = await loadSession(sessionId);
  if (!account || String(account.userId) !== String(payload.id)) {
    throw new UnauthenticatedError(INVALID);
  }
  if (account.status !== 'active') {
    throw new ForbiddenError('This account is not active.');
  }

  req.user = {
    id: account.userId,
    firstName: account.firstName,
    lastName: account.lastName,
    email: account.email,
    role: account.role,
    status: account.status,
    sessionId: account.sessionId,
  };
  next();
};
