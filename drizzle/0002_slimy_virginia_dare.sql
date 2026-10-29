CREATE TABLE `student_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`registration_key` text NOT NULL,
	`student` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `student_sessions_user` ON `student_sessions` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `student_sessions_registration` ON `student_sessions` (`registration_key`);