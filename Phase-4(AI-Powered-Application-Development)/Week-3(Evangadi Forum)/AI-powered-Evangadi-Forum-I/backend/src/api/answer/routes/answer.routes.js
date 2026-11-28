import express from "express";
import { createAnswerController } from "../controller/answer.controller.js";
import { createAnswerValidation } from "../validations/answer.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

/**
 * @route POST /api/answers
 * @desc Post a new answer
 * @access Protected
 */
router.post(
  "/",
  authenticateUser,
  createAnswerValidation,
  createAnswerController,
);
/**
 * @route GET /api/answers
 * @desc Get answers for a question with pagination
 * @access Public
 */
router.get("/", getAnswersValidation, getAnswersController);

/**
 * @route GET /api/answers/:answerId
 * @desc Get one answer
 * @access Public
 */
router.get("/:answerId", answerIdValidation, getSingleAnswerController);

/**
 * @route PATCH /api/answers/:answerId
 * @desc Update one answer
 * @access Protected
 */
router.patch(
  "/:answerId",
  authenticateUser,
  updateAnswerValidation,
  updateAnswerController,
);

router.delete();

export default router;
