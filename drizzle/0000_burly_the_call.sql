CREATE TABLE `answers` (
	`attempt_id` text NOT NULL,
	`question` integer NOT NULL,
	`value` integer,
	`version` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`attempt_id`, `question`),
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`exam_id` text NOT NULL,
	`student` text NOT NULL,
	`config` text NOT NULL,
	`questions` text NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`deadline` integer,
	`last_seen` integer,
	`violations` integer DEFAULT 0 NOT NULL,
	`acknowledged` integer DEFAULT 0 NOT NULL,
	`penalty` real DEFAULT 0 NOT NULL,
	`result` text,
	`consent_at` integer
);
--> statement-breakpoint
CREATE INDEX `attempts_user_created` ON `attempts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `attempts_one_open` ON `attempts` (`user_id`,`exam_id`) WHERE "attempts"."status" <> 'submitted';--> statement-breakpoint
CREATE TABLE `admin_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`action` text NOT NULL,
	`attempt_id` text,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `security_events` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`type` text NOT NULL,
	`detail` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`counted` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `events_attempt_time` ON `security_events` (`attempt_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `exam_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`config` text NOT NULL,
	`questions` text NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL
);
