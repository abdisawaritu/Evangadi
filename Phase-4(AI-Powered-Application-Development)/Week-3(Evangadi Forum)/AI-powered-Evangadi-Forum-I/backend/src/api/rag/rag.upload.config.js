import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';

// Backend root folder (this file lives in backend/src/api/rag/).
const BACKEND_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const DEFAULT_UPLOAD_DIR = 'uploads/rag';
// Spec default is 10 MB; RAG_MAX_UPLOAD_MB in .env overrides it.
const DEFAULT_MAX_UPLOAD_MB = 10;

/** Error message used by the PDF file filter (mapped to HTTP 400). */
export const ONLY_PDF_MESSAGE = 'Only PDF uploads are allowed';

const configuredMaxMb = Number(process.env.RAG_MAX_UPLOAD_MB?.trim());
export const RAG_MAX_UPLOAD_MB =
  Number.isFinite(configuredMaxMb) && configuredMaxMb > 0
    ? configuredMaxMb
    : DEFAULT_MAX_UPLOAD_MB;

/**
 * Absolute folder where RAG PDFs are stored.
 * A relative RAG_UPLOAD_DIR is resolved against the backend root (not the
 * process cwd), so the location does not change with where `node` is started.
 * @returns {string}
 */
export const uploadRoot = () =>
  path.resolve(
    BACKEND_ROOT,
    process.env.RAG_UPLOAD_DIR?.trim() || DEFAULT_UPLOAD_DIR,
  );

// Store each PDF at <uploadRoot>/<userId>/<timestamp>-<random>.pdf.
// The client's original filename is never used on disk.
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userId = Number(req.user?.id);
    if (!Number.isInteger(userId) || userId < 1) {
      cb(new Error('Authenticated user is required before upload'));
      return;
    }
    const dir = path.join(uploadRoot(), String(userId));
    fs.mkdir(dir, { recursive: true }).then(() => cb(null, dir), cb);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.pdf`);
  },
});

const pdfFileFilter = (req, file, cb) => {
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfName = path.extname(file.originalname || '').toLowerCase() === '.pdf';
  if (isPdfMime && isPdfName) {
    cb(null, true);
    return;
  }
  cb(new Error(ONLY_PDF_MESSAGE));
};

/** Multer instance for single-PDF uploads (use `.single('file')`). */
export const ragPdfUpload = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: Math.floor(RAG_MAX_UPLOAD_MB * 1024 * 1024),
    files: 1,
  },
});
