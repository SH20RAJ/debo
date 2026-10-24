import { wrapUntrustedSkillInstructions } from './instruction-loader';
import {
  SkillManifest,
  SkillManifestInput,
  validateSkillManifest,
} from './manifest';

export interface SkillRecord {
  manifest: SkillManifest;
  rawInstructions?: string;
  wrappedInstructions?: string;
  registeredAt: string;
}

export class DeboSkillRegistry {
  private skills = new Map<string, SkillRecord>();

  private makeKey(name: string, tenantScope?: string): string {
    return tenantScope ? `tenant:${tenantScope}:${name}` : `global:${name}`;
  }

  /**
   * Validates a skill manifest against the canonical Zod schema
   */
  validateManifest(data: unknown): SkillManifest {
    return validateSkillManifest(data);
  }

  /**
   * Registers a new skill in the registry.
   * If instructions are provided, safely wraps them in the untrusted envelope.
   */
  registerSkill(
    manifestInput: SkillManifestInput,
    instructions?: string,
  ): SkillRecord {
    const manifest = this.validateManifest(manifestInput);
    const key = this.makeKey(manifest.name, manifest.tenantScope);

    const wrappedInstructions = instructions
      ? wrapUntrustedSkillInstructions(instructions, manifest)
      : undefined;

    const record: SkillRecord = {
      manifest,
      rawInstructions: instructions,
      wrappedInstructions,
      registeredAt: new Date().toISOString(),
    };

    this.skills.set(key, record);
    return record;
  }

  /**
   * Enables a registered skill
   */
  enableSkill(name: string, tenantScope?: string): void {
    const key = this.makeKey(name, tenantScope);
    const record = this.skills.get(key);
    if (!record) {
      throw new Error(
        `Skill '${name}' not found${tenantScope ? ` in tenant '${tenantScope}'` : ''}`,
      );
    }
    record.manifest.enabled = true;
  }

  /**
   * Disables a registered skill
   */
  disableSkill(name: string, tenantScope?: string): void {
    const key = this.makeKey(name, tenantScope);
    const record = this.skills.get(key);
    if (!record) {
      throw new Error(
        `Skill '${name}' not found${tenantScope ? ` in tenant '${tenantScope}'` : ''}`,
      );
    }
    record.manifest.enabled = false;
  }

  /**
   * Resolves an enabled skill for the given tenant context.
   * Prioritizes tenant-scoped skill over global/built-in skill.
   */
  resolveSkill(
    name: string,
    tenantContext?: { workspaceId: string },
  ): SkillRecord | undefined {
    // 1. Try tenant-scoped skill first if context is provided
    if (tenantContext?.workspaceId) {
      const tenantKey = this.makeKey(name, tenantContext.workspaceId);
      const tenantRecord = this.skills.get(tenantKey);
      if (tenantRecord && tenantRecord.manifest.enabled) {
        return tenantRecord;
      }
    }

    // 2. Fallback to global/built-in skill
    const globalKey = this.makeKey(name);
    const globalRecord = this.skills.get(globalKey);
    if (globalRecord && globalRecord.manifest.enabled) {
      return globalRecord;
    }

    return undefined;
  }

  /**
   * Lists all skills available to a tenant workspace
   */
  listSkills(
    tenantContext?: { workspaceId: string },
    includeDisabled = false,
  ): SkillRecord[] {
    const results: SkillRecord[] = [];
    const seenNames = new Set<string>();

    for (const record of this.skills.values()) {
      if (!includeDisabled && !record.manifest.enabled) {
        continue;
      }

      // Check tenant boundary
      if (record.manifest.tenantScope) {
        if (!tenantContext || record.manifest.tenantScope !== tenantContext.workspaceId) {
          // Do not expose skills belonging to other tenants
          continue;
        }
      }

      // Prioritize tenant-scoped versions over global ones with the same name
      if (record.manifest.tenantScope && tenantContext) {
        seenNames.add(record.manifest.name);
        results.push(record);
      }
    }

    // Add global skills that were not overridden by tenant-scoped versions
    for (const record of this.skills.values()) {
      if (!includeDisabled && !record.manifest.enabled) {
        continue;
      }
      if (!record.manifest.tenantScope) {
        if (!seenNames.has(record.manifest.name)) {
          results.push(record);
        }
      }
    }

    return results;
  }

  /**
   * Loads safely-wrapped instructions for a resolved skill
   */
  loadInstructions(
    name: string,
    tenantContext?: { workspaceId: string },
  ): string | undefined {
    const skill = this.resolveSkill(name, tenantContext);
    if (!skill) {
      return undefined;
    }
    return skill.wrappedInstructions;
  }

  /**
   * Explicitly verifies tenant boundary when directly fetching by key
   */
  getTenantSkill(name: string, workspaceId: string): SkillRecord | undefined {
    const key = this.makeKey(name, workspaceId);
    return this.skills.get(key);
  }
}
