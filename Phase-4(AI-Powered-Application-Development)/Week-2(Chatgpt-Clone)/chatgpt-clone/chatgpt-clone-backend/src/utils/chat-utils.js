// Small pure helpers used by the chat service (unit tested in test/chat-utils.test.js).

/**
 * Turn the stored messages of ONE conversation into a strictly alternating
 * user -> assistant history for the model.
 *
 * Why: Gemini expects alternating turns. Any user message that is not immediately
 * followed by an assistant reply (an "orphan", e.g. left behind by an old failed
 * request - the legacy data contains some) is dropped, so it can never confuse
 * the model. Only the most recent `limit` messages are considered.
 *
 * @param {{role: 'user'|'assistant', content: string}[]} messages ascending by id
 * @returns {{role: 'user'|'model', parts: {text: string}[]}[]}
 */
export function buildHistory(messages, limit = 24) {
  const recent = limit > 0 ? messages.slice(-limit) : messages;
  const turns = [];
  let pendingUser = null;

  for (const message of recent) {
    if (!message || typeof message.content !== "string" || message.content.trim() === "") continue;
    if (message.role === "user") {
      pendingUser = message; // a newer user message replaces an unanswered one (orphan)
    } else if (message.role === "assistant" && pendingUser) {
      turns.push({ role: "user", parts: [{ text: pendingUser.content }] });
      turns.push({ role: "model", parts: [{ text: message.content }] });
      pendingUser = null;
    }
    // an assistant message with no user message before it is ignored
  }
  return turns; // a trailing unanswered user message is dropped
}

export const DEFAULT_TITLE = "New chat";

/** Short, single-line chat title from the first user message (code-point safe, so emoji are never cut in half). */
export function deriveTitle(content, maxLength = 48) {
  const flat = String(content ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[`*_#>~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const source = flat || String(content ?? "").replace(/\s+/g, " ").trim();
  if (!source) return DEFAULT_TITLE;

  const chars = Array.from(source);
  if (chars.length <= maxLength) return source;

  let cut = chars.slice(0, maxLength).join("");
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > maxLength * 0.6) cut = cut.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

/**
 * Serialises async work per key, so two sends to the same chat can never
 * interleave (which would break user/assistant alternation).
 */
export function createKeyedMutex() {
  const tails = new Map();
  return async function runExclusive(key, task) {
    const previous = tails.get(key) ?? Promise.resolve();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate);
    tails.set(key, tail);
    await previous;
    try {
      return await task();
    } finally {
      release();
      if (tails.get(key) === tail) tails.delete(key);
    }
  };
}

/** Escape LIKE wildcards so user search text is matched literally (used with ESCAPE '!'). */
export function escapeLike(value) {
  return String(value).replace(/[!%_]/g, "!$&");
}
