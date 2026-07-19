CREATE TABLE `chapters` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`slotNumber` int NOT NULL,
	`promptText` text NOT NULL,
	`photoUrl` varchar(512),
	`photoKey` varchar(512),
	`mediaUrl` varchar(512),
	`mediaKey` varchar(512),
	`mediaType` enum('audio','video'),
	`durationSeconds` int,
	`qrCodeUrl` varchar(512),
	`qrCodeKey` varchar(512),
	`status` enum('empty','photo_only','audio_only','complete') NOT NULL DEFAULT 'empty',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `chapters_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`recipientName` varchar(255),
	`status` enum('draft','recording','printing','completed') NOT NULL DEFAULT 'draft',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `prompts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`text` text NOT NULL,
	`category` varchar(64),
	`sortOrder` int NOT NULL DEFAULT 0,
	CONSTRAINT `prompts_id` PRIMARY KEY(`id`)
);
