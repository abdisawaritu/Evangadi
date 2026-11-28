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

