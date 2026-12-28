CREATE TABLE "spending" (
	"person_id" text NOT NULL,
	"day" date NOT NULL,
	"finder" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cents" double precision NOT NULL,
	CONSTRAINT "spending_person_id_day_finder_pk" PRIMARY KEY("person_id","day","finder")
);
--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "last_tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "spending" ADD CONSTRAINT "spending_person_id_person_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("person_id") ON DELETE cascade ON UPDATE no action;