ALTER TABLE oauth_tokens ADD COLUMN IF NOT EXISTS consent_id text;
--> statement-breakpoint
-- Collapse legacy duplicate consent rows before enforcing the canonical tuple.
WITH ranked AS (
  SELECT id,
    first_value(id) OVER (
      PARTITION BY user_id, client_id, workspace_id
      ORDER BY updated_at DESC, created_at DESC, id DESC
    ) AS keep_id
  FROM oauth_consents
),
scope_rows AS (
  SELECT ranked.keep_id, scope.value
  FROM ranked
  JOIN oauth_consents consent ON consent.id = ranked.id
  LEFT JOIN LATERAL jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(consent.granted_scopes) = 'array'
      THEN consent.granted_scopes ELSE '[]'::jsonb END
  ) AS scope(value) ON TRUE
),
merged AS (
  SELECT keep_id,
    COALESCE(
      jsonb_agg(DISTINCT value) FILTER (
        WHERE value IN ('openid', 'profile', 'email', 'offline_access', 'memory:read', 'memory:write')
      ),
      '[]'::jsonb
    ) AS granted_scopes
  FROM scope_rows
  GROUP BY keep_id
)
UPDATE oauth_consents consent
SET granted_scopes = merged.granted_scopes
FROM merged
WHERE consent.id = merged.keep_id;
--> statement-breakpoint
WITH ranked AS (
  SELECT id,
    first_value(id) OVER (
      PARTITION BY user_id, client_id, workspace_id
      ORDER BY updated_at DESC, created_at DESC, id DESC
    ) AS keep_id
  FROM oauth_consents
)
DELETE FROM oauth_consents consent
USING ranked
WHERE consent.id = ranked.id AND ranked.id <> ranked.keep_id;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS oauth_consents_user_client_workspace_unique
  ON oauth_consents (user_id, client_id, workspace_id);
--> statement-breakpoint
UPDATE oauth_tokens token
SET consent_id = consent.id
FROM oauth_consents consent
WHERE token.consent_id IS NULL
  AND token.user_id = consent.user_id
  AND token.client_id = consent.client_id
  AND token.workspace_id = consent.workspace_id;
--> statement-breakpoint
UPDATE oauth_tokens
SET revoked_at = COALESCE(revoked_at, now())
WHERE consent_id IS NULL AND revoked_at IS NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'oauth_tokens_consent_id_oauth_consents_id_fk'
      AND conrelid = 'oauth_tokens'::regclass
  ) THEN
    ALTER TABLE oauth_tokens
      ADD CONSTRAINT oauth_tokens_consent_id_oauth_consents_id_fk
      FOREIGN KEY (consent_id) REFERENCES oauth_consents(id) ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS oauth_tokens_consent_id_idx ON oauth_tokens (consent_id);
