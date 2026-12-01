import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import { atMostCharacters, LIMITS } from "../../../utils/limits.js";

export const createAnswerValidation = [
  body("questionId")
    .notEmpty()
    .withMessage("Question id is required")
    .bail()
    // A list or object would pass isInt item by item and break the query.
    .custom((value) => typeof value === "number" || typeof value === "string")
    .withMessage("Question id must be a positive integer")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Question id must be a positive integer")
    .toInt(),
  body("content")
    .isString()
    .withMessage("Answer content must be a string")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Answer content is required")
    .bail()
    .isLength({ min: 20 })
    .withMessage("Answer content must be at least 20 characters")
    .custom(atMostCharacters(LIMITS.postCharacters))
    .withMessage(`Answer content must be at most ${LIMITS.postCharacters} characters`),
  validationErrorHandler,
];

export const getAnswersValidation = [
  query("questionId")
    .notEmpty()
    .withMessage("questionId is required")
    .isInt({ min: 1 })
    .withMessage("questionId must be a positive integer")
    .toInt(),
  query("sortBy")
    .optional()
    .isIn(["newest", "oldest"])
    .withMessage("sortBy must be one of newest, oldest"),
  validationErrorHandler,
];

export const answerIdValidation = [];
