CREATE TABLE `upgradeRequests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`planCode` enum('legacy_50') NOT NULL DEFAULT 'legacy_50',
	`amountCents` int NOT NULL DEFAULT 5000,
	`status` enum('requested','activated','cancelled') NOT NULL DEFAULT 'requested',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `upgradeRequests_id` PRIMARY KEY(`id`)
);
