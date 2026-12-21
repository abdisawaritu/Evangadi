import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import { atMostCharacters, LIMITS } from "../../../utils/limits.js";
import { canonicalEmail } from "../email.js";
import { isBlockedPassword } from "../password-blocklist.js";
import { SESSION_ID_PATTERN } from "../service/session.service.js";

const nameField = (field, label) =>
  body(field)
    .notEmpty()
    .withMessage(`${label} is required`)
    .bail()
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .isLength({ min: 3 })
    .withMessage(`${label} must be at least 3 characters long`)
    .custom(atMostCharacters(LIMITS.nameCharacters))
    .withMessage(
      `${label} must be at most ${LIMITS.nameCharacters} characters long`,
    );

// Trimmed and lowercased only: no provider-specific changes.
const emailField = () =>
  body("email")
    .notEmpty()
    .withMessage("Email is required")
    .bail()
    .isString()
    .withMessage("A valid email address is required")
    .bail()
    .customSanitizer(canonicalEmail)
    .custom(atMostCharacters(LIMITS.emailCharacters))
    .withMessage(`Email must be at most ${LIMITS.emailCharacters} characters long`)
    .bail()
    .isEmail()
    .withMessage("A valid email address is required");

const passwordField = () =>
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .bail()
    .isString()
    .withMessage("Password must be a string")
    .bail();

export const registerValidation = [
  nameField("firstName", "First name"),
  nameField("lastName", "Last name"),
  emailField(),
  // Rules for NEW passwords only.
  passwordField()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long")
    .custom((value) => Buffer.byteLength(value, "utf8") <= LIMITS.newPasswordBytes)
    .withMessage(
      `Password is too long (at most ${LIMITS.newPasswordBytes} bytes: ${LIMITS.newPasswordBytes} English letters, fewer for other scripts)`,
    )
    .custom((value) => !isBlockedPassword(value))
    .withMessage("This password is too common. Please choose a different one"),

  validationErrorHandler,
];

export const loginValidation = [
  emailField(),
  passwordField()
    .custom(atMostCharacters(LIMITS.loginPasswordCharacters))
    .withMessage("Password is too long"),

  validationErrorHandler,
];

export const sessionIdValidation = [
  param("sessionId")
    .matches(SESSION_ID_PATTERN)
    .withMessage("sessionId is not valid"),

  validationErrorHandler,
];
