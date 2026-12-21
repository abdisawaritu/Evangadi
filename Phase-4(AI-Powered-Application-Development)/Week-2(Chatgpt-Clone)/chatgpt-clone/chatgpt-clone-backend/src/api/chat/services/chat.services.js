// Chat business logic. Dependencies are injected (repository, AI client, config) so the
// whole flow can be tested without MySQL or Gemini.
//
// Sending a message (the part that used to corrupt data):
//   1. read the chat's history and normalise it to strict user/assistant alternation
//   2. ask the model for a reply                       <- nothing is written yet
//   3. save user message + reply (+ new chat) in ONE transaction
// If step 2 or 3 fails nothing was saved, so there are no orphan rows to clean up later.
import crypto from "node:crypto";
import { AppError, notFound } from "../../../utils/app-error.js";
import { DEFAULT_TITLE, buildHistory, createKeyedMutex, deriveTitle } from "../../../utils/chat-utils.js";

const MESSAGES_PER_PAGE = 500;

export function createChatService({ repository, ai, config }) {
  const runExclusive = createKeyedMutex();
  const { allowedModels, defaultModel } = config.ai;

  const effectiveModel = (stored) => (stored && allowedModels.includes(stored) ? stored : defaultModel);

  async function requireConversation(id) {
    const conversation = await repository.getConversation(id);
    if (!conversation) throw notFound("That chat does not exist (it may have been deleted).");
    return conversation;
  }

  return {
    /** Public settings the browser needs (model list, limits, how long a send may take). */
    getClientConfig() {
      return {
        defaultModel,
        models: allowedModels.map((id) => ({ id, label: id })),
        maxMessageChars: config.limits.maxMessageChars,
        requestBudgetMs: config.ai.requestBudgetMs,
      };
    },

    listConversations(query) {
      return repository.listConversations(query);
    },

    createConversation({ title, model }) {
      return repository.createConversation({ title: title ?? DEFAULT_TITLE, model: model ?? null });
    },

    async getConversation(id) {
      const conversation = await requireConversation(id);
      const messages = await repository.listMessages(id, { limit: MESSAGES_PER_PAGE });
      return { conversation, messages };
    },

    async updateConversation(id, changes) {
      const updated = await repository.updateConversation(id, changes);
      if (!updated) throw notFound("That chat does not exist (it may have been deleted).");
      return updated;
    },

    async deleteConversation(id) {
      const deleted = await repository.deleteConversation(id);
      if (!deleted) throw notFound("That chat does not exist (it may have been deleted).");
    },

    /**
     * @param {{conversationId?: number, content: string, clientId?: string, model?: string}} input
     *   no conversationId => a new chat is created together with the first exchange.
     */
    async sendMessage({ conversationId, content, clientId, model }) {
      const lockKey = conversationId ? `c:${conversationId}` : `n:${clientId ?? crypto.randomUUID()}`;

      return runExclusive(lockKey, async () => {
        // Idempotent retry: the same clientId always returns the stored exchange.
        if (clientId) {
          const existing = await repository.findExchangeByClientId(clientId);
          if (existing) return { ...existing, replayed: true };
        }

        let conversation = null;
        let history = [];
        if (conversationId) {
          conversation = await requireConversation(conversationId);
          const stored = await repository.listMessages(conversationId, { limit: config.limits.historyMessages });
          history = buildHistory(stored, config.limits.historyMessages);
        }

        const modelToUse = effectiveModel(model ?? conversation?.model);
        const reply = await ai.generateReply({ history, message: content, model: modelToUse });

        const isFirstMessage = !conversation || conversation.title === DEFAULT_TITLE;
        try {
          const saved = await repository.saveExchange({
            conversationId: conversation?.id ?? null,
            newConversation: conversation ? null : { title: deriveTitle(content), model: model ?? null },
            title: conversation && isFirstMessage ? deriveTitle(content) : null,
            userContent: content,
            assistantContent: reply.text,
            clientId,
            promptTokens: reply.promptTokens,
            completionTokens: reply.completionTokens,
          });
          return { ...saved, replayed: false, truncated: reply.truncated === true };
        } catch (error) {
          if (error?.code === "ER_NO_REFERENCED_ROW_2") {
            throw notFound("That chat was deleted while the AI was replying.");
          }
          if (error?.code === "ER_DUP_ENTRY" && clientId) {
            const existing = await repository.findExchangeByClientId(clientId);
            if (existing) return { ...existing, replayed: true };
          }
          if (error instanceof AppError) throw error;
          throw new AppError(500, "SAVE_FAILED", "Your message could not be saved. Nothing was stored; please try again.", { cause: error });
        }
      });
    },
  };
}
