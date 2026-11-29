import "dotenv/config";
import express from "express";
import { errorHandler } from "./src/middleware/error-handler.js";
import { db } from "./db/config.js";
import { authenticateUser } from "./src/middleware/authentication.js";
import { mainRouter } from "./src/api/routes.js";

import cors from "cors";

const app = express();
const port = process.env.PORT || 3777;

// CORS: CORS_ORIGINS is a comma-separated allowlist of frontend origins
// (e.g. the Vite dev server http://localhost:5173). When it is not set, any
// origin is allowed, as before. Content-Disposition is exposed so the
// frontend can read the PDF filename from GET /api/rag/documents/:id/file.
const corsOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// Middleware
app.use(
  cors({
    origin: corsOrigins.length > 0 ? corsOrigins : "*",
    exposedHeaders: ["Content-Disposition"],
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/health", authenticateUser, (req, res) => {
  console.log(req.user);
  res.json({ status: "ok", timestamp: new Date() });
});
//  main router
app.use("/api", mainRouter);

app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // // Test database connection
    const connection = await db.getConnection();

    console.log("Database connection established successfully.");
    connection.release(); //  the connection is released  after  successfully connected.

    const server = app.listen(port, () => {
      console.log(`Server is running on port: ${port}`);
    });
    server.on("error", (error) => {
      console.error("Failed to start the server:", error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error("Database connection failed:", error.message);
    process.exitCode = 1;
  }
};

startServer();
