CREATE TABLE `contributionRequests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`collaboratorId` int,
	`subject` varchar(255) NOT NULL,
	`instructions` text,
	`dueLabel` varchar(128),
	`status` enum('open','complete','archived') NOT NULL DEFAULT 'open',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contributionRequests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projectCollaborators` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(320),
	`role` enum('viewer','contributor','editor') NOT NULL DEFAULT 'contributor',
	`status` enum('invited','active') NOT NULL DEFAULT 'invited',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `projectCollaborators_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `storyReactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`chapterId` int NOT NULL,
	`authorName` varchar(255) NOT NULL,
	`reaction` varchar(32) NOT NULL DEFAULT 'heart',
	`message` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `storyReactions_id` PRIMARY KEY(`id`)
);
