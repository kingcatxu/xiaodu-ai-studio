CREATE TABLE `records` (
  `collection` text NOT NULL,
  `id` text NOT NULL,
  `payload` text NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  PRIMARY KEY (`collection`, `id`)
);
--> statement-breakpoint
CREATE INDEX `records_updated` ON `records` (`collection`, `updated_at`);
--> statement-breakpoint
CREATE TABLE `metadata` (
  `key` text PRIMARY KEY NOT NULL,
  `value` text NOT NULL
);
