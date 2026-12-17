import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { requestAiStyle } from '../../lib/aiClient';
import { formatINR } from '../../lib/money';
import { suggestOutfits, type OutfitSuggestion } from '../../lib/stylist';
import { getImageUrl } from '../../store/imageCache';
import type { Garment } from '../../types';
import { Button, Dialog, Select, Sheet } from '../ui';
import styles from './StylistModal.module.css';

interface StylistModalProps {
  open: boolean;
  initialAnchorId: string | null;
  garments: Garment[];
  onClose: () => void;
  onPlaceOnBoard: (outfit: OutfitSuggestion, anchorId: string | null) => void;
}

const EXAMPLE_BRIEFS = [
  'Rainy evening gallery opening in Delhi, layered earth tones, under ₹18k',
  'Monochrome street concert under ₹15,000',
  'Summer everyday look, light fabrics',
];

function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isPhone;
}

function PieceThumb({ garment }: { garment: Garment }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getImageUrl(garment.thumbId).then((url) => {
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [garment.thumbId]);

  return (
    <div className={styles.pieceCard}>
      <div className={styles.pieceWell}>
        {src ? <img src={src} alt={garment.name} className={styles.pieceImg} /> : null}
      </div>
      <span className={styles.pieceName}>{garment.name}</span>
      <span className={styles.piecePrice}>
        {garment.price !== null ? formatINR(garment.price) : '—'}
      </span>
    </div>
  );
}

export function StylistModal({
  open,
  initialAnchorId,
  garments,
  onClose,
  onPlaceOnBoard,
}: StylistModalProps) {
  const isPhone = useIsPhone();
  const [anchorId, setAnchorId] = useState<string>(initialAnchorId ?? '');
  const [brief, setBrief] = useState('');
  const [index, setIndex] = useState(0);
  const [askingAi, setAskingAi] = useState(false);
  const [aiOutfit, setAiOutfit] = useState<OutfitSuggestion | null>(null);

  useEffect(() => {
    if (open) {
      setAnchorId(initialAnchorId ?? '');
      setIndex(0);
      setAiOutfit(null);
    }
  }, [open, initialAnchorId]);

  const response = useMemo(
    () => suggestOutfits(garments, brief, anchorId || null),
    [garments, brief, anchorId],
  );

  useEffect(() => {
    if (!open || response.outfits.length === 0) {
      setAskingAi(false);
      setAiOutfit(null);
      return;
    }

    const controller = new AbortController();
    setAskingAi(true);
    setAiOutfit(null);

    void requestAiStyle(
      garments,
      brief,
      anchorId || null,
      response.brief.budget,
      controller.signal,
    ).then((res) => {
      if (controller.signal.aborted) return;
      setAskingAi(false);
      if (res) {
        setAiOutfit(res);
        setIndex(0);
      }
    });

    return () => {
      controller.abort();
    };
  }, [open, brief, anchorId, garments, response.outfits.length, response.brief.budget]);

  const outfits = useMemo(
    () => (aiOutfit ? [aiOutfit, ...response.outfits] : response.outfits),
    [aiOutfit, response.outfits],
  );

  const activeOutfit =
    outfits.length > 0
      ? outfits[index % outfits.length]
      : response.cheapestOverBudget;
  const isAiActive = Boolean(aiOutfit && activeOutfit?.id === aiOutfit.id);

  const content = (
    <div className={styles.layout} data-testid="stylist-modal">
      <div className={styles.inputs}>
        <Select
          label="Anchor piece"
          value={anchorId}
          onChange={(e) => {
            setAnchorId(e.target.value);
            setIndex(0);
          }}
        >
          <option value="">No anchor (best overall)</option>
          {garments.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.category})
            </option>
          ))}
        </Select>

        <div className={styles.briefGroup}>
          <label className={styles.label} htmlFor="stylist-brief-input">
            Brief
          </label>
          <textarea
            id="stylist-brief-input"
            rows={2}
            placeholder="e.g. Rainy evening gallery opening in Delhi, layered earth tones, under ₹18k"
            className={styles.textarea}
            value={brief}
            onChange={(e) => {
              setBrief(e.target.value);
              setIndex(0);
            }}
          />
        </div>

        <div className={styles.examples}>
          {EXAMPLE_BRIEFS.map((ex) => (
            <button
              key={ex}
              type="button"
              className={styles.exampleBtn}
              onClick={() => {
                setBrief(ex);
                setIndex(0);
              }}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {response.message ? (
        <p className={styles.notice} role="status" data-testid="stylist-message">
          {response.message}
        </p>
      ) : null}

      {activeOutfit ? (
        <div className={styles.resultBox} data-testid="stylist-result">
          <div className={styles.resultHeader}>
            <h3 className={styles.resultTitle}>{activeOutfit.title}</h3>
            <span className={styles.resultPrice} data-testid="stylist-total">
              {formatINR(activeOutfit.totalPrice)}
            </span>
          </div>

          <div className={styles.piecesGrid}>
            {activeOutfit.pieces.map((p) => (
              <PieceThumb key={p.id} garment={p} />
            ))}
          </div>

          <p className={styles.reason} data-testid="stylist-reason">
            {activeOutfit.reason}
          </p>

          <div className={styles.actions}>
            {outfits.length > 0 ? (
              <Button
                variant="primary"
                onClick={() => {
                  onPlaceOnBoard(activeOutfit, anchorId || null);
                  onClose();
                }}
              >
                <Sparkles size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Place on board</span>
              </Button>
            ) : null}

            {outfits.length > 1 ? (
              <Button onClick={() => setIndex((i) => (i + 1) % outfits.length)}>
                Try another ({(index % outfits.length) + 1}/{outfits.length})
              </Button>
            ) : null}
          </div>

          <p className={styles.sourceLine} data-testid="stylist-source">
            {askingAi
              ? 'Asking Gemini…'
              : isAiActive
                ? 'Styled by Gemini'
                : 'Styled on this device'}
          </p>
        </div>
      ) : null}
    </div>
  );

  if (isPhone) {
    return (
      <Sheet open={open} onClose={onClose} title="Stylist">
        {content}
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Stylist">
      {content}
    </Dialog>
  );
}
