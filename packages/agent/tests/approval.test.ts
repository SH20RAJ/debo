import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'bun:test';
import {
  assertNonLlmApproval,
  createApprovalPayload,
  hashParameters,
  signApprovalToken,
  verifyApprovalToken,
  type ApprovalTokenPayload,
  type CreateApprovalParams,
  type VerifyApprovalOptions,
} from '../src/safety/approval';

const SECRET = 'secret_key_super_secure_32_bytes!';
const input: CreateApprovalParams = {
  approvalId: 'app_test_approval_01',
  workspaceId: 'wsp_test',
  userId: 'usr_test',
  toolName: 'send_email',
  riskTier: 'high',
  parameters: { recipient: 'team@example.test', message: 'Approved content' },
};

function expectedFor(payload: ApprovalTokenPayload, parameters = input.parameters): VerifyApprovalOptions {
  return {
    approvalId: payload.approvalId,
    workspaceId: payload.workspaceId,
    userId: payload.userId,
    toolName: payload.toolName,
    riskTier: payload.riskTier,
    parameters,
  };
}

function rawSignedToken(payload: unknown, secret = SECRET): string {
  const serialized = JSON.stringify(payload);
  if (typeof serialized !== 'string') throw new Error('Test payload must be JSON-serializable');
  const encoded = Buffer.from(serialized, 'utf8').toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return 'appr_v1.' + encoded + '.' + signature;
}

describe('approval token envelope hardening', () => {
  it('canonicalizes nested object keys so equivalent JSON has one parameter hash', () => {
    expect(hashParameters({ z: 1, nested: { b: true, a: [3, { y: 2, x: 1 }] } })).toBe(
      hashParameters({ nested: { a: [3, { x: 1, y: 2 }], b: true }, z: 1 }),
    );
  });

  it('rejects non-JSON, cyclic, prototype-sensitive and accessor parameters', () => {
    const cycle: Record<string, unknown> = {};
    cycle['self'] = cycle;
    const unsafe = JSON.parse('{"constructor":{"prototype":{"polluted":true}}}') as Record<string, unknown>;
    const accessor = Object.defineProperty({}, 'value', { enumerable: true, get: () => 'changed' }) as Record<string, unknown>;

    expect(() => hashParameters({ value: Number.NaN })).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters(cycle)).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters(unsafe)).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters(accessor)).toThrow(/safe, acyclic JSON object/);
  });

  it('rejects Proxy records and arrays without invoking traps', () => {
    let trapCalls = 0;
    const trap = () => {
      trapCalls += 1;
      throw new Error('proxy trap must not execute');
    };
    const proxyRecord = new Proxy({}, {
      get: trap,
      getPrototypeOf: trap,
      ownKeys: trap,
      getOwnPropertyDescriptor: trap,
    });
    const proxyArray = new Proxy([1], {
      get: trap,
      getPrototypeOf: trap,
      ownKeys: trap,
      getOwnPropertyDescriptor: trap,
    });

    expect(() => hashParameters({ nested: proxyRecord })).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters({ values: proxyArray })).toThrow(/safe, acyclic JSON object/);
    expect(trapCalls).toBe(0);
  });

  it('rejects accessor-backed array elements without invoking their getters', () => {
    let getterCalls = 0;
    const values = new Array(1);
    Object.defineProperty(values, 0, {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return 'must-not-be-read';
      },
    });

    expect(() => hashParameters({ values })).toThrow(/safe, acyclic JSON object/);
    expect(getterCalls).toBe(0);
  });

  it('bounds approval parameter hashing by UTF-8 bytes, depth, and node count', () => {
    expect(() => hashParameters({ body: 'x'.repeat(256 * 1024) })).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters({ body: '💥'.repeat(70_000) })).toThrow(/safe, acyclic JSON object/);

    let deeplyNested: unknown = 'value';
    for (let depth = 0; depth < 34; depth += 1) {
      deeplyNested = { nested: deeplyNested };
    }
    expect(() => hashParameters({ payload: deeplyNested })).toThrow(/safe, acyclic JSON object/);
    expect(() => hashParameters({ items: Array.from({ length: 20_001 }, () => 1) })).toThrow(
      /safe, acyclic JSON object/,
    );
  });

  it('requires an explicit canonical-record ID and caps lifetime at 15 minutes', () => {
    expect(() => createApprovalPayload({ ...input, approvalId: '' })).toThrow(/server-owned approval ID/);
    expect(() => createApprovalPayload({ ...input, riskTier: 'read' })).toThrow(/Read-only actions/);
    expect(() => createApprovalPayload({ ...input, ttlMs: 0 })).toThrow(/between 1 ms and 15 minutes/);
    expect(() => createApprovalPayload({ ...input, ttlMs: 15 * 60 * 1000 + 1 })).toThrow(/between 1 ms and 15 minutes/);
  });

  it('verifies the full approval, user, workspace, tool, risk, expiry and parameter binding', () => {
    const payload = createApprovalPayload(input);
    const token = signApprovalToken(payload, SECRET);
    const result = verifyApprovalToken(token, SECRET, expectedFor(payload));

    expect(result.valid).toBe(true);
    expect(result.payload).toEqual(payload);

    const mismatches: VerifyApprovalOptions[] = [
      { ...expectedFor(payload), approvalId: 'app_other_record' },
      { ...expectedFor(payload), workspaceId: 'wsp_other' },
      { ...expectedFor(payload), userId: 'usr_other' },
      { ...expectedFor(payload), toolName: 'delete_database' },
      { ...expectedFor(payload), riskTier: 'destructive' },
      { ...expectedFor(payload), parameters: { recipient: 'attacker@example.test', message: 'Approved content' } },
    ];

    for (const expected of mismatches) {
      expect(verifyApprovalToken(token, SECRET, expected).valid).toBe(false);
    }
  });

  it('rejects missing bindings, malformed payloads, future issuance and expired tokens', () => {
    const payload = createApprovalPayload(input);
    const token = signApprovalToken(payload, SECRET);
    const missingBinding = { ...expectedFor(payload) } as Partial<VerifyApprovalOptions>;
    delete missingBinding.userId;
    expect(verifyApprovalToken(token, SECRET, missingBinding as VerifyApprovalOptions).valid).toBe(false);

    const now = Date.now();
    const expired = { ...payload, issuedAt: now - 120_000, expiresAt: now - 1 };
    expect(verifyApprovalToken(rawSignedToken(expired), SECRET, expectedFor(payload)).valid).toBe(false);

    const future = { ...payload, issuedAt: now + 120_000, expiresAt: now + 180_000 };
    expect(verifyApprovalToken(rawSignedToken(future), SECRET, expectedFor(payload)).valid).toBe(false);

    const malformed = { ...payload } as Record<string, unknown>;
    delete malformed['userId'];
    expect(verifyApprovalToken(rawSignedToken(malformed), SECRET, expectedFor(payload)).valid).toBe(false);

    const overlong = { ...payload, expiresAt: payload.issuedAt + 15 * 60 * 1000 + 1 };
    expect(verifyApprovalToken(rawSignedToken(overlong), SECRET, expectedFor(payload)).valid).toBe(false);
  });

  it('rejects short secrets and invalid signatures', () => {
    const payload = createApprovalPayload(input);
    expect(() => signApprovalToken(payload, 'too-short')).toThrow(/32 UTF-8 bytes/);
    expect(() => signApprovalToken(payload, ' '.repeat(32))).toThrow(/contain no whitespace/);
    expect(verifyApprovalToken('appr_v1.eyJ4IjoxfQ.invalid', SECRET, expectedFor(payload)).valid).toBe(false);
    expect(verifyApprovalToken(signApprovalToken(payload, SECRET), 'too-short', expectedFor(payload)).valid).toBe(false);
  });

  it('keeps the assertion helper bound to every expected field without implying persistence', () => {
    const payload = createApprovalPayload(input);
    const token = signApprovalToken(payload, SECRET);
    expect(assertNonLlmApproval(token, SECRET, expectedFor(payload))).toEqual(payload);
    expect(() => assertNonLlmApproval(undefined, SECRET, expectedFor(payload))).toThrow(/canonical human approval record/);
    expect(() => assertNonLlmApproval(token, SECRET, { ...expectedFor(payload), userId: 'usr_other' })).toThrow(/User mismatch/);
  });
});
