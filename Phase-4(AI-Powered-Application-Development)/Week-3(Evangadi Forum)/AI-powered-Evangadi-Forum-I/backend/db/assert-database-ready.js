// The server refuses to start on a database that lacks a column the code needs,
// instead of failing later on every sign-in and registration.

/**
 * @param {{ query: Function }} connection mysql2 connection
 * @throws {Error} when migrations 008 and 009 have not been applied
 */
export async function assertDatabaseReady(connection) {
  const [rows] = await connection.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'email_legacy_normalized'`,
  );
  if (rows.length === 0) {
    throw new Error(
      "This database is missing the column users.email_legacy_normalized (migrations 008 and 009). " +
        "Back up the database, then run: npm run db:migrate -- --confirm-database=<database name>",
    );
  }
}
