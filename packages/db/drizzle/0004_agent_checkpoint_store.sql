CREATE TABLE "agent_threads" (
  "thread_id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL,
  "user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "agent_threads_workspace_id_workspaces_id_fk"
    FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "agent_threads_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "agent_threads_scope_idx" ON "agent_threads" USING btree ("workspace_id", "user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_threads_thread_scope_unique" ON "agent_threads" USING btree ("thread_id", "workspace_id", "user_id");
--> statement-breakpoint
CREATE TABLE "agent_checkpoints" (
  "checkpoint_id" text PRIMARY KEY NOT NULL,
  "thread_id" text NOT NULL,
  "workspace_id" text NOT NULL,
  "user_id" text NOT NULL,
  "step" integer NOT NULL,
  "state" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "agent_checkpoints_workspace_id_workspaces_id_fk"
    FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "agent_checkpoints_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "agent_checkpoints_thread_scope_fk"
    FOREIGN KEY ("thread_id", "workspace_id", "user_id")
    REFERENCES "agent_threads"("thread_id", "workspace_id", "user_id")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "agent_checkpoints_scope_thread_step_created_idx"
  ON "agent_checkpoints" USING btree ("workspace_id", "user_id", "thread_id", "step", "created_at");
--> statement-breakpoint
CREATE INDEX "agent_checkpoints_scope_thread_created_idx"
  ON "agent_checkpoints" USING btree ("workspace_id", "user_id", "thread_id", "created_at");
