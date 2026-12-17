import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Garment, Look } from '../types';

interface DrapeDB extends DBSchema {
  garments: { key: string; value: Garment };
  looks: { key: string; value: Look };
  images: { key: string; value: Blob };
  meta: { key: string; value: unknown };
}

type StoreName = 'garments' | 'looks';

const DB_NAME = 'drape';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<DrapeDB>> | null = null;
let storageBlocked = false;

const memGarments = new Map<string, Garment>();
const memLooks = new Map<string, Look>();
const memImages = new Map<string, Blob>();
const memMeta = new Map<string, unknown>();

async function getDb(): Promise<IDBPDatabase<DrapeDB> | null> {
  if (storageBlocked) return null;
  if (typeof indexedDB === 'undefined') {
    storageBlocked = true;
    return null;
  }
  if (!dbPromise) {
    dbPromise = openDB<DrapeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('garments')) db.createObjectStore('garments', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('looks')) db.createObjectStore('looks', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('images')) db.createObjectStore('images');
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      },
    });
  }
  try {
    return await dbPromise;
  } catch (err) {
    console.warn('[drape/db] IndexedDB unavailable, using in-memory storage:', err);
    storageBlocked = true;
    dbPromise = null;
    return null;
  }
}

export function isStorageBlocked(): boolean {
  return storageBlocked;
}

export async function getAll<K extends StoreName>(store: K): Promise<DrapeDB[K]['value'][]> {
  const db = await getDb();
  if (!db) {
    return (store === 'garments'
      ? Array.from(memGarments.values())
      : Array.from(memLooks.values())) as DrapeDB[K]['value'][];
  }
  try {
    return await db.getAll(store);
  } catch (err) {
    console.warn(`[drape/db] getAll(${store}) failed:`, err);
    storageBlocked = true;
    return [];
  }
}

export async function put<K extends StoreName>(store: K, value: DrapeDB[K]['value']): Promise<void> {
  if (store === 'garments') memGarments.set(value.id, value as Garment);
  else memLooks.set(value.id, value as Look);

  const db = await getDb();
  if (!db) return;
  try {
    await db.put(store, value);
  } catch (err) {
    console.warn(`[drape/db] put(${store}) failed:`, err);
    storageBlocked = true;
  }
}

export async function remove(store: StoreName, key: string): Promise<void> {
  if (store === 'garments') memGarments.delete(key);
  else memLooks.delete(key);

  const db = await getDb();
  if (!db) return;
  try {
    await db.delete(store, key);
  } catch (err) {
    console.warn(`[drape/db] remove(${store}) failed:`, err);
    storageBlocked = true;
  }
}

export async function getImage(key: string): Promise<Blob | undefined> {
  const cached = memImages.get(key);
  if (cached) return cached;

  const db = await getDb();
  if (!db) return undefined;
  try {
    return await db.get('images', key);
  } catch (err) {
    console.warn('[drape/db] getImage failed:', err);
    storageBlocked = true;
    return undefined;
  }
}

export async function putImage(key: string, blob: Blob): Promise<void> {
  memImages.set(key, blob);
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('images', blob, key);
  } catch (err) {
    console.warn('[drape/db] putImage failed:', err);
    storageBlocked = true;
  }
}

export async function deleteImage(key: string): Promise<void> {
  memImages.delete(key);
  const db = await getDb();
  if (!db) return;
  try {
    await db.delete('images', key);
  } catch (err) {
    console.warn('[drape/db] deleteImage failed:', err);
  }
}

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  if (memMeta.has(key)) return memMeta.get(key) as T;
  const db = await getDb();
  if (!db) return undefined;
  try {
    return (await db.get('meta', key)) as T | undefined;
  } catch (err) {
    console.warn('[drape/db] getMeta failed:', err);
    storageBlocked = true;
    return undefined;
  }
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  memMeta.set(key, value);
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('meta', value, key);
  } catch (err) {
    console.warn('[drape/db] setMeta failed:', err);
    storageBlocked = true;
  }
}
