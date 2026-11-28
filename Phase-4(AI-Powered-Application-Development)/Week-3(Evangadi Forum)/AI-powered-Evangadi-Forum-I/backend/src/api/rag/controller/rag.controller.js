import fs from "fs/promises";
import multer from "multer";
import { StatusCodes } from "http-status-codes";
import { BadRequestError } from "../../../utils/errors/index.js";
import { assertOwnedDocument } from "../service/rag.service.js";
import { ONLY_PDF_MESSAGE, RAG_MAX_UPLOAD_MB } from "../rag.upload.config.js";

// -----------------------------------------------------------------------------
// Stage 1 foundation: every RAG route has its controller. Features scheduled
// for later stages answer 501 Not Implemented (same { msg } shape as the
// shared error handler). Document-scoped routes check ownership first, so a
// missing or foreign document is always 404, never 501.
// -----------------------------------------------------------------------------

const sendNotImplemented = (res, feature) =>
  res
    .status(StatusCodes.NOT_IMPLEMENTED)
    .json({ msg: `${feature} is not implemented yet.` });

/**
 * Builds a placeholder for a /documents/:documentId route:
 * ownership check (404) → 501.
 * @param {string} feature
 */
const ownedDocumentPlaceholder = (feature) => async (req, res, next) => {
  try {
    await assertOwnedDocument(req.user.id, req.params.documentId);
    sendNotImplemented(res, feature);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/rag/documents (Task 1, Stage 3).
 * The upload middleware already saved the PDF; remove it so placeholder
 * requests do not leave files on disk.
 */
export const createDocumentController = async (req, res, next) => {
  try {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
    sendNotImplemented(res, "Uploading and processing documents");
  } catch (error) {
    next(error);
  }
};

/**
 * Maps upload (multer) errors to clear 400 responses.
 * @param {Error} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const createDocumentMulterErrorHandler = (err, req, res, next) => {
  if (!err) {
    next();
    return;
  }
  if (err.code === "LIMIT_FILE_SIZE") {
    next(
      new BadRequestError(
        `PDF is too large for the upload limit (${RAG_MAX_UPLOAD_MB} MB).`,
      ),
    );
    return;
  }
  if (err.message === ONLY_PDF_MESSAGE) {
    next(new BadRequestError(err.message));
    return;
  }
  if (err instanceof multer.MulterError) {
    // e.g. wrong field name or more than one file.
    next(
      new BadRequestError(
        `Upload error: ${err.message}. Send one PDF in the "file" field.`,
      ),
    );
    return;
  }
  next(err);
};

/** GET /api/rag/documents (Task 6, Stage 2). */
export const listDocumentsController = (req, res) => {
  sendNotImplemented(res, "Listing documents");
};

/** GET /api/rag/documents/:documentId (Task 4, Stage 2). */
export const getDocumentMetaController = ownedDocumentPlaceholder(
  "Fetching document metadata",
);

/** GET /api/rag/documents/:documentId/file (Task 5, Stage 4). */
export const getDocumentFileController = ownedDocumentPlaceholder(
  "Streaming the document file",
);

/** DELETE /api/rag/documents/:documentId (Task 7, Stage 4). */
export const deleteDocumentController = ownedDocumentPlaceholder(
  "Deleting a document",
);

/** GET /api/rag/documents/:documentId/search (Task 2, Stage 5). */
export const searchInDocumentController = ownedDocumentPlaceholder(
  "Document search",
);

/** POST /api/rag/documents/:documentId/query (Task 3, Stage 6). */
export const queryDocumentController = ownedDocumentPlaceholder(
  "Document query",
);
