CREATE TABLE "draft" (
	"mailbox_id" text NOT NULL,
	"question_key" text NOT NULL,
	"question_id" text NOT NULL,
	"content" jsonb NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "draft_mailbox_id_question_key_pk" PRIMARY KEY("mailbox_id","question_key")
);
--> statement-breakpoint
CREATE TABLE "mark" (
	"mailbox_id" text NOT NULL,
	"question_key" text NOT NULL,
	"question_id" text NOT NULL,
	"kind" text NOT NULL,
	"waiting_on" text,
	"version" integer NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mark_mailbox_id_question_key_pk" PRIMARY KEY("mailbox_id","question_key"),
	CONSTRAINT "mark_kind_is_known" CHECK ("mark"."kind" in ('open', 'answered', 'waiting', 'not-a-question', 'no-reply-needed')),
	CONSTRAINT "mark_waiting_names_a_person" CHECK (("mark"."kind" = 'waiting') = ("mark"."waiting_on" is not null))
);
--> statement-breakpoint
CREATE TABLE "thread" (
	"mailbox_id" text NOT NULL,
	"thread_id" text NOT NULL,
	"content_hash" text NOT NULL,
	"content" jsonb NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "thread_mailbox_id_thread_id_pk" PRIMARY KEY("mailbox_id","thread_id")
);
--> statement-breakpoint
CREATE TABLE "thread_check" (
	"mailbox_id" text NOT NULL,
	"thread_id" text NOT NULL,
	"finder" text NOT NULL,
	"content_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "thread_check_mailbox_id_thread_id_finder_pk" PRIMARY KEY("mailbox_id","thread_id","finder")
);
--> statement-breakpoint
ALTER TABLE "thread_check" ADD CONSTRAINT "thread_check_has_a_thread" FOREIGN KEY ("mailbox_id","thread_id") REFERENCES "public"."thread"("mailbox_id","thread_id") ON DELETE cascade ON UPDATE no action;