-- Approval lifecycle schema foundation. This migration does not enable action execution.
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS requested_by text;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS risk_tier text;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS parameters_hash text;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS idempotency_key text;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS expires_at timestamp with time zone;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS consumed_at timestamp with time zone;
--> statement-breakpoint
ALTER TABLE tool_approvals ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS tool_approvals_id_workspace_unique ON tool_approvals (id, workspace_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tool_approval_events (
  id text PRIMARY KEY NOT NULL,
  approval_id text NOT NULL,
  workspace_id text NOT NULL,
  actor_id text NOT NULL,
  event_type text NOT NULL,
  parameters_hash text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT tool_approval_events_approval_workspace_fk
    FOREIGN KEY (approval_id, workspace_id)
    REFERENCES tool_approvals (id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT tool_approval_events_event_type_check
    CHECK (event_type IN ('issued', 'approved', 'rejected', 'expired', 'consumed', 'execution_started', 'execution_succeeded', 'execution_failed', 'reconciled')),
  CONSTRAINT tool_approval_events_parameters_hash_check
    CHECK (parameters_hash IS NULL OR parameters_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT tool_approval_events_metadata_size_check
    CHECK (octet_length(metadata::text) <= 16384)
);
--> statement-breakpoint
UPDATE tool_approvals a
SET requested_by = NULL
WHERE requested_by IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.requested_by);
--> statement-breakpoint
WITH invalidated AS (
  UPDATE tool_approvals
  SET status = 'expired', updated_at = now()
  WHERE status NOT IN ('pending', 'approved', 'rejected', 'consumed', 'expired')
     OR (
       status IN ('pending', 'approved', 'consumed')
       AND (
         requested_by IS NULL
         OR risk_tier NOT IN ('low', 'high', 'destructive')
         OR parameters_hash !~ '^[a-f0-9]{64}$'
         OR expires_at IS NULL
         OR expires_at <= created_at
         OR expires_at > created_at + interval '15 minutes'
         OR idempotency_key IS NULL
         OR length(idempotency_key) NOT BETWEEN 16 AND 128
         OR (status IN ('approved', 'consumed') AND (approved_by IS NULL OR approved_at IS NULL OR approved_at >= expires_at))
         OR (status = 'approved' AND consumed_at IS NOT NULL)
         OR (status = 'consumed' AND (consumed_at IS NULL OR consumed_at < approved_at OR consumed_at >= expires_at))
         OR (status = 'pending' AND (approved_by IS NOT NULL OR approved_at IS NOT NULL OR consumed_at IS NOT NULL))
       )
     )
  RETURNING id, workspace_id, COALESCE(NULLIF(approved_by, ''), 'system:migration') AS actor_id, parameters_hash
)
INSERT INTO tool_approval_events (
  id, approval_id, workspace_id, actor_id, event_type, parameters_hash, metadata, created_at
)
SELECT
  'taev_' || encode(digest(id, 'sha256'), 'hex'),
  id,
  workspace_id,
  actor_id,
  'expired',
  parameters_hash,
  jsonb_build_object('reason', 'legacy approval lacked canonical lifecycle bindings or used an unsupported state'),
  now()
FROM invalidated
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tool_approvals_requested_by_users_id_fk'
      AND conrelid = 'tool_approvals'::regclass
  ) THEN
    ALTER TABLE tool_approvals
      ADD CONSTRAINT tool_approvals_requested_by_users_id_fk
      FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_status_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_status_check
      CHECK (status IN ('pending', 'approved', 'rejected', 'consumed', 'expired'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_active_binding_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_active_binding_check
      CHECK (status NOT IN ('pending', 'approved', 'consumed') OR
        (requested_by IS NOT NULL AND risk_tier IS NOT NULL AND parameters_hash IS NOT NULL AND expires_at IS NOT NULL AND idempotency_key IS NOT NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_approved_state_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_approved_state_check
      CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND consumed_at IS NULL AND approved_at < expires_at));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_consumed_state_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_consumed_state_check
      CHECK (status <> 'consumed' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND consumed_at IS NOT NULL AND consumed_at >= approved_at AND consumed_at < expires_at));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_pending_state_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_pending_state_check
      CHECK (status <> 'pending' OR (approved_by IS NULL AND approved_at IS NULL AND consumed_at IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_parameters_hash_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_parameters_hash_check
      CHECK (parameters_hash IS NULL OR parameters_hash ~ '^[a-f0-9]{64}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_risk_tier_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_risk_tier_check
      CHECK (risk_tier IS NULL OR risk_tier IN ('low', 'high', 'destructive'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_idempotency_key_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_idempotency_key_check
      CHECK (idempotency_key IS NULL OR length(idempotency_key) BETWEEN 16 AND 128);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tool_approvals_expiry_check' AND conrelid = 'tool_approvals'::regclass) THEN
    ALTER TABLE tool_approvals ADD CONSTRAINT tool_approvals_expiry_check
      CHECK (expires_at IS NULL OR (expires_at > created_at AND expires_at <= created_at + interval '15 minutes'));
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_approvals_workspace_status_expiry_idx ON tool_approvals (workspace_id, status, expires_at);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS tool_approvals_idempotency_key_unique ON tool_approvals (idempotency_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_approval_events_approval_idx ON tool_approval_events (approval_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_approval_events_workspace_created_idx ON tool_approval_events (workspace_id, created_at);
--> statement-breakpoint
COMMENT ON TABLE tool_approval_events IS 'Approval lifecycle audit events. Store no raw action arguments, credentials, or signed approval tokens in event metadata.';
