// The server refuses to start on a database that lacks something the code
// needs, instead of failing later on every sign-in and request.

const REQUIRED_COLUMNS = [
  ["users", "email_legacy_normalized", "migrations 008 and 009"],
  ["users", "role", "migration 010"],
  ["users", "status", "migration 011"],
];
const REQUIRED_TABLES = [
  ["sessions", "migration 012"],
  ["audit_log", "migration 013"],
];

/**
 * @param {{ query: Function }} connection mysql2 connection
 * @throws {Error} when a migration the application needs has not been applied
 */
export async function assertDatabaseReady(connection) {
  const [columns] = await connection.query(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`,
  );
  const [tables] = await connection.query(
    `SELECT TABLE_NAME AS tableName FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()`,
  );
  const haveColumn = new Set(columns.map((row) => `${row.tableName}.${row.columnName}`));
  const haveTable = new Set(tables.map((row) => row.tableName));

  const missing = [
    ...REQUIRED_COLUMNS.filter(([table, column]) => !haveColumn.has(`${table}.${column}`)).map(
      ([table, column, migration]) => `column ${table}.${column} (${migration})`,
    ),
    ...REQUIRED_TABLES.filter(([table]) => !haveTable.has(table)).map(
      ([table, migration]) => `table ${table} (${migration})`,
    ),
  ];
  if (missing.length > 0) {
    throw new Error(
      `This database is missing: ${missing.join("; ")}. ` +
        "Back up the database, then run: npm run db:migrate -- --confirm-database=<database name>",
    );
  }
}
