-- ChatGPT Clone - database schema (MySQL 5.7+ / 8.x), utf8mb4 everywhere.
--
-- This file is the single source of truth for a fresh install. `npm run migrate`
-- executes exactly these statements (then records the migration), so a database
-- created from this file and one created by the migration are identical.
--
-- Fresh install options (pick one):
--   1) npm run migrate                      (recommended)
--   2) mysql -u <user> -p <database> < db/schema.sql   and then  npm run migrate
--
-- Every statement is idempotent (IF NOT EXISTS). Statements are separated by a
-- semicolon at the end of a line; keep that convention (the migration splits on it).

CREATE TABLE IF NOT EXISTS schema_migrations (
  name       VARCHAR(190) NOT NULL,
  applied_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per chat shown in the sidebar.
CREATE TABLE IF NOT EXISTS conversations (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title      VARCHAR(200)    NOT NULL DEFAULT 'New chat',
  model      VARCHAR(100)    NULL,
  created_at TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_conversations_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per message. A user message and its assistant reply are always written
-- together in one transaction, so a conversation never contains a dangling message.
CREATE TABLE IF NOT EXISTS messages (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id   BIGINT UNSIGNED NOT NULL,
  role              ENUM('user','assistant') NOT NULL,
  content           MEDIUMTEXT      NOT NULL,
  prompt_tokens     INT UNSIGNED    NULL,
  completion_tokens INT UNSIGNED    NULL,
  client_id         VARCHAR(64)     NULL,
  legacy_id         BIGINT UNSIGNED NULL,
  created_at        TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_messages_conversation (conversation_id, id),
  -- Idempotency key sent by the browser for each user message: a retry of the same
  -- send (e.g. after a network drop) returns the stored exchange instead of duplicating it.
  UNIQUE KEY uq_messages_client_id (client_id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id)
    REFERENCES conversations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
