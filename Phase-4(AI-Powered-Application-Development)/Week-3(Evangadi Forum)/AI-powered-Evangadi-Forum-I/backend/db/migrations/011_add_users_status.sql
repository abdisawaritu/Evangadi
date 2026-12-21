-- Whether an account may use the application: active or suspended. Every
-- account that exists when this runs stays active. The application rejects any
-- other value on every request.
ALTER TABLE `users`
  ADD COLUMN `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active';
