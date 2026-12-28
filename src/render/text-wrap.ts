export const FONT_SANS =
  'system-ui, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
export const FONT_DISPLAY =
  '"AppleMyungjo", "Nanum Myeongjo", "Batang", "Noto Serif KR", Georgia, serif';
export const FONT_MONO =
  'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';

export const BUBBLE_PAD_X = 2.4;
export const BUBBLE_PAD_Y = 2.4;
export const BUBBLE_LINE_FACTOR = 1.26;
export const BUBBLE_FONT_DEFAULT = 4.0;
export const BUBBLE_MAX_CHARS = 80;
export const BUBBLE_FONT_MIN = 2.8;
export const BUBBLE_FONT_MAX = 6.5;

export const CAPTION_PAD_X = 2.4;
export const CAPTION_PAD_Y = 2.0;
export const CAPTION_LINE_FACTOR = 1.28;
export const CAPTION_FONT_DEFAULT = 3.8;
export const CAPTION_MAX_CHARS = 100;
export const CAPTION_FONT_MIN = 2.8;
export const CAPTION_FONT_MAX = 6.5;

export const MIN_DRAW_FONT = 2.2;

export interface TextBlockPadding {
  x: number;
  y: number;
}

export interface WrapOptions {
  maxChars?: number;
  uniform?: boolean;
}

export interface TextLayout {
  lines: string[];
  columns: string[][];
  fontSize: number;
  lineHeight: number;
  colWidth: number;
}

interface Token {
  type: 'word' | 'space' | 'newline';
  text: string;
}

const WIDE_RE =
  /[\u1100-\u11ff\u2e80-\u9fff\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
const CLOSING_RE = /[.,!?;:)\]}>»”’。」！？、]/;
const OPENING_RE = /[([{<«“‘「『（【]/;

function isWide(ch: string): boolean {
  return WIDE_RE.test(ch);
}

/** 1글자 폭(폰트 크기 대비). 한글·한자·전각은 0.98, 영문·숫자는 0.56, 공백은 0.34. */
export function charWidth(ch: string, fontSize: number, uniform = false): number {
  if (uniform) return 1;
  if (ch === ' ' || ch === '\t') return fontSize * 0.34;
  if (isWide(ch)) return fontSize * 0.98;
  if (/[A-Z]/.test(ch)) return fontSize * 0.63;
  if (/[a-z0-9]/.test(ch)) return fontSize * 0.56;
  if (/[.,!?;:'"()[\]{}\-]/.test(ch)) return fontSize * 0.42;
  return fontSize * 0.62;
}

export function measureText(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of Array.from(text)) width += charWidth(ch, fontSize);
  return width;
}

export function normalizeForWrap(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\t/g, ' ')
    .replace(/[ \u00a0]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

export function sliceCodePoints(text: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  return Array.from(text).slice(0, maxChars).join('');
}

function tokenize(text: string): Token[] {
  const raw: Token[] = [];
  let pendingOpening = '';
  const chars = Array.from(text);
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    if (ch === '\n') {
      if (pendingOpening) {
        raw.push({ type: 'word', text: pendingOpening });
        pendingOpening = '';
      }
      raw.push({ type: 'newline', text: '\n' });
      i += 1;
      continue;
    }

    if (/\s/.test(ch)) {
      if (pendingOpening) {
        raw.push({ type: 'word', text: pendingOpening });
        pendingOpening = '';
      }
      raw.push({ type: 'space', text: ' ' });
      while (i < chars.length && /\s/.test(chars[i]) && chars[i] !== '\n') i += 1;
      continue;
    }

    if (OPENING_RE.test(ch)) {
      pendingOpening += ch;
      i += 1;
      continue;
    }

    if (CLOSING_RE.test(ch)) {
      const prev = raw[raw.length - 1];
      if (prev && prev.type === 'word') {
        prev.text += ch;
      } else {
        raw.push({ type: 'word', text: pendingOpening + ch });
        pendingOpening = '';
      }
      i += 1;
      continue;
    }

    if (isWide(ch)) {
      raw.push({ type: 'word', text: pendingOpening + ch });
      pendingOpening = '';
      i += 1;
      continue;
    }

    // 영문·숫자·기호 덩어리는 단어 단위로 묶는다.
    let word = pendingOpening;
    pendingOpening = '';
    while (i < chars.length) {
      const c = chars[i];
      if (c === '\n' || /\s/.test(c)) break;
      if (isWide(c) || OPENING_RE.test(c) || CLOSING_RE.test(c)) break;
      word += c;
      i += 1;
    }
    raw.push({ type: 'word', text: word });
  }

  if (pendingOpening) raw.push({ type: 'word', text: pendingOpening });
  return raw;
}

function tokenWidth(token: Token, fontSize: number, uniform: boolean): number {
  if (token.type === 'space') return uniform ? 1 : fontSize * 0.34;
  let width = 0;
  for (const ch of Array.from(token.text)) width += charWidth(ch, fontSize, uniform);
  return width;
}

/** 한글은 글자 단위, 영문은 단어 단위로 줄바꿈한다. 빈 문자열은 빈 배열. */
export function wrapTextToWidth(
  text: string,
  maxWidth: number,
  fontSize: number,
  opts: WrapOptions = {},
): string[] {
  const uniform = opts.uniform ?? false;
  const maxChars = opts.maxChars ?? 10000;
  const normalized = normalizeForWrap(text);
  if (!normalized) return [];

  const clipped = sliceCodePoints(normalized, maxChars).trimEnd();
  if (!clipped) return [];

  const safeMaxWidth = Math.max(uniform ? 1 : fontSize * 0.5, maxWidth);
  const tokens = tokenize(clipped);
  const lines: string[] = [];
  let line = '';
  let lineWidth = 0;

  const flush = () => {
    const cleaned = line.replace(/\s+$/g, '');
    if (cleaned) lines.push(cleaned);
    line = '';
    lineWidth = 0;
  };

  const appendBrokenWord = (word: string) => {
    let piece = '';
    let pieceWidth = 0;
    for (const ch of Array.from(word)) {
      const w = charWidth(ch, fontSize, uniform);
      if (piece && pieceWidth + w > safeMaxWidth + 0.0001) {
        lines.push(piece);
        piece = '';
        pieceWidth = 0;
      }
      piece += ch;
      pieceWidth += w;
    }
    line = piece;
    lineWidth = pieceWidth;
  };

  for (const token of tokens) {
    if (token.type === 'newline') {
      flush();
      continue;
    }

    const w = tokenWidth(token, fontSize, uniform);

    if (token.type === 'space') {
      if (!line) continue;
      if (lineWidth + w <= safeMaxWidth + 0.0001) {
        line += ' ';
        lineWidth += w;
      } else {
        flush();
      }
      continue;
    }

    if (!line) {
      if (w <= safeMaxWidth + 0.0001) {
        line = token.text;
        lineWidth = w;
      } else {
        appendBrokenWord(token.text);
      }
      continue;
    }

    if (lineWidth + w <= safeMaxWidth + 0.0001) {
      line += token.text;
      lineWidth += w;
      continue;
    }

    flush();
    if (w <= safeMaxWidth + 0.0001) {
      line = token.text;
      lineWidth = w;
    } else {
      appendBrokenWord(token.text);
    }
  }

  flush();
  return lines;
}

/**
 * 말풍선/자막 공용 줄바꿈. maxCharsPerLine은 한 줄 글자 수 기준이며,
 * 기본 maxTotalChars=80으로 말풍선 텍스트 길이를 제한한다.
 */
export function wrapBubbleText(
  text: string,
  maxCharsPerLine: number,
  maxTotalChars = BUBBLE_MAX_CHARS,
): string[] {
  const perLine = Math.max(1, Math.floor(maxCharsPerLine));
  return wrapTextToWidth(text, perLine, 1, { uniform: true, maxChars: maxTotalChars });
}

export function layoutColumns(
  text: string,
  innerHeight: number,
  fontSize: number,
  maxChars: number,
  lineAdvance = 1.12,
): string[][] {
  const normalized = normalizeForWrap(text);
  if (!normalized) return [];
  const clipped = sliceCodePoints(normalized, maxChars).trimEnd();
  if (!clipped) return [];

  const rows = Math.max(1, Math.floor((innerHeight + 0.0001) / (fontSize * lineAdvance)));
  const columns: string[][] = [];
  let column: string[] = [];

  const pushColumn = () => {
    if (column.length) columns.push(column);
    column = [];
  };

  for (const ch of Array.from(clipped)) {
    if (ch === '\n') {
      pushColumn();
      continue;
    }
    column.push(ch);
    if (column.length >= rows) pushColumn();
  }
  pushColumn();
  return columns;
}

export function bubbleRequiredHeight(
  text: string,
  boxWidth: number,
  fontSize = BUBBLE_FONT_DEFAULT,
  maxChars = BUBBLE_MAX_CHARS,
): number {
  const innerW = Math.max(1, boxWidth - BUBBLE_PAD_X * 2);
  const lines = wrapTextToWidth(text, innerW, fontSize, { maxChars });
  const count = Math.max(1, lines.length);
  return BUBBLE_PAD_Y * 2 + count * fontSize * BUBBLE_LINE_FACTOR;
}

export function bubbleRequiredWidth(
  text: string,
  boxHeight: number,
  fontSize = BUBBLE_FONT_DEFAULT,
  maxChars = BUBBLE_MAX_CHARS,
): number {
  const innerH = Math.max(1, boxHeight - BUBBLE_PAD_Y * 2);
  const columns = layoutColumns(text, innerH, fontSize, maxChars, 1.12);
  const count = Math.max(1, columns.length);
  return BUBBLE_PAD_X * 2 + count * fontSize * 1.12;
}

export function captionRequiredHeight(
  text: string,
  boxWidth: number,
  fontSize = CAPTION_FONT_DEFAULT,
  maxChars = CAPTION_MAX_CHARS,
): number {
  const innerW = Math.max(1, boxWidth - CAPTION_PAD_X * 2);
  const lines = wrapTextToWidth(text, innerW, fontSize, { maxChars });
  const count = Math.max(1, lines.length);
  return CAPTION_PAD_Y * 2 + count * fontSize * CAPTION_LINE_FACTOR;
}

export function captionRequiredWidth(
  text: string,
  boxHeight: number,
  fontSize = CAPTION_FONT_DEFAULT,
  maxChars = CAPTION_MAX_CHARS,
): number {
  const innerH = Math.max(1, boxHeight - CAPTION_PAD_Y * 2);
  const columns = layoutColumns(text, innerH, fontSize, maxChars, 1.12);
  const count = Math.max(1, columns.length);
  return CAPTION_PAD_X * 2 + count * fontSize * 1.12;
}

export interface TextLayoutOptions {
  fontSize?: number;
  vertical?: boolean;
  maxChars?: number;
  padding?: TextBlockPadding;
  lineFactor?: number;
  minFontSize?: number;
}

function layoutBlock(
  text: string,
  boxWidth: number,
  boxHeight: number,
  opts: TextLayoutOptions,
  kind: 'bubble' | 'caption',
): TextLayout {
  const defaults =
    kind === 'bubble'
      ? {
          fontSize: BUBBLE_FONT_DEFAULT,
          padding: { x: BUBBLE_PAD_X, y: BUBBLE_PAD_Y },
          lineFactor: BUBBLE_LINE_FACTOR,
          minFontSize: BUBBLE_FONT_MIN,
          maxChars: BUBBLE_MAX_CHARS,
        }
      : {
          fontSize: CAPTION_FONT_DEFAULT,
          padding: { x: CAPTION_PAD_X, y: CAPTION_PAD_Y },
          lineFactor: CAPTION_LINE_FACTOR,
          minFontSize: CAPTION_FONT_MIN,
          maxChars: CAPTION_MAX_CHARS,
        };

  const padding = opts.padding ?? defaults.padding;
  const lineFactor = opts.lineFactor ?? defaults.lineFactor;
  const minFont = opts.minFontSize ?? defaults.minFontSize;
  const maxChars = opts.maxChars ?? defaults.maxChars;
  const vertical = opts.vertical ?? false;
  const requested = clampNumber(
    opts.fontSize ?? defaults.fontSize,
    minFont,
    kind === 'bubble' ? BUBBLE_FONT_MAX : CAPTION_FONT_MAX,
    defaults.fontSize,
  );

  const innerW = Math.max(1, boxWidth - padding.x * 2);
  const innerH = Math.max(1, boxHeight - padding.y * 2);
  let fontSize = requested;

  if (vertical) {
    let columns = layoutColumns(text, innerH, fontSize, maxChars, 1.12);
    for (let i = 0; i < 6; i += 1) {
      const count = Math.max(1, columns.length);
      const neededW = count * fontSize * 1.12;
      if (neededW <= innerW + 0.02 || fontSize <= minFont + 0.001) break;
      fontSize = Math.max(minFont, fontSize * Math.sqrt(innerW / neededW));
      columns = layoutColumns(text, innerH, fontSize, maxChars, 1.12);
    }
    return {
      lines: [],
      columns,
      fontSize,
      lineHeight: fontSize * lineFactor,
      colWidth: fontSize * 1.12,
    };
  }

  let lines = wrapTextToWidth(text, innerW, fontSize, { maxChars });
  for (let i = 0; i < 6; i += 1) {
    const count = Math.max(1, lines.length);
    const neededH = count * fontSize * lineFactor;
    if (neededH <= innerH + 0.02 || fontSize <= minFont + 0.001) break;
    fontSize = Math.max(minFont, fontSize * Math.sqrt(innerH / neededH));
    lines = wrapTextToWidth(text, innerW, fontSize, { maxChars });
  }

  return {
    lines,
    columns: [],
    fontSize,
    lineHeight: fontSize * lineFactor,
    colWidth: fontSize * 1.12,
  };
}

export function layoutBubbleText(
  text: string,
  boxWidth: number,
  boxHeight: number,
  opts: TextLayoutOptions = {},
): TextLayout {
  return layoutBlock(text, boxWidth, boxHeight, opts, 'bubble');
}

export function layoutCaptionText(
  text: string,
  boxWidth: number,
  boxHeight: number,
  opts: TextLayoutOptions = {},
): TextLayout {
  return layoutBlock(text, boxWidth, boxHeight, opts, 'caption');
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
