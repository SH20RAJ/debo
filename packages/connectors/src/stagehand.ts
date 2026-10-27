/**
 * Debo Phase 13: Browser Automation Fallback (Stagehand)
 * Provides intelligent web browsing and DOM extraction for un-integrated services
 * with strict SSRF defense, prompt injection isolation, and human-in-the-loop approval.
 */

import type { TenantContext } from '@debo/types';
import { DeboError } from '@debo/types';

export interface StagehandBrowserConfig {
  endpointUrl?: string;
  allowedDomains?: string[];
  blockedDomains?: string[];
  timeoutMs?: number;
}

export interface BrowserExtractResult {
  url: string;
  instruction: string;
  extractedData: Record<string, unknown> | string;
  sanitizedText: string;
  groundedSourceEnvelope: string;
}

export interface BrowserActionResult {
  action: string;
  success: boolean;
  statusText: string;
  approvalId?: string;
  executionTimeMs: number;
}

const BLOCKED_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./, // AWS/Cloud metadata
  /^instance-data$/i,
  /^metadata\.google\.internal$/i,
  /^\[::1\]$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

export function validateSafeUrl(rawUrl: string, allowedDomains?: string[], blockedDomains?: string[]): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new DeboError({
      code: 'VALIDATION_FAILED',
      message: `Invalid target URL: ${rawUrl}`,
      statusCode: 400,
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new DeboError({
      code: 'VALIDATION_FAILED',
      message: `Disallowed protocol '${parsed.protocol}'. Only http: and https: are permitted.`,
      statusCode: 400,
    });
  }

  const hostname = parsed.hostname.toLowerCase();

  // Check SSRF blocked IP patterns
  for (const pattern of BLOCKED_IP_PATTERNS) {
    if (pattern.test(hostname)) {
      throw new DeboError({
        code: 'FORBIDDEN',
        message: `SSRF Protection: Access to private/loopback host '${hostname}' is strictly prohibited.`,
        statusCode: 403,
      });
    }
  }

  // Check custom blocked domains
  if (blockedDomains && blockedDomains.some(d => hostname === d || hostname.endsWith(`.${d}`))) {
    throw new DeboError({
      code: 'FORBIDDEN',
      message: `Domain '${hostname}' is explicitly blocked.`,
      statusCode: 403,
    });
  }

  // Check allowed domains if specified
  if (allowedDomains && allowedDomains.length > 0) {
    const isAllowed = allowedDomains.some(d => hostname === d || hostname.endsWith(`.${d}`));
    if (!isAllowed) {
      throw new DeboError({
        code: 'FORBIDDEN',
        message: `Domain '${hostname}' is not in the allowed domains list.`,
        statusCode: 403,
      });
    }
  }

  return parsed;
}

function browserAutomationUnavailable(): DeboError {
  return new DeboError({
    code: 'DEGRADED_MODE',
    message: 'Browser automation is unavailable because no real Stagehand/browser runtime is wired. No navigation, extraction, or action was performed.',
    statusCode: 503,
  });
}

function assertBrowserTenantContext(context: TenantContext): void {
  if (
    !context ||
    typeof context.workspaceId !== 'string' ||
    !context.workspaceId.trim() ||
    typeof context.userId !== 'string' ||
    !context.userId.trim()
  ) {
    throw new DeboError({
      code: 'UNAUTHENTICATED',
      message: 'Browser automation requires a canonical tenant context.',
      statusCode: 401,
    });
  }
}

export class StagehandBrowserSession {
  public readonly sessionId: string;
  public readonly workspaceId: string;
  public readonly userId: string;
  private currentUrl: string | null = null;
  private closed = false;

  constructor(
    public readonly context: TenantContext,
    public readonly config: StagehandBrowserConfig = {},
  ) {
    this.sessionId = `brw_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    this.workspaceId = context.workspaceId;
    this.userId = context.userId;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  getCurrentUrl(): string | null {
    return this.currentUrl;
  }

  async navigate(url: string): Promise<{ url: string; status: number }> {
    if (this.closed) {
      throw new DeboError({
        code: 'VALIDATION_FAILED',
        message: 'Browser session is closed',
        statusCode: 400,
      });
    }

    // URL validation is defense in depth, not proof that a browser navigated.
    // No real Stagehand/browser driver is wired, so never fabricate HTTP 200.
    validateSafeUrl(url, this.config.allowedDomains, this.config.blockedDomains);
    throw browserAutomationUnavailable();
  }

  async extract(
    _instruction: string,
    _schema?: Record<string, unknown>,
  ): Promise<BrowserExtractResult> {
    if (this.closed) {
      throw new DeboError({
        code: 'VALIDATION_FAILED',
        message: 'Browser session is closed',
        statusCode: 400,
      });
    }
    // Never return fabricated source text or schema-matched data.
    throw browserAutomationUnavailable();
  }

  async act(
    _action: string,
    _options: { approvalId?: string; isDestructive?: boolean } = {},
  ): Promise<BrowserActionResult> {
    if (this.closed) {
      throw new DeboError({
        code: 'VALIDATION_FAILED',
        message: 'Browser session is closed',
        statusCode: 400,
      });
    }
    // An approval ID string is not proof of ledger consumption, and there is
    // no real browser executor to perform the requested operation.
    throw browserAutomationUnavailable();
  }

  async close(): Promise<void> {
    this.closed = true;
    this.currentUrl = null;
  }
}

export class StagehandBrowserManager {
  constructor(_options: { maxConcurrentPerWorkspace?: number } = {}) {}

  async createSession(
    context: TenantContext,
    _config: StagehandBrowserConfig = {},
  ): Promise<StagehandBrowserSession> {
    assertBrowserTenantContext(context);
    // endpointUrl is only a reserved configuration field. It does not create
    // a browser connection, so session creation must not imply readiness.
    throw browserAutomationUnavailable();
  }

  getSession(_context: TenantContext, _sessionId: string): StagehandBrowserSession | null {
    return null;
  }

  async closeSession(_context: TenantContext, _sessionId: string): Promise<boolean> {
    return false;
  }
}
