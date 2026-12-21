import express from "express";
import { createChatRouter } from "./chat/chat.routes.js";

export function createApiRouter({ chatController, chatLimiter, healthCheck }) {
  const router = express.Router();

  router.get("/health", async (req, res) => {
    try {
      await healthCheck();
      res.json({ success: true, data: { status: "ok", database: "up" } });
    } catch {
      res.status(503).json({ success: false, message: "The database is not reachable.", code: "DB_DOWN" });
    }
  });

  router.use("/chat", createChatRouter({ controller: chatController, chatLimiter }));
  return router;
}
