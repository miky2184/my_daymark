CREATE TABLE "goal_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"goal_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"value" numeric(12, 2) NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"color" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"start_value" numeric(12, 2),
	"target_value" numeric(12, 2) NOT NULL,
	"rate" numeric(12, 2),
	"period" text,
	"start_date" date NOT NULL,
	"habit_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goals_kind_ck" CHECK ("goals"."kind" in ('target', 'accumulate')),
	CONSTRAINT "goals_source_ck" CHECK ("goals"."source" in ('manual', 'garmin_weight')),
	CONSTRAINT "goals_shape_ck" CHECK (("goals"."kind" = 'target' and "goals"."start_value" is not null) or ("goals"."kind" = 'accumulate' and "goals"."period" in ('week', 'month')))
);
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "wearable_activity" text;--> statement-breakpoint
ALTER TABLE "goal_entries" ADD CONSTRAINT "goal_entries_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_entries" ADD CONSTRAINT "goal_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goal_entries_goal_date_idx" ON "goal_entries" USING btree ("goal_id","local_date");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_entries_garmin_day_uq" ON "goal_entries" USING btree ("goal_id","local_date") WHERE "goal_entries"."source" = 'garmin';--> statement-breakpoint
CREATE INDEX "goals_user_idx" ON "goals" USING btree ("user_id","status");