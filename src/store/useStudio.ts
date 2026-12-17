import { create } from 'zustand';
import { seedStarterWardrobe } from '../data/starter';
import type { Garment, Look } from '../types';
import { deleteImage, getAll, getMeta, isStorageBlocked, put, remove } from './db';
import { releaseImage } from './imageCache';

const MAX_UNDO = 50;
const SAVE_DEBOUNCE_MS = 400;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const dirtyGarments = new Set<string>();
const dirtyLooks = new Set<string>();
const deletedGarmentIds = new Set<string>();
const deletedLookIds = new Set<string>();
let lifecycleBound = false;

function cloneLooks(looks: Look[]): Look[] {
  return structuredClone(looks);
}

export interface StudioState {
  garments: Garment[];
  looks: Look[];
  activeLookId: string | null;
  past: Look[][];
  future: Look[][];
  initialized: boolean;
  storageBlocked: boolean;

  init: () => Promise<void>;
  setActiveLookId: (id: string) => void;
  upsertGarment: (garment: Garment) => void;
  deleteGarment: (id: string) => void;
  commitLooks: (nextLooks: Look[], recordUndo?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  flush: () => Promise<void>;
}

async function persistPending(getState: () => StudioState): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  const { garments, looks } = getState();
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const lookMap = new Map(looks.map((l) => [l.id, l]));

  const gPut = Array.from(dirtyGarments);
  const lPut = Array.from(dirtyLooks);
  const gDel = Array.from(deletedGarmentIds);
  const lDel = Array.from(deletedLookIds);

  dirtyGarments.clear();
  dirtyLooks.clear();
  deletedGarmentIds.clear();
  deletedLookIds.clear();

  for (const id of gPut) {
    const g = garmentMap.get(id);
    if (g) await put('garments', g);
  }
  for (const id of lPut) {
    const l = lookMap.get(id);
    if (l) await put('looks', l);
  }
  for (const id of gDel) {
    await remove('garments', id);
  }
  for (const id of lDel) {
    await remove('looks', id);
  }
}

function scheduleSave(getState: () => StudioState): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void persistPending(getState);
  }, SAVE_DEBOUNCE_MS);
}

export const useStudio = create<StudioState>((set, get) => {
  if (!lifecycleBound && typeof document !== 'undefined') {
    lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void persistPending(get);
      }
    });
  }

  return {
    garments: [],
    looks: [],
    activeLookId: null,
    past: [],
    future: [],
    initialized: false,
    storageBlocked: false,

    async init() {
      if (get().initialized) return;

      const seeded = await getMeta<boolean>('seededStarter');
      let garments = await getAll('garments');
      let looks = await getAll('looks');

      if (!seeded && garments.length === 0 && looks.length === 0) {
        const res = await seedStarterWardrobe();
        garments = res.garments;
        looks = res.looks;
      }

      garments.sort((a, b) => a.createdAt - b.createdAt);
      looks.sort((a, b) => a.order - b.order);

      set({
        garments,
        looks,
        activeLookId: looks[0]?.id ?? null,
        initialized: true,
        storageBlocked: isStorageBlocked(),
      });
    },

    setActiveLookId(id) {
      set({ activeLookId: id });
    },

    upsertGarment(garment) {
      set((state) => {
        const exists = state.garments.some((g) => g.id === garment.id);
        const garments = exists
          ? state.garments.map((g) => (g.id === garment.id ? garment : g))
          : [...state.garments, garment];
        return { garments };
      });
      deletedGarmentIds.delete(garment.id);
      dirtyGarments.add(garment.id);
      scheduleSave(get);
    },

    deleteGarment(id) {
      const target = get().garments.find((g) => g.id === id);
      if (!target) return;

      releaseImage(target.imageId);
      releaseImage(target.thumbId);
      if (target.originalImageId !== target.imageId) releaseImage(target.originalImageId);

      void deleteImage(target.imageId);
      void deleteImage(target.thumbId);
      if (target.originalImageId !== target.imageId) void deleteImage(target.originalImageId);

      set((state) => ({
        garments: state.garments.filter((g) => g.id !== id),
      }));
      dirtyGarments.delete(id);
      deletedGarmentIds.add(id);
      scheduleSave(get);
    },

    commitLooks(nextLooks, recordUndo = true) {
      const prevLooks = get().looks;
      const prevIds = new Set(prevLooks.map((l) => l.id));
      const nextIds = new Set(nextLooks.map((l) => l.id));

      for (const id of prevIds) {
        if (!nextIds.has(id)) {
          dirtyLooks.delete(id);
          deletedLookIds.add(id);
        }
      }
      for (const l of nextLooks) {
        deletedLookIds.delete(l.id);
        dirtyLooks.add(l.id);
      }

      set((state) => {
        const past = recordUndo ? [...state.past, cloneLooks(prevLooks)].slice(-MAX_UNDO) : state.past;
        const activeLookId =
          state.activeLookId && nextIds.has(state.activeLookId)
            ? state.activeLookId
            : (nextLooks[0]?.id ?? null);
        return {
          looks: cloneLooks(nextLooks),
          activeLookId,
          past,
          future: recordUndo ? [] : state.future,
        };
      });
      scheduleSave(get);
    },

    undo() {
      const { past, looks, future } = get();
      if (past.length === 0) return;

      const restored = past[past.length - 1];
      const nextPast = past.slice(0, -1);
      const nextFuture = [cloneLooks(looks), ...future].slice(0, MAX_UNDO);

      const prevIds = new Set(looks.map((l) => l.id));
      const restoredIds = new Set(restored.map((l) => l.id));
      for (const id of prevIds) {
        if (!restoredIds.has(id)) {
          dirtyLooks.delete(id);
          deletedLookIds.add(id);
        }
      }
      for (const l of restored) {
        deletedLookIds.delete(l.id);
        dirtyLooks.add(l.id);
      }

      set((state) => ({
        looks: cloneLooks(restored),
        past: nextPast,
        future: nextFuture,
        activeLookId:
          state.activeLookId && restoredIds.has(state.activeLookId)
            ? state.activeLookId
            : (restored[0]?.id ?? null),
      }));
      scheduleSave(get);
    },

    redo() {
      const { past, looks, future } = get();
      if (future.length === 0) return;

      const restored = future[0];
      const nextFuture = future.slice(1);
      const nextPast = [...past, cloneLooks(looks)].slice(-MAX_UNDO);

      const prevIds = new Set(looks.map((l) => l.id));
      const restoredIds = new Set(restored.map((l) => l.id));
      for (const id of prevIds) {
        if (!restoredIds.has(id)) {
          dirtyLooks.delete(id);
          deletedLookIds.add(id);
        }
      }
      for (const l of restored) {
        deletedLookIds.delete(l.id);
        dirtyLooks.add(l.id);
      }

      set((state) => ({
        looks: cloneLooks(restored),
        past: nextPast,
        future: nextFuture,
        activeLookId:
          state.activeLookId && restoredIds.has(state.activeLookId)
            ? state.activeLookId
            : (restored[0]?.id ?? null),
      }));
      scheduleSave(get);
    },

    canUndo() {
      return get().past.length > 0;
    },

    canRedo() {
      return get().future.length > 0;
    },

    async flush() {
      await persistPending(get);
    },
  };
});
