CREATE TABLE `chapterPersonTags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chapterId` int NOT NULL,
	`personId` int NOT NULL,
	`assetType` enum('photo','media','both') NOT NULL DEFAULT 'both',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `chapterPersonTags_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `familyMembers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`relationship` varchar(128),
	`color` varchar(32) NOT NULL DEFAULT '#8b2727',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `familyMembers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shareLinkChapters` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shareLinkId` int NOT NULL,
	`chapterId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shareLinkChapters_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shareLinks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`createdByUserId` int NOT NULL,
	`token` varchar(128) NOT NULL,
	`label` varchar(255),
	`includeMemoryLane` boolean NOT NULL DEFAULT true,
	`expiresAt` timestamp,
	`revokedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shareLinks_id` PRIMARY KEY(`id`),
	CONSTRAINT `shareLinks_token_unique` UNIQUE(`token`)
);
