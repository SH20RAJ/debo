import { ForbiddenError } from '@debo/types';

export type PlanType = 'free' | 'pro' | 'enterprise';

export interface PlanQuota {
  maxWorkspaces: number;
  maxMembersPerWorkspace: number;
  maxApiKeysPerWorkspace: number;
  apiKeyRateLimitRpm: number;
  auditRetentionDays: number;
  features: {
    customConnectors: boolean;
    sso: boolean;
    streamingAuditExport: boolean;
  };
}

export const PLAN_QUOTAS: Record<PlanType, PlanQuota> = {
  free: {
    maxWorkspaces: 3,
    maxMembersPerWorkspace: 3,
    maxApiKeysPerWorkspace: 5,
    apiKeyRateLimitRpm: 100,
    auditRetentionDays: 30,
    features: {
      customConnectors: false,
      sso: false,
      streamingAuditExport: false,
    },
  },
  pro: {
    maxWorkspaces: 15,
    maxMembersPerWorkspace: 25,
    maxApiKeysPerWorkspace: 25,
    apiKeyRateLimitRpm: 600,
    auditRetentionDays: 365,
    features: {
      customConnectors: true,
      sso: false,
      streamingAuditExport: false,
    },
  },
  enterprise: {
    maxWorkspaces: Infinity,
    maxMembersPerWorkspace: Infinity,
    maxApiKeysPerWorkspace: Infinity,
    apiKeyRateLimitRpm: 3000,
    auditRetentionDays: Infinity, // Unlimited retention per ADR-0017
    features: {
      customConnectors: true,
      sso: true,
      streamingAuditExport: true,
    },
  },
};

export function isPlanType(value: unknown): value is PlanType {
  return value === 'free' || value === 'pro' || value === 'enterprise';
}

export function getPlanQuotas(plan: PlanType = 'free'): PlanQuota {
  if (!isPlanType(plan)) {
    throw new ForbiddenError('Workspace has an unsupported plan.');
  }
  return PLAN_QUOTAS[plan];
}

export function assertPlanFeature(plan: PlanType, feature: keyof PlanQuota['features']): void {
  const quotas = getPlanQuotas(plan);
  if (!quotas.features[feature]) {
    throw new ForbiddenError(
      `Feature '${String(feature)}' is not available on the '${plan}' plan. Please upgrade to Pro or Enterprise.`,
    );
  }
}

export function assertPlanLimit(
  plan: PlanType,
  limitType: 'workspaces' | 'members' | 'apiKeys',
  currentCount: number,
): void {
  const quotas = getPlanQuotas(plan);
  let max = Infinity;

  if (limitType === 'workspaces') max = quotas.maxWorkspaces;
  else if (limitType === 'members') max = quotas.maxMembersPerWorkspace;
  else if (limitType === 'apiKeys') max = quotas.maxApiKeysPerWorkspace;

  if (currentCount >= max) {
    throw new ForbiddenError(
      `Plan '${plan}' limit reached for ${limitType} (current: ${currentCount}, maximum: ${max}). Please upgrade your plan.`,
    );
  }
}
