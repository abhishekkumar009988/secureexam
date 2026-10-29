CREATE TABLE `enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`name` text NOT NULL,
	`roll` text NOT NULL,
	`email` text NOT NULL,
	`user_id` text,
	`status` text DEFAULT 'invited' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`claimed_at` integer,
	`attempt_id` text,
	FOREIGN KEY (`batch_id`) REFERENCES `invitation_batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_code` ON `enrollments` (`code_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_user` ON `enrollments` (`user_id`);--> statement-breakpoint
CREATE INDEX `enrollments_created` ON `enrollments` (`created_at`);--> statement-breakpoint
CREATE INDEX `enrollments_batch` ON `enrollments` (`batch_id`);--> statement-breakpoint
CREATE TABLE `invitation_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`count` integer NOT NULL
);
