-- Append-only record of administrative actions. Stage 2 writes role changes;
-- later stages add actions. actor_user_id is NULL when the local script made
-- the change. Accounts are suspended, never deleted, so the references stay.
CREATE TABLE IF NOT EXISTS `audit_log` (
  `audit_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `actor_user_id` int(11) NULL DEFAULT NULL,
  `source` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'api',
  `action` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_user_id` int(11) NULL DEFAULT NULL,
  `old_value` varchar(100) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
  `new_value` varchar(100) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`audit_id`),
  KEY `idx_audit_log_target` (`target_user_id`, `created_at`),
  KEY `idx_audit_log_actor` (`actor_user_id`, `created_at`),
  KEY `idx_audit_log_created_at` (`created_at`),
  CONSTRAINT `audit_log_ibfk_1` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `audit_log_ibfk_2` FOREIGN KEY (`target_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
