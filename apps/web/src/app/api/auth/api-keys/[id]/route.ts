import { getApiKeyService, resolveTenantContext } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import {
  invalidApiKeyInput,
  parseApiKeyRotationInput,
  parseApiKeyUpdateInput,
  privateApiKeyError,
  privateApiKeyJson,
  readApiKeyObjectBody,
  validApiKeyId,
} from '@/lib/api-key-boundary';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'admin' });
    const service = getApiKeyService();

    if (!service) {
      return privateApiKeyJson({ error: 'API key service unavailable' }, { status: 503 });
    }

    const { id } = await context.params;
    if (!validApiKeyId(id)) return invalidApiKeyInput('Invalid API key identifier.');

    const success = await service.revokeApiKey(tenantCtx, id);
    return privateApiKeyJson({ success, revokedId: id });
  } catch (error) {
    return privateApiKeyError(error, 'Failed to revoke API key');
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'admin' });
    const service = getApiKeyService();

    if (!service) {
      return privateApiKeyJson({ error: 'API key service unavailable' }, { status: 503 });
    }

    const { id } = await context.params;
    if (!validApiKeyId(id)) return invalidApiKeyInput('Invalid API key identifier.');

    const parsed = await readApiKeyObjectBody(request);
    if (!parsed.ok) return parsed.response;

    const input = parseApiKeyUpdateInput(parsed.value);
    if (!input.ok) return invalidApiKeyInput(input.error);

    const updated = await service.updateApiKey(tenantCtx, id, input.value);
    return privateApiKeyJson({ keyRecord: updated });
  } catch (error) {
    return privateApiKeyError(error, 'Failed to update API key');
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'admin' });
    const service = getApiKeyService();

    if (!service) {
      return privateApiKeyJson({ error: 'API key service unavailable' }, { status: 503 });
    }

    const { id } = await context.params;
    if (!validApiKeyId(id)) return invalidApiKeyInput('Invalid API key identifier.');

    const parsed = await readApiKeyObjectBody(request, true);
    if (!parsed.ok) return parsed.response;

    const input = parseApiKeyRotationInput(parsed.value);
    if (!input.ok) return invalidApiKeyInput(input.error);

    const result = await service.rotateApiKey(tenantCtx, id, input.value.expiresInDays);
    return privateApiKeyJson(result);
  } catch (error) {
    return privateApiKeyError(error, 'Failed to rotate API key');
  }
}
