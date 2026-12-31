import { ROSENZU_FORMAT, SCHEMA_VERSION, type RoadmapDocument } from './schema';

/** Short, collision-resistant ids. They are opaque: only uniqueness inside a file matters. */
export function createId(prefix: string): string {
  const globalCrypto = globalThis.crypto;

  if (globalCrypto && typeof globalCrypto.randomUUID === 'function') {
    return `${prefix}_${globalCrypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }

  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${random}`;
}

/** A new, empty roadmap. Used by "New map" and as the initial application state. */
export function createEmptyDocument(title = 'Новая карта', now = new Date()): RoadmapDocument {
  const timestamp = now.toISOString();
  return {
    format: ROSENZU_FORMAT,
    version: SCHEMA_VERSION,
    title,
    createdAt: timestamp,
    updatedAt: timestamp,
    milestones: [],
    tasks: [],
    links: [],
  };
}
