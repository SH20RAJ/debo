import { z } from 'zod';

export const SkillRiskTierSchema = z.enum(['read', 'low', 'high', 'destructive']);
export type SkillRiskTier = z.infer<typeof SkillRiskTierSchema>;

export const SkillTrustStateSchema = z.enum(['built_in', 'verified', 'untrusted']);
export type SkillTrustState = z.infer<typeof SkillTrustStateSchema>;

export const SkillManifestSchema = z.object({
  name: z
    .string()
    .min(1, 'Skill name must not be empty')
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      'Skill name must contain only alphanumeric characters, underscores, or dashes',
    ),
  version: z.string().min(1, 'Skill version must not be empty'),
  description: z.string().min(1, 'Skill description must not be empty'),
  capabilities: z.array(z.string()),
  declaredTools: z.array(z.string()),
  riskTier: SkillRiskTierSchema,
  trustState: SkillTrustStateSchema,
  tenantScope: z.string().optional(),
  enabled: z.boolean().default(true),
});

export type SkillManifest = z.infer<typeof SkillManifestSchema>;
export type SkillManifestInput = z.input<typeof SkillManifestSchema>;

export function validateSkillManifest(data: unknown): SkillManifest {
  return SkillManifestSchema.parse(data);
}
