CREATE TABLE `exam_counts` (
	`exam_id` text PRIMARY KEY NOT NULL,
	`joined` integer DEFAULT 0 NOT NULL,
	`pending` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `paper_questions` (
	`paper_id` text NOT NULL,
	`question` integer NOT NULL,
	`content` text NOT NULL,
	PRIMARY KEY(`paper_id`, `question`),
	FOREIGN KEY (`paper_id`) REFERENCES `paper_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `paper_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `attempts` ADD `paper_id` text REFERENCES paper_versions(id);--> statement-breakpoint
CREATE INDEX `attempts_due` ON `attempts` (`exam_id`,`deadline`,`id`) WHERE "attempts"."status" <> 'submitted';--> statement-breakpoint
CREATE INDEX `enrollments_roster_cursor` ON `enrollments` (`exam_id`,CASE WHEN "status"='pending' THEN 0 ELSE 1 END,`created_at`,`id`);
--> statement-breakpoint
CREATE TRIGGER enrollment_counts_before_insert BEFORE INSERT ON enrollments BEGIN
 INSERT INTO exam_counts(exam_id,joined,pending,total)
 SELECT NEW.exam_id,
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=NEW.exam_id AND status='enrolled' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=NEW.exam_id AND status='pending' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=NEW.exam_id)
 WHERE NOT EXISTS(SELECT 1 FROM exam_counts WHERE exam_id=NEW.exam_id);
 END;

--> statement-breakpoint
CREATE TRIGGER enrollment_counts_before_update BEFORE UPDATE ON enrollments BEGIN
 INSERT INTO exam_counts(exam_id,joined,pending,total)
 SELECT OLD.exam_id,
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id AND status='enrolled' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id AND status='pending' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id)
 WHERE NOT EXISTS(SELECT 1 FROM exam_counts WHERE exam_id=OLD.exam_id);
 END;

--> statement-breakpoint
CREATE TRIGGER enrollment_counts_before_delete BEFORE DELETE ON enrollments BEGIN
 INSERT INTO exam_counts(exam_id,joined,pending,total)
 SELECT OLD.exam_id,
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id AND status='enrolled' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id AND status='pending' AND user_id IS NOT NULL),
 (SELECT COUNT(*) FROM enrollments WHERE exam_id=OLD.exam_id)
 WHERE NOT EXISTS(SELECT 1 FROM exam_counts WHERE exam_id=OLD.exam_id);
 END;

--> statement-breakpoint
CREATE TRIGGER enrollment_counts_after_insert AFTER INSERT ON enrollments BEGIN
UPDATE exam_counts SET joined=joined+CASE WHEN NEW.status='enrolled' AND NEW.user_id IS NOT NULL THEN 1 ELSE 0 END,pending=pending+CASE WHEN NEW.status='pending' AND NEW.user_id IS NOT NULL THEN 1 ELSE 0 END,total=total+1 WHERE exam_id=NEW.exam_id;
END;

--> statement-breakpoint
CREATE TRIGGER enrollment_counts_after_update AFTER UPDATE ON enrollments BEGIN
UPDATE exam_counts SET joined=joined-CASE WHEN OLD.status='enrolled' AND OLD.user_id IS NOT NULL THEN 1 ELSE 0 END,pending=pending-CASE WHEN OLD.status='pending' AND OLD.user_id IS NOT NULL THEN 1 ELSE 0 END,total=total-1 WHERE exam_id=OLD.exam_id;
UPDATE exam_counts SET joined=joined+CASE WHEN NEW.status='enrolled' AND NEW.user_id IS NOT NULL THEN 1 ELSE 0 END,pending=pending+CASE WHEN NEW.status='pending' AND NEW.user_id IS NOT NULL THEN 1 ELSE 0 END,total=total+1 WHERE exam_id=NEW.exam_id;
END;

--> statement-breakpoint
CREATE TRIGGER enrollment_counts_after_delete AFTER DELETE ON enrollments BEGIN
UPDATE exam_counts SET joined=joined-CASE WHEN OLD.status='enrolled' AND OLD.user_id IS NOT NULL THEN 1 ELSE 0 END,pending=pending-CASE WHEN OLD.status='pending' AND OLD.user_id IS NOT NULL THEN 1 ELSE 0 END,total=total-1 WHERE exam_id=OLD.exam_id;
END;

--> statement-breakpoint
CREATE TRIGGER enrollment_exam_immutable BEFORE UPDATE OF exam_id ON enrollments WHEN OLD.exam_id != NEW.exam_id BEGIN SELECT RAISE(ABORT,'Enrollment exam cannot change'); END;
