-- Guard the approval lifecycle log against ordinary direct mutation.
-- Nested FK-cascade deletes remain available for explicit workspace/approval erasure.
-- A privileged database owner can still alter or disable triggers; role separation remains required.
CREATE OR REPLACE FUNCTION debo_guard_tool_approval_events_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'tool_approval_events is append-only'
    USING ERRCODE = '55000';
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS tool_approval_events_append_only_update_delete ON tool_approval_events;
--> statement-breakpoint
CREATE TRIGGER tool_approval_events_append_only_update_delete
BEFORE UPDATE OR DELETE ON tool_approval_events
FOR EACH ROW
EXECUTE FUNCTION debo_guard_tool_approval_events_append_only();
--> statement-breakpoint
DROP TRIGGER IF EXISTS tool_approval_events_append_only_truncate ON tool_approval_events;
--> statement-breakpoint
CREATE TRIGGER tool_approval_events_append_only_truncate
BEFORE TRUNCATE ON tool_approval_events
FOR EACH STATEMENT
EXECUTE FUNCTION debo_guard_tool_approval_events_append_only();
