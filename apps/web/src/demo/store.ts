import { createSeedDb } from "./seed";
import type { DemoDb } from "./types";

const STORAGE_KEY = "sgi_demo_db_v1";

export function loadDb(): DemoDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDb();
      saveDb(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as DemoDb;
    if (!parsed?.version || !Array.isArray(parsed.properties)) {
      const seed = createSeedDb();
      saveDb(seed);
      return seed;
    }
    return parsed;
  } catch {
    const seed = createSeedDb();
    saveDb(seed);
    return seed;
  }
}

export function saveDb(db: DemoDb): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetDemoDb(): DemoDb {
  const seed = createSeedDb();
  saveDb(seed);
  return seed;
}

export function updateDb(mutator: (db: DemoDb) => void): DemoDb {
  const db = loadDb();
  mutator(db);
  saveDb(db);
  return db;
}
