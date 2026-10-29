CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"content_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"content_text" text DEFAULT '' NOT NULL,
	"source_id" text,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_keys" DROP CONSTRAINT "api_keys_key_hash_unique";--> statement-breakpoint
ALTER TABLE "user_sessions" DROP CONSTRAINT "user_sessions_token_hash_unique";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_status_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_active_binding_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_approved_state_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_consumed_state_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_pending_state_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_parameters_hash_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_risk_tier_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_idempotency_key_check";--> statement-breakpoint
ALTER TABLE "tool_approvals" DROP CONSTRAINT "tool_approvals_expiry_check";--> statement-breakpoint
ALTER TABLE "tool_approval_events" DROP CONSTRAINT "tool_approval_events_event_type_check";--> statement-breakpoint
ALTER TABLE "tool_approval_events" DROP CONSTRAINT "tool_approval_events_parameters_hash_check";--> statement-breakpoint
ALTER TABLE "tool_approval_events" DROP CONSTRAINT "tool_approval_events_metadata_size_check";--> statement-breakpoint
DROP INDEX "api_keys_hash_idx";--> statement-breakpoint
DROP INDEX "user_sessions_token_idx";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email_verified" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "api_keys" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ALTER COLUMN "key_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ALTER COLUMN "key_prefix" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user_sessions" ALTER COLUMN "token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "allowed_scopes" SET DEFAULT '["openid","profile","email"]'::jsonb;--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "is_public" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "start" text;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "prefix" text;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "reference_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "config_id" text DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "permissions" text;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "metadata" text;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "rate_limit_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "rate_limit_time_window" integer DEFAULT 60000 NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "rate_limit_max" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "request_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "remaining" integer;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "last_request" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD COLUMN "token" text NOT NULL;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD COLUMN "consent_id" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "accounts_provider_idx" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "journal_entries_workspace_idx" ON "journal_entries" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "journal_entries_user_idx" ON "journal_entries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "journal_entries_workspace_created_idx" ON "journal_entries" USING btree ("workspace_id","created_at");--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_reference_id_users_id_fk" FOREIGN KEY ("reference_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_consent_id_oauth_consents_id_fk" FOREIGN KEY ("consent_id") REFERENCES "public"."oauth_consents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "api_keys_reference_idx" ON "api_keys" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "api_keys_key_idx" ON "api_keys" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_consents_user_client_workspace_unique" ON "oauth_consents" USING btree ("user_id","client_id","workspace_id");--> statement-breakpoint
CREATE INDEX "user_sessions_token_idx" ON "user_sessions" USING btree ("token");--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_token_unique" UNIQUE("token");--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_status_check" CHECK ("tool_approvals"."status" in ('pending', 'approved', 'rejected', 'consumed', 'expired'));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_active_binding_check" CHECK ("tool_approvals"."status" not in ('pending', 'approved', 'consumed') or ("tool_approvals"."requested_by" is not null and "tool_approvals"."risk_tier" is not null and "tool_approvals"."parameters_hash" is not null and "tool_approvals"."expires_at" is not null and "tool_approvals"."idempotency_key" is not null));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_approved_state_check" CHECK ("tool_approvals"."status" <> 'approved' or ("tool_approvals"."approved_by" is not null and "tool_approvals"."approved_at" is not null and "tool_approvals"."consumed_at" is null and "tool_approvals"."approved_at" < "tool_approvals"."expires_at"));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_consumed_state_check" CHECK ("tool_approvals"."status" <> 'consumed' or ("tool_approvals"."approved_by" is not null and "tool_approvals"."approved_at" is not null and "tool_approvals"."consumed_at" is not null and "tool_approvals"."consumed_at" >= "tool_approvals"."approved_at" and "tool_approvals"."consumed_at" < "tool_approvals"."expires_at"));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_pending_state_check" CHECK ("tool_approvals"."status" <> 'pending' or ("tool_approvals"."approved_by" is null and "tool_approvals"."approved_at" is null and "tool_approvals"."consumed_at" is null));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_parameters_hash_check" CHECK ("tool_approvals"."parameters_hash" is null or "tool_approvals"."parameters_hash" ~ '^[a-f0-9]{64}$');--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_risk_tier_check" CHECK ("tool_approvals"."risk_tier" is null or "tool_approvals"."risk_tier" in ('low', 'high', 'destructive'));--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_idempotency_key_check" CHECK ("tool_approvals"."idempotency_key" is null or length("tool_approvals"."idempotency_key") between 16 and 128);--> statement-breakpoint
ALTER TABLE "tool_approvals" ADD CONSTRAINT "tool_approvals_expiry_check" CHECK ("tool_approvals"."expires_at" is null or ("tool_approvals"."expires_at" > "tool_approvals"."created_at" and "tool_approvals"."expires_at" <= "tool_approvals"."created_at" + interval '15 minutes'));--> statement-breakpoint
ALTER TABLE "tool_approval_events" ADD CONSTRAINT "tool_approval_events_event_type_check" CHECK ("tool_approval_events"."event_type" in ('issued', 'approved', 'rejected', 'expired', 'consumed', 'execution_started', 'execution_succeeded', 'execution_failed', 'reconciled'));--> statement-breakpoint
ALTER TABLE "tool_approval_events" ADD CONSTRAINT "tool_approval_events_parameters_hash_check" CHECK ("tool_approval_events"."parameters_hash" is null or "tool_approval_events"."parameters_hash" ~ '^[a-f0-9]{64}$');--> statement-breakpoint
ALTER TABLE "tool_approval_events" ADD CONSTRAINT "tool_approval_events_metadata_size_check" CHECK (octet_length("tool_approval_events"."metadata"::text) <= 16384);