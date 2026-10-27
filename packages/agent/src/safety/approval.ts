import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { types as utilTypes } from 'node:util';
import { ForbiddenError, UnauthorizedError } from '@debo/types';

export type RiskTier = 'read' | 'low' | 'high' | 'destructive';

const MAX_APPROVAL_TTL_MS = 15 * 60 * 1000;
const MAX_TOKEN_LENGTH = 16_384;
const MAX_PAYLOAD_LENGTH = 8_192;
const MAX_APPROVAL_PARAMETERS_BYTES = 256 * 1024;
const MAX_APPROVAL_PARAMETER_NODES = 20_000;
const MAX_APPROVAL_PARAMETER_DEPTH = 32;
const FUTURE_CLOCK_SKEW_MS = 60_000;
const PAYLOAD_KEYS = [
  'approvalId',
  'expiresAt',
  'issuedAt',
  'parametersHash',
  'riskTier',
  'toolName',
  'userId',
  'workspaceId',
] as const;

export interface ApprovalTokenPayload {
  /** Must identify an already-persisted canonical tool_approvals row. */
  approvalId: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: Exclude<RiskTier, 'read'>;
  parametersHash: string;
  issuedAt: number;
  expiresAt: number;
}

export interface CreateApprovalParams {
  /** ID returned by the canonical approval-row insert; this helper never issues IDs. */
  approvalId: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: RiskTier;
  parameters: Record<string, unknown>;
  ttlMs?: number;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (
    value === null ||
    typeof value !== 'object' ||
    utilTypes.isProxy(value) ||
    Array.isArray(value)
  ) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isNonEmptyString(value: unknown, maxLength = 256): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isRiskTier(value: unknown): value is RiskTier {
  return value === 'read' || value === 'low' || value === 'high' || value === 'destructive';
}

function isApprovalRiskTier(value: unknown): value is Exclude<RiskTier, 'read'> {
  return isRiskTier(value) && value !== 'read';
}

function assertSigningSecret(secretKey: string): void {
  if (
    typeof secretKey !== 'string' ||
    Buffer.byteLength(secretKey, 'utf8') < 32 ||
    /\s/.test(secretKey)
  ) {
    throw new Error('Approval signing secret must contain at least 32 UTF-8 bytes and contain no whitespace');
  }
}

interface CanonicalizationBudget {
  bytes: number;
  nodes: number;
  maxBytes: number;
}

function chargeCanonicalFragment(fragment: string, budget: CanonicalizationBudget): string {
  const fragmentBytes = Buffer.byteLength(fragment, 'utf8');
  if (budget.bytes + fragmentBytes > budget.maxBytes) {
    throw new Error('Approval parameters exceed the canonical JSON byte budget');
  }
  budget.bytes += fragmentBytes;
  return fragment;
}

function canonicalizeJson(
  value: unknown,
  ancestors: Set<object> = new Set(),
  budget: CanonicalizationBudget = { bytes: 0, nodes: 0, maxBytes: MAX_APPROVAL_PARAMETERS_BYTES },
  depth = 0,
): string {
  // Proxy reflection can execute caller-controlled traps; reject before inspecting shape.
  if (utilTypes.isProxy(value)) {
    throw new Error('Proxy values are not valid approval parameters');
  }
  if (depth > MAX_APPROVAL_PARAMETER_DEPTH) {
    throw new Error('Approval parameters exceed the maximum nesting depth');
  }

  budget.nodes += 1;
  if (budget.nodes > MAX_APPROVAL_PARAMETER_NODES) {
    throw new Error('Approval parameters exceed the maximum node count');
  }

  if (value === null) return chargeCanonicalFragment('null', budget);

  if (typeof value === 'string') {
    // Reject before JSON.stringify so an unbounded scalar cannot create a second,
    // escaped copy larger than the permitted aggregate representation.
    if (value.length > MAX_APPROVAL_PARAMETERS_BYTES) {
      throw new Error('Approval string exceeds the canonical JSON byte budget');
    }
    return chargeCanonicalFragment(JSON.stringify(value) as string, budget);
  }

  if (typeof value === 'boolean') {
    return chargeCanonicalFragment(value ? 'true' : 'false', budget);
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Non-finite numbers are not valid approval parameters');
    }
    return chargeCanonicalFragment(JSON.stringify(value) as string, budget);
  }

  if (Array.isArray(value)) {
    if (value.length > MAX_APPROVAL_PARAMETER_NODES) {
      throw new Error('Approval array exceeds the maximum node count');
    }
    if (ancestors.has(value)) throw new Error('Cyclic approval parameters are not supported');
    if (
      Object.keys(value).length !== value.length ||
      Object.getOwnPropertyNames(value).length !== value.length + 1 ||
      Object.getOwnPropertySymbols(value).length > 0
    ) {
      throw new Error('Sparse arrays and custom array properties are not valid approval parameters');
    }

    ancestors.add(value);
    chargeCanonicalFragment('[', budget);
    const items: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new Error('Accessor array elements are not valid approval parameters');
      }
      if (index > 0) chargeCanonicalFragment(',', budget);
      items.push(canonicalizeJson(descriptor.value, ancestors, budget, depth + 1));
    }
    chargeCanonicalFragment(']', budget);
    ancestors.delete(value);
    return '[' + items.join(',') + ']';
  }

  if (!isPlainRecord(value)) {
    throw new Error('Approval parameters must contain only plain JSON values');
  }
  if (ancestors.has(value)) throw new Error('Cyclic approval parameters are not supported');

  const unsortedKeys = Object.keys(value);
  if (unsortedKeys.length > MAX_APPROVAL_PARAMETER_NODES - budget.nodes) {
    throw new Error('Approval object exceeds the maximum node count');
  }
  const keys = unsortedKeys.sort();
  if (
    Object.getOwnPropertyNames(value).length !== keys.length ||
    Object.getOwnPropertySymbols(value).length > 0
  ) {
    throw new Error('Approval parameters must not contain hidden or symbol properties');
  }

  ancestors.add(value);
  chargeCanonicalFragment('{', budget);
  const entries: string[] = [];
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]!;
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
      throw new Error('Unsafe object keys are not valid approval parameters');
    }
    if (key.length > MAX_APPROVAL_PARAMETERS_BYTES) {
      throw new Error('Approval object key exceeds the canonical JSON byte budget');
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new Error('Accessor properties are not valid approval parameters');
    }

    if (index > 0) chargeCanonicalFragment(',', budget);
    const serializedKey = chargeCanonicalFragment(JSON.stringify(key), budget);
    chargeCanonicalFragment(':', budget);
    const serializedValue = canonicalizeJson(descriptor.value, ancestors, budget, depth + 1);
    entries.push(serializedKey + ':' + serializedValue);
  }
  chargeCanonicalFragment('}', budget);
  ancestors.delete(value);
  return '{' + entries.join(',') + '}';
}

/**
 * Produces bounded, key-sorted JSON without invoking caller-owned accessors or toJSON hooks.
 * The same descriptor-aware canonicalizer is used before action-executor inputs are cloned,
 * so oversized or non-JSON values are rejected before an unbounded serialization pass.
 */
export function canonicalizeApprovalParameters(parameters: Record<string, unknown>): string {
  try {
    if (!isPlainRecord(parameters)) {
      throw new Error('Approval parameters must be a plain JSON object');
    }
    return canonicalizeJson(parameters, new Set(), {
      bytes: 0,
      nodes: 0,
      maxBytes: MAX_APPROVAL_PARAMETERS_BYTES,
    });
  } catch {
    throw new Error('Approval parameters must be a safe, acyclic JSON object with no unsafe keys');
  }
}

/**
 * Hashes a plain JSON parameter object using the same bounded canonical representation
 * that action execution uses to isolate caller-owned values.
 */
export function hashParameters(parameters: Record<string, unknown>): string {
  return createHash('sha256').update(canonicalizeApprovalParameters(parameters)).digest('hex');
}

function isApprovalTokenPayload(value: unknown): value is ApprovalTokenPayload {
  try {
    if (!isPlainRecord(value)) return false;
    const keys = Object.keys(value).sort();
    if (keys.length !== PAYLOAD_KEYS.length || keys.some((key, index) => key !== PAYLOAD_KEYS[index])) {
      return false;
    }

    if (
      !isNonEmptyString(value.approvalId) ||
      !value.approvalId.startsWith('app_') ||
      !isNonEmptyString(value.workspaceId) ||
      !isNonEmptyString(value.userId) ||
      !isNonEmptyString(value.toolName) ||
      !isApprovalRiskTier(value.riskTier) ||
      typeof value.parametersHash !== 'string' ||
      !/^[a-f0-9]{64}$/.test(value.parametersHash) ||
      !Number.isSafeInteger(value.issuedAt) ||
      !Number.isSafeInteger(value.expiresAt)
    ) {
      return false;
    }

    const lifetime = (value.expiresAt as number) - (value.issuedAt as number);
    return lifetime > 0 && lifetime <= MAX_APPROVAL_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * Builds a signable envelope for an existing canonical approval record.
 * This function does not persist an approval, authorize an action, or consume a record.
 */
export function createApprovalPayload(params: CreateApprovalParams): ApprovalTokenPayload {
  if (!isNonEmptyString(params.approvalId) || !params.approvalId.startsWith('app_')) {
    throw new Error('A persisted server-owned approval ID is required');
  }
  if (!isNonEmptyString(params.workspaceId) || !isNonEmptyString(params.userId)) {
    throw new Error('Approval payload requires a workspace and user');
  }
  if (!isNonEmptyString(params.toolName)) {
    throw new Error('Approval payload requires a registered tool name');
  }
  const riskTier = params.riskTier;
  if (!isApprovalRiskTier(riskTier)) {
    throw new Error('Read-only actions must not use approval tokens');
  }

  const ttlMs = params.ttlMs ?? MAX_APPROVAL_TTL_MS;
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > MAX_APPROVAL_TTL_MS) {
    throw new Error('Approval token lifetime must be between 1 ms and 15 minutes');
  }

  const issuedAt = Date.now();
  const payload: ApprovalTokenPayload = {
    approvalId: params.approvalId,
    workspaceId: params.workspaceId,
    userId: params.userId,
    toolName: params.toolName,
    riskTier,
    parametersHash: hashParameters(params.parameters),
    issuedAt,
    expiresAt: issuedAt + ttlMs,
  };

  if (!isApprovalTokenPayload(payload)) {
    throw new Error('Approval payload failed structural validation');
  }
  return payload;
}

/**
 * Signs a payload envelope only. The caller must already have persisted the matching
 * approval record; this token alone is never sufficient authorization for a side effect.
 */
export function signApprovalToken(payload: ApprovalTokenPayload, secretKey: string): string {
  assertSigningSecret(secretKey);
  if (!isApprovalTokenPayload(payload)) {
    throw new Error('Cannot sign a malformed or unbound approval payload');
  }

  const serialized = JSON.stringify(payload);
  if (typeof serialized !== 'string') throw new Error('Approval payload must be JSON-serializable');
  const payloadB64 = Buffer.from(serialized, 'utf-8').toString('base64url');
  const hmac = createHmac('sha256', secretKey).update(payloadB64).digest('base64url');
  return 'appr_v1.' + payloadB64 + '.' + hmac;
}

export interface VerifyApprovalOptions {
  approvalId: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: Exclude<RiskTier, 'read'>;
  parameters: Record<string, unknown>;
}

export interface ApprovalVerificationResult {
  valid: boolean;
  reason?: string;
  payload?: ApprovalTokenPayload;
}

function invalid(reason: string): ApprovalVerificationResult {
  return { valid: false, reason };
}

/**
 * Verifies every token binding. This is only a cryptographic envelope check:
 * production execution must also load the canonical row and atomically consume it once.
 */
export function verifyApprovalToken(
  token: string,
  secretKey: string,
  expected: VerifyApprovalOptions,
): ApprovalVerificationResult {
  try {
    assertSigningSecret(secretKey);
  } catch {
    return invalid('Approval signing secret is not configured securely');
  }

  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return invalid('Missing or invalid token string');
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'appr_v1') {
    return invalid('Invalid approval token format');
  }

  const payloadB64 = parts[1];
  const providedSig = parts[2];
  if (
    !payloadB64 ||
    payloadB64.length > MAX_PAYLOAD_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(payloadB64) ||
    Buffer.from(payloadB64, 'base64url').toString('base64url') !== payloadB64 ||
    !providedSig ||
    !/^[A-Za-z0-9_-]{43}$/.test(providedSig)
  ) {
    return invalid('Malformed token components');
  }

  const expectedSig = createHmac('sha256', secretKey).update(payloadB64).digest('base64url');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return invalid('Cryptographic signature mismatch');
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return invalid('Unparseable approval token payload');
  }

  if (!isApprovalTokenPayload(decoded)) {
    return invalid('Approval token payload is malformed or exceeds the permitted lifetime');
  }
  const payload = decoded;

  const now = Date.now();
  if (payload.issuedAt > now + FUTURE_CLOCK_SKEW_MS) {
    return invalid('Approval token issue time is in the future');
  }
  if (now >= payload.expiresAt) {
    return invalid('Approval token has expired');
  }

  if (
    !isPlainRecord(expected) ||
    !isNonEmptyString(expected.approvalId) ||
    !isNonEmptyString(expected.workspaceId) ||
    !isNonEmptyString(expected.userId) ||
    !isNonEmptyString(expected.toolName) ||
    !isApprovalRiskTier(expected.riskTier) ||
    !Object.prototype.hasOwnProperty.call(expected, 'parameters')
  ) {
    return invalid('Canonical approval bindings are required');
  }

  let expectedHash: string;
  try {
    expectedHash = hashParameters(expected.parameters);
  } catch {
    return invalid('Expected action parameters are invalid');
  }

  if (payload.approvalId !== expected.approvalId) return invalid('Approval record mismatch');
  if (payload.workspaceId !== expected.workspaceId) return invalid('Workspace mismatch');
  if (payload.userId !== expected.userId) return invalid('User mismatch');
  if (payload.toolName !== expected.toolName) return invalid('Tool mismatch');
  if (payload.riskTier !== expected.riskTier) return invalid('Risk tier mismatch');
  if (payload.parametersHash !== expectedHash) return invalid('Action parameters mismatch');

  return { valid: true, payload };
}

/**
 * Compatibility helper for the cryptographic envelope only.
 * It does not prove a persisted record exists or consume it; never use it alone
 * to authorize or execute a sensitive side effect.
 */
export function assertNonLlmApproval(
  token: string | undefined,
  secretKey: string,
  expected: VerifyApprovalOptions,
): ApprovalTokenPayload {
  if (!token) {
    throw new ForbiddenError(
      'Execution of action ' + expected.toolName + ' requires a canonical human approval record',
    );
  }

  const result = verifyApprovalToken(token, secretKey, expected);
  if (!result.valid || !result.payload) {
    throw new UnauthorizedError('Approval verification failed: ' + result.reason);
  }

  return result.payload;
}
