CREATE TABLE `familySponsors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`firstName` varchar(80) NOT NULL,
	`lastName` varchar(80) NOT NULL,
	`secondLastName` varchar(80),
	`age` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`shareCents` int NOT NULL DEFAULT 199,
	`status` enum('invited','confirmed','declined') NOT NULL DEFAULT 'invited',
	`token` varchar(64) NOT NULL,
	`inviteEmailSentAt` timestamp,
	`confirmedAt` timestamp,
	`declinedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `familySponsors_id` PRIMARY KEY(`id`),
	CONSTRAINT `familySponsors_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `firstName` varchar(80);--> statement-breakpoint
ALTER TABLE `users` ADD `lastName` varchar(80);--> statement-breakpoint
ALTER TABLE `users` ADD `secondLastName` varchar(80);--> statement-breakpoint
ALTER TABLE `users` ADD `age` int;