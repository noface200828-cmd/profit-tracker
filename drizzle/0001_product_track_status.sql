ALTER TABLE "products" ADD COLUMN "track_status" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "tested_from" date;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "killed_at" date;