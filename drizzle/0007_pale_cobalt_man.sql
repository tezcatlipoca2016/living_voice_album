CREATE TABLE `timelineEntries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`chapterId` int,
	`title` varchar(255) NOT NULL,
	`dateLabel` varchar(128),
	`year` int,
	`description` text,
	`sourceType` enum('chapter','memory','manual') NOT NULL DEFAULT 'manual',
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `timelineEntries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `chapters` ADD `photoCaption` text;--> statement-breakpoint
ALTER TABLE `chapters` ADD `storyLocation` varchar(255);--> statement-breakpoint
ALTER TABLE `chapters` ADD `storyYear` int;--> statement-breakpoint
ALTER TABLE `chapters` ADD `storyDateLabel` varchar(128);