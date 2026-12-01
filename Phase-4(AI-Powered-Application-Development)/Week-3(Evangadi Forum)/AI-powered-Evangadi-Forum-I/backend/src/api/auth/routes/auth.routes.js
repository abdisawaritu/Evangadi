import express from 'express';
import {
  registerController,
  loginController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
} from '../validations/auth.validation.js';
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

export default router;
