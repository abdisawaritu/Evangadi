import normalizeEmail from "validator/lib/normalizeEmail.js";

/** How new accounts are stored: trimmed and lowercased, nothing else. */
export const canonicalEmail = (email) => email.trim().toLowerCase();

/**
 * The form earlier versions stored (validator's default normalisation: Gmail
 * dots and "+" suffixes removed, Yahoo "-" suffixes removed, and similar).
 * Used only to find accounts flagged `email_legacy_normalized` and to group
 * rate-limit attempts. Never stored for new accounts.
 * @param {string} email canonical email
 */
export const legacyEmailForm = (email) => normalizeEmail(email) || email;
