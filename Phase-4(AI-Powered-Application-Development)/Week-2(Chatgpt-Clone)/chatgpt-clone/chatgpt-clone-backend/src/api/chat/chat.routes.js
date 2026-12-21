import express from "express";

/**
 * Routes mounted at /api/chat
 *   GET    /config                      models + limits for the UI
 *   GET    /conversations?q=&limit=&offset=   list / search chats
 *   POST   /conversations               create an empty chat
 *   GET    /conversations/:id           a chat with its messages
 *   PATCH  /conversations/:id           rename / change model
 *   DELETE /conversations/:id           delete a chat and its messages
 *   POST   /messages                    send a message (creates the chat if conversationId is omitted)
 */
export function createChatRouter({ controller, chatLimiter }) {
  const router = express.Router();

  router.get("/config", controller.getConfig);

  router.get("/conversations", controller.listConversations);
  router.post("/conversations", controller.createConversation);
  router.get("/conversations/:id", controller.getConversation);
  router.patch("/conversations/:id", controller.updateConversation);
  router.delete("/conversations/:id", controller.deleteConversation);

  router.post("/messages", chatLimiter, controller.sendMessage);

  return router;
}
