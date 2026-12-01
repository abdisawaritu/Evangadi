import "dotenv/config";
import { createApp } from "./src/app.js";
import { assertDatabaseReady } from "./db/assert-database-ready.js";
import { db } from "./db/config.js";

const port = process.env.PORT || 3777;

// Start server
const startServer = async () => {
  let connection;
  try {
    // Fails when CORS_ORIGINS is missing in production.
    const app = createApp();

    // // Test database connection
    connection = await db.getConnection();
    console.log("Database connection established successfully.");
    await assertDatabaseReady(connection);
    connection.release(); //  the connection is released  after  successfully connected.
    connection = undefined;

    const server = app.listen(port, () => {
      console.log(`Server is running on port: ${port}`);
    });
    server.on("error", (error) => {
      console.error("Failed to start the server:", error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error("Server not started:", error.message);
    process.exitCode = 1;
    connection?.release();
    await db.end().catch(() => {});
  }
};

startServer();
