// Thin wrapper around @google/genai.
//   * retries ONLY transient failures (HTTP 429, 503, network errors, per-attempt timeouts)
//   * never exceeds a total time budget (config.ai.requestBudgetMs) across all attempts
//   * turns every provider failure into an AppError with a safe, user-readable message
//     (raw provider text is never sent to the browser; it stays in `cause` for server logs)
import { GoogleGenAI } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../../../../config/ai.config.js";
import { AppError } from "../../../utils/app-error.js";

const BLOCKED_FINISH_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);
const NETWORK_ERROR_CODES = new Set(["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"]);
export const TRUNCATION_NOTICE = "\n\n_(The response was cut off because it reached the maximum length.)_";

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const unavailable = (cause) =>
  new AppError(503, "AI_UNAVAILABLE", "The AI service is busy right now. Please try again in a moment.", { cause });

/**
 * Classify a provider error.
 * @returns {{ retryable: boolean, error: AppError }}
 */
export function classifyProviderError(error) {
  const status = Number(error?.status);
  const name = error?.name;
  const causeCode = error?.cause?.code ?? error?.code;

  if (name === "AbortError" || name === "TimeoutError") {
    return { retryable: true, error: new AppError(504, "AI_TIMEOUT", "The AI took too long to respond. Please try again.", { cause: error }) };
  }
  if (status === 429) {
    return {
      retryable: true,
      error: new AppError(429, "AI_RATE_LIMITED", "The AI service is receiving too many requests. Please wait a moment and try again.", { cause: error }),
    };
  }
  if (status === 503 || status === 502 || status === 504 || status === 500) {
    // Only 503 is retried (the provider's documented "overloaded" signal); other 5xx are reported.
    return { retryable: status === 503, error: unavailable(error) };
  }
  if (status === 400) {
    return {
      retryable: false,
      error: new AppError(422, "AI_REQUEST_REJECTED", "The AI could not process this message. It may be too long or contain unsupported content.", { cause: error }),
    };
  }
  if (status === 401 || status === 403 || status === 404) {
    return {
      retryable: false,
      error: new AppError(502, "AI_MISCONFIGURED", "The AI service is not configured correctly. Check GEMINI_API_KEY and GEMINI_MODEL on the server.", { cause: error }),
    };
  }
  if ((error instanceof TypeError && /fetch failed/i.test(error.message)) || NETWORK_ERROR_CODES.has(causeCode)) {
    return { retryable: true, error: unavailable(error) };
  }
  return { retryable: false, error: new AppError(502, "AI_ERROR", "The AI service returned an unexpected error. Please try again.", { cause: error }) };
}

function extractReply(result) {
  const candidate = result?.candidates?.[0];
  const finishReason = candidate?.finishReason ? String(candidate.finishReason) : null;
  const blockReason = result?.promptFeedback?.blockReason ? String(result.promptFeedback.blockReason) : null;

  let text = "";
  try {
    text = typeof result?.text === "string" ? result.text : "";
  } catch {
    text = "";
  }

  if (!text.trim()) {
    if (blockReason || (finishReason && BLOCKED_FINISH_REASONS.has(finishReason))) {
      throw new AppError(422, "AI_BLOCKED", "The AI declined to answer this message (blocked by its safety filters). Try rephrasing it.", {
        details: { blockReason, finishReason },
      });
    }
    throw new AppError(502, "AI_EMPTY_RESPONSE", "The AI returned an empty response. Please try again.", { details: { finishReason } });
  }

  if (finishReason === "MAX_TOKENS") text += TRUNCATION_NOTICE;

  const usage = result?.usageMetadata ?? {};
  const completion = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
  return {
    text,
    truncated: finishReason === "MAX_TOKENS",
    promptTokens: Number.isFinite(usage.promptTokenCount) ? usage.promptTokenCount : null,
    completionTokens: completion > 0 ? completion : null,
  };
}

export function createGeminiClient({ aiConfig, sdk, sleep = defaultSleep, now = Date.now, random = Math.random, logger = console }) {
  const client = sdk ?? new GoogleGenAI({ apiKey: aiConfig.apiKey });

  /**
   * @param {{ history: object[], message: string, model: string }} input
   *   history: alternating {role:'user'|'model', parts:[{text}]} turns; message: the new user text.
   */
  async function generateReply({ history, message, model }) {
    const deadline = now() + aiConfig.requestBudgetMs;
    const contents = [...history, { role: "user", parts: [{ text: message }] }];
    let lastError = null;

    for (let attempt = 0; attempt <= aiConfig.maxRetries; attempt += 1) {
      const remaining = deadline - now();
      if (remaining <= 250) break;
      const timeoutMs = Math.min(aiConfig.attemptTimeoutMs, remaining);

      try {
        const result = await client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: aiConfig.temperature,
            maxOutputTokens: aiConfig.maxOutputTokens,
            httpOptions: { timeout: timeoutMs },
            abortSignal: AbortSignal.timeout(timeoutMs),
          },
        });
        return extractReply(result);
      } catch (error) {
        if (error instanceof AppError) throw error; // blocked/empty replies are not retryable
        const { retryable, error: appError } = classifyProviderError(error);
        lastError = appError;
        logger.warn?.(`[ai] attempt ${attempt + 1} failed (${appError.code}, status ${error?.status ?? "n/a"})`);
        if (!retryable || attempt === aiConfig.maxRetries) throw appError;

        const backoff = Math.round(600 * 2 ** attempt + random() * 250);
        if (deadline - now() <= backoff + 1_000) throw appError; // not enough budget left for another try
        await sleep(backoff);
      }
    }
    throw lastError ?? new AppError(504, "AI_TIMEOUT", "The AI took too long to respond. Please try again.");
  }

  return { generateReply };
}
