// Input limits shared by the request validators. Lengths are counted in
// characters (code points), the way MySQL counts them. Keep in step with
// frontend/src/lib/limits.js.
export const LIMITS = Object.freeze({
  nameCharacters: 50,
  emailCharacters: 254,
  // bcrypt reads only the first 72 bytes of a password.
  newPasswordBytes: 72,
  // Sign-in accepts longer input, because older accounts may have registered a
  // longer password (bcrypt compared its first 72 bytes).
  loginPasswordCharacters: 1024,
  titleCharacters: 255,
  postCharacters: 16_000,
  keywordSearchCharacters: 255,
  aiQueryCharacters: 2000,
  // Text sent to the embedding model. The saved question is never shortened.
  // gemini-embedding-001 ignores text beyond about 2,048 tokens.
  embeddingCharacters: 10_000,
});

export const countCharacters = (value) => {
  let count = 0;
  for (const _character of value) count += 1;
  return count;
};

/** express-validator `custom` check: at most `max` characters. */
export const atMostCharacters = (max) => (value) =>
  typeof value !== "string" || countCharacters(value) <= max;

/** The first `max` characters, never splitting a surrogate pair. */
export const firstCharacters = (value, max) =>
  value.length <= max ? value : [...value].slice(0, max).join("");
