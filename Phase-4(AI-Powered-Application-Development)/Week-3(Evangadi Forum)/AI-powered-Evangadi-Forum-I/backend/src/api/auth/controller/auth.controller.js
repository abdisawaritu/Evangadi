import { StatusCodes } from 'http-status-codes';
import { registerService, loginService } from '../service/auth.service.js';
import {
  listSessions,
  revokeAllSessions,
  revokeSession,
} from '../service/session.service.js';

/**
 * Handles user registration requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const registerController = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const newUser = await registerService({
      firstName,
      lastName,
      email,
      password,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: 'User registered successfully.',
      user: newUser,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles user login requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const loginController = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const authResult = await loginService({
      email,
      password,
      userAgent: req.get('user-agent'),
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Login successful.',
      user: authResult.user,
      token: authResult.token,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * The signed-in user as the server sees them now (role and status included),
 * so the screens can stay in step with the database.
 */
export const meController = (req, res) => {
  const { id, firstName, lastName, email, role, status } = req.user;
  res.status(StatusCodes.OK).json({
    success: true,
    user: { id, firstName, lastName, email, role, status },
  });
};

/** Ends the session this request was made with. */
export const logoutController = async (req, res, next) => {
  try {
    await revokeSession(req.user.id, req.user.sessionId);
    res.status(StatusCodes.OK).json({ success: true, message: 'Signed out.' });
  } catch (error) {
    next(error);
  }
};

/** Ends every session of the signed-in user, on every device. */
export const logoutAllController = async (req, res, next) => {
  try {
    const ended = await revokeAllSessions(req.user.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Signed out everywhere.',
      sessionsEnded: ended,
    });
  } catch (error) {
    next(error);
  }
};

/** The signed-in user's own sessions that are still valid. */
export const listSessionsController = async (req, res, next) => {
  try {
    const sessions = await listSessions(req.user.id, req.user.sessionId);
    res.status(StatusCodes.OK).json({ success: true, data: sessions });
  } catch (error) {
    next(error);
  }
};

/** Ends one of the signed-in user's own sessions. */
export const revokeSessionController = async (req, res, next) => {
  try {
    await revokeSession(req.user.id, req.params.sessionId);
    res.status(StatusCodes.OK).json({ success: true, message: 'Session ended.' });
  } catch (error) {
    next(error);
  }
};
