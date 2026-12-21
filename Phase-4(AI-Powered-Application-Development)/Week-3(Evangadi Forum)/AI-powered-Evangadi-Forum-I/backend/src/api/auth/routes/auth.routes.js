import express from 'express';
import {
  registerController,
  loginController,
  meController,
  logoutController,
  logoutAllController,
  listSessionsController,
  revokeSessionController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  sessionIdValidation,
} from '../validations/auth.validation.js';
import { authenticateUser } from '../../../middleware/authentication.js';
import {
  loginRateLimits,
  registerRateLimits,
} from '../../../middleware/rate-limit.js';

const router = express.Router();

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', registerRateLimits, registerValidation, registerController);

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and get token
 * @access Public
 */
router.post('/login', loginRateLimits, loginValidation, loginController);

/**
 * @route GET /api/auth/me
 * @desc The signed-in user, with the role and status the server holds now
 * @access Private
 */
router.get('/me', authenticateUser, meController);

/**
 * @route POST /api/auth/logout
 * @desc End the session this token belongs to
 * @access Private
 */
router.post('/logout', authenticateUser, logoutController);

/**
 * @route POST /api/auth/logout-all
 * @desc End every session of the signed-in user
 * @access Private
 */
router.post('/logout-all', authenticateUser, logoutAllController);

/**
 * @route GET /api/auth/sessions
 * @desc List the signed-in user's valid sessions
 * @access Private
 */
router.get('/sessions', authenticateUser, listSessionsController);

/**
 * @route DELETE /api/auth/sessions/:sessionId
 * @desc End one of the signed-in user's own sessions
 * @access Private
 */
router.delete(
  '/sessions/:sessionId',
  authenticateUser,
  sessionIdValidation,
  revokeSessionController,
);

export default router;
