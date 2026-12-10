ALTER TABLE "member" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "portal_open" boolean DEFAULT true NOT NULL;