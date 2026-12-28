CREATE TABLE "job" (
	"job_id" text PRIMARY KEY NOT NULL,
	"person_id" text NOT NULL,
	"kind" text NOT NULL,
	"due_at" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"tries" integer NOT NULL,
	"last_problem" text,
	"is_asked_by_person" boolean NOT NULL,
	CONSTRAINT "job_person_id_unique" UNIQUE("person_id"),
	CONSTRAINT "job_kind_is_known" CHECK ("job"."kind" = 'check-mailbox')
);
--> statement-breakpoint
ALTER TABLE "gmail_connection" ADD COLUMN "history_id" text;--> statement-breakpoint
ALTER TABLE "gmail_connection" ADD COLUMN "label_id" text;--> statement-breakpoint
ALTER TABLE "gmail_connection" ADD COLUMN "full_fetch_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_person_id_person_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("person_id") ON DELETE cascade ON UPDATE no action;