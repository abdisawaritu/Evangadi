// Request validation. Every function either returns clean values or throws a 400 AppError
// with a message that is safe and helpful to show to the user.
import { badRequest } from "../../../utils/app-error.js";

const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_TITLE_LENGTH = 200;
const MAX_SEARCH_LENGTH = 100;

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function bodyObject(body) {
  if (body === undefined || body === null) return {};
  if (!isPlainObject(body)) throw badRequest("The request body must be a JSON object.");
  return body;
}

export function parseId(value, label = "id") {
  if (typeof value !== "string" || !/^\d{1,15}$/.test(value) || Number(value) < 1) {
    throw badRequest(`"${label}" must be a positive whole number.`);
  }
  return Number(value);
}

function parseTitle(value) {
  if (typeof value !== "string") throw badRequest('"title" must be text.');
  const title = value.replace(/\s+/g, " ").trim();
  if (!title) throw badRequest('"title" cannot be empty.');
  if (title.length > MAX_TITLE_LENGTH) throw badRequest(`"title" must be at most ${MAX_TITLE_LENGTH} characters.`);
  return title;
}

function parseModel(value, allowedModels) {
  if (typeof value !== "string" || !allowedModels.includes(value)) {
    throw badRequest(`"model" must be one of: ${allowedModels.join(", ")}.`);
  }
  return value;
}

export function validateCreateConversation(body, { allowedModels }) {
  const input = bodyObject(body);
  const out = {};
  if (input.title !== undefined) out.title = parseTitle(input.title);
  if (input.model !== undefined && input.model !== null) out.model = parseModel(input.model, allowedModels);
  return out;
}

export function validateUpdateConversation(body, { allowedModels }) {
  const input = bodyObject(body);
  const out = {};
  if (input.title !== undefined) out.title = parseTitle(input.title);
  if (input.model !== undefined) out.model = input.model === null ? null : parseModel(input.model, allowedModels);
  if (Object.keys(out).length === 0) throw badRequest('Provide "title" and/or "model" to update.');
  return out;
}

export function validateSendMessage(body, { maxMessageChars, allowedModels }) {
  const input = bodyObject(body);

  if (typeof input.content !== "string") throw badRequest('"content" is required and must be text.');
  const content = input.content.trim();
  if (!content) throw badRequest("Please type a message before sending.");
  if (content.length > maxMessageChars) {
    throw badRequest(`Message is too long (${content.length.toLocaleString("en-US")} characters). The limit is ${maxMessageChars.toLocaleString("en-US")}.`);
  }

  const out = { content };

  if (input.conversationId !== undefined && input.conversationId !== null) {
    out.conversationId = parseId(String(input.conversationId), "conversationId");
  }
  if (input.clientId !== undefined && input.clientId !== null) {
    if (typeof input.clientId !== "string" || !CLIENT_ID_PATTERN.test(input.clientId)) {
      throw badRequest('"clientId" must be 8-64 letters, digits, "-" or "_".');
    }
    out.clientId = input.clientId;
  }
  if (input.model !== undefined && input.model !== null) out.model = parseModel(input.model, allowedModels);
  return out;
}

export function validateListQuery(query) {
  const out = { q: "", limit: 50, offset: 0 };

  if (query.q !== undefined) {
    if (typeof query.q !== "string") throw badRequest('"q" must be text.');
    out.q = query.q.trim();
    if (out.q.length > MAX_SEARCH_LENGTH) throw badRequest(`Search text must be at most ${MAX_SEARCH_LENGTH} characters.`);
  }
  if (query.limit !== undefined) {
    const n = Number(query.limit);
    if (!Number.isInteger(n) || n < 1 || n > 100) throw badRequest('"limit" must be a whole number from 1 to 100.');
    out.limit = n;
  }
  if (query.offset !== undefined) {
    const n = Number(query.offset);
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) throw badRequest('"offset" must be a whole number of 0 or more.');
    out.offset = n;
  }
  return out;
}
