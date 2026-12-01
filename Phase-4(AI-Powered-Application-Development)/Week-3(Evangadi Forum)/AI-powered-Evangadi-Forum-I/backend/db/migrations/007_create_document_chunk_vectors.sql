-- Baseline: document_chunk_vectors, as it exists in the MySQL 5.7 development database.
-- Creates the table only when it is absent; never alters or drops it.
CREATE TABLE IF NOT EXISTS `document_chunk_vectors` (
  `chunk_vector_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `chunk_id` bigint(20) NOT NULL,
  `source_text` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `embedding` json NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ready',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`chunk_vector_id`),
  UNIQUE KEY `uniq_chunk_vectors_chunk_id` (`chunk_id`),
  CONSTRAINT `document_chunk_vectors_ibfk_1` FOREIGN KEY (`chunk_id`) REFERENCES `document_chunks` (`chunk_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
