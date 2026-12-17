import { useEffect, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import { Group, Image as KonvaImage, Layer, Line, Rect, Stage, Text as KonvaText, Transformer } from 'react-konva';
import { Magnet, Redo2, Undo2 } from 'lucide-react';
import { computeSnap, type SnapGuide } from '../../lib/boardGeometry';
import { ensureFonts } from '../../lib/exportBoard';
import { SIZE, type Format } from '../../lib/layouts';
import {
  getBoardBackgroundFill,
  getGarmentNodeProps,
  getLookPaletteSwatches,
  getPaletteNodeProps,
  getTextNodeProps,
} from '../../lib/nodeProps';
import { loadImageElement } from '../../store/imageCache';
import type { BoardNode, Garment, Look } from '../../types';
import { IconButton } from '../ui';
import styles from './BoardCanvas.module.css';

interface BoardCanvasProps {
  look: Look;
  garments: Garment[];
  selectedIds: string[];
  snapEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectIds: (ids: string[]) => void;
  onToggleSnap: () => void;
  onFormatChange: (format: Format) => void;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateNode: (nodeId: string, patch: Partial<BoardNode>) => void;
  onDropGarment: (garmentId: string, x: number, y: number) => void;
}

const SIDE_ANCHORS = new Set(['middle-left', 'middle-right', 'top-center', 'bottom-center']);

export function BoardCanvas({
  look,
  garments,
  selectedIds,
  snapEnabled,
  canUndo,
  canRedo,
  onSelectIds,
  onToggleSnap,
  onFormatChange,
  onUndo,
  onRedo,
  onUpdateNode,
  onDropGarment,
}: BoardCanvasProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);

  const [viewport, setViewport] = useState({ w: 600, h: 700 });
  const [fontsReady, setFontsReady] = useState(false);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(() => new Map());
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [shiftDown, setShiftDown] = useState(false);
  const [keepRatio, setKeepRatio] = useState(true);

  const boardSize = SIZE[look.format];
  const garmentMap = useMemo(() => new Map(garments.map((g) => [g.id, g])), [garments]);
  const swatches = useMemo(() => getLookPaletteSwatches(look, garments, 5), [look, garments]);

  useEffect(() => {
    void ensureFonts().then(() => setFontsReady(true));
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setViewport({ w: rect.width, h: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Load full images for all garment nodes in the active look
  useEffect(() => {
    let active = true;
    const imageIds = new Set<string>();
    for (const n of look.nodes) {
      if (n.type !== 'garment') continue;
      const g = garmentMap.get(n.garmentId);
      if (g) imageIds.add(g.imageId);
    }

    void Promise.all(
      Array.from(imageIds).map(async (id) => {
        const el = await loadImageElement(id);
        return [id, el] as const;
      }),
    ).then((entries) => {
      if (!active) return;
      const next = new Map<string, HTMLImageElement>();
      for (const [id, el] of entries) {
        if (el) next.set(id, el);
      }
      setImages(next);
    });

    return () => {
      active = false;
    };
  }, [look.nodes, garmentMap]);

  // Attach Transformer to selected nodes
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;

    const nodes = selectedIds
      .map((id) => stage.findOne(`#${id}`))
      .filter((n): n is Konva.Node => Boolean(n));
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [selectedIds, look.nodes, look.format, fontsReady, images]);

  const availW = Math.max(160, viewport.w - 64);
  const availH = Math.max(160, viewport.h - 64);
  const scale = Math.min(availW / boardSize.w, availH / boardSize.h);
  const stageW = Math.max(1, Math.round(boardSize.w * scale));
  const stageH = Math.max(1, Math.round(boardSize.h * scale));

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target === e.target.getStage() || e.target.name() === 'board-bg') {
      onSelectIds([]);
    }
  };

  const handleSelectNode = (nodeId: string, shiftKey: boolean) => {
    if (shiftKey) {
      if (selectedIds.includes(nodeId)) {
        onSelectIds(selectedIds.filter((id) => id !== nodeId));
      } else {
        onSelectIds([...selectedIds, nodeId]);
      }
    } else {
      onSelectIds([nodeId]);
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.toolbar}>
        <div className={styles.group} role="group" aria-label="Board format">
          {(['4:5', '16:9'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              aria-pressed={look.format === fmt}
              className={`${styles.toolBtn} ${look.format === fmt ? styles.toolBtnActive : ''}`}
              onClick={() => onFormatChange(fmt)}
            >
              {fmt}
            </button>
          ))}
        </div>

        <div className={styles.group}>
          <button
            type="button"
            aria-pressed={snapEnabled}
            className={`${styles.toolBtn} ${snapEnabled ? styles.toolBtnActive : ''}`}
            onClick={onToggleSnap}
            title="Toggle snap guides"
          >
            <Magnet size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Snap</span>
          </button>

          <IconButton label="Undo" disabled={!canUndo} onClick={onUndo}>
            <Undo2 size={16} strokeWidth={1.5} />
          </IconButton>
          <IconButton label="Redo" disabled={!canRedo} onClick={onRedo}>
            <Redo2 size={16} strokeWidth={1.5} />
          </IconButton>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={styles.viewport}
        data-testid="board-viewport"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-drape-garment')) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          const garmentId = e.dataTransfer.getData('application/x-drape-garment');
          if (!garmentId || !stageRef.current) return;
          e.preventDefault();
          const containerRect = stageRef.current.container().getBoundingClientRect();
          const bx = (e.clientX - containerRect.left) / scale;
          const by = (e.clientY - containerRect.top) / scale;
          onDropGarment(garmentId, bx, by);
        }}
      >
        <div className={styles.stageFrame} data-testid="board-stage-frame">
          <Stage
            ref={stageRef}
            width={stageW}
            height={stageH}
            scaleX={scale}
            scaleY={scale}
            onMouseDown={handleStageMouseDown}
            onTouchStart={handleStageMouseDown}
          >
            <Layer>
              <Rect
                name="board-bg"
                x={0}
                y={0}
                width={boardSize.w}
                height={boardSize.h}
                fill={getBoardBackgroundFill(look.background)}
              />

              {fontsReady &&
                look.nodes.map((node) => {
                  const commonDragProps = {
                    draggable: true,
                    onClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
                      e.cancelBubble = true;
                      handleSelectNode(node.id, e.evt.shiftKey);
                    },
                    onTap: (e: Konva.KonvaEventObject<TouchEvent>) => {
                      e.cancelBubble = true;
                      handleSelectNode(node.id, false);
                    },
                    onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => {
                      if (!snapEnabled || shiftDown) {
                        setGuides([]);
                        return;
                      }
                      const others = look.nodes
                        .filter((o) => o.id !== node.id)
                        .map((o) => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h }));
                      const snapped = computeSnap(
                        { id: node.id, x: e.target.x(), y: e.target.y(), w: node.w, h: node.h },
                        others,
                        boardSize.w,
                        boardSize.h,
                        scale,
                      );
                      e.target.x(snapped.x);
                      e.target.y(snapped.y);
                      setGuides(snapped.guides);
                    },
                    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
                      setGuides([]);
                      onUpdateNode(node.id, {
                        x: Math.round(e.target.x()),
                        y: Math.round(e.target.y()),
                      });
                    },
                    onTransformStart: () => {
                      const anchor = trRef.current?.getActiveAnchor() ?? '';
                      setKeepRatio(!SIDE_ANCHORS.has(anchor));
                    },
                    onTransformEnd: (e: Konva.KonvaEventObject<Event>) => {
                      const target = e.target;
                      const nextW = Math.max(20, Math.round(target.width() * target.scaleX()));
                      const nextH = Math.max(20, Math.round(target.height() * target.scaleY()));
                      target.scaleX(1);
                      target.scaleY(1);
                      onUpdateNode(node.id, {
                        x: Math.round(target.x()),
                        y: Math.round(target.y()),
                        w: nextW,
                        h: nextH,
                        rotation: Math.round(target.rotation()),
                      });
                    },
                  };

                  if (node.type === 'garment') {
                    const g = garmentMap.get(node.garmentId);
                    const img = g ? images.get(g.imageId) : undefined;
                    if (!g || !img) {
                      return (
                        <Rect
                          key={node.id}
                          id={node.id}
                          x={node.x}
                          y={node.y}
                          width={node.w}
                          height={node.h}
                          offsetX={node.w / 2}
                          offsetY={node.h / 2}
                          rotation={node.rotation}
                          fill="#EAE6DD"
                          {...commonDragProps}
                        />
                      );
                    }
                    const props = getGarmentNodeProps(node, img.naturalWidth || g.imageW, img.naturalHeight || g.imageH);
                    if (node.fit === 'contain' && props.containRect) {
                      const r = props.containRect;
                      return (
                        <Group
                          key={node.id}
                          id={node.id}
                          x={props.x}
                          y={props.y}
                          width={props.width}
                          height={props.height}
                          offsetX={props.offsetX}
                          offsetY={props.offsetY}
                          rotation={props.rotation}
                          {...commonDragProps}
                        >
                          <KonvaImage
                            image={img}
                            x={r.x}
                            y={r.y}
                            width={r.width}
                            height={r.height}
                          />
                        </Group>
                      );
                    }
                    return (
                      <KonvaImage
                        key={node.id}
                        id={node.id}
                        image={img}
                        x={props.x}
                        y={props.y}
                        width={props.width}
                        height={props.height}
                        offsetX={props.offsetX}
                        offsetY={props.offsetY}
                        rotation={props.rotation}
                        crop={props.crop}
                        {...commonDragProps}
                      />
                    );
                  }

                  if (node.type === 'text') {
                    const props = getTextNodeProps(node, look.background);
                    return (
                      <KonvaText
                        key={node.id}
                        id={props.id}
                        x={props.x}
                        y={props.y}
                        width={props.width}
                        height={props.height}
                        offsetX={props.offsetX}
                        offsetY={props.offsetY}
                        rotation={props.rotation}
                        text={props.text}
                        fontSize={props.fontSize}
                        fontFamily={props.fontFamily}
                        align={props.align}
                        fill={props.fill}
                        lineHeight={props.lineHeight}
                        {...commonDragProps}
                      />
                    );
                  }

                  const pProps = getPaletteNodeProps(node);
                  const count = Math.max(1, swatches.length);
                  const swatchW = pProps.width / count;
                  return (
                    <Group
                      key={node.id}
                      id={pProps.id}
                      x={pProps.x}
                      y={pProps.y}
                      width={pProps.width}
                      height={pProps.height}
                      offsetX={pProps.offsetX}
                      offsetY={pProps.offsetY}
                      rotation={pProps.rotation}
                      {...commonDragProps}
                    >
                      {swatches.map((hex, idx) => (
                        <Rect
                          key={`${hex}-${idx}`}
                          x={idx * swatchW}
                          y={0}
                          width={swatchW}
                          height={pProps.height}
                          fill={hex}
                        />
                      ))}
                    </Group>
                  );
                })}

              {guides.map((g, i) =>
                g.orientation === 'v' ? (
                  <Line
                    key={`v-${i}`}
                    points={[g.pos, 0, g.pos, boardSize.h]}
                    stroke="#111111"
                    strokeWidth={1 / scale}
                    dash={[4 / scale, 4 / scale]}
                    listening={false}
                  />
                ) : (
                  <Line
                    key={`h-${i}`}
                    points={[0, g.pos, boardSize.w, g.pos]}
                    stroke="#111111"
                    strokeWidth={1 / scale}
                    dash={[4 / scale, 4 / scale]}
                    listening={false}
                  />
                ),
              )}

              <Transformer
                ref={trRef}
                keepRatio={keepRatio}
                rotationSnaps={[0, 90, 180, 270]}
                rotationSnapTolerance={shiftDown ? 0 : 4}
                borderStroke="#111111"
                anchorStroke="#111111"
                anchorFill="#F5F3EE"
                anchorSize={8}
                borderDash={[]}
              />
            </Layer>
          </Stage>
        </div>
      </div>
    </div>
  );
}
