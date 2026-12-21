// The only module that talks to the backend. Everything else works with plain values and
// ApiError, so components never have to know about axios or the response envelope:
//   success -> { success: true,  data }
//   failure -> { success: false, message, code }
import axios from "axios";

/** Set VITE_API_URL at build time for another host (see .env.example). */
export const API_BASE_URL = (import.meta.env?.VITE_API_URL || "http://localhost:3000/api").replace(/\/+$/, "");

const DEFAULT_TIMEOUT_MS = 15_000;
/** Used until GET /chat/config tells us the server's real budget. Must exceed it (see sendMessage). */
export const FALLBACK_SEND_TIMEOUT_MS = 80_000;
/** Extra time on top of the server's request budget so the browser never gives up first. */
const SEND_TIMEOUT_MARGIN_MS = 15_000;

/** An error whose `message` is always safe and readable to show to the user. */
export class ApiError extends Error {
  constructor(message, { code = "UNKNOWN", status = null, retryable = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

/** Turn anything axios can throw into an ApiError with a human message. */
export function toApiError(error) {
  if (error instanceof ApiError) return error;

  if (axios.isCancel?.(error) || error?.code === "ERR_CANCELED") {
    return new ApiError("The request was cancelled.", { code: "ABORTED" });
  }

  const response = error?.response;
  if (response) {
    const body = response.data;
    if (body && body.success === false && typeof body.message === "string") {
      return new ApiError(body.message, {
        code: body.code || "SERVER_ERROR",
        status: response.status,
        retryable: response.status >= 500 || response.status === 429,
      });
    }
    // not our envelope (proxy error page, HTML, empty body ...)
    return new ApiError(`The server returned an unexpected response (HTTP ${response.status}).`, {
      code: "BAD_RESPONSE",
      status: response.status,
      retryable: response.status >= 500,
    });
  }

  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return new ApiError(
      "The reply took too long. Your message may already be saved - press Retry and it will not be sent twice.",
      { code: "CLIENT_TIMEOUT", retryable: true },
    );
  }

  return new ApiError(
    "Cannot reach the server. Check your connection and that the backend is running, then try again.",
    { code: "NETWORK_ERROR", retryable: true },
  );
}

/**
 * @param {{ baseURL?: string, http?: import("axios").AxiosInstance }} [options]
 *   `http` can be replaced in tests.
 */
export function createApiClient({ baseURL = API_BASE_URL, http } = {}) {
  const instance =
    http ??
    axios.create({
      baseURL,
      timeout: DEFAULT_TIMEOUT_MS,
      headers: { "Content-Type": "application/json" },
    });

  async function call(request) {
    let response;
    try {
      response = await request();
    } catch (error) {
      throw toApiError(error);
    }
    const body = response?.data;
    if (!body || body.success !== true) {
      throw new ApiError(body?.message || "The server returned an unexpected response.", {
        code: body?.code || "BAD_RESPONSE",
        status: response?.status ?? null,
      });
    }
    return body.data;
  }

  return {
    getConfig: () => call(() => instance.get("/chat/config")),

    listConversations: ({ q = "", limit = 30, offset = 0, signal } = {}) =>
      call(() => instance.get("/chat/conversations", { params: { q: q || undefined, limit, offset }, signal })),

    getConversation: (id, { signal } = {}) => call(() => instance.get(`/chat/conversations/${id}`, { signal })),

    renameConversation: (id, title) =>
      call(() => instance.patch(`/chat/conversations/${id}`, { title })).then((d) => d.conversation),

    setConversationModel: (id, model) =>
      call(() => instance.patch(`/chat/conversations/${id}`, { model })).then((d) => d.conversation),

    deleteConversation: (id) => call(() => instance.delete(`/chat/conversations/${id}`)),

    /**
     * @param {{conversationId?: number|null, content: string, clientId: string, model?: string|null}} input
     * @param {{timeoutMs?: number}} [options] the server may spend up to its `requestBudgetMs` talking to the AI;
     *   the browser must wait longer than that, otherwise a "failed" send could in fact have succeeded.
     */
    sendMessage: ({ conversationId, content, clientId, model }, { timeoutMs = FALLBACK_SEND_TIMEOUT_MS } = {}) =>
      call(() =>
        instance.post(
          "/chat/messages",
          { conversationId: conversationId ?? undefined, content, clientId, model: model || undefined },
          { timeout: timeoutMs },
        ),
      ),
  };
}

/** Timeout for a send, derived from the server's own request budget. */
export const sendTimeoutFor = (requestBudgetMs) =>
  Number.isFinite(requestBudgetMs) && requestBudgetMs > 0
    ? requestBudgetMs + SEND_TIMEOUT_MARGIN_MS
    : FALLBACK_SEND_TIMEOUT_MS;

export const api = createApiClient();
