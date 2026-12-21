import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { safeExecute } from '../../../../db/config.js';
import {
  BadRequestError,
  ForbiddenError,
  UnauthenticatedError,
} from '../../../utils/errors/index.js';
import { DEFAULT_ROLE } from '../../../config/roles.js';
import { canonicalEmail, legacyEmailForm } from '../email.js';
import { createSession, newSessionId } from './session.service.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

/**
 * The account for an email address: the address as typed (trimmed and
 * lowercased), or an older account stored in the old normalised form. An exact
 * match wins.
 *
 * @param {string} columns - Columns to select.
 * @param {string} email - The email to look up.
 * @returns {Promise<Object|undefined>} The matching row.
 */
export const findAccountByEmail = async (columns, email) => {
  const typed = canonicalEmail(email);
  const rows = await safeExecute(
    `SELECT ${columns} FROM users
     WHERE email = ? OR (email_legacy_normalized = 1 AND email = ?)
     ORDER BY (email = ?) DESC
     LIMIT 1`,
    [typed, legacyEmailForm(typed), typed],
  );
  return rows[0];
};

/**
 * Checks if a user exists by email.
 *
 * @param {string} email - The email to check.
 * @returns {Promise<boolean>} True if the user exists, false otherwise.
 */
export const checkUserExists = async email =>
  Boolean(await findAccountByEmail('user_id', email));

/**
 * Registers a new user in the database.
 *
 * @param {Object} userData - The user data.
 * @param {string} userData.firstName - The first name.
 * @param {string} userData.lastName - The last name.
 * @param {string} userData.email - The email address.
 * @param {string} userData.password - The plain text password.
 * @returns {Promise<Object>} The created user object (without password).
 */
export const registerService = async ({
  firstName,
  lastName,
  email,
  password,
}) => {
  const normalizedEmail = canonicalEmail(email);
  const userExists = await checkUserExists(normalizedEmail);
  if (userExists) {
    throw new BadRequestError('User already exists with this email.');
  }

  // every time we call bcrypt.genSalt, it generates a new random salt string.
  const salt = await bcrypt.genSalt(10); // generates a unique random salt each call
  const hashedPassword = await bcrypt.hash(password, salt);
  // New accounts are stored as typed, so they are never "legacy".
  const sql =
    'INSERT INTO users (first_name, last_name, email, password_hash, email_legacy_normalized) VALUES (?, ?, ?, ?, 0)';
  let result;
  try {
    result = await safeExecute(sql, [
      firstName,
      lastName,
      normalizedEmail,
      hashedPassword,
    ]);
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new BadRequestError('User already exists with this email.');
    }
    throw error;
  }

  return {
    id: result.insertId,
    firstName,
    lastName,
    email: normalizedEmail,
    // The database default; nothing in the request can choose a role.
    role: DEFAULT_ROLE,
  };  // this return attaches on the controller
};

/**
 * Authenticates a user and generates a JWT token.
 *
 * @param {Object} credentials - The login credentials.
 * @param {string} credentials.email - The user's email.
 * @param {string} credentials.password - The user's plain text password.
 * @returns {Promise<Object>} An object containing the user and token.
 * @throws {UnauthenticatedError} If authentication fails.
 */
export const loginService = async ({ email, password, userAgent }) => {
  const user = await findAccountByEmail(
    'user_id, first_name, last_name, email, password_hash, role, status',
    email,
  );

  if (!user) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  // Said only after the password was right, so it does not reveal accounts.
  if (user.status !== 'active') {
    throw new ForbiddenError('This account is not active.');
  }

  // Every sign-in starts a new session with an id made here. The token names
  // it; ending the session ends the token. Nothing from the request chooses it.
  const sessionId = newSessionId();
  const token = jwt.sign({ id: user.user_id, sid: sessionId }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
  await createSession({
    sessionId,
    userId: user.user_id,
    expiresAtUnix: jwt.decode(token).exp,
    userAgent,
  });

  return {
    user: {
      id: user.user_id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      role: user.role,
    },
    token,
  };
};
