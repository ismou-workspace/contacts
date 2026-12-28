CREATE TABLE `app_keys` (
	`kid` text PRIMARY KEY NOT NULL,
	`private_jwk` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`account_email` text NOT NULL,
	`account_name` text NOT NULL,
	`account_avatar` text NOT NULL,
	`account_locale` text DEFAULT 'en' NOT NULL,
	`compact_rows` integer DEFAULT false NOT NULL,
	`reduced_motion` integer DEFAULT false NOT NULL,
	`notification_level` text DEFAULT 'important' NOT NULL,
	`administrator` integer DEFAULT false NOT NULL,
	`permissions` text NOT NULL,
	`id_token` text NOT NULL,
	`sid` text NOT NULL,
	`access_token` text NOT NULL,
	`refresh_token` text,
	`access_token_expires_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `app_sessions_expires_at_index` ON `app_sessions` (`expires_at`);--> statement-breakpoint
CREATE INDEX `app_sessions_sid_index` ON `app_sessions` (`sid`);--> statement-breakpoint
CREATE TABLE `app_sign_in_attempts` (
	`state` text PRIMARY KEY NOT NULL,
	`code_verifier` text NOT NULL,
	`return_path` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contact_favorites` (
	`contact_id` text NOT NULL,
	`account_id` text NOT NULL,
	PRIMARY KEY(`contact_id`, `account_id`),
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `contact_favorites_account_id_index` ON `contact_favorites` (`account_id`);--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`prefix` text,
	`first_name` text NOT NULL,
	`middle_name` text,
	`last_name` text NOT NULL,
	`suffix` text,
	`nickname` text,
	`phonetic_first_name` text,
	`phonetic_middle_name` text,
	`phonetic_last_name` text,
	`emails` text DEFAULT '[]' NOT NULL,
	`phones` text DEFAULT '[]' NOT NULL,
	`addresses` text DEFAULT '[]' NOT NULL,
	`company` text,
	`department` text,
	`job_title` text,
	`birthday` text,
	`dates` text DEFAULT '[]' NOT NULL,
	`websites` text DEFAULT '[]' NOT NULL,
	`relations` text DEFAULT '[]' NOT NULL,
	`note` text,
	`avatar` text NOT NULL,
	`photo_bytes` integer DEFAULT 0 NOT NULL,
	`created_by_account_id` text NOT NULL,
	`created_by_app_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`import_id` text
);
--> statement-breakpoint
CREATE INDEX `contacts_owner_id_index` ON `contacts` (`owner_id`);--> statement-breakpoint
CREATE INDEX `contacts_deleted_at_index` ON `contacts` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `contacts_import_id_index` ON `contacts` (`import_id`);--> statement-breakpoint
CREATE TABLE `label_members` (
	`label_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`contact_id` text NOT NULL,
	PRIMARY KEY(`label_id`, `provider_id`, `owner_id`, `contact_id`),
	FOREIGN KEY (`label_id`) REFERENCES `labels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `label_members_contact_index` ON `label_members` (`provider_id`,`owner_id`,`contact_id`);--> statement-breakpoint
CREATE TABLE `labels` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `labels_account_id_index` ON `labels` (`account_id`);--> statement-breakpoint
CREATE TABLE `phone_syncs` (
	`account_id` text NOT NULL,
	`device_id` text NOT NULL,
	`name` text NOT NULL,
	`state` text NOT NULL,
	`count` integer,
	`last_sync_at` integer,
	`next_attempt_at` integer,
	`reported_at` integer NOT NULL,
	PRIMARY KEY(`account_id`, `device_id`)
);
--> statement-breakpoint
CREATE TABLE `preferences` (
	`account_id` text PRIMARY KEY NOT NULL,
	`sort_by` text DEFAULT 'first-name' NOT NULL,
	`photos_in_lists` integer DEFAULT true NOT NULL
);
