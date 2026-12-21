// HTTP layer only: validate input, call the service, shape the response envelope.
//   success -> { success: true,  data, message? }
//   failure -> { success: false, message, code }   (built by middleware/error-handler.js)
import {
  parseId,
  validateCreateConversation,
  validateListQuery,
  validateSendMessage,
  validateUpdateConversation,
} from "../validations/chat.validation.js";

const ok = (res, data, { status = 200, message } = {}) => {
  const body = { success: true, data };
  if (message) body.message = message;
  return res.status(status).json(body);
};

export function createChatController({ chatService, config }) {
  const limits = { maxMessageChars: config.limits.maxMessageChars, allowedModels: config.ai.allowedModels };

  return {
    getConfig: (req, res) => ok(res, chatService.getClientConfig()),

    async listConversations(req, res) {
      ok(res, await chatService.listConversations(validateListQuery(req.query)));
    },

    async createConversation(req, res) {
      const input = validateCreateConversation(req.body, limits);
      ok(res, { conversation: await chatService.createConversation(input) }, { status: 201 });
    },

    async getConversation(req, res) {
      ok(res, await chatService.getConversation(parseId(req.params.id)));
    },

    async updateConversation(req, res) {
      const id = parseId(req.params.id);
      const changes = validateUpdateConversation(req.body, limits);
      ok(res, { conversation: await chatService.updateConversation(id, changes) });
    },

    async deleteConversation(req, res) {
      const id = parseId(req.params.id);
      await chatService.deleteConversation(id);
      ok(res, { id }, { message: "Chat deleted." });
    },

    async sendMessage(req, res) {
      const input = validateSendMessage(req.body, limits);
      const result = await chatService.sendMessage(input);
      const { replayed, ...data } = result;
      ok(res, { ...data, replayed: replayed === true }, { status: replayed ? 200 : 201 });
    },
  };
}
