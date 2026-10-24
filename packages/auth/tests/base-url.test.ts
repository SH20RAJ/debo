import { describe, expect, it } from 'bun:test';
import { createDeboAuth } from '../src/better-auth';

describe('Better Auth production URL configuration', () => {
  it('requires an explicit HTTPS base URL in production', () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousBaseURL = process.env.BETTER_AUTH_URL;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.BETTER_AUTH_URL;

      expect(() =>
        createDeboAuth({} as any, { secret: 'test-secret-with-more-than-32-characters' }),
      ).toThrow(/BETTER_AUTH_URL must be configured in production/);

      process.env.BETTER_AUTH_URL = 'http://localhost:3002';
      expect(() =>
        createDeboAuth({} as any, { secret: 'test-secret-with-more-than-32-characters' }),
      ).toThrow(/must be a valid HTTPS URL/);
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousBaseURL === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = previousBaseURL;
    }
  });
});
