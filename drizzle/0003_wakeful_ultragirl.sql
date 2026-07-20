CREATE TABLE `bookPages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`chapterId` int,
	`pageNumber` int NOT NULL,
	`template` enum('classic','modern','minimal','story') NOT NULL DEFAULT 'classic',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bookPages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pageElements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pageId` int NOT NULL,
	`type` enum('image','text','qr_code') NOT NULL,
	`xPercent` int NOT NULL DEFAULT 10,
	`yPercent` int NOT NULL DEFAULT 10,
	`widthPercent` int NOT NULL DEFAULT 40,
	`heightPercent` int NOT NULL DEFAULT 40,
	`content` text,
	`imageUrl` varchar(512),
	`zIndex` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `pageElements_id` PRIMARY KEY(`id`)
);
