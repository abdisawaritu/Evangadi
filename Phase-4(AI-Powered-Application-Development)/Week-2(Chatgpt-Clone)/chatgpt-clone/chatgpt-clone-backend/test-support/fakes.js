// In-memory stand-ins used by the automated tests. They implement the SAME interfaces as the
// real MySQL repository and the real Gemini client, so the real service/controller/HTTP stack
// can be exercised without a database or network.
import { loadConfig } from "../config/env.js";

/** Test config: real defaults, a dummy API key, generous rate limits unless overridden. */
export function testConfig(overrides = {}) {
  const base = loadConfig({ GEMINI_API_KEY: "test-key", GEMINI_MODELS: "model-b", GEMINI_MODEL: "model-a" });
  return {
    ...base,
    ...overrides,
    ai: { ...base.ai, ...(overrides.ai ?? {}) },
    limits: { ...base.limits, apiPerMinute: 10_000, chatPerMinute: 10_000, ...(overrides.limits ?? {}) },
  };
}

export function createFakeRepository() {
  const state = { conversations: [], messages: [], nextConversationId: 1, nextMessageId: 1 };
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const now = () => new Date().toISOString();

  const repo = {
    state,
    failNextSave: null, // set to an Error to make the next saveExchange fail (nothing may be stored)

    async getConversation(id) {
      const c = state.conversations.find((x) => x.id === id);
      return c ? clone(c) : null;
    },
    async createConversation({ title, model }) {
      const c = { id: state.nextConversationId++, title, model: model ?? null, createdAt: now(), updatedAt: now() };
      state.conversations.push(c);
      return clone(c);
    },
    async listConversations({ q, limit, offset }) {
      let list = [...state.conversations];
      if (q) {
        const needle = q.toLowerCase();
        list = list.filter(
          (c) =>
            c.title.toLowerCase().includes(needle) ||
            state.messages.some((m) => m.conversationId === c.id && m.content.toLowerCase().includes(needle)),
        );
      }
      list.sort((a, b) => (a.updatedAt === b.updatedAt ? b.id - a.id : a.updatedAt < b.updatedAt ? 1 : -1));
      return { conversations: clone(list.slice(offset, offset + limit)), hasMore: list.length > offset + limit };
    },
    async listMessages(conversationId, { limit }) {
      return clone(state.messages.filter((m) => m.conversationId === conversationId).slice(-limit));
    },
    async updateConversation(id, { title, model }) {
      const c = state.conversations.find((x) => x.id === id);
      if (!c) return null;
      if (title !== undefined) c.title = title;
      if (model !== undefined) c.model = model;
      c.updatedAt = now();
      return clone(c);
    },
    async deleteConversation(id) {
      const before = state.conversations.length;
      state.conversations = state.conversations.filter((c) => c.id !== id);
      state.messages = state.messages.filter((m) => m.conversationId !== id);
      return state.conversations.length < before;
    },
    async findExchangeByClientId(clientId) {
      const user = state.messages.find((m) => m.clientId === clientId);
      if (!user) return null;
      const assistant = state.messages.find((m) => m.conversationId === user.conversationId && m.role === "assistant" && m.id > user.id);
      const conversation = state.conversations.find((c) => c.id === user.conversationId);
      if (!assistant || !conversation) return null;
      return clone({ conversation, userMessage: strip(user), assistantMessage: strip(assistant) });
    },
    async saveExchange({ conversationId, newConversation, title, userContent, assistantContent, clientId }) {
      if (repo.failNextSave) {
        const error = repo.failNextSave;
        repo.failNextSave = null;
        throw error; // atomic: nothing stored
      }
      let conversation;
      if (conversationId) {
        conversation = state.conversations.find((c) => c.id === conversationId);
        if (!conversation) throw Object.assign(new Error("FK"), { code: "ER_NO_REFERENCED_ROW_2" });
      } else {
        conversation = { id: state.nextConversationId++, title: newConversation.title, model: newConversation.model ?? null, createdAt: now(), updatedAt: now() };
        state.conversations.push(conversation);
      }
      const user = { id: state.nextMessageId++, conversationId: conversation.id, role: "user", content: userContent, clientId: clientId ?? null, createdAt: now() };
      const assistant = { id: state.nextMessageId++, conversationId: conversation.id, role: "assistant", content: assistantContent, clientId: null, createdAt: now() };
      state.messages.push(user, assistant);
      if (title) conversation.title = title;
      conversation.updatedAt = now();
      return clone({ conversation, userMessage: strip(user), assistantMessage: strip(assistant) });
    },
    async ping() {},
  };

  function strip(message) {
    const { clientId, ...rest } = message; // eslint-disable-line no-unused-vars
    return rest;
  }
  return repo;
}

/** Fake AI client. `script` entries are strings (a reply) or Errors (thrown), consumed in order; default echoes. */
export function createFakeAi(script = []) {
  const queue = [...script];
  const calls = [];
  return {
    calls,
    async generateReply(input) {
      calls.push(JSON.parse(JSON.stringify(input)));
      const next = queue.length > 0 ? queue.shift() : `echo: ${input.message}`;
      if (next instanceof Error) throw next;
      return { text: next, truncated: false, promptTokens: 10, completionTokens: 5 };
    },
  };
}
