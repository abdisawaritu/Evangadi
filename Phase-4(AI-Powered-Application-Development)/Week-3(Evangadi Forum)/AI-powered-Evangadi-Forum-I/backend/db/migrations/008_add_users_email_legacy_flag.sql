-- Marks accounts whose email was stored in the old normalised form (Gmail dots
-- removed and similar). Every account that exists when this runs was stored
-- that way, so existing rows get 1.
ALTER TABLE `users`
  ADD COLUMN `email_legacy_normalized` tinyint(1) NOT NULL DEFAULT 1;
