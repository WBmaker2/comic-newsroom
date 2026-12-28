import type { PanelSlot, TemplateId } from './types';
import { GUTTER, USABLE_BOX } from './layout';

export interface ComicTemplate {
  id: TemplateId;
  label: string;
  count: number;
  recommendedUse: string;
  description: string;
  slots: PanelSlot[];
  /** 기본 6종 뒤 ‘추가 템플릿 보기’에 묶어 보여 준다. */
  isExtra?: boolean;
}

function buildSlots(id: TemplateId): PanelSlot[] {
  const { x, y, w, h } = USABLE_BOX;
  const g = GUTTER;

  switch (id) {
    case 'three-row': {
      const cellH = (h - g * 2) / 3;
      return [0, 1, 2].map((row) => ({
        x,
        y: y + row * (cellH + g),
        w,
        h: cellH,
      }));
    }
    case 'four-grid': {
      const cellW = (w - g) / 2;
      const cellH = (h - g) / 2;
      const slots: PanelSlot[] = [];
      for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          slots.push({
            x: x + col * (cellW + g),
            y: y + row * (cellH + g),
            w: cellW,
            h: cellH,
          });
        }
      }
      return slots;
    }
    case 'six-grid': {
      // 3줄 × 2열: 세로 A4에서 칸이 지나치게 좁아지지 않게 한다.
      const cellW = (w - g) / 2;
      const cellH = (h - g * 2) / 3;
      const slots: PanelSlot[] = [];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          slots.push({
            x: x + col * (cellW + g),
            y: y + row * (cellH + g),
            w: cellW,
            h: cellH,
          });
        }
      }
      return slots;
    }
    case 'hero-two': {
      const topH = 142;
      const bottomH = h - g - topH; // 85
      return [
        { x, y, w, h: topH },
        { x, y: y + topH + g, w, h: bottomH },
      ];
    }
    case 'four-col': {
      const cellW = (w - g * 3) / 4;
      return [0, 1, 2, 3].map((col) => ({
        x: x + col * (cellW + g),
        y,
        w: cellW,
        h,
      }));
    }
    case 'poster':
      return [{ x, y, w, h }];
    case 'four-row': {
      const cellH = (h - g * 3) / 4;
      return [0, 1, 2, 3].map((row) => ({
        x,
        y: y + row * (cellH + g),
        w,
        h: cellH,
      }));
    }
    case 'two-col': {
      const cellW = (w - g) / 2;
      return [0, 1].map((col) => ({
        x: x + col * (cellW + g),
        y,
        w: cellW,
        h,
      }));
    }
    case 'title-two': {
      const topH = 52;
      const bottomH = h - g - topH;
      const cellW = (w - g) / 2;
      return [
        { x, y, w, h: topH },
        { x, y: y + topH + g, w: cellW, h: bottomH },
        { x: x + cellW + g, y: y + topH + g, w: cellW, h: bottomH },
      ];
    }
    default:
      return [];
  }
}

export const TEMPLATES: ComicTemplate[] = [
  {
    id: 'three-row',
    label: '3컷 가로',
    count: 3,
    recommendedUse: '사건의 시작·전개·결말을 차분히',
    description: '가로로 긴 칸 세 개를 위에서 아래로 놓아요.',
    slots: buildSlots('three-row'),
  },
  {
    id: 'four-grid',
    label: '4컷 2×2',
    count: 4,
    recommendedUse: '학교·생활 소식을 가장 무난하게',
    description: '두 줄 두 칸으로 네 장면을 고르게 담아요.',
    slots: buildSlots('four-grid'),
  },
  {
    id: 'six-grid',
    label: '6컷 3×2',
    count: 6,
    recommendedUse: '여러 사람의 반응과 자세한 과정',
    description: '세 줄 두 칸, 여섯 장면으로 이야기를 이어요.',
    slots: buildSlots('six-grid'),
  },
  {
    id: 'hero-two',
    label: '큰컷+작은컷 2',
    count: 2,
    recommendedUse: '한 장면은 크게, 핵심 설명은 작게',
    description: '큰 칸 하나와 작은 칸 하나로 강약을 줘요.',
    slots: buildSlots('hero-two'),
  },
  {
    id: 'four-col',
    label: '세로 4컷',
    count: 4,
    recommendedUse: '세로로 읽는 짧은 이야기·포스터',
    description: '세로로 긴 칸 네 개를 나란히 세워요.',
    slots: buildSlots('four-col'),
  },
  {
    id: 'poster',
    label: '1컷 포스터',
    count: 1,
    recommendedUse: '한 장면을 크게 담는 표어·포스터',
    description: '페이지 전체를 한 장면으로 크게 써요.',
    slots: buildSlots('poster'),
  },
  {
    id: 'four-row',
    label: '4컷 세로 흐름',
    count: 4,
    recommendedUse: '위에서 아래로 차례차례 이어지는 짧은 이야기',
    description: '가로로 긴 칸 네 개를 위에서 아래로 쌓아요.',
    slots: buildSlots('four-row'),
    isExtra: true,
  },
  {
    id: 'two-col',
    label: '2컷 나란히',
    count: 2,
    recommendedUse: '앞뒤 상황이나 두 사람의 시선을 비교할 때',
    description: '세로로 긴 칸 두 개를 나란히 놓아요.',
    slots: buildSlots('two-col'),
    isExtra: true,
  },
  {
    id: 'title-two',
    label: '제목 + 2단',
    count: 3,
    recommendedUse: '제목처럼 큰 첫 장면과 아래 두 장면',
    description: '위쪽 넓은 칸 하나와 아래 두 칸으로 구성해요.',
    slots: buildSlots('title-two'),
    isExtra: true,
  },
];

export const BASIC_TEMPLATES: ComicTemplate[] = TEMPLATES.filter((t) => !t.isExtra);
export const EXTRA_TEMPLATES: ComicTemplate[] = TEMPLATES.filter((t) => t.isExtra === true);

const TEMPLATE_IDS: TemplateId[] = [
  'three-row',
  'four-grid',
  'six-grid',
  'hero-two',
  'four-col',
  'poster',
  'four-row',
  'two-col',
  'title-two',
];

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === 'string' && (TEMPLATE_IDS as string[]).includes(value);
}

export function getTemplate(id: TemplateId): ComicTemplate {
  const template = TEMPLATES.find((t) => t.id === id);
  if (!template) throw new Error(`알 수 없는 템플릿이에요: ${id}`);
  return template;
}

/** 템플릿의 칸 위치를 페이지 좌표(210×297)로 돌려준다. */
export function slotsForTemplate(id: TemplateId): PanelSlot[] {
  return getTemplate(id).slots.map((slot) => ({ ...slot }));
}
