/**
 * Input limits, mirroring backend/src/utils/limits.js. The server enforces
 * them; these give early feedback.
 */
export const LIMITS = Object.freeze({
  nameCharacters: 50,
  emailCharacters: 254,
  newPasswordBytes: 72,
  loginPasswordCharacters: 1024,
  titleCharacters: 255,
  postCharacters: 16_000,
  keywordSearchCharacters: 255,
  aiQueryCharacters: 2000,
});

/** Characters as the server counts them (an emoji is one). */
export const countCharacters = (value) => [...String(value ?? "")].length;

/** Bytes in UTF-8. */
export const countBytes = (value) => new TextEncoder().encode(String(value ?? "")).length;
