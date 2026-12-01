-- Baseline: document_chunks, as it exists in the MySQL 5.7 development database.
-- Creates the table only when it is absent; never alters or drops it.
CREATE TABLE IF NOT EXISTS `document_chunks` (
  `chunk_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `document_id` int(11) NOT NULL,
  `chunk_index` int(11) NOT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `page_start` int(11) DEFAULT NULL,
  `page_end` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`chunk_id`),
  UNIQUE KEY `uniq_document_chunks_doc_index` (`document_id`,`chunk_index`),
  KEY `idx_document_chunks_document_id` (`document_id`),
  CONSTRAINT `document_chunks_ibfk_1` FOREIGN KEY (`document_id`) REFERENCES `documents` (`document_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
