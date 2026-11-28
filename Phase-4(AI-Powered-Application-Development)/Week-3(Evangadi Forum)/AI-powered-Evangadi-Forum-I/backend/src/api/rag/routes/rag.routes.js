import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
  // other left here also
  listDocumentsController,
  getDocumentMetaController,
  createDocumentController,
  createDocumentMulterErrorHandler,
  deleteDocumentController,
  getDocumentFileController,
  searchInDocumentController,
  queryDocumentController,
} from "../controller/rag.controller.js";
import {
  documentIdParamValidation,
  searchInDocumentValidation,
  queryDocumentBodyValidation,
} from "../validations/rag.validation.js";

const router = express.Router();
const uploadSinglePdf = (req, res, next) => {
  ragPdfUpload.single("file")(req, res, (err) => {
    if (err) {
      createDocumentMulterErrorHandler(err, req, res, next);
      return;
    }
    next();
  });
};

router.post(
  '/documents',
  authenticateUser,
  uploadSinglePdf,
  createDocumentController,
);

/**
 * @route GET /api/rag/documents/:documentId/file
 * @desc Stream PDF for preview (register before generic :documentId GET)
 */
router.get(
  '/documents/:documentId/file',
  authenticateUser,
  documentIdParamValidation,
  getDocumentFileController,
);

/**
 * @route GET /api/rag/documents/:documentId/search
 */
router.get(
  '/documents/:documentId/search',
  authenticateUser,
  searchInDocumentValidation,
  searchInDocumentController,
);

/**
 * @route POST /api/rag/documents/:documentId/query
 */
router.post(
  '/documents/:documentId/query',
  authenticateUser,
  queryDocumentBodyValidation,
  queryDocumentController,
);

/**
 * @route GET /api/rag/documents/:documentId
 */
router.get(
  '/documents/:documentId',
  authenticateUser,
  documentIdParamValidation,
  getDocumentMetaController,
);

/**
 * @route DELETE /api/rag/documents/:documentId
 */
router.delete(
  '/documents/:documentId',
  authenticateUser,
  documentIdParamValidation,
  deleteDocumentController,
);

/**
 * @route GET /api/rag/documents
 */
router.get('/documents', authenticateUser, listDocumentsController);

export default router;



