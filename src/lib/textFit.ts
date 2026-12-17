export interface FittedText {
  text: string;
  fontSize: number;
  truncated: boolean;
}

type MeasureWidthFn = (text: string, fontSize: number, fontFamily: string) => number;

let cachedCtx: CanvasRenderingContext2D | null = null;

function defaultMeasureWidth(text: string, fontSize: number, fontFamily: string): number {
  if (typeof document === 'undefined') {
    return text.length * fontSize * 0.55;
  }
  if (!cachedCtx) {
    const canvas = document.createElement('canvas');
    cachedCtx = canvas.getContext('2d');
  }
  if (!cachedCtx) return text.length * fontSize * 0.55;
  cachedCtx.font = `400 ${fontSize}px ${fontFamily}`;
  return cachedCtx.measureText(text).width;
}

function wrapLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  fontFamily: string,
  measureWidth: MeasureWidthFn,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (measureWidth(candidate, fontSize, fontFamily) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines;
}

/**
 * Fits text inside (boxW x boxH) by stepping fontSize down to 70% of baseSize.
 * If it still overflows at 70%, truncates with an ellipsis and marks truncated: true.
 */
export function fitTextToBox(
  rawText: string,
  baseSize: number,
  boxW: number,
  boxH: number,
  fontFamily: string,
  lineHeight = 1.3,
  measureWidth: MeasureWidthFn = defaultMeasureWidth,
): FittedText {
  const text = rawText.trimEnd();
  if (!text || boxW <= 0 || boxH <= 0) {
    return { text, fontSize: baseSize, truncated: false };
  }

  const minSize = Math.max(10, Math.round(baseSize * 0.7));
  const step = Math.max(1, Math.round((baseSize - minSize) / 6));

  for (let size = baseSize; size >= minSize; size -= step) {
    const lines = wrapLines(text, boxW, size, fontFamily, measureWidth);
    const totalH = lines.length * size * lineHeight;
    const widest = Math.max(...lines.map((l) => measureWidth(l, size, fontFamily)), 0);
    if (totalH <= boxH && widest <= boxW + 1) {
      return { text, fontSize: size, truncated: false };
    }
  }

  // Check exact minSize if step skipped it
  const minLines = wrapLines(text, boxW, minSize, fontFamily, measureWidth);
  const minH = minLines.length * minSize * lineHeight;
  const minWidest = Math.max(...minLines.map((l) => measureWidth(l, minSize, fontFamily)), 0);
  if (minH <= boxH && minWidest <= boxW + 1) {
    return { text, fontSize: minSize, truncated: false };
  }

  // Truncate at minSize with ellipsis
  const maxLines = Math.max(1, Math.floor(boxH / (minSize * lineHeight)));
  let lo = 0;
  let hi = text.length;
  let best = '…';

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = `${text.slice(0, mid).trimEnd()}…`;
    const lines = wrapLines(candidate, boxW, minSize, fontFamily, measureWidth);
    const widest = Math.max(...lines.map((l) => measureWidth(l, minSize, fontFamily)), 0);
    if (lines.length <= maxLines && widest <= boxW + 1) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return {
    text: best,
    fontSize: minSize,
    truncated: true,
  };
}
