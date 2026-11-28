import fs from 'fs/promises';
import path from 'path';
import { safeExecute } from '../../../../db/config.js';
import { BadRequestError, NotFoundError } from '../../../utils/errors/index.js';

// -----------------------------------------------------------------------------
// Configuration
// -----------------------------------------------------------------------------
const configuredMaxPdfs = Number(process.env.RAG_MAX_PDFS_PER_USER?.trim());
export const RAG_MAX_PDFS_PER_USER =
  Number.isInteger(configuredMaxPdfs) && configuredMaxPdfs > 0
    ? configuredMaxPdfs
    : 20;

const DOCUMENT_COLUMNS = `
  document_id, user_id, title, mime_type, storage_path, byte_size,
  status, error_message, created_at, updated_at
`;

// Same message for "does not exist" and "belongs to someone else".
const DOCUMENT_NOT_FOUND_MESSAGE = 'Document not found';

// -----------------------------------------------------------------------------
// Shared helpers
// -----------------------------------------------------------------------------

/**
 * Map a `documents` row to the API shape used in the RAG task specs.
 * @param {object} row
 * @returns {object}
 */
export function mapDocument(row) {
  return {
    document_id: row.document_id,
    title: row.title,
    mime_type: row.mime_type,
    byte_size: Number(row.byte_size),
    status: row.status,
    error_message: row.error_message ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    user_id: row.user_id,
    storage_path: row.storage_path,
  };
}

const toPositiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Load a document only if it belongs to the given user.
 * Missing and foreign documents both raise the same 404, so callers cannot
 * learn whether another user's document exists.
 * @param {number|string} userId - Authenticated user id (req.user.id).
 * @param {number|string} documentId
 * @returns {Promise<object>} mapped document
 * @throws {NotFoundError}
 */
export async function assertOwnedDocument(userId, documentId) {
  const ownerId = toPositiveInt(userId);
  const docId = toPositiveInt(documentId);
  if (!ownerId || !docId) {
    throw new NotFoundError(DOCUMENT_NOT_FOUND_MESSAGE);
  }

  // Ownership is part of the WHERE clause: one query, one possible outcome.
  const rows = await safeExecute(
    `SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE document_id = ? AND user_id = ? LIMIT 1`,
    [docId, ownerId],
  );
  if (rows.length === 0) {
    throw new NotFoundError(DOCUMENT_NOT_FOUND_MESSAGE);
  }
  return mapDocument(rows[0]);
}

/**
 * Count how many documents a user has (used for RAG_MAX_PDFS_PER_USER).
 * @param {number|string} userId
 * @returns {Promise<number>}
 */
export async function countDocumentsForUser(userId) {
  const rows = await safeExecute(
    'SELECT COUNT(*) AS total FROM documents WHERE user_id = ?',
    [userId],
  );
  return Number(rows[0]?.total ?? 0);
}

// -----------------------------------------------------------------------------
// Work-in-progress drafts (not routed yet; completed in later stages)
// -----------------------------------------------------------------------------

/* @param {object} param
 * @param {number} param.userId
 * @param {Express.Multer.File} param.file
 * @returns {Promise<object>} document row (without storage_path if you prefer omit in API - we'll return
 */
export async function createDocumentFromUploadService({ userId, file }) {
  if (!file) {
    throw new BadRequestError('PDF file is required (field name: file)');
  }

  // Check if the user already has too many PDFs.
  const count = await countDocumentsForUser(userId);
  if (count >= RAG_MAX_PDFS_PER_USER) {
    // Delete the uploaded temp file so it does not stay on disk forever.
    await fs.unlink(file.path).catch(() => {});
    throw new BadRequestError(
      `You can upload at most ${RAG_MAX_PDFS_PER_USER} PDFs. Delete one to add another.`,
    );
  }

  // Create a path like "42/abcdef123.pdf" (userId / filename).
  const relativePath = path.join(String(userId), file.filename);

  // Use the original filename (without extension) as the document title.
  const baseTitle =
    path.basename(
      file.originalname || 'document.pdf',
      path.extname(file.originalname || ''),
    ) || 'document';

  // Save the document row right away with status = "processing".
  // The frontend can show it in the list with a loading spinner.
// The frontend can show it in the list with a loading spinner.
  const insertSql = `
    INSERT INTO documents (user_id, title, mime_type, storage_path, byte_size, status)
    VALUES (?, ?, 'application/pdf', ?, ?, 'processing')
  `;
  const result = await safeExecute(insertSql, [
    userId,
    baseTitle.slice(0, 500),
    relativePath.replace(/\\/g, '/'), // Convert backslashes to forward slashes for MySQL
    file.size,
  ]);

  const documentId = result.insertId; }









  /**
 * Get the full metadata for a single document (after checking ownership).
 * @param {number} userId
 * @param {number} documentId
 * @returns {Promise<object>}
 */
export async function getDocumentMetaService(userId, documentId) {
  return assertOwnedDocument(userId, documentId);
}

