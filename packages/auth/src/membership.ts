import { and, eq } from 'drizzle-orm';
import type { DeboDatabase } from '@debo/db';
import { workspaceMembers } from '@debo/db';

/**
 * Resolves a membership only when the canonical workspace/user pair has
 * exactly one row. The bounded second row detects legacy duplicates without
 * choosing an arbitrary role. Callers must fail closed when this returns null.
 */
export async function findExactlyOneWorkspaceMembership(
  db: DeboDatabase,
  workspaceId: string,
  userId: string,
) {
  if (
    typeof workspaceId !== 'string' ||
    !workspaceId ||
    workspaceId.trim() !== workspaceId ||
    typeof userId !== 'string' ||
    !userId ||
    userId.trim() !== userId
  ) {
    return null;
  }

  const memberships = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .limit(2);

  return memberships.length === 1 ? memberships[0]! : null;
}
