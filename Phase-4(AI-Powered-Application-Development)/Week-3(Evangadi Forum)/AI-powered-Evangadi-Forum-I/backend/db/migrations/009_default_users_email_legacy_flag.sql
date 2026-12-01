-- Accounts created from now on store the email as typed (trimmed, lowercased).
ALTER TABLE `users`
  ALTER COLUMN `email_legacy_normalized` SET DEFAULT 0;
