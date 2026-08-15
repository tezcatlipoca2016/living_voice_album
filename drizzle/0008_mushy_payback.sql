ALTER TABLE `projects` ADD `coverTheme` varchar(32) DEFAULT 'heritage' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `dedicationTitle` varchar(255);--> statement-breakpoint
ALTER TABLE `projects` ADD `dedicationText` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `printReviewAcknowledged` boolean DEFAULT false NOT NULL;