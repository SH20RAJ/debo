import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { ForbiddenError, UnauthorizedError } from '@debo/types';

export type RiskTier = 'read' | 'low' | 'high' | 'destructive';

export interface ApprovalTokenPayload {
  approvalId: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: RiskTier;
  parametersHash: string;
  issuedAt: number;
  expiresAt: number;
}

export interface CreateApprovalParams {
  /** Reuse the pending request ID so a token cannot approve a different request. */
  approvalId?: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: RiskTier;
  parameters: Record<string, unknown>;
  ttlMs?: number; // default 15 minutes
}

function canonicalizeParameterValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeParameterValue);
  }

  if (value !== null && typeof value === 'object') {
    const input = value as Record<string, unknown>;
    // A null-prototype object preserves keys such as "__proto__" as ordinary data.
    const canonical: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(input).sort()) {
      canonical[key] = canonicalizeParameterValue(input[key]);
    }
    return canonical;
  }

  return value;
}

export function hashParameters(parameters: Record<string, unknown>): string {
  // Sort keys recursively and preserve all JSON object keys for deterministic hashing.
  return createHash('sha256')
    .update(JSON.stringify(canonicalizeParameterValue(parameters)))
    .digest('hex');
}

/**
 * Creates a cryptographically signable approval request payload.
 * Non-LLM Authority: Generated deterministically by the system, never by the model.
 */
export function createApprovalPayload(params: CreateApprovalParams): ApprovalTokenPayload {
  const now = Date.now();
  const ttlMs = params.ttlMs ?? 15 * 60 * 1000; // 15 minutes default
  return {
    approvalId: params.approvalId ?? `appr_${crypto.randomUUID().replace(/-/g, '')}`,
    workspaceId: params.workspaceId,
    userId: params.userId,
    toolName: params.toolName,
    riskTier: params.riskTier,
    parametersHash: hashParameters(params.parameters),
    issuedAt: now,
    expiresAt: now + ttlMs,
  };
}

/**
 * Signs an approval payload with a private secret key using HMAC-SHA256.
 * Can ONLY be performed by an authenticated human user session, never by the agent.
 */
export function signApprovalToken(payload: ApprovalTokenPayload, secretKey: string): string {
  if (!secretKey || secretKey.length < 16) {
    throw new Error('Signing secret key must be at least 16 characters long');
  }
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson, 'utf-8').toString('base64url');
  const hmac = createHmac('sha256', secretKey).update(payloadB64).digest('base64url');
  return `appr_v1.${payloadB64}.${hmac}`;
}

export interface VerifyApprovalOptions {
  workspaceId: string;
  userId?: string;
  approvalId?: string;
  toolName: string;
  riskTier?: RiskTier;
  parameters?: Record<string, unknown>;
}

export interface ApprovalVerificationResult {
  valid: boolean;
  reason?: string;
  payload?: ApprovalTokenPayload;
}

/**
 * Cryptographically verifies an approval token using HMAC-SHA256.
 * Enforces:
 * 1. Valid token structure (appr_v1.<payload>.<signature>)
 * 2. Signature match using constant-time equality check (prevents timing attacks)
 * 3. Expiration time check
 * 4. Tenant workspace matching (prevents cross-tenant replay)
 * 5. Target tool name matching (prevents token reuse on different tools)
 * 6. Parameters hash matching (prevents argument tampering)
 */
export function verifyApprovalToken(
  token: string,
  secretKey: string,
  expected: VerifyApprovalOptions,
): ApprovalVerificationResult {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Missing or invalid token string' };
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'appr_v1') {
    return { valid: false, reason: 'Invalid approval token format; must be appr_v1.<payload>.<sig>' };
  }

  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) {
    return { valid: false, reason: 'Malformed token components' };
  }

  // 1. Verify HMAC signature in constant time
  const expectedSig = createHmac('sha256', secretKey).update(payloadB64).digest('base64url');
  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Cryptographic signature mismatch; token is forged or invalid' };
  }

  // 2. Parse payload
  let payload: ApprovalTokenPayload;
  try {
    const jsonStr = Buffer.from(payloadB64, 'base64url').toString('utf-8');
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, reason: 'Unparseable token payload' };
  }

  // 3. Expiration check
  const now = Date.now();
  if (now > payload.expiresAt) {
    return { valid: false, reason: `Approval token expired at ${new Date(payload.expiresAt).toISOString()}` };
  }

  // 4. Tenant workspace boundary check
  if (payload.workspaceId !== expected.workspaceId) {
    return {
      valid: false,
      reason: `Tenant mismatch: token workspace '${payload.workspaceId}' does not match expected '${expected.workspaceId}'`,
    };
  }

  // Approval IDs bind the signature to one server-created pending request.
  if (expected.approvalId && payload.approvalId !== expected.approvalId) {
    return {
      valid: false,
      reason: 'Approval ID mismatch: token does not authorize this pending request',
    };
  }

  // 5. User identity check (prevents another member of the same workspace replaying approval)
  if (expected.userId && payload.userId !== expected.userId) {
    return {
      valid: false,
      reason: 'User mismatch: approval token belongs to a different user',
    };
  }

  // 6. Tool name check
  if (payload.toolName !== expected.toolName) {
    return {
      valid: false,
      reason: `Tool mismatch: token for '${payload.toolName}' cannot approve execution of '${expected.toolName}'`,
    };
  }

  // 7. Risk tier check (prevents approving a lower-risk action and replaying it for a higher-risk one)
  if (expected.riskTier && payload.riskTier !== expected.riskTier) {
    return {
      valid: false,
      reason: 'Risk tier mismatch: approval token does not authorize this risk level',
    };
  }

  // 8. Parameters hash check (if parameters provided)
  if (expected.parameters) {
    const expectedHash = hashParameters(expected.parameters);
    if (payload.parametersHash !== expectedHash) {
      return {
        valid: false,
        reason: 'Parameters tampering detected: parameters hash does not match token',
      };
    }
  }

  return { valid: true, payload };
}

/**
 * Asserts that a destructive or high-risk tool execution is authorized by a valid signed approval token.
 * Throws ForbiddenError or UnauthorizedError if invalid.
 */
export function assertNonLlmApproval(
  token: string | undefined,
  secretKey: string,
  expected: VerifyApprovalOptions,
): ApprovalTokenPayload {
  if (!token) {
    throw new ForbiddenError(
      `Execution of action '${expected.toolName}' requires a cryptographically signed human approval token`,
    );
  }

  const result = verifyApprovalToken(token, secretKey, expected);
  if (!result.valid || !result.payload) {
    throw new UnauthorizedError(`Approval verification failed: ${result.reason}`);
  }

  return result.payload;
}
