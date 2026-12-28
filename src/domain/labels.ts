import type {
  BaseTone,
  CheckAnswer,
  GradeBand,
  BubbleKind,
  EffectKind,
  FigureFace,
  FigurePose,
  NewsCategory,
  PanelBackground,
  PatternKind,
  PropKind,
  TailDirection,
} from './types';

export const CATEGORY_LABELS: Record<NewsCategory, string> = {
  school: '학교',
  life: '생활',
  environment: '환경',
  science: '과학',
  digital: '디지털',
  culture: '문화',
};

export const CATEGORY_ORDER: NewsCategory[] = [
  'school',
  'life',
  'environment',
  'science',
  'digital',
  'culture',
];

export const POSE_LABELS: Record<FigurePose, string> = {
  stand: '서기',
  walk: '걷기',
  surprise: '놀람',
  laugh: '웃기',
  angry: '화남',
  point: '가리키기',
  sit: '앉기',
  run: '달리기',
  wave: '손 흔들기',
};

export const FACE_LABELS: Record<FigureFace, string> = {
  neutral: '무표정',
  happy: '웃음',
  surprised: '놀람',
  angry: '화남',
  worried: '걱정',
  wink: '윙크',
  sleepy: '졸림',
};

export const POSE_ORDER: FigurePose[] = [
  'stand',
  'walk',
  'surprise',
  'laugh',
  'angry',
  'point',
  'sit',
  'run',
  'wave',
];

export const FACE_ORDER: FigureFace[] = [
  'neutral',
  'happy',
  'surprised',
  'angry',
  'worried',
  'wink',
  'sleepy',
];

export const BUBBLE_KIND_LABELS: Record<BubbleKind, string> = {
  speech: '말풍선',
  thought: '생각 풍선',
  shout: '외침 풍선',
};

export const BUBBLE_KINDS: BubbleKind[] = ['speech', 'thought', 'shout'];

export const TAIL_LABELS: Record<TailDirection, string> = {
  bl: '왼쪽 아래',
  br: '오른쪽 아래',
  tl: '왼쪽 위',
  tr: '오른쪽 위',
};

export const TAIL_ORDER: TailDirection[] = ['bl', 'br', 'tl', 'tr'];

export const PROP_LABELS: Record<PropKind, string> = {
  tree: '나무',
  house: '집',
  desk: '책상',
  blackboard: '칠판',
  bus: '버스',
  cup: '컵',
  book: '책',
  laptop: '노트북',
  clock: '시계',
  plant: '화분',
  umbrella: '우산',
  basketball: '농구공',
  lunchtray: '급식판',
  locker: '사물함',
  tablet: '태블릿',
  microphone: '방송 마이크',
};

export const PROP_ORDER: PropKind[] = [
  'tree',
  'house',
  'desk',
  'blackboard',
  'bus',
  'cup',
  'book',
  'laptop',
  'clock',
  'plant',
  'umbrella',
  'basketball',
  'lunchtray',
  'locker',
  'tablet',
  'microphone',
];

export const EFFECT_LABELS: Record<EffectKind, string> = {
  speed: '효과선',
  star: '별',
  question: '물음표',
  exclaim: '느낌표',
  sweat: '땀방울',
  heart: '하트',
  money: '돈',
  rain: '비',
  sun: '해',
  sparkle: '반짝임',
};

export const EFFECT_ORDER: EffectKind[] = [
  'speed',
  'star',
  'question',
  'exclaim',
  'sweat',
  'heart',
  'money',
  'rain',
  'sun',
  'sparkle',
];

export const BASE_TONE_LABELS: Record<BaseTone, string> = {
  white: '흰색',
  cream: '미색',
  gray: '연회색',
};

export const PATTERN_LABELS: Record<PatternKind, string> = {
  dots: '점 무늬',
  hatch: '대각선 무늬',
  waves: '물결 무늬',
  spring: '봄 꽃밭',
  summer: '여름 바다',
  autumn: '가을 공원',
  winter: '겨울 눈밭',
};

export interface BackgroundOption {
  key: string;
  label: string;
  group: 'tone' | 'pattern' | 'season';
  value: PanelBackground;
}

export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  { key: 'white', label: '흰색', group: 'tone', value: 'white' },
  { key: 'cream', label: '미색', group: 'tone', value: 'cream' },
  { key: 'gray', label: '연회색', group: 'tone', value: 'gray' },
  {
    key: 'dots:cream',
    label: '점 무늬',
    group: 'pattern',
    value: { pattern: 'dots', base: 'cream' },
  },
  {
    key: 'hatch:gray',
    label: '대각선 무늬',
    group: 'pattern',
    value: { pattern: 'hatch', base: 'gray' },
  },
  {
    key: 'waves:white',
    label: '물결 무늬',
    group: 'pattern',
    value: { pattern: 'waves', base: 'white' },
  },
  {
    key: 'spring:white',
    label: '봄 꽃밭',
    group: 'season',
    value: { pattern: 'spring', base: 'white' },
  },
  {
    key: 'summer:white',
    label: '여름 바다',
    group: 'season',
    value: { pattern: 'summer', base: 'white' },
  },
  {
    key: 'autumn:white',
    label: '가을 공원',
    group: 'season',
    value: { pattern: 'autumn', base: 'white' },
  },
  {
    key: 'winter:white',
    label: '겨울 눈밭',
    group: 'season',
    value: { pattern: 'winter', base: 'white' },
  },
];

export const CHECK_ANSWER_LABELS: Record<CheckAnswer, string> = {
  fact: '사실',
  opinion: '의견',
  inference: '추측',
};

export const CHECK_ANSWER_HINTS: Record<CheckAnswer, string> = {
  fact: '확인할 수 있는 일·수치·날짜',
  opinion: '가치 판단·느낌·평가',
  inference: '근거는 있지만 확인되지 않은 짐작',
};

export const GRADE_BAND_LABELS: Record<GradeBand, string> = {
  lower: '3~4학년',
  upper: '5~6학년',
};

export const TRUTH_TAG_LABELS = {
  fact: '사실',
  opinion: '의견',
  imagination: '상상',
} as const;

export const TRUTH_TAG_ORDER: Array<'fact' | 'opinion' | 'imagination'> = ['fact', 'opinion', 'imagination'];
