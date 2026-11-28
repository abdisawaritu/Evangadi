import { StatusCodes } from "http-status-codes";
import { BadRequestError } from "../../../utils/errors/index.js";
import {
  listDocumentsService,
  getDocumentMetaService,
  createDocumentFromUploadService,
  deletedocumentService,
  assertOwnedDocument,
  searchInDocumentService,
  queryDocumentService,
} from "../service/rag.service.js";
import { uploadRoot } from "../rag.upload.config.js";

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const createDocumentController = async (req, res, next) => {
  try {
    const data = await createDocumentFromUploadService({
      userId: req.user.id,
      file: req.file,
    });
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Document uploaded and processed.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Multer wraps file upload; map common errors to a clear message.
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
    next(new BadRequestError("PDF is too large for the upload limit."));
    return;
  }
  if (err.message === "Only PDF uploads are allowed") {
    next(new BadRequestError(err.message));
    return;
  }
  next(err);
};






/**
 * Stream PDF bytes for iframe preview (owner only, ready only).
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const getDocumentFileController = async (req, res, next) => {
  try {
    const row = await assertOwnedDocument(req.user.id, req.params.documentId);
    if (row.status !== 'ready') {
      throw new BadRequestError('Document is not ready for preview yet.');
    }
    const absPath = path.join(uploadRoot(), row.storage_path);
    const safeName = `${String(row.title)
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 80)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.sendFile(absPath, err => {
      if (err) next(err);
    });
  } catch (error) {
    next(error);
  }
};





/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const getDocumentMetaController = async (req, res, next) => {
  try {
    const data = await getDocumentMetaService(
      req.user.id,
      req.params.documentId,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Document fetched successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
};


