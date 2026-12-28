export type NewsCategory =
  | 'school'
  | 'life'
  | 'environment'
  | 'science'
  | 'digital'
  | 'culture';

export type CheckAnswer = 'fact' | 'opinion';

export interface NewsItem {
  id: string;
  category: NewsCategory;
  title: string;
  summary: [string, string, string];
  sourceLabel: string;
  isExample: boolean;
  check: {
    statement: string;
    answer: CheckAnswer;
    explanation: string;
  };
}

export interface NewsPack {
  version: 1;
  packId: string;
  title: string;
  isExample: boolean;
  items: NewsItem[];
}

export type BaseTone = 'white' | 'cream' | 'gray';
export type PatternKind =
  | 'dots'
  | 'hatch'
  | 'waves'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter';

export type PanelBackground = BaseTone | { pattern: PatternKind; base: BaseTone };

export type FigurePose =
  | 'stand'
  | 'walk'
  | 'surprise'
  | 'laugh'
  | 'angry'
  | 'point'
  | 'sit'
  | 'run';

export type FigureFace =
  | 'neutral'
  | 'happy'
  | 'surprised'
  | 'angry'
  | 'worried'
  | 'wink';

export type BubbleKind = 'speech' | 'thought' | 'shout';
export type TailDirection = 'bl' | 'br' | 'tl' | 'tr';

export type PropKind =
  | 'tree'
  | 'house'
  | 'desk'
  | 'blackboard'
  | 'bus'
  | 'cup'
  | 'book'
  | 'laptop'
  | 'clock'
  | 'plant'
  | 'umbrella'
  | 'basketball';

export type EffectKind =
  | 'speed'
  | 'star'
  | 'question'
  | 'exclaim'
  | 'sweat'
  | 'heart'
  | 'money'
  | 'rain'
  | 'sun'
  | 'sparkle';

export type ElementType = 'figure' | 'bubble' | 'caption' | 'prop' | 'effect';

export type TruthTag = 'fact' | 'imagination';

export interface ElementBase {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  z: number;
  flipX?: boolean;
  truthTag?: TruthTag;
}

export interface FigureElement extends ElementBase {
  type: 'figure';
  pose: FigurePose;
  face: FigureFace;
}

export interface BubbleElement extends ElementBase {
  type: 'bubble';
  kind: BubbleKind;
  tail: TailDirection;
  text: string;
  fontSize?: number;
  vertical?: boolean;
  autoTail?: boolean;
}

export interface CaptionElement extends ElementBase {
  type: 'caption';
  position: 'top' | 'bottom';
  text: string;
  fontSize?: number;
  vertical?: boolean;
}

export interface PropElement extends ElementBase {
  type: 'prop';
  kind: PropKind;
}

export interface EffectElement extends ElementBase {
  type: 'effect';
  kind: EffectKind;
}

export type ComicElement =
  | FigureElement
  | BubbleElement
  | CaptionElement
  | PropElement
  | EffectElement;

export interface PanelStoryboard {
  who: string;
  where: string;
  what: string;
  why: string;
}

export interface Panel {
  id: string;
  background: PanelBackground;
  elements: ComicElement[];
  truthTag?: TruthTag;
  storyboard?: PanelStoryboard;
}

export type TemplateId =
  | 'three-row'
  | 'four-grid'
  | 'six-grid'
  | 'hero-two'
  | 'four-col'
  | 'poster';

export interface PanelSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Masthead {
  paperName: string;
  dateLabel: string;
  authorAlias: string;
}

export interface ComicProject {
  id: string;
  title: string;
  subtitle?: string;
  newsItem: NewsItem;
  checkSkipped: boolean;
  templateId: TemplateId;
  panels: Panel[];
  masthead: Masthead;
  createdAt: number;
  updatedAt: number;
  version: 1;
}

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  /** 복원 지점이 만들어진 시각. */
  createdAt: number;
  /** 같은 간격 안에서 내용이 갱신된 마지막 시각. */
  updatedAt: number;
  project: ComicProject;
}

export interface Settings {
  fontSize: 'normal' | 'large' | 'xlarge';
  reducedMotion: boolean;
  lastProjectId: string | null;
  highContrast: boolean;
}

export type HandleId = 'nw' | 'ne' | 'sw' | 'se' | 'rotate';
export type ResizeHandleId = Exclude<HandleId, 'rotate'>;

export interface PageBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}
