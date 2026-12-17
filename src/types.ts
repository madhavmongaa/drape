import type { z } from 'zod';
import type { CATEGORIES, OCCASIONS, SILHOUETTES, TagResult } from '../server/schemas.js';
import type { Format, TemplateId, TextRole } from './lib/layouts';

export type Category = (typeof CATEGORIES)[number];
export type Silhouette = (typeof SILHOUETTES)[number];
export type Occasion = (typeof OCCASIONS)[number];

export interface Garment extends z.infer<typeof TagResult> {
  id: string; // 'starter-01' or crypto.randomUUID()
  palette: string[]; // up to 4 hex colours, largest first, from extractPalette()
  price: number | null; // whole rupees, typed by the user
  gsm: number | null;
  imageId: string; // the version in use
  originalImageId: string; // never changed, so cleanup can be redone
  thumbId: string;
  imageW: number;
  imageH: number;
  cleanup: 'original' | 'framed' | 'cutout';
  tagSource: 'starter' | 'gemini' | 'local';
  editedFields: string[]; // AI must not overwrite these
  createdAt: number;
}

interface NodeBase {
  id: string;
  x: number; // centre, in board pixels
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees
}

export interface GarmentNode extends NodeBase {
  type: 'garment';
  garmentId: string;
  fit: 'cover' | 'contain';
}

export interface TextNode extends NodeBase {
  type: 'text';
  role: TextRole;
  text: string;
  size: number;
  align: 'left' | 'right';
  auto: boolean; // price only: show the live total
}

export interface PaletteNode extends NodeBase {
  type: 'palette';
}

export type BoardNode = GarmentNode | TextNode | PaletteNode;

export interface Look {
  id: string;
  order: number;
  name: string;
  format: Format;
  background: 'paper' | 'dark';
  template: TemplateId | null; // null once the user moves something by hand
  anchorId: string | null;
  nodes: BoardNode[]; // last = top layer
  updatedAt: number;
}
