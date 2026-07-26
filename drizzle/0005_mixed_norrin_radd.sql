CREATE TABLE `memories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`userId` int NOT NULL,
	`text` text NOT NULL,
	`keywords` text,
	`sourceType` enum('written','photo','audio','video') NOT NULL DEFAULT 'written',
	`sourceChapterId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `memories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mindMapNodes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`description` text,
	`category` varchar(64),
	`sourceType` enum('photo','memory','manual') NOT NULL DEFAULT 'photo',
	`sourceChapterId` int,
	`sourceMemoryId` int,
	`miniShortRequested` boolean NOT NULL DEFAULT false,
	`xPercent` int NOT NULL DEFAULT 50,
	`yPercent` int NOT NULL DEFAULT 50,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mindMapNodes_id` PRIMARY KEY(`id`)
);
