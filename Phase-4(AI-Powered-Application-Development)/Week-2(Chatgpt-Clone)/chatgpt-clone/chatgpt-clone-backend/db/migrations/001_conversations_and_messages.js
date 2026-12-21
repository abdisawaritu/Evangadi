// Migration 001 - multi-conversation model + utf8mb4.
//
// NON-DESTRUCTIVE: nothing is ever dropped or deleted.
//   * Old layout: one table `conversations(id, role, content, token_count, created_at)` that held
//     every message of the single global chat, in a 3-byte `utf8` charset.
//   * New layout: `conversations` (chats) + `messages`, both utf8mb4 (see db/schema.sql).
//
// Steps (each one checks the current state first, so a crash can simply be re-run):
//   1. If the old table is still named `conversations`: write a JSON backup, verify it,
//      then RENAME it to `legacy_messages`. That table is kept forever.
//   2. Create the new tables (idempotent DDL from schema.sql).
//   3. Import every legacy row - original id kept as `legacy_id`, original `created_at`
//      kept - into ONE chat titled "Imported history". Orphans are imported too (they are
//      only ignored when building the AI context). Count + checksum are verified inside
//      the transaction; a mismatch rolls the import back.
//   4. Best effort: ALTER DATABASE default charset to utf8mb4 (needs a privilege we may lack).
import fs from "node:fs/promises";
import path from "node:path";

export const name = "001_conversations_and_messages";

const IMPORT_TITLE = "Imported history";

async function tableExists(conn, database, table) {
  const [rows] = await conn.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? LIMIT 1",
    [database, table],
  );
  return rows.length > 0;
}

async function columnExists(conn, database, table, column) {
  const [rows] = await conn.query(
    "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1",
    [database, table, column],
  );
  return rows.length > 0;
}

async function writeVerifiedBackup(conn, backupDir, database, logger) {
  const [rows] = await conn.query("SELECT * FROM conversations ORDER BY id");
  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(backupDir, `legacy-conversations-${stamp}.json`);
  const payload = { exportedAt: new Date().toISOString(), database, table: "conversations", rowCount: rows.length, rows };
  await fs.writeFile(file, JSON.stringify(payload, null, 2), "utf8");

  const reread = JSON.parse(await fs.readFile(file, "utf8"));
  if (reread.rowCount !== rows.length || reread.rows.length !== rows.length) {
    throw new Error(`Backup verification failed for ${file}; aborting before any change was made.`);
  }
  logger.info(`  backup written and verified: ${file} (${rows.length} rows)`);
  return file;
}

async function checksum(conn, table) {
  const [[row]] = await conn.query(
    `SELECT COUNT(*) AS n, COALESCE(SUM(CRC32(content)), 0) AS crc FROM ${table}`,
  );
  return { n: Number(row.n), crc: String(row.crc) };
}

async function importLegacy(conn, logger) {
  const legacy = await checksum(conn, "legacy_messages");
  const [[already]] = await conn.query("SELECT COUNT(*) AS n FROM messages WHERE legacy_id IS NOT NULL");

  if (Number(already.n) > 0) {
    if (Number(already.n) !== legacy.n) {
      throw new Error(`Found ${already.n} imported rows but legacy_messages has ${legacy.n}; resolve manually.`);
    }
    logger.info(`  legacy import already done (${legacy.n} rows) - skipping`);
    return;
  }
  if (legacy.n === 0) {
    logger.info("  legacy_messages is empty - nothing to import");
    return;
  }

  await conn.beginTransaction();
  try {
    const [created] = await conn.query(
      `INSERT INTO conversations (title, created_at, updated_at)
       SELECT ?, MIN(created_at), MAX(created_at) FROM legacy_messages`,
      [IMPORT_TITLE],
    );
    const conversationId = created.insertId;

    await conn.query(
      `INSERT INTO messages (conversation_id, role, content, legacy_id, created_at)
       SELECT ?, role, content, id, created_at FROM legacy_messages ORDER BY id`,
      [conversationId],
    );

    const [[imported]] = await conn.query(
      "SELECT COUNT(*) AS n, COALESCE(SUM(CRC32(content)), 0) AS crc FROM messages WHERE conversation_id = ?",
      [conversationId],
    );
    if (Number(imported.n) !== legacy.n || String(imported.crc) !== legacy.crc) {
      throw new Error(
        `Import verification failed (legacy ${legacy.n}/${legacy.crc} vs imported ${imported.n}/${imported.crc}).`,
      );
    }
    await conn.commit();
    logger.info(`  imported ${legacy.n} legacy rows into chat #${conversationId} "${IMPORT_TITLE}" (count and checksum verified)`);
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}

export async function up({ conn, logger, backupDir, database, schemaStatements }) {
  // PRE-FLIGHT: refuse before changing anything if a previous `npm run migrate:rollback` left its
  // kept tables behind. (Their foreign-key names would collide with the new `messages` table, and
  // silently re-importing could duplicate data.) Nothing is deleted - the owner decides.
  for (const leftover of ["conversations_v2", "messages_v2"]) {
    if (await tableExists(conn, database, leftover)) {
      throw new Error(
        `\`${leftover}\` exists (kept by a previous rollback). Nothing was changed. ` +
          "Inspect it, then rename or drop it yourself once you are sure you no longer need it, and re-run `npm run migrate`.",
      );
    }
  }

  const hasConversations = await tableExists(conn, database, "conversations");
  const conversationsIsLegacy = hasConversations && (await columnExists(conn, database, "conversations", "role"));
  const hasLegacy = await tableExists(conn, database, "legacy_messages");

  if (conversationsIsLegacy) {
    if (hasLegacy) {
      throw new Error(
        "Both `conversations` (old layout) and `legacy_messages` exist. Refusing to guess which one to keep - resolve manually.",
      );
    }
    await writeVerifiedBackup(conn, backupDir, database, logger);
    await conn.query("RENAME TABLE conversations TO legacy_messages");
    logger.info("  renamed old table `conversations` -> `legacy_messages` (kept, never dropped)");
  }

  for (const statement of schemaStatements) {
    await conn.query(statement);
  }
  logger.info("  schema statements applied (idempotent)");

  if (await tableExists(conn, database, "legacy_messages")) {
    await importLegacy(conn, logger);
  }

  try {
    await conn.query(
      `ALTER DATABASE \`${database.replace(/`/g, "``")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    logger.info("  database default charset set to utf8mb4");
  } catch (error) {
    logger.warn(`  could not change the database default charset (${error.code}); tables are explicitly utf8mb4, so this is harmless`);
  }
}
