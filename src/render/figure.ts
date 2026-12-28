import type { FigureFace, FigurePose } from '../domain/types';
import { INK, PAPER, BLUE, svgCircle, svgEl, svgLine, svgPath, svgTextEl } from './svg';

export interface LimbAngles {
  /** 몸통 아래쪽(0°)에서 바깥쪽으로 벌어진 각도. 90°면 수평, 180°면 위. */
  upper: number;
  /** 아래 마디의 추가 굽힘 각도. 양수는 더 바깥쪽, 음수는 안쪽. */
  lower: number;
}

export interface PoseSpec {
  lean: number;
  leftArm: LimbAngles;
  rightArm: LimbAngles;
  leftLeg: LimbAngles;
  rightLeg: LimbAngles;
}

/** 스틱맨 8포즈의 관절 각도 표(도 단위). */
export const FIGURE_POSES: Record<FigurePose, PoseSpec> = {
  stand: {
    lean: 0,
    leftArm: { upper: 12, lower: 6 },
    rightArm: { upper: 12, lower: 6 },
    leftLeg: { upper: 8, lower: 0 },
    rightLeg: { upper: 8, lower: 0 },
  },
  walk: {
    lean: 2,
    leftArm: { upper: 32, lower: -22 },
    rightArm: { upper: 28, lower: 26 },
    leftLeg: { upper: 26, lower: -18 },
    rightLeg: { upper: 22, lower: 14 },
  },
  surprise: {
    lean: 0,
    leftArm: { upper: 142, lower: 8 },
    rightArm: { upper: 142, lower: 8 },
    leftLeg: { upper: 14, lower: 0 },
    rightLeg: { upper: 14, lower: 0 },
  },
  laugh: {
    lean: 0,
    leftArm: { upper: 48, lower: -122 },
    rightArm: { upper: 48, lower: -122 },
    leftLeg: { upper: 10, lower: 0 },
    rightLeg: { upper: 10, lower: 0 },
  },
  angry: {
    lean: 0,
    leftArm: { upper: 40, lower: -115 },
    rightArm: { upper: 40, lower: -115 },
    leftLeg: { upper: 18, lower: 0 },
    rightLeg: { upper: 18, lower: 0 },
  },
  point: {
    lean: 0,
    leftArm: { upper: 12, lower: 6 },
    rightArm: { upper: 96, lower: -4 },
    leftLeg: { upper: 8, lower: 0 },
    rightLeg: { upper: 8, lower: 0 },
  },
  sit: {
    lean: 0,
    leftArm: { upper: 36, lower: 22 },
    rightArm: { upper: 36, lower: 22 },
    leftLeg: { upper: 86, lower: -86 },
    rightLeg: { upper: 86, lower: -86 },
  },
  run: {
    lean: -8,
    leftArm: { upper: 72, lower: -25 },
    rightArm: { upper: 66, lower: 40 },
    leftLeg: { upper: 50, lower: 45 },
    rightLeg: { upper: 28, lower: -22 },
  },
  wave: {
    lean: 3,
    leftArm: { upper: 12, lower: 6 },
    rightArm: { upper: 152, lower: -28 },
    leftLeg: { upper: 8, lower: 0 },
    rightLeg: { upper: 8, lower: 0 },
  },
};

const STROKE = 5.8;
const LIMB_STROKE = 5.4;
const HEAD_R = 17;

interface Point {
  x: number;
  y: number;
}

function limbPoints(
  origin: Point,
  side: -1 | 1,
  angles: LimbAngles,
  upperLen: number,
  lowerLen: number,
): [Point, Point, Point] {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a1 = rad(angles.upper);
  const a2 = rad(angles.upper + angles.lower);
  const mid: Point = {
    x: origin.x + side * Math.sin(a1) * upperLen,
    y: origin.y + Math.cos(a1) * upperLen,
  };
  const end: Point = {
    x: mid.x + side * Math.sin(a2) * lowerLen,
    y: mid.y + Math.cos(a2) * lowerLen,
  };
  return [origin, mid, end];
}

function polyline(points: Point[], attrs: Record<string, string | number> = {}): SVGPathElement {
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  return svgPath(d, {
    fill: 'none',
    stroke: INK,
    'stroke-width': LIMB_STROKE,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...attrs,
  });
}

function faceContent(face: FigureFace): SVGElement[] {
  const cx = 50;
  const cy = 27;
  const ink = { fill: INK };
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    svgLine(x1, y1, x2, y2, {
      stroke: INK,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    });
  const curve = (d: string, width = 2.5) =>
    svgPath(d, {
      fill: 'none',
      stroke: INK,
      'stroke-width': width,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });

  switch (face) {
    case 'happy':
      return [
        curve(`M${cx - 8.5} ${cy - 1} Q${cx - 5.5} ${cy - 4.5} ${cx - 2.5} ${cy - 1}`, 2.7),
        curve(`M${cx + 2.5} ${cy - 1} Q${cx + 5.5} ${cy - 4.5} ${cx + 8.5} ${cy - 1}`, 2.7),
        curve(`M${cx - 8} ${cy + 5} Q${cx} ${cy + 14} ${cx + 8} ${cy + 5}`, 2.7),
        svgCircle(cx - 11.5, cy + 5.5, 3, { fill: '#ee9c86', opacity: 0.55 }),
        svgCircle(cx + 11.5, cy + 5.5, 3, { fill: '#ee9c86', opacity: 0.55 }),
      ];
    case 'surprised':
      return [
        curve(`M${cx - 9} ${cy - 8.5} Q${cx - 5.5} ${cy - 11} ${cx - 2} ${cy - 8.5}`, 2.2),
        curve(`M${cx + 2} ${cy - 8.5} Q${cx + 5.5} ${cy - 11} ${cx + 9} ${cy - 8.5}`, 2.2),
        svgCircle(cx - 6, cy - 1.5, 3.1, ink),
        svgCircle(cx + 6, cy - 1.5, 3.1, ink),
        svgEl('ellipse', { cx, cy: cy + 8.5, rx: 3.2, ry: 4.4, fill: INK }),
      ];
    case 'angry':
      return [
        line(cx - 10.5, cy - 7.5, cx - 3.2, cy - 3.8),
        line(cx + 10.5, cy - 7.5, cx + 3.2, cy - 3.8),
        svgCircle(cx - 5.8, cy - 0.8, 2.1, ink),
        svgCircle(cx + 5.8, cy - 0.8, 2.1, ink),
        curve(`M${cx - 7.5} ${cy + 10} Q${cx} ${cy + 4.2} ${cx + 7.5} ${cy + 10}`, 2.7),
      ];
    case 'worried':
      return [
        line(cx - 10.5, cy - 3.5, cx - 3.5, cy - 6.5),
        line(cx + 10.5, cy - 3.5, cx + 3.5, cy - 6.5),
        svgCircle(cx - 5.8, cy, 2, ink),
        svgCircle(cx + 5.8, cy, 2, ink),
        curve(
          `M${cx - 7.5} ${cy + 8.5} C${cx - 4.5} ${cy + 5.5} ${cx - 2.5} ${cy + 11} ${cx} ${cy + 8.5} C${cx + 2.5} ${cy + 6} ${cx + 4.5} ${cy + 11} ${cx + 7.5} ${cy + 8.5}`,
          2.5,
        ),
        svgPath(`M${cx + 16} ${cy - 9} C${cx + 19.5} ${cy - 3.5} ${cx + 18} ${cy - 0.5} ${cx + 16} ${cy + 0.8} C${cx + 13.5} ${cy - 1.5} ${cx + 13} ${cy - 4.5} ${cx + 16} ${cy - 9} Z`, {
          fill: BLUE,
          stroke: INK,
          'stroke-width': 1.4,
          'stroke-linejoin': 'round',
        }),
      ];
    case 'sleepy':
      return [
        curve(`M${cx - 10} ${cy - 1} Q${cx - 6} ${cy + 3} ${cx - 2.5} ${cy - 1}`, 2.5),
        curve(`M${cx + 2.5} ${cy - 1} Q${cx + 6} ${cy + 3} ${cx + 10} ${cy - 1}`, 2.5),
        svgCircle(cx, cy + 8.5, 2.4, { fill: 'none', stroke: INK, 'stroke-width': 2.2 }),
        svgTextEl('Z', {
          x: cx + 20,
          y: cy - 9,
          'font-family': 'sans-serif',
          'font-size': 11,
          'font-weight': 800,
          fill: INK,
        }),
      ];
    case 'wink':
      return [
        curve(`M${cx - 9} ${cy - 1} Q${cx - 5.8} ${cy - 4.5} ${cx - 2.6} ${cy - 1}`, 2.7),
        svgCircle(cx + 6, cy - 1, 2.1, ink),
        curve(`M${cx - 6.5} ${cy + 7} Q${cx} ${cy + 12.5} ${cx + 6.5} ${cy + 7}`, 2.6),
      ];
    case 'neutral':
    default:
      return [
        svgCircle(cx - 6, cy - 1, 2.1, ink),
        svgCircle(cx + 6, cy - 1, 2.1, ink),
        curve(`M${cx - 5.5} ${cy + 8} Q${cx} ${cy + 9.5} ${cx + 5.5} ${cy + 8}`, 2.4),
      ];
  }
}

/** 100×150 좌표계 안에 스틱맨을 그린 <g>를 돌려준다. */
export function renderFigureInto(pose: FigurePose, face: FigureFace): SVGGElement {
  const spec = FIGURE_POSES[pose] ?? FIGURE_POSES.stand;
  const hip: Point = { x: 50, y: 91 };
  const leftShoulder: Point = { x: 42.5, y: 53.5 };
  const rightShoulder: Point = { x: 57.5, y: 53.5 };

  const leftArm = limbPoints(leftShoulder, -1, spec.leftArm, 23, 21);
  const rightArm = limbPoints(rightShoulder, 1, spec.rightArm, 23, 21);
  const leftLeg = limbPoints({ x: hip.x - 2.5, y: hip.y }, -1, spec.leftLeg, 28, 28);
  const rightLeg = limbPoints({ x: hip.x + 2.5, y: hip.y }, 1, spec.rightLeg, 28, 28);

  const legs = svgEl('g', { class: 'figure-legs' }, [
    polyline(leftLeg),
    polyline(rightLeg),
  ]);

  const arms = svgEl('g', { class: 'figure-arms' }, [
    polyline(leftArm),
    polyline(rightArm),
    svgCircle(leftArm[2].x, leftArm[2].y, 3, { fill: INK }),
    svgCircle(rightArm[2].x, rightArm[2].y, 3, { fill: INK }),
  ]);

  const head = svgEl('g', { class: 'figure-head' }, [
    svgCircle(50, 27, HEAD_R, {
      fill: PAPER,
      stroke: INK,
      'stroke-width': STROKE,
    }),
    ...faceContent(face),
  ]);

  const upper = svgEl('g', { transform: `rotate(${spec.lean} 50 91)` }, [
    arms,
    svgLine(50, 46, 50, 91, {
      stroke: INK,
      'stroke-width': 6.8,
      'stroke-linecap': 'round',
    }),
    head,
  ]);

  const extras: SVGElement[] = [];
  if (pose === 'laugh') {
    extras.push(
      svgPath('M14 20 Q19 16 24 19', {
        fill: 'none',
        stroke: INK,
        'stroke-width': 2.8,
        'stroke-linecap': 'round',
      }),
      svgPath('M76 19 Q81 16 86 20', {
        fill: 'none',
        stroke: INK,
        'stroke-width': 2.8,
        'stroke-linecap': 'round',
      }),
    );
  } else if (pose === 'angry') {
    extras.push(
      svgPath('M16 16 L22 12 L20 19 Z', { fill: '#e4572e', stroke: INK, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
      svgPath('M84 16 L78 12 L80 19 Z', { fill: '#e4572e', stroke: INK, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
    );
  } else if (pose === 'run' || pose === 'walk') {
    extras.push(
      svgLine(10, 118, 22, 118, { stroke: INK, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.55 }),
      svgLine(6, 130, 18, 130, { stroke: INK, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.4 }),
    );
  }

  return svgEl('g', { class: 'figure-graphic', 'data-pose': pose, 'data-face': face }, [
    ...extras,
    legs,
    upper,
  ]);
}
