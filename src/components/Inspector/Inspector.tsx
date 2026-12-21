import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import { getTextNodeProps } from '../../lib/nodeProps';
import type { BoardNode, Garment, Look } from '../../types';
import { Button, Field, IconButton } from '../ui';
import styles from './Inspector.module.css';

interface InspectorProps {
  look: Look;
  garments: Garment[];
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onUpdateNode: (nodeId: string, patch: Partial<BoardNode>) => void;
  onReorderNode: (nodeId: string, action: 'forward' | 'backward' | 'front' | 'back') => void;
  onDuplicateNodes: (nodeIds: string[]) => void;
  onDeleteNodes: (nodeIds: string[]) => void;
}

function getNodeLabel(node: BoardNode, garmentMap: Map<string, Garment>): string {
  if (node.type === 'garment') {
    return garmentMap.get(node.garmentId)?.name ?? 'Missing garment';
  }
  if (node.type === 'palette') return 'Palette strip';
  return `Text: ${node.role}`;
}

export function Inspector({
  look,
  garments,
  selectedIds,
  onSelectIds,
  onUpdateNode,
  onReorderNode,
  onDuplicateNodes,
  onDeleteNodes,
}: InspectorProps) {
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const selectedNodes = look.nodes.filter((n) => selectedIds.includes(n.id));
  const primary = selectedNodes.length === 1 ? selectedNodes[0] : null;

  const pieceCount = look.nodes.filter((n) => n.type === 'garment').length;
  const primaryTextProps =
    primary?.type === 'text' ? getTextNodeProps(primary, look.background) : null;

  // Show top-most layer first
  const reversedLayers = [...look.nodes].reverse();

  return (
    <div className={styles.panel} data-testid="inspector-panel">
      <div className={styles.header}>
        <h2 className={styles.heading}>Inspector</h2>
        <span className={styles.meta} data-testid="active-look-meta">
          {look.format} · {pieceCount} {pieceCount === 1 ? 'piece' : 'pieces'}
        </span>
      </div>

      <div className={styles.scrollArea}>
        {primary ? (
          <div className={styles.section} data-testid="inspector-selection">
            <div className={styles.selectionHeader}>
              <div className={styles.selectedTitle}>{getNodeLabel(primary, garmentMap)}</div>
              <button
                type="button"
                className={styles.deselectBtn}
                onClick={() => onSelectIds([])}
              >
                Done
              </button>
            </div>

            <div className={styles.grid2}>
              <Field
                label="X"
                type="number"
                className={styles.monoInput}
                value={primary.x}
                onChange={(e) => onUpdateNode(primary.id, { x: Number(e.target.value) || 0 })}
              />
              <Field
                label="Y"
                type="number"
                className={styles.monoInput}
                value={primary.y}
                onChange={(e) => onUpdateNode(primary.id, { y: Number(e.target.value) || 0 })}
              />
              <Field
                label="Width"
                type="number"
                min={20}
                className={styles.monoInput}
                value={primary.w}
                onChange={(e) => onUpdateNode(primary.id, { w: Number(e.target.value) || 20 })}
              />
              <Field
                label="Height"
                type="number"
                min={20}
                className={styles.monoInput}
                value={primary.h}
                onChange={(e) => onUpdateNode(primary.id, { h: Number(e.target.value) || 20 })}
              />
            </div>

            <Field
              label="Rotation (deg)"
              type="number"
              className={styles.monoInput}
              value={primary.rotation}
              onChange={(e) => onUpdateNode(primary.id, { rotation: Number(e.target.value) || 0 })}
            />

            {primary.type === 'text' ? (
              <div className={styles.subGroup}>
                <label className={styles.label} htmlFor="inspector-text-input">
                  Text ({primary.role})
                </label>
                <textarea
                  id="inspector-text-input"
                  rows={primary.role === 'note' ? 3 : 2}
                  className={styles.textarea}
                  value={primary.text}
                  onChange={(e) =>
                    onUpdateNode(primary.id, {
                      text: e.target.value,
                    })
                  }
                />
                {primaryTextProps?.truncated ? (
                  <p className={styles.caption} data-testid="truncated-text-notice">
                    Shortened on board to fit. Full text: {primaryTextProps.fullText}
                  </p>
                ) : null}
              </div>
            ) : null}

            {primary.type === 'garment' ? (
              <div className={styles.subGroup}>
                <span className={styles.label}>Fit mode</span>
                <div className={styles.row}>
                  {(['cover', 'contain'] as const).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      aria-pressed={primary.fit === fit}
                      className={`${styles.segBtn} ${primary.fit === fit ? styles.segBtnActive : ''}`}
                      onClick={() => onUpdateNode(primary.id, { fit })}
                    >
                      {fit}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className={styles.subGroup}>
              <span className={styles.label}>Layer order</span>
              <div className={styles.orderRow}>
                <Button onClick={() => onReorderNode(primary.id, 'forward')}>Forward</Button>
                <Button onClick={() => onReorderNode(primary.id, 'backward')}>Backward</Button>
                <Button onClick={() => onReorderNode(primary.id, 'front')}>To front</Button>
                <Button onClick={() => onReorderNode(primary.id, 'back')}>To back</Button>
              </div>
            </div>

            <div className={styles.row}>
              <Button onClick={() => onDuplicateNodes([primary.id])}>
                <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                Duplicate
              </Button>
              <Button variant="danger" onClick={() => onDeleteNodes([primary.id])}>
                <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
                Delete
              </Button>
            </div>
          </div>
        ) : selectedNodes.length > 1 ? (
          <div className={styles.section}>
            <div className={styles.selectionHeader}>
              <p className={styles.caption}>{selectedNodes.length} layers selected</p>
              <button
                type="button"
                className={styles.deselectBtn}
                onClick={() => onSelectIds([])}
              >
                Done
              </button>
            </div>
            <div className={styles.row}>
              <Button onClick={() => onDuplicateNodes(selectedIds)}>Duplicate</Button>
              <Button variant="danger" onClick={() => onDeleteNodes(selectedIds)}>
                Delete
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.section}>
            <p className={styles.selectedTitle} data-testid="active-look-name">
              {look.name.toUpperCase()}
            </p>
            <p className={styles.caption}>
              Select a piece on the board or choose a layer below
            </p>
          </div>
        )}

        <div className={styles.layersSection}>
          <span className={styles.label}>Layers ({look.nodes.length})</span>
          {reversedLayers.length === 0 ? (
            <p className={styles.caption}>No pieces on this board yet</p>
          ) : (
            <ul className={styles.layerList} aria-label="Board layers">
              {reversedLayers.map((node) => {
                const isSelected = selectedIds.includes(node.id);
                return (
                  <li
                    key={node.id}
                    className={`${styles.layerItem} ${isSelected ? styles.layerItemActive : ''}`}
                  >
                    <button
                      type="button"
                      className={styles.layerSelectBtn}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onSelectIds(
                            isSelected
                              ? selectedIds.filter((id) => id !== node.id)
                              : [...selectedIds, node.id],
                          );
                        } else if (isSelected && selectedIds.length === 1) {
                          onSelectIds([]);
                        } else {
                          onSelectIds([node.id]);
                        }
                      }}
                    >
                      {getNodeLabel(node, garmentMap)}
                    </button>
                    <div className={styles.layerActions}>
                      <IconButton
                        label={`Move ${getNodeLabel(node, garmentMap)} up`}
                        onClick={() => onReorderNode(node.id, 'forward')}
                      >
                        <ArrowUp size={14} strokeWidth={1.5} />
                      </IconButton>
                      <IconButton
                        label={`Move ${getNodeLabel(node, garmentMap)} down`}
                        onClick={() => onReorderNode(node.id, 'backward')}
                      >
                        <ArrowDown size={14} strokeWidth={1.5} />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
