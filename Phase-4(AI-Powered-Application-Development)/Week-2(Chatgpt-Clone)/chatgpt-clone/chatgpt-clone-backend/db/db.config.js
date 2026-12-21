import mysql from "mysql2/promise";

// utf8mb4 on the connection is what lets 4-byte characters (emoji) travel to MySQL.
const CHARSET = "utf8mb4_unicode_ci";

const baseOptions = (db) => ({
  host: db.host,
  port: db.port,
  user: db.user,
  password: db.password,
  database: db.database,
  charset: CHARSET,
});

/** Shared connection pool used by the API. Never log these options: they hold the DB password. */
export function createPool(db) {
  return mysql.createPool({
    ...baseOptions(db),
    waitForConnections: true,
    connectionLimit: db.connectionLimit ?? 10,
    queueLimit: 0,
    enableKeepAlive: true,
  });
}

/** Single connection, used by the migration scripts. */
export function createConnection(db) {
  return mysql.createConnection(baseOptions(db));
}
