import { createDefaultMemoryService, MemoryService } from '@debo/memory';

let memoryServiceInstance: MemoryService | null = null;

/**
 * Use the configured persistent provider in production. The package only
 * selects volatile in-memory storage in non-production environments; it will
 * throw if production is missing SUPERMEMORY_API_KEY.
 */
export function getMemoryService(): MemoryService {
  if (!memoryServiceInstance) {
    memoryServiceInstance = createDefaultMemoryService();
  }
  return memoryServiceInstance;
}
