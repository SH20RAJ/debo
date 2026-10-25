CREATE EXTENSION IF NOT EXISTS pgcrypto;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN IF NOT EXISTS image text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_clients (
  id text PRIMARY KEY NOT NULL,
  secret_hash text,
  name text NOT NULL,
  description text,
  logo_url text,
  website_url text,
  redirect_uris jsonb DEFAULT '[]'::jsonb NOT NULL,
  allowed_scopes jsonb DEFAULT '["openid", "profile", "email"]'::jsonb NOT NULL,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_public boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  id text PRIMARY KEY NOT NULL,
  code_hash text,
  client_id text NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  scope text NOT NULL,
  code_challenge text,
  code_challenge_method text,
  nonce text,
  expires_at timestamp with time zone NOT NULL,
  used_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ADD COLUMN IF NOT EXISTS code_hash text;
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ADD COLUMN IF NOT EXISTS nonce text;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'oauth_authorization_codes' AND column_name = 'code') THEN
    EXECUTE 'UPDATE oauth_authorization_codes SET code_hash = encode(digest(code, ''sha256''), ''hex'') WHERE code_hash IS NULL';
  END IF;
END $$;
--> statement-breakpoint
UPDATE oauth_authorization_codes
SET code_challenge = COALESCE(code_challenge, 'legacy-invalid'),
    code_challenge_method = 'S256',
    used_at = COALESCE(used_at, now())
WHERE code_challenge IS NULL OR code_challenge_method IS DISTINCT FROM 'S256';
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ALTER COLUMN code_hash SET NOT NULL;
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ALTER COLUMN code_challenge SET NOT NULL;
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ALTER COLUMN code_challenge_method SET DEFAULT 'S256';
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes ALTER COLUMN code_challenge_method SET NOT NULL;
--> statement-breakpoint
ALTER TABLE oauth_authorization_codes DROP COLUMN IF EXISTS code;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS oauth_authorization_codes_code_hash_unique ON oauth_authorization_codes (code_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_codes_client_idx ON oauth_authorization_codes (client_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_consents (
  id text PRIMARY KEY NOT NULL,
  client_id text NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  granted_scopes jsonb DEFAULT '[]'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_consents_user_client_idx ON oauth_consents (user_id, client_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_consents_workspace_idx ON oauth_consents (workspace_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_tokens (
  id text PRIMARY KEY NOT NULL,
  client_id text NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  access_token_hash text,
  refresh_token_hash text,
  scope text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  refresh_expires_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE oauth_tokens ADD COLUMN IF NOT EXISTS access_token_hash text;
--> statement-breakpoint
ALTER TABLE oauth_tokens ADD COLUMN IF NOT EXISTS refresh_token_hash text;
--> statement-breakpoint
ALTER TABLE oauth_tokens ADD COLUMN IF NOT EXISTS refresh_expires_at timestamp with time zone;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'oauth_tokens' AND column_name = 'access_token') THEN
    EXECUTE 'UPDATE oauth_tokens SET access_token_hash = encode(digest(access_token, ''sha256''), ''hex'') WHERE access_token_hash IS NULL';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'oauth_tokens' AND column_name = 'refresh_token') THEN
    EXECUTE 'UPDATE oauth_tokens SET refresh_token_hash = encode(digest(refresh_token, ''sha256''), ''hex'') WHERE refresh_token_hash IS NULL';
  END IF;
END $$;
--> statement-breakpoint
UPDATE oauth_tokens
SET refresh_expires_at = created_at + interval '30 days'
WHERE refresh_token_hash IS NOT NULL AND refresh_expires_at IS NULL;
--> statement-breakpoint
ALTER TABLE oauth_tokens ALTER COLUMN access_token_hash SET NOT NULL;
--> statement-breakpoint
ALTER TABLE oauth_tokens DROP COLUMN IF EXISTS access_token;
--> statement-breakpoint
ALTER TABLE oauth_tokens DROP COLUMN IF EXISTS refresh_token;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS oauth_tokens_access_hash_unique ON oauth_tokens (access_token_hash);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS oauth_tokens_refresh_hash_unique ON oauth_tokens (refresh_token_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_tokens_client_user_idx ON oauth_tokens (client_id, user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_tokens_workspace_idx ON oauth_tokens (workspace_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_clients_workspace_idx ON oauth_clients (workspace_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_clients_owner_idx ON oauth_clients (owner_user_id);
