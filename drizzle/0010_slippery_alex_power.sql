CREATE TABLE `projectActivity` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`actorName` varchar(255),
	`eventType` varchar(64) NOT NULL,
	`description` varchar(512) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `projectActivity_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `privacyMode` enum('private','invite_only') DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `privateSharingEnabled` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `backupReminderDays` int DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `lastBackupAt` timestamp;