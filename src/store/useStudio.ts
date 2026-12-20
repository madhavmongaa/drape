import { create } from 'zustand';
import { seedStarterWardrobe, upgradeStarterPhotos } from '../data/starter';
import { arrangeLookWithTemplate, computeLookAutoPrice } from '../lib/arrange';
import { clampNodeToBoard, switchLookFormat } from '../lib/boardGeometry';
import { SIZE, type Format, type TemplateId, type TextRole } from '../lib/layouts';
import { formatINR } from '../lib/money';
import type { BoardNode, Garment, GarmentNode, Look, PaletteNode, TextNode } from '../types';
import { deleteImage, getAll, getMeta, isStorageBlocked, put, remove } from './db';
import { releaseImage } from './imageCache';

const MAX_UNDO = 50;
const SAVE_DEBOUNCE_MS = 400;
const IMAGE_PURGE_DELAY_MS = 10_000;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPurge: { garmentId: string; timer: ReturnType<typeof setTimeout>; run: () => void } | null = null;
const dirtyGarments = new Set<string>();
const dirtyLooks = new Set<string>();
const deletedGarmentIds = new Set<string>();
const deletedLookIds = new Set<string>();
let lifecycleBound = false;

export interface DeletedGarmentSnapshot {
  garment: Garment;
  previousLooks: Look[];
  usedInLookNames: string[];
}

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
  loadSampleWardrobe: () => Promise<void>;
  setActiveLookId: (id: string) => void;
  upsertGarment: (garment: Garment) => void;
  deleteGarment: (id: string) => void;
  deleteGarmentWithUndo: (id: string) => DeletedGarmentSnapshot | null;
  restoreDeletedGarment: (snapshot: DeletedGarmentSnapshot) => void;
  addGarmentToActiveLook: (garmentId: string, position?: { x: number; y: number }) => Look | null;
  updateNode: (lookId: string, nodeId: string, patch: Partial<BoardNode>, clearTemplate?: boolean) => void;
  deleteNodes: (lookId: string, nodeIds: string[]) => void;
  duplicateNodes: (lookId: string, nodeIds: string[]) => string[];
  reorderNode: (lookId: string, nodeId: string, action: 'forward' | 'backward' | 'front' | 'back') => void;
  setLookFormat: (lookId: string, format: Format) => void;
  setLookBackground: (lookId: string, background: Look['background']) => void;
  arrangeLook: (lookId: string, templateId: TemplateId) => void;
  addTextSticker: (lookId: string, role: TextRole) => string | null;
  addPaletteStrip: (lookId: string) => string | null;
  placeOutfitOnBoard: (outfit: {
    title: string;
    pieces: Garment[];
    reason: string;
    anchorId: string | null;
  }) => Look;
  importArchiveAndLooks: (garments: Garment[], looks: Look[]) => void;
  createLook: () => Look;
  renameLook: (lookId: string, name: string) => void;
  duplicateLook: (lookId: string) => Look | null;
  reorderLook: (lookId: string, delta: -1 | 1) => void;
  deleteLook: (lookId: string) => void;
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
    window.addEventListener('pagehide', () => {
      void persistPending(get);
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

      if (seeded && garments.length > 0) {
        const schemaVer = (await getMeta<number>('schemaVersion')) ?? 1;
        garments = await upgradeStarterPhotos(garments);
        if (schemaVer < 3) {
          looks = await Promise.all(
            looks.map(async (l) => {
              const filtered = l.nodes.filter((n) => !(n.type === 'text' && n.role === 'price' && n.auto));
              if (filtered.length === l.nodes.length) return l;
              const next = { ...l, nodes: filtered, updatedAt: Date.now() };
              await put('looks', next);
              return next;
            }),
          );
        }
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

    async loadSampleWardrobe() {
      const res = await seedStarterWardrobe();
      if (res.garments.length === 0) return;
      const garments = [...res.garments].sort((a, b) => a.createdAt - b.createdAt);
      const looks = [...res.looks].sort((a, b) => a.order - b.order);
      set({
        garments,
        looks,
        activeLookId: looks[0]?.id ?? null,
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

    deleteGarmentWithUndo(id) {
      const { garments, looks } = get();
      const target = garments.find((g) => g.id === id);
      if (!target) return null;

      if (pendingPurge) {
        clearTimeout(pendingPurge.timer);
        pendingPurge.run();
        pendingPurge = null;
      }

      const previousLooks = cloneLooks(looks);
      const usedInLooks = looks.filter((l) =>
        l.nodes.some((n) => n.type === 'garment' && n.garmentId === id),
      );
      const usedInLookNames = usedInLooks.map((l) => l.name);

      const nextLooks =
        usedInLooks.length > 0
          ? looks.map((l) => {
              const filtered = l.nodes.filter((n) => !(n.type === 'garment' && n.garmentId === id));
              if (filtered.length === l.nodes.length) return l;
              dirtyLooks.add(l.id);
              return { ...l, nodes: filtered, updatedAt: Date.now() };
            })
          : looks;

      set({
        garments: garments.filter((g) => g.id !== id),
        looks: nextLooks,
      });
      dirtyGarments.delete(id);
      deletedGarmentIds.add(id);
      scheduleSave(get);

      const runPurge = () => {
        releaseImage(target.imageId);
        releaseImage(target.thumbId);
        if (target.originalImageId !== target.imageId) releaseImage(target.originalImageId);
        void deleteImage(target.imageId);
        void deleteImage(target.thumbId);
        if (target.originalImageId !== target.imageId) void deleteImage(target.originalImageId);
      };

      pendingPurge = {
        garmentId: id,
        timer: setTimeout(() => {
          runPurge();
          pendingPurge = null;
        }, IMAGE_PURGE_DELAY_MS),
        run: runPurge,
      };

      return {
        garment: structuredClone(target),
        previousLooks,
        usedInLookNames,
      };
    },

    restoreDeletedGarment(snapshot) {
      if (pendingPurge && pendingPurge.garmentId === snapshot.garment.id) {
        clearTimeout(pendingPurge.timer);
        pendingPurge = null;
      }

      set((state) => {
        const exists = state.garments.some((g) => g.id === snapshot.garment.id);
        const garments = exists
          ? state.garments
          : [...state.garments, snapshot.garment].sort((a, b) => a.createdAt - b.createdAt);
        return {
          garments,
          looks: cloneLooks(snapshot.previousLooks),
        };
      });

      deletedGarmentIds.delete(snapshot.garment.id);
      dirtyGarments.add(snapshot.garment.id);
      for (const l of snapshot.previousLooks) {
        deletedLookIds.delete(l.id);
        dirtyLooks.add(l.id);
      }
      scheduleSave(get);
    },

    addGarmentToActiveLook(garmentId, position) {
      const { garments, looks, activeLookId } = get();
      const garment = garments.find((g) => g.id === garmentId);
      if (!garment) return null;

      let targetLook = looks.find((l) => l.id === activeLookId) ?? looks[0];
      let nextLooksBase = looks;
      if (!targetLook) {
        targetLook = {
          id: crypto.randomUUID(),
          order: 0,
          name: 'Look 01',
          format: '4:5',
          background: 'paper',
          template: null,
          anchorId: null,
          nodes: [],
          updatedAt: Date.now(),
        };
        nextLooksBase = [targetLook];
      }

      const board = SIZE[targetLook.format];
      const h = Math.round(board.h * 0.4);
      const aspect = garment.imageH > 0 ? garment.imageW / garment.imageH : 0.75;
      const w = Math.max(80, Math.round(h * aspect));

      let x = position ? Math.round(position.x) : Math.round(board.w / 2);
      let y = position ? Math.round(position.y) : Math.round(board.h / 2);
      if (!position) {
        const existingAtCentre = targetLook.nodes.filter(
          (n) => Math.abs(n.x - x) < 20 && Math.abs(n.y - y) < 20,
        ).length;
        if (existingAtCentre > 0) {
          const offset = (targetLook.nodes.length % 5) * 28;
          x = Math.min(board.w - 60, x + offset);
          y = Math.min(board.h - 60, y + offset);
        }
      }
      const clamped = clampNodeToBoard(x, y, w, h, board.w, board.h);

      const newNode: GarmentNode = {
        id: crypto.randomUUID(),
        type: 'garment',
        garmentId: garment.id,
        x: Math.round(clamped.x),
        y: Math.round(clamped.y),
        w,
        h,
        rotation: 0,
        fit: garment.cleanup === 'cutout' ? 'contain' : 'cover',
      };

      const updatedLook: Look = {
        ...targetLook,
        template: null,
        nodes: [...targetLook.nodes, newNode],
        updatedAt: Date.now(),
      };

      const nextLooks = nextLooksBase.map((l) => (l.id === targetLook.id ? updatedLook : l));
      get().commitLooks(nextLooks, true);
      if (!activeLookId) set({ activeLookId: targetLook.id });
      return updatedLook;
    },

    updateNode(lookId, nodeId, patch, clearTemplate = true) {
      const looks = get().looks;
      const look = looks.find((l) => l.id === lookId);
      if (!look) return;
      const board = SIZE[look.format];
      const nextNodes = look.nodes.map((node) => {
        if (node.id !== nodeId) return node;
        const merged = { ...node, ...patch } as BoardNode;
        const clamped = clampNodeToBoard(merged.x, merged.y, merged.w, merged.h, board.w, board.h);
        return {
          ...merged,
          x: Math.round(clamped.x),
          y: Math.round(clamped.y),
          w: Math.max(20, Math.round(merged.w)),
          h: Math.max(20, Math.round(merged.h)),
        };
      });
      const nextLooks = looks.map((l) =>
        l.id === lookId
          ? {
              ...l,
              template: clearTemplate ? null : l.template,
              nodes: nextNodes,
              updatedAt: Date.now(),
            }
          : l,
      );
      get().commitLooks(nextLooks, true);
    },

    deleteNodes(lookId, nodeIds) {
      if (nodeIds.length === 0) return;
      const idSet = new Set(nodeIds);
      const nextLooks = get().looks.map((l) =>
        l.id === lookId
          ? {
              ...l,
              template: null,
              nodes: l.nodes.filter((n) => !idSet.has(n.id)),
              updatedAt: Date.now(),
            }
          : l,
      );
      get().commitLooks(nextLooks, true);
    },

    duplicateNodes(lookId, nodeIds) {
      const look = get().looks.find((l) => l.id === lookId);
      if (!look || nodeIds.length === 0) return [];
      const idSet = new Set(nodeIds);
      const board = SIZE[look.format];
      const clones: BoardNode[] = [];
      for (const n of look.nodes) {
        if (!idSet.has(n.id)) continue;
        const clamped = clampNodeToBoard(n.x + 28, n.y + 28, n.w, n.h, board.w, board.h);
        clones.push({
          ...structuredClone(n),
          id: crypto.randomUUID(),
          x: Math.round(clamped.x),
          y: Math.round(clamped.y),
        });
      }
      if (clones.length === 0) return [];
      const nextLooks = get().looks.map((l) =>
        l.id === lookId
          ? { ...l, template: null, nodes: [...l.nodes, ...clones], updatedAt: Date.now() }
          : l,
      );
      get().commitLooks(nextLooks, true);
      return clones.map((c) => c.id);
    },

    reorderNode(lookId, nodeId, action) {
      const look = get().looks.find((l) => l.id === lookId);
      if (!look) return;
      const idx = look.nodes.findIndex((n) => n.id === nodeId);
      if (idx === -1) return;

      const nodes = [...look.nodes];
      const [item] = nodes.splice(idx, 1);
      if (action === 'forward') nodes.splice(Math.min(nodes.length, idx + 1), 0, item);
      else if (action === 'backward') nodes.splice(Math.max(0, idx - 1), 0, item);
      else if (action === 'front') nodes.push(item);
      else nodes.unshift(item);

      const nextLooks = get().looks.map((l) =>
        l.id === lookId ? { ...l, nodes, updatedAt: Date.now() } : l,
      );
      get().commitLooks(nextLooks, true);
    },

    setLookFormat(lookId, format) {
      const nextLooks = get().looks.map((l) => (l.id === lookId ? switchLookFormat(l, format) : l));
      get().commitLooks(nextLooks, true);
    },

    setLookBackground(lookId, background) {
      const nextLooks = get().looks.map((l) =>
        l.id === lookId ? { ...l, background, updatedAt: Date.now() } : l,
      );
      get().commitLooks(nextLooks, true);
    },

    arrangeLook(lookId, templateId) {
      const { looks, garments } = get();
      const target = looks.find((l) => l.id === lookId);
      if (!target) return;
      const arranged = arrangeLookWithTemplate(target, garments, templateId);
      if (arranged === target) return;
      const nextLooks = looks.map((l) => (l.id === lookId ? arranged : l));
      get().commitLooks(nextLooks, true);
    },

    addTextSticker(lookId, role) {
      const { looks, garments } = get();
      const look = looks.find((l) => l.id === lookId);
      if (!look) return null;

      const board = SIZE[look.format];
      const { total } = computeLookAutoPrice(look, garments);
      const defaults: Record<TextRole, { text: string; w: number; h: number; size: number }> = {
        title: { text: look.name.toUpperCase(), w: 500, h: 110, size: 96 },
        season: { text: 'WINTER 2026', w: 320, h: 36, size: 22 },
        note: { text: 'Add a styling note.', w: 500, h: 100, size: 28 },
        price: { text: formatINR(total), w: 260, h: 42, size: 30 },
        credit: { text: 'DRAPE STUDIO', w: 300, h: 32, size: 18 },
      };
      const cfg = defaults[role];
      const id = crypto.randomUUID();
      const node: TextNode = {
        id,
        type: 'text',
        role,
        text: cfg.text,
        x: Math.round(board.w / 2),
        y: Math.round(board.h / 2),
        w: cfg.w,
        h: cfg.h,
        rotation: 0,
        size: cfg.size,
        align: 'left',
        auto: role === 'price',
      };

      const nextLooks = looks.map((l) =>
        l.id === lookId
          ? { ...l, template: null, nodes: [...l.nodes, node], updatedAt: Date.now() }
          : l,
      );
      get().commitLooks(nextLooks, true);
      return id;
    },

    addPaletteStrip(lookId) {
      const looks = get().looks;
      const look = looks.find((l) => l.id === lookId);
      if (!look) return null;
      const existing = look.nodes.find((n) => n.type === 'palette');
      if (existing) return existing.id;

      const board = SIZE[look.format];
      const id = crypto.randomUUID();
      const node: PaletteNode = {
        id,
        type: 'palette',
        x: Math.round(board.w / 2),
        y: Math.round(board.h - 90),
        w: 320,
        h: 48,
        rotation: 0,
      };
      const nextLooks = looks.map((l) =>
        l.id === lookId
          ? { ...l, template: null, nodes: [...l.nodes, node], updatedAt: Date.now() }
          : l,
      );
      get().commitLooks(nextLooks, true);
      return id;
    },

    placeOutfitOnBoard({ title, pieces, reason, anchorId }) {
      const { looks, garments, activeLookId } = get();
      const current = looks.find((l) => l.id === activeLookId) ?? looks[0] ?? null;
      const shouldCreateNew = !current || current.nodes.length > 0;

      const template = pieces.length <= 4 ? 'split' : 'moodboard';
      const baseLook: Look = shouldCreateNew
        ? {
            id: crypto.randomUUID(),
            order: looks.length,
            name: title || `Look ${String(looks.length + 1).padStart(2, '0')}`,
            format: '4:5',
            background: 'paper',
            template,
            anchorId,
            nodes: [],
            updatedAt: Date.now(),
          }
        : {
            ...current,
            name: title || current.name,
            template,
            anchorId,
            updatedAt: Date.now(),
          };

      const garmentNodes: GarmentNode[] = pieces.map((g) => ({
        id: crypto.randomUUID(),
        type: 'garment',
        garmentId: g.id,
        x: 540,
        y: 675,
        w: 400,
        h: 500,
        rotation: 0,
        fit: g.cleanup === 'cutout' ? 'contain' : 'cover',
      }));

      const seededLook: Look = { ...baseLook, nodes: garmentNodes };
      const arranged = arrangeLookWithTemplate(seededLook, garments, template);
      const finalNodes = arranged.nodes.map((node) => {
        if (node.type !== 'text') return node;
        if (node.role === 'title') return { ...node, text: title.toUpperCase() };
        if (node.role === 'note') return { ...node, text: reason };
        if (node.role === 'price') return { ...node, auto: true };
        return node;
      });
      const finalLook: Look = { ...arranged, nodes: finalNodes };

      const nextLooks = shouldCreateNew
        ? [...looks, finalLook]
        : looks.map((l) => (l.id === finalLook.id ? finalLook : l));

      get().commitLooks(nextLooks, true);
      set({ activeLookId: finalLook.id });
      return finalLook;
    },

    importArchiveAndLooks(incomingGarments, incomingLooks) {
      const { garments, looks } = get();
      for (const g of incomingGarments) {
        deletedGarmentIds.delete(g.id);
        dirtyGarments.add(g.id);
      }
      for (const l of incomingLooks) {
        deletedLookIds.delete(l.id);
        dirtyLooks.add(l.id);
      }
      set({
        garments: [...garments, ...incomingGarments],
        looks: [...looks, ...incomingLooks],
        activeLookId: incomingLooks[0]?.id ?? get().activeLookId,
      });
      void persistPending(get);
    },

    createLook() {
      const looks = get().looks;
      const num = looks.length + 1;
      const newLook: Look = {
        id: crypto.randomUUID(),
        order: looks.length,
        name: `Look ${String(num).padStart(2, '0')}`,
        format: '4:5',
        background: 'paper',
        template: null,
        anchorId: null,
        nodes: [],
        updatedAt: Date.now(),
      };
      get().commitLooks([...looks, newLook], true);
      set({ activeLookId: newLook.id });
      return newLook;
    },

    renameLook(lookId, name) {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextLooks = get().looks.map((l) =>
        l.id === lookId ? { ...l, name: trimmed, updatedAt: Date.now() } : l,
      );
      get().commitLooks(nextLooks, true);
    },

    duplicateLook(lookId) {
      const looks = get().looks;
      const src = looks.find((l) => l.id === lookId);
      if (!src) return null;
      const copy: Look = {
        ...structuredClone(src),
        id: crypto.randomUUID(),
        order: looks.length,
        name: `${src.name} Copy`,
        nodes: src.nodes.map((n) => ({ ...structuredClone(n), id: crypto.randomUUID() })),
        updatedAt: Date.now(),
      };
      get().commitLooks([...looks, copy], true);
      set({ activeLookId: copy.id });
      return copy;
    },

    reorderLook(lookId, delta) {
      const looks = [...get().looks].sort((a, b) => a.order - b.order);
      const idx = looks.findIndex((l) => l.id === lookId);
      if (idx === -1) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= looks.length) return;
      const [moved] = looks.splice(idx, 1);
      looks.splice(targetIdx, 0, moved);
      const reordered = looks.map((l, i) => ({ ...l, order: i }));
      get().commitLooks(reordered, true);
    },

    deleteLook(lookId) {
      const looks = get().looks;
      if (looks.length <= 1) return;
      const remaining = looks
        .filter((l) => l.id !== lookId)
        .map((l, i) => ({ ...l, order: i }));
      get().commitLooks(remaining, true);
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
