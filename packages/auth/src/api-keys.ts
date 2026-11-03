import {
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  generateUlid,
} from '@debo/types';
import type { TenantContext, TenantRole } from '@debo/types';
import { and, desc, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import type { DeboDatabase } from '@debo/db';
import { apiKeys, workspaceMembers, workspaces } from '@debo/db';
import { sha256Hex } from './hash';
import { findExactlyOneWorkspaceMembership } from './membership';
import { assertPlanLimit, getPlanQuotas, isPlanType, type PlanType } from './plans';
import {
  apiKeyScopeAllows,
  normalizeApiKeyScopeList,
  normalizeStoredApiKeyScopes,
  API_KEY_SCOPE_ALLOWLIST,
} from './api-key-scope-policy';

export interface CreateApiKeyInput {
  name: string;
  scopes?: string[];
  expiresInDays?: number;
}

export interface ApiKeyPublicRecord {
  id: string;
  name: string;
  start: string;
  prefix: string;
  workspaceId: string;
  userId: string;
  scopes: string[];
  enabled: boolean;
  rateLimitMax: number;
  rateLimitTimeWindow: number;
  requestCount: number;
  lastUsedAt?: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateApiKeyResult {
  keyRecord: ApiKeyPublicRecord;
  secretKey: string; // One-time display secret!
}

function createApiKeyId(): string {
  return generateUlid('key_');
}

interface ApiKeyMutationSqlRow {
  id: string;
  name: string;
  start: string | null;
  prefix: string | null;
  workspaceId: string;
  userId: string;
  scopes: unknown;
  enabled: boolean;
  rateLimitMax: number;
  rateLimitTimeWindow: number;
  requestCount: number;
  lastUsedAt: Date | string | null;
  expiresAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

const MAX_API_KEY_SCOPES = 20;
const MAX_API_KEY_SCOPE_LENGTH = 64;
const MAX_API_KEY_EXPIRY_DAYS = 3650;
const MAX_API_KEY_NAME_LENGTH = 100;
const API_KEY_RATE_LIMIT_WINDOW_MS = 60_000;

/**
 * API-key administration is a privileged workspace operation. Check the
 * caller's verified context early, then repeat canonical membership in the
 * mutation SQL so a role revocation between request auth and write cannot pass.
 */
function assertApiKeyAdminContext(ctx: TenantContext): void {
  if (!ctx.workspaceId || !ctx.userId) {
    throw new UnauthorizedError('workspaceId and userId are required');
  }
  if (ctx.role !== 'owner' && ctx.role !== 'admin') {
    throw new ForbiddenError('API key management requires current workspace admin access.');
  }
}

function currentWorkspaceAdminPredicate(ctx: TenantContext) {
  return sql`(
    (
      SELECT count(*)
      FROM workspace_members wm_cardinality
      WHERE wm_cardinality.workspace_id = ${ctx.workspaceId}
        AND wm_cardinality.user_id = ${ctx.userId}
    ) = 1
    AND (
      EXISTS (
        SELECT 1 FROM workspaces w
        WHERE w.id = ${ctx.workspaceId} AND w.owner_id = ${ctx.userId}
      )
      OR EXISTS (
        SELECT 1 FROM workspace_members wm
        WHERE wm.workspace_id = ${ctx.workspaceId}
          AND wm.user_id = ${ctx.userId}
          AND wm.role IN ('admin', 'owner')
      )
    )
  )`;
}

function apiKeyMutationRows(result: unknown): ApiKeyMutationSqlRow[] {
  if (
    result === null ||
    typeof result !== 'object' ||
    !Array.isArray((result as { rows?: unknown }).rows)
  ) {
    throw new Error('Unexpected database response while mutating API key.');
  }
  return (result as { rows: ApiKeyMutationSqlRow[] }).rows;
}

function timestampToIso(value: Date | string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Malformed API key timestamp.');
  return date.toISOString();
}

function requiredTimestampToIso(value: Date | string): string {
  const result = timestampToIso(value);
  if (!result) throw new Error('Missing API key timestamp.');
  return result;
}

function storedApiKeyScopes(value: unknown): string[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      throw new Error('Malformed API key scopes.');
    }
  }
  if (!Array.isArray(parsed) || parsed.some((scope) => typeof scope !== 'string')) {
    throw new Error('Malformed API key scopes.');
  }
  return parsed as string[];
}

export class DeboApiKeyService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Generates a new API key deterministically bound to (userId, workspaceId).
   * Secret is displayed ONCE and never stored in plaintext.
   */
  async createApiKey(
    ctx: TenantContext,
    input: CreateApiKeyInput,
  ): Promise<CreateApiKeyResult> {
    assertApiKeyAdminContext(ctx);
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.name !== 'string') {
      throw new ForbiddenError('API key creation requires a valid name.');
    }
    if (input.name.trim().length > MAX_API_KEY_NAME_LENGTH) {
      throw new ForbiddenError(`API key name must not exceed ${MAX_API_KEY_NAME_LENGTH} characters.`);
    }
    if (
      input.expiresInDays !== undefined &&
      (!Number.isSafeInteger(input.expiresInDays) ||
        input.expiresInDays < 1 ||
        input.expiresInDays > MAX_API_KEY_EXPIRY_DAYS)
    ) {
      throw new ForbiddenError(`expiresInDays must be an integer between 1 and ${MAX_API_KEY_EXPIRY_DAYS}.`);
    }

    const scopes =
      input.scopes === undefined ? ['memory.read'] : normalizeApiKeyScopeList(input.scopes);
    if (!scopes) {
      throw new ForbiddenError(
        `API key scopes must be unique supported values: ${API_KEY_SCOPE_ALLOWLIST.join(', ')}.`,
      );
    }

    // Verify workspace membership and get workspace plan
    const [workspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    if (!workspace) {
      throw new NotFoundError('Workspace', ctx.workspaceId);
    }
    if (!isPlanType(workspace.plan)) {
      throw new ForbiddenError('Workspace has an unsupported plan; API key creation is disabled.');
    }

    // The workspace owner or a current admin/owner member can manage keys.
    const member = await findExactlyOneWorkspaceMembership(this.db, ctx.workspaceId, ctx.userId);
    if (!member) {
      throw new ForbiddenError('API key creation requires exactly one current workspace membership.');
    }

    const hasCurrentAdminRole =
      workspace.ownerId === ctx.userId ||
      member.role === 'admin' ||
      member.role === 'owner';
    if (!hasCurrentAdminRole) {
      throw new ForbiddenError('API key creation requires current workspace admin access.');
    }

    // The preflight quota count is advisory. Authorization is rechecked by
    // the final INSERT ... SELECT so a revoked admin cannot mint a key after
    // the earlier membership read.
    const activeKeys = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(apiKeys)
      .where(and(eq(apiKeys.workspaceId, ctx.workspaceId), eq(apiKeys.enabled, true)));

    const currentCount = Number(activeKeys[0]?.count || 0);
    assertPlanLimit(workspace.plan as PlanType, 'apiKeys', currentCount);

    const quotas = getPlanQuotas(workspace.plan as PlanType);

    // Generate cryptographic secret: debo_live_<32 random hex chars>
    const randomBytes = crypto.getRandomValues(new Uint8Array(24));
    const randomHex = Array.from(randomBytes)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const secretKey = `debo_live_${randomHex}`;
    const keyHash = await sha256Hex(secretKey);

    const keyId = createApiKeyId();
    const start = secretKey.substring(0, 16) + '...';
    const expiresAt = input.expiresInDays !== undefined
      ? new Date(Date.now() + input.expiresInDays * 86400000)
      : null;

    // Revalidate canonical authorization at the mutation statement itself.
    // A role/plan change after the preflight must not mint a new credential.
    const rows = apiKeyMutationRows(await this.db.execute(sql`
      INSERT INTO api_keys (
        id, name, start, prefix, key, key_hash, key_prefix, reference_id, user_id,
        workspace_id, config_id, permissions, scopes, metadata, enabled,
        rate_limit_enabled, rate_limit_time_window, rate_limit_max, request_count,
        expires_at, created_at, updated_at
      )
      SELECT
        ${keyId}, ${input.name.trim() || 'API Key'}, ${start}, 'debo_live_',
        ${keyHash}, ${keyHash}, 'debo_live_', ${ctx.userId}, ${ctx.userId},
        w.id, 'default', ${JSON.stringify(scopes)}, ${JSON.stringify(scopes)}::jsonb,
        jsonb_build_object('workspaceId', w.id, 'plan', w.plan)::text,
        true, true, 60000, ${quotas.apiKeyRateLimitRpm}, 0, ${expiresAt}, now(), now()
      FROM workspaces w
      WHERE w.id = ${ctx.workspaceId}
        AND w.plan = ${workspace.plan}
        AND (
          w.owner_id = ${ctx.userId}
          OR EXISTS (
            SELECT 1
            FROM workspace_members wm
            WHERE wm.workspace_id = w.id
              AND wm.user_id = ${ctx.userId}
              AND wm.role IN ('admin', 'owner')
          )
        )
      RETURNING
        id, name, start, prefix, workspace_id AS "workspaceId",
        reference_id AS "userId", scopes, enabled,
        rate_limit_max AS "rateLimitMax",
        rate_limit_time_window AS "rateLimitTimeWindow",
        request_count AS "requestCount", last_used_at AS "lastUsedAt",
        expires_at AS "expiresAt", created_at AS "createdAt", updated_at AS "updatedAt"
    `));

    if (rows.length !== 1) {
      throw new ForbiddenError('API key could not be created because workspace permissions or plan changed.');
    }

    const created = rows[0]!;
    const keyRecord: ApiKeyPublicRecord = {
      id: created.id,
      name: created.name,
      start: created.start || start,
      prefix: created.prefix || 'debo_live_',
      workspaceId: created.workspaceId,
      userId: created.userId,
      scopes: storedApiKeyScopes(created.scopes),
      enabled: created.enabled,
      rateLimitMax: created.rateLimitMax,
      rateLimitTimeWindow: created.rateLimitTimeWindow,
      requestCount: created.requestCount,
      lastUsedAt: timestampToIso(created.lastUsedAt),
      expiresAt: timestampToIso(created.expiresAt),
      createdAt: requiredTimestampToIso(created.createdAt),
      updatedAt: requiredTimestampToIso(created.updatedAt),
    };

    return { keyRecord, secretKey };
  }

  /**
   * Lists all API keys for a workspace/user without exposing secrets.
   */
  async listApiKeys(ctx: TenantContext): Promise<ApiKeyPublicRecord[]> {
    if (!ctx.workspaceId || !ctx.userId) {
      throw new UnauthorizedError('workspaceId and userId are required');
    }

    const [workspace] = await this.db
      .select({ plan: workspaces.plan })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);
    if (!workspace) throw new NotFoundError('Workspace', ctx.workspaceId);
    if (!isPlanType(workspace.plan)) {
      throw new ForbiddenError('Workspace has an unsupported plan; API key listing is disabled.');
    }
    const effectiveRateLimit = getPlanQuotas(workspace.plan).apiKeyRateLimitRpm;

    // The request context is only a snapshot. Re-evaluate current membership
    // cardinality and admin authority in the same query that selects key rows.
    // The own-key branch remains available to ordinary members.
    const exactlyOneMembership = sql`(
      SELECT count(*)
      FROM ${workspaceMembers}
      WHERE ${workspaceMembers.workspaceId} = ${ctx.workspaceId}
        AND ${workspaceMembers.userId} = ${ctx.userId}
    ) = 1`;
    const currentAdminAuthority = sql`(
      EXISTS (
        SELECT 1 FROM ${workspaces} w
        WHERE w.id = ${ctx.workspaceId} AND w.owner_id = ${ctx.userId}
      )
      OR EXISTS (
        SELECT 1 FROM ${workspaceMembers} wm
        WHERE wm.workspace_id = ${ctx.workspaceId}
          AND wm.user_id = ${ctx.userId}
          AND wm.role IN ('admin', 'owner')
      )
    )`;
    const canListWorkspaceKeys = ctx.role === 'owner' || ctx.role === 'admin';
    const whereClause = and(
      eq(apiKeys.workspaceId, ctx.workspaceId),
      exactlyOneMembership,
      or(eq(apiKeys.referenceId, ctx.userId), currentAdminAuthority),
    );

    const rows = await this.db
      .select()
      .from(apiKeys)
      .where(whereClause)
      .orderBy(desc(apiKeys.createdAt));

    // Keep a response-layer guard as well as the database predicate. This
    // protects the visibility contract if a repository adapter is substituted.
    const visibleRows = canListWorkspaceKeys
      ? rows
      : rows.filter((row) => row.referenceId === ctx.userId);

    return visibleRows.map((r) => ({
      id: r.id,
      name: r.name,
      start: r.start || 'debo_live_...',
      prefix: r.prefix || 'debo_live_',
      workspaceId: r.workspaceId,
      userId: r.referenceId,
      scopes: r.scopes as string[],
      enabled: r.enabled,
      rateLimitMax: effectiveRateLimit,
      rateLimitTimeWindow: API_KEY_RATE_LIMIT_WINDOW_MS,
      requestCount: r.requestCount,
      lastUsedAt: r.lastUsedAt?.toISOString(),
      expiresAt: r.expiresAt?.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /**
   * Updates an existing API key (e.g. rename or toggle enabled).
   */
  async updateApiKey(
    ctx: TenantContext,
    keyId: string,
    updates: { name?: string; enabled?: boolean; scopes?: string[] },
  ): Promise<ApiKeyPublicRecord> {
    assertApiKeyAdminContext(ctx);
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      throw new ForbiddenError('API key update must be an object.');
    }

    const allowedFields = new Set(['name', 'enabled', 'scopes']);
    const providedFields = Object.keys(updates);
    if (
      providedFields.length === 0 ||
      providedFields.some((field) => !allowedFields.has(field)) ||
      (updates.name !== undefined &&
        (typeof updates.name !== 'string' ||
          updates.name.trim().length === 0 ||
          updates.name.trim().length > MAX_API_KEY_NAME_LENGTH)) ||
      (updates.enabled !== undefined && typeof updates.enabled !== 'boolean')
    ) {
      throw new ForbiddenError('API key updates contain invalid or unsupported fields.');
    }

    const normalizedScopes =
      updates.scopes === undefined ? undefined : normalizeApiKeyScopeList(updates.scopes, true);
    if (normalizedScopes === null) {
      throw new ForbiddenError(
        `API key scopes must be unique supported values: ${API_KEY_SCOPE_ALLOWLIST.join(', ')}.`,
      );
    }
    if (updates.name === undefined && updates.enabled === undefined && updates.scopes === undefined) {
      throw new ForbiddenError('At least one valid API key update is required.');
    }

    const [workspace] = await this.db
      .select({ plan: workspaces.plan })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);
    if (!workspace) throw new NotFoundError('Workspace', ctx.workspaceId);
    if (!isPlanType(workspace.plan)) {
      throw new ForbiddenError('Workspace has an unsupported plan; API key updates are disabled.');
    }
    const effectiveRateLimit = getPlanQuotas(workspace.plan).apiKeyRateLimitRpm;

    const setValues: Partial<typeof apiKeys.$inferInsert> = {
      updatedAt: new Date(),
      rateLimitMax: effectiveRateLimit,
      rateLimitTimeWindow: API_KEY_RATE_LIMIT_WINDOW_MS,
    };
    if (updates.name !== undefined) setValues.name = updates.name.trim();
    if (updates.enabled !== undefined) setValues.enabled = updates.enabled;
    if (normalizedScopes !== undefined) {
      setValues.scopes = normalizedScopes;
      setValues.permissions = JSON.stringify(normalizedScopes);
    }

    const [updated] = await this.db
      .update(apiKeys)
      .set(setValues)
      .where(
        and(
          eq(apiKeys.id, keyId),
          eq(apiKeys.workspaceId, ctx.workspaceId),
          currentWorkspaceAdminPredicate(ctx),
          sql`EXISTS (
            SELECT 1 FROM workspaces w
            WHERE w.id = ${apiKeys.workspaceId}
              AND w.plan = ${workspace.plan}
          )`,
          // Re-enabling a disabled key is unsafe until active-key quota
          // reservation is database-enforced. Idempotent updates to keys
          // that are already enabled remain allowed.
          updates.enabled === true ? eq(apiKeys.enabled, true) : undefined,
        ),
      )
      .returning();

    if (!updated) {
      // Do not distinguish a missing key from a revoked admin role.
      throw new NotFoundError('ApiKey', keyId);
    }

    return {
      id: updated.id,
      name: updated.name,
      start: updated.start || 'debo_live_...',
      prefix: updated.prefix || 'debo_live_',
      workspaceId: updated.workspaceId,
      userId: updated.referenceId,
      scopes: updated.scopes as string[],
      enabled: updated.enabled,
      rateLimitMax: effectiveRateLimit,
      rateLimitTimeWindow: API_KEY_RATE_LIMIT_WINDOW_MS,
      requestCount: updated.requestCount,
      lastUsedAt: updated.lastUsedAt?.toISOString(),
      expiresAt: updated.expiresAt?.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  /**
   * Rotates/reissues an API key: revokes existing key and creates a fresh secret key.
   */
  async rotateApiKey(
    ctx: TenantContext,
    keyId: string,
    expiresInDays?: number,
  ): Promise<CreateApiKeyResult> {
    if (!ctx.workspaceId || !ctx.userId) {
      throw new UnauthorizedError('workspaceId and userId are required');
    }
    if (
      expiresInDays !== undefined &&
      (!Number.isSafeInteger(expiresInDays) ||
        expiresInDays < 1 ||
        expiresInDays > MAX_API_KEY_EXPIRY_DAYS)
    ) {
      throw new Error(`expiresInDays must be an integer between 1 and ${MAX_API_KEY_EXPIRY_DAYS}.`);
    }

    const [workspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    if (!workspace) {
      throw new NotFoundError('Workspace', ctx.workspaceId);
    }
    if (!isPlanType(workspace.plan)) {
      throw new ForbiddenError('Workspace has an unsupported plan; API key rotation is disabled.');
    }

    const member = await findExactlyOneWorkspaceMembership(this.db, ctx.workspaceId, ctx.userId);
    if (!member) {
      throw new ForbiddenError('API key rotation requires exactly one current workspace membership.');
    }

    if (
      workspace.ownerId !== ctx.userId &&
      member.role !== 'admin' &&
      member.role !== 'owner'
    ) {
      throw new ForbiddenError('API key rotation requires current workspace admin access.');
    }

    const quotas = getPlanQuotas(workspace.plan as PlanType);
    const quotaIsUnlimited = !Number.isFinite(quotas.maxApiKeysPerWorkspace);
    const finiteQuotaLimit = quotaIsUnlimited ? 0 : quotas.maxApiKeysPerWorkspace;

    const randomBytes = crypto.getRandomValues(new Uint8Array(24));
    const randomHex = Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const secretKey = `debo_live_${randomHex}`;
    const keyHash = await sha256Hex(secretKey);
    const newKeyId = createApiKeyId();
    const start = secretKey.substring(0, 16) + '...';

    // The old row is deleted only when the replacement can be inserted by this
    // same SQL statement. Any insert error rolls the statement back, leaving the
    // old key intact. Disabled/expired keys cannot be resurrected by rotation.
    const rows = apiKeyMutationRows(await this.db.execute(sql`
      WITH deleted AS (
        DELETE FROM api_keys AS k
        USING workspaces AS w
        WHERE k.id = ${keyId}
          AND k.workspace_id = ${ctx.workspaceId}
          AND k.enabled = true
          AND (k.expires_at IS NULL OR k.expires_at > now())
          AND w.id = k.workspace_id
          AND w.plan = ${workspace.plan}
          AND (
            w.owner_id = ${ctx.userId}
            OR EXISTS (
              SELECT 1
              FROM workspace_members wm
              WHERE wm.workspace_id = k.workspace_id
                AND wm.user_id = ${ctx.userId}
                AND wm.role IN ('admin', 'owner')
            )
          )
          AND (
            ${quotaIsUnlimited}::boolean
            OR (
              SELECT count(*)
              FROM api_keys active
              WHERE active.workspace_id = k.workspace_id
                AND active.enabled = true
                AND active.id <> k.id
            ) < ${finiteQuotaLimit}
          )
          AND jsonb_typeof(k.scopes) = 'array'
          AND jsonb_array_length(
            CASE WHEN jsonb_typeof(k.scopes) = 'array' THEN k.scopes ELSE '[]'::jsonb END
          ) <= ${MAX_API_KEY_SCOPES}
          AND NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(k.scopes) = 'array' THEN k.scopes ELSE '[]'::jsonb END
            ) AS scope_item(value)
            WHERE jsonb_typeof(scope_item.value) <> 'string'
              OR length(scope_item.value #>> '{}') < 1
              OR length(scope_item.value #>> '{}') > ${MAX_API_KEY_SCOPE_LENGTH}
              OR (scope_item.value #>> '{}') ~ '[[:space:]]'
          )
          AND NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements_text(
              CASE WHEN jsonb_typeof(k.scopes) = 'array' THEN k.scopes ELSE '[]'::jsonb END
            ) AS scope_item(value)
            GROUP BY scope_item.value
            HAVING count(*) > 1
          )
          AND NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements_text(
              CASE WHEN jsonb_typeof(k.scopes) = 'array' THEN k.scopes ELSE '[]'::jsonb END
            ) AS scope_item(value)
            WHERE scope_item.value NOT IN ('read', 'write', 'memory.read', 'memory.write')
          )
        RETURNING k.name, k.scopes, k.workspace_id, k.expires_at
      ), inserted AS (
        INSERT INTO api_keys (
          id, name, start, prefix, key, key_hash, key_prefix, reference_id, user_id,
          workspace_id, config_id, permissions, scopes, metadata, enabled,
          rate_limit_enabled, rate_limit_time_window, rate_limit_max, request_count,
          expires_at, created_at, updated_at
        )
        SELECT
          ${newKeyId}, d.name, ${start}, 'debo_live_', ${keyHash}, ${keyHash}, 'debo_live_',
          ${ctx.userId}, ${ctx.userId}, d.workspace_id, 'default', d.scopes::text, d.scopes,
          jsonb_build_object('workspaceId', d.workspace_id, 'plan', ${workspace.plan})::text,
          true, true, 60000, ${quotas.apiKeyRateLimitRpm}, 0,
          CASE
            WHEN ${expiresInDays ?? null}::integer IS NULL THEN d.expires_at
            ELSE now() + (${expiresInDays ?? 1} * interval '1 day')
          END,
          now(), now()
        FROM deleted d
        RETURNING
          id, name, start, prefix, workspace_id AS "workspaceId",
          reference_id AS "userId", scopes, enabled,
          rate_limit_max AS "rateLimitMax",
          rate_limit_time_window AS "rateLimitTimeWindow",
          request_count AS "requestCount", last_used_at AS "lastUsedAt",
          expires_at AS "expiresAt", created_at AS "createdAt", updated_at AS "updatedAt"
      )
      SELECT * FROM inserted
    `));

    if (rows.length !== 1) {
      throw new ForbiddenError(
        'API key could not be rotated because it is inactive, expired, missing, or the workspace quota changed.',
      );
    }

    const created = rows[0]!;
    const keyRecord: ApiKeyPublicRecord = {
      id: created.id,
      name: created.name,
      start: created.start || start,
      prefix: created.prefix || 'debo_live_',
      workspaceId: created.workspaceId,
      userId: created.userId,
      scopes: storedApiKeyScopes(created.scopes),
      enabled: created.enabled,
      rateLimitMax: created.rateLimitMax,
      rateLimitTimeWindow: created.rateLimitTimeWindow,
      requestCount: created.requestCount,
      lastUsedAt: timestampToIso(created.lastUsedAt),
      expiresAt: timestampToIso(created.expiresAt),
      createdAt: requiredTimestampToIso(created.createdAt),
      updatedAt: requiredTimestampToIso(created.updatedAt),
    };

    return { keyRecord, secretKey };
  }

  /**
   * Revokes or deletes an API key.
   */
  async revokeApiKey(ctx: TenantContext, keyId: string): Promise<boolean> {
    assertApiKeyAdminContext(ctx);

    const result = await this.db
      .delete(apiKeys)
      .where(
        and(
          eq(apiKeys.id, keyId),
          eq(apiKeys.workspaceId, ctx.workspaceId),
          currentWorkspaceAdminPredicate(ctx),
        ),
      )
      .returning({ id: apiKeys.id });

    return result.length > 0;
  }

  /**
   * Verifies an incoming API key, checks expiration, rate limits, and workspace membership.
   * Returns authenticated TenantContext.
   */
  async verifyApiKey(
    rawKey: string,
    requiredScope?: string,
  ): Promise<TenantContext & { scopes: string[] }> {
    if (!rawKey || typeof rawKey !== 'string') {
      throw new UnauthorizedError('API key must be a non-empty string');
    }

    const keyHash = await sha256Hex(rawKey);
    const [keyRecord] = await this.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.key, keyHash))
      .limit(1);

    if (!keyRecord) throw new UnauthorizedError('Invalid API key');
    if (!keyRecord.enabled) throw new UnauthorizedError('API key has been revoked');
    if (keyRecord.expiresAt && keyRecord.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('API key has expired');
    }

    const [workspace] = await this.db
      .select({ plan: workspaces.plan })
      .from(workspaces)
      .where(eq(workspaces.id, keyRecord.workspaceId))
      .limit(1);
    if (!workspace || !isPlanType(workspace.plan)) {
      throw new UnauthorizedError('API key workspace plan is unavailable');
    }
    const effectiveRateLimit = getPlanQuotas(workspace.plan).apiKeyRateLimitRpm;

    const scopes = normalizeStoredApiKeyScopes(keyRecord.scopes);
    if (scopes === null) throw new ForbiddenError('API key has invalid scope metadata');
    if (requiredScope && !apiKeyScopeAllows(scopes, requiredScope)) {
      throw new ForbiddenError(
        `API key missing required scope '${requiredScope}'. Granted: [${scopes.join(', ')}]`,
      );
    }

    const now = new Date();
    const windowStart = new Date(now.getTime() - API_KEY_RATE_LIMIT_WINDOW_MS);
    const windowExpired = !keyRecord.lastRequest || keyRecord.lastRequest < windowStart;
    const nextRequestCount = windowExpired ? 1 : keyRecord.requestCount + 1;

    // Fast rejection avoids a write for an already-exhausted key. This read is
    // advisory only: the conditional UPDATE below is authoritative under concurrency.
    if (keyRecord.rateLimitEnabled && nextRequestCount > effectiveRateLimit) {
      throw new RateLimitError(
        `API key rate limit exceeded (${effectiveRateLimit} requests per minute)`,
      );
    }

    // Reserve the request atomically. A read/compute/write counter lets parallel
    // requests all observe the same count and exceed the configured quota. The
    // UPDATE predicate rechecks active status, expiry, membership and quota in SQL.
    const [updated] = await this.db
      .update(apiKeys)
      .set({
        requestCount: sql<number>`CASE
          WHEN ${apiKeys.lastRequest} IS NULL OR ${apiKeys.lastRequest} < ${windowStart} THEN 1
          ELSE ${apiKeys.requestCount} + 1
        END`,
        lastRequest: now,
        lastUsedAt: now,
        rateLimitMax: effectiveRateLimit,
        rateLimitTimeWindow: API_KEY_RATE_LIMIT_WINDOW_MS,
      })
      .where(and(
        eq(apiKeys.id, keyRecord.id),
        eq(apiKeys.enabled, true),
        or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, now)),
        sql`EXISTS (
          SELECT 1
          FROM ${workspaces} w
          WHERE w.id = ${apiKeys.workspaceId}
            AND w.plan = ${workspace.plan}
        )`,
        sql`(
          SELECT count(*)
          FROM ${workspaceMembers}
          WHERE ${workspaceMembers.workspaceId} = ${apiKeys.workspaceId}
            AND ${workspaceMembers.userId} = ${apiKeys.referenceId}
        ) = 1`,
        or(
          eq(apiKeys.rateLimitEnabled, false),
          isNull(apiKeys.lastRequest),
          lt(apiKeys.lastRequest, windowStart),
          sql`${apiKeys.requestCount} < ${effectiveRateLimit}`,
        ),
      ))
      .returning({ id: apiKeys.id });

    if (!updated) {
      // A concurrent request may have consumed the last slot. Re-read canonical
      // state only to classify the denial; never retry an unbounded increment.
      const [current] = await this.db
        .select({
          enabled: apiKeys.enabled,
          expiresAt: apiKeys.expiresAt,
          rateLimitEnabled: apiKeys.rateLimitEnabled,
          rateLimitMax: apiKeys.rateLimitMax,
          rateLimitTimeWindow: apiKeys.rateLimitTimeWindow,
          requestCount: apiKeys.requestCount,
          lastRequest: apiKeys.lastRequest,
        })
        .from(apiKeys)
        .where(eq(apiKeys.id, keyRecord.id))
        .limit(1);

      if (!current || !current.enabled || (current.expiresAt && current.expiresAt.getTime() <= now.getTime())) {
        throw new UnauthorizedError('API key is no longer valid');
      }

      const currentMember = await findExactlyOneWorkspaceMembership(
        this.db,
        keyRecord.workspaceId,
        keyRecord.referenceId,
      );

      if (!currentMember) {
        throw new ForbiddenError(
          `User '${keyRecord.referenceId}' is no longer a member of workspace '${keyRecord.workspaceId}'`,
        );
      }

      const [currentWorkspace] = await this.db
        .select({ plan: workspaces.plan })
        .from(workspaces)
        .where(eq(workspaces.id, keyRecord.workspaceId))
        .limit(1);
      if (!currentWorkspace || !isPlanType(currentWorkspace.plan)) {
        throw new UnauthorizedError('API key workspace plan is unavailable');
      }
      const currentRateLimit = getPlanQuotas(currentWorkspace.plan).apiKeyRateLimitRpm;
      const currentWindowStart = new Date(now.getTime() - API_KEY_RATE_LIMIT_WINDOW_MS);
      if (
        current.rateLimitEnabled &&
        current.lastRequest &&
        current.lastRequest >= currentWindowStart &&
        current.requestCount >= currentRateLimit
      ) {
        throw new RateLimitError(
          `API key rate limit exceeded (${currentRateLimit} requests per minute)`,
        );
      }

      throw new Error('API key state changed during request admission; retry authentication.');
    }

    // Re-read the canonical role after the atomic admission update. The exact-one
    // predicate prevents admission when membership is missing, revoked, or duplicated.
    const member = await findExactlyOneWorkspaceMembership(
      this.db,
      keyRecord.workspaceId,
      keyRecord.referenceId,
    );

    if (!member) {
      throw new ForbiddenError(
        `User '${keyRecord.referenceId}' is no longer a member of workspace '${keyRecord.workspaceId}'`,
      );
    }

    return {
      workspaceId: keyRecord.workspaceId,
      userId: keyRecord.referenceId,
      role: member.role as TenantRole,
      scopes,
    };
  }
}
