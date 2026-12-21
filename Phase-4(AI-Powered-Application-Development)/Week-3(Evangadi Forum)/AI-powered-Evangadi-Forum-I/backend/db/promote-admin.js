// Makes an existing account an administrator. This is the only way to create
// the first one: there is deliberately no public route for it. It runs on the
// computer that holds the database credentials (backend/.env), never over HTTP.
//
//   npm run admin:promote -- --email <address> [--confirm-database=<name>]
//
// The account must already be registered. A database whose name does not end in
// "_test" is only changed when its exact name is typed as confirmation. The
// change is written to audit_log with no acting user and source "script".
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { assertDatabaseReady } from "./assert-database-ready.js";
import { isTestDatabaseName } from "./assert-test-database.js";
import { connectionConfig, db } from "./config.js";
import { findAccountByEmail } from "../src/api/auth/service/auth.service.js";
import { changeUserRole } from "../src/api/admin/service/user-role.service.js";

/** Refuses a database that is not a test database unless its name was typed. */
export function assertPromotionAllowed(database, confirmedDatabase) {
  if (isTestDatabaseName(database) || confirmedDatabase === database) return;
  throw new Error(
    `Refusing to change "${database}": its name does not end in "_test". ` +
      `Back it up first, then add --confirm-database=${database}`,
  );
}

/**
 * @param {string[]} argv command-line arguments
 * @param {{ log?: (line: string) => void }} [output]
 * @returns {Promise<{ id: number, alreadyAdmin: boolean }>}
 */
export async function promoteToAdmin(argv, { log = console.log } = {}) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      email: { type: "string" },
      "confirm-database": { type: "string" },
    },
  });
  if (!values.email || positionals.length > 0) {
    throw new Error(
      "Usage: npm run admin:promote -- --email <address> [--confirm-database=<name>]",
    );
  }

  const database = connectionConfig.database;
  assertPromotionAllowed(database, values["confirm-database"]);

  const connection = await db.getConnection();
  try {
    await assertDatabaseReady(connection);
  } finally {
    connection.release();
  }

  const account = await findAccountByEmail(
    "user_id, first_name, last_name, role, status",
    values.email,
  );
  if (!account) {
    throw new Error("No account has that email address. Register it first, then run this again.");
  }
  if (account.status !== "active") {
    throw new Error(`Account ${account.user_id} is ${account.status}; only an active account can be promoted.`);
  }
  if (account.role === "admin") {
    log(`Account ${account.user_id} (${account.first_name} ${account.last_name}) is already an administrator.`);
    return { id: account.user_id, alreadyAdmin: true };
  }

  await changeUserRole({
    actorUserId: null,
    targetUserId: account.user_id,
    newRole: "admin",
    source: "script",
  });
  log(
    `Account ${account.user_id} (${account.first_name} ${account.last_name}) is now an administrator in "${database}".`,
  );
  return { id: account.user_id, alreadyAdmin: false };
}

const runAsScript =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (runAsScript) {
  promoteToAdmin(process.argv.slice(2))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => db.end());
}
