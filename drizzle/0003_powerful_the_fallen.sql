CREATE TABLE `attempt_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`result` text NOT NULL,
	`deadline` integer,
	`created_at` integer NOT NULL,
	`reason` text NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recovery_codes` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_by` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `request_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `support_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`attempt_id` text,
	`exam_id` text NOT NULL,
	`message` text NOT NULL,
	`device` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`resolution` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tickets_user_time` ON `support_tickets` (`user_id`,`created_at`);--> statement-breakpoint
DROP INDEX `enrollments_user`;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `exam_id` text DEFAULT 'primary' NOT NULL;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `identity_key` text;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `email_key` text;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `approved_at` integer;--> statement-breakpoint
ALTER TABLE `enrollments` ADD `approved_by` text;--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_exam_user` ON `enrollments` (`exam_id`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_approved_identity` ON `enrollments` (`exam_id`,`identity_key`) WHERE "enrollments"."status" IN ('enrolled','revoked');--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_approved_email` ON `enrollments` (`exam_id`,`email_key`) WHERE "enrollments"."status" IN ('enrolled','revoked');--> statement-breakpoint
CREATE INDEX `enrollments_exam_status` ON `enrollments` (`exam_id`,`status`);--> statement-breakpoint
DROP INDEX `student_sessions_registration`;--> statement-breakpoint
CREATE INDEX `student_sessions_registration_lookup` ON `student_sessions` (`registration_key`);--> statement-breakpoint
ALTER TABLE `attempts` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `attempts` ADD `lease_until` integer;--> statement-breakpoint
ALTER TABLE `attempts` ADD `submitted_at` integer;--> statement-breakpoint
CREATE INDEX `attempts_exam_created` ON `attempts` (`exam_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `attempts_deadline` ON `attempts` (`status`,`deadline`);