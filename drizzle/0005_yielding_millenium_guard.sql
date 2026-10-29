ALTER TABLE `attempts` ADD `answer_key` text;--> statement-breakpoint
CREATE INDEX `request_limits_expiry` ON `request_limits` (`expires_at`);