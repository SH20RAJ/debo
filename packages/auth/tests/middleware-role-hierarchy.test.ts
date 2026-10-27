import { describe, expect, it } from 'bun:test';
import type { TenantRole } from '@debo/types';
import { DeboAuthMiddleware } from '../src/middleware';

// Exercise the actual private comparison method without constructing database
// services; this method is deliberately a pure role comparison.
const middleware = Object.create(DeboAuthMiddleware.prototype) as {
  hasMinimumRole(actual: TenantRole, required: TenantRole): boolean;
};

describe('DeboAuthMiddleware role hierarchy', () => {
  it('uses the canonical viewer role as read-only between guest and member', () => {
    expect(middleware.hasMinimumRole('viewer', 'viewer')).toBe(true);
    expect(middleware.hasMinimumRole('viewer', 'guest')).toBe(true);
    expect(middleware.hasMinimumRole('viewer', 'member')).toBe(false);
    expect(middleware.hasMinimumRole('guest', 'viewer')).toBe(false);
  });

  it('preserves existing member, admin, and owner thresholds', () => {
    expect(middleware.hasMinimumRole('member', 'member')).toBe(true);
    expect(middleware.hasMinimumRole('member', 'admin')).toBe(false);
    expect(middleware.hasMinimumRole('admin', 'member')).toBe(true);
    expect(middleware.hasMinimumRole('owner', 'admin')).toBe(true);
  });
});
