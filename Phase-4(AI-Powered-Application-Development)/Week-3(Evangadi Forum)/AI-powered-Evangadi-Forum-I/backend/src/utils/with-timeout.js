import { ServiceUnavailableError } from "./errors/index.js";

const DEFAULT_EMBEDDING_TIMEOUT_MS = 20_000;

/** Longest time one embedding request may take (GEMINI_EMBEDDING_TIMEOUT_MS). */
export const embeddingTimeoutMs = () => {
  const value = Number(process.env.GEMINI_EMBEDDING_TIMEOUT_MS?.trim());
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_EMBEDDING_TIMEOUT_MS;
};

/**
 * Settle with `promise`, or reject with a 503 after `milliseconds`.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} milliseconds
 * @param {string} message shown to the client
 * @returns {Promise<T>}
 */
export function withTimeout(promise, milliseconds, message) {
  let timer;
  const deadline = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new ServiceUnavailableError(message)), milliseconds);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}
