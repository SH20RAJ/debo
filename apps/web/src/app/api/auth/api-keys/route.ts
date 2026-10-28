import { getApiKeyService, resolveTenantContext } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import {
  invalidApiKeyInput,
  parseApiKeyCreateInput,
  privateApiKeyError,
  privateApiKeyJson,
  readApiKeyObjectBody,
} from '@/lib/api-key-boundary';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
    const service = getApiKeyService();

    if (!service) {
      return privateApiKeyJson({ error: 'API key service unavailable' }, { status: 503 });
    }

    const keys = await service.listApiKeys(tenantCtx);
    return privateApiKeyJson({ keys });
  } catch (error) {
    return privateApiKeyError(error, 'Failed to list API keys');
  }
}

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
    const service = getApiKeyService();

    if (!service) {
      return privateApiKeyJson({ error: 'API key service unavailable' }, { status: 503 });
    }

    const parsed = await readApiKeyObjectBody(request);
    if (!parsed.ok) return parsed.response;

    const input = parseApiKeyCreateInput(parsed.value);
    if (!input.ok) return invalidApiKeyInput(input.error);

    const result = await service.createApiKey(tenantCtx, input.value);
    return privateApiKeyJson(result, { status: 201 });
  } catch (error) {
    return privateApiKeyError(error, 'Failed to create API key');
  }
}
