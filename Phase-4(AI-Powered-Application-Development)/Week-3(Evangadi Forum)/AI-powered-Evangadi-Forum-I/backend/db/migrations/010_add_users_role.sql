-- The role of every account: member, instructor, moderator or admin. The
-- allowed values are enforced by the application (MySQL 5.7 ignores CHECK).
-- Every account that exists when this runs becomes a member.
ALTER TABLE `users`
  ADD COLUMN `role` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member';
