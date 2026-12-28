import { FONT_DISPLAY, FONT_MONO, FONT_SANS } from '../render/text-wrap';
import {
  INK,
  INK_SOFT,
  ORANGE,
  TEAL,
  svgEl,
  svgLine,
  svgRect,
  svgTextEl,
} from '../render/svg';
import { setPrintSvg } from './print';

interface RoleCard {
  role: string;
  english: string;
  color: string;
  mission: string;
  duties: string[];
}

export const GROUP_ROLES: RoleCard[] = [
  {
    role: '기자',
    english: 'REPORTER',
    color: ORANGE,
    mission: '소식을 꼼꼼히 읽고 사실·의견·추측을 가려내요.',
    duties: ['소식 요약을 모둠에 읽어 줘요', '확인 문항의 답과 근거를 설명해요', '스토리보드에 누가·어디서·무엇을·왜를 적어요'],
  },
  {
    role: '화가',
    english: 'ARTIST',
    color: TEAL,
    mission: '장면을 고르고 스틱맨·소품으로 칸을 채워요.',
    duties: ['칸마다 중요한 장면을 하나씩 고르고 그려요', '표정과 포즈로 감정을 표현해요', '말풍선 글이 칸을 넘지 않는지 살펴요'],
  },
  {
    role: '편집자',
    english: 'EDITOR',
    color: '#b57a16',
    mission: '이야기 순서와 사실·상상 표시, 출처를 살펴요.',
    duties: ['칸 순서가 자연스러운지 확인해요', '사실·의견·상상 표시와 근거 메모를 붙여요', '미리보기에서 출처와 예시 배지를 확인해요'],
  },
  {
    role: '발표자',
    english: 'PRESENTER',
    color: '#7b4fa0',
    mission: '모둠 만화를 소개하고 친구 질문에 답해요.',
    duties: ['만화의 핵심 사실을 한 문장으로 말해요', '사실과 상상이 어떻게 표현됐는지 소개해요', '친구에게 칭찬 한 가지와 질문 한 가지를 해요'],
  },
];

function wrapByChars(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/g).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const pieces = Array.from(word);
    if (pieces.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let i = 0; i < pieces.length; i += maxChars) {
        lines.push(pieces.slice(i, i + maxChars).join(''));
      }
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (Array.from(next).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 모둠 역할 카드 4장을 A4 세로 1장에 담아 인쇄한다. */
export function renderRoleCardsSvg(): SVGSVGElement {
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'role-cards-svg',
    role: 'img',
    'aria-label': '모둠 역할 카드 네 장: 기자, 화가, 편집자, 발표자',
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: '#ffffff' }));
  svg.appendChild(
    svgTextEl('모둠 역할 카드', {
      x: 12,
      y: 18.5,
      'font-family': FONT_DISPLAY,
      'font-size': 10.5,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('한 모둠이 한 기기를 함께 쓸 때 역할을 하나씩 나눠 가져요. 3~4분마다 역할을 바꿔도 좋아요.', {
      x: 12,
      y: 26.5,
      'font-family': FONT_SANS,
      'font-size': 3.8,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  svg.appendChild(svgLine(12, 31, 198, 31, { stroke: INK, 'stroke-width': 0.8 }));

  const cardW = 90;
  const cardH = 121;
  const positions: Array<[number, number]> = [
    [12, 37],
    [108, 37],
    [12, 163],
    [108, 163],
  ];
  GROUP_ROLES.forEach((card, index) => {
    const [x, y] = positions[index];
    svg.appendChild(
      svgRect(x, y, cardW, cardH, {
        rx: 3.2,
        fill: index % 2 === 0 ? '#fffdf7' : '#fbf4e4',
        stroke: INK,
        'stroke-width': 1.2,
        'stroke-dasharray': '2.8 1.8',
      }),
    );
    svg.appendChild(svgRect(x + 4, y + 4, 36, 6.4, { rx: 1.4, fill: card.color }));
    svg.appendChild(
      svgTextEl(card.english, {
        x: x + 22,
        y: y + 8.4,
        'text-anchor': 'middle',
        'font-family': FONT_MONO,
        'font-size': 3.1,
        'font-weight': 800,
        fill: '#ffffff',
      }),
    );
    svg.appendChild(
      svgTextEl(card.role, {
        x: x + 6,
        y: y + 25,
        'font-family': FONT_DISPLAY,
        'font-size': 13,
        'font-weight': 800,
        fill: INK,
      }),
    );
    svg.appendChild(
      svgTextEl('맡는 일', {
        x: x + 6,
        y: y + 34,
        'font-family': FONT_MONO,
        'font-size': 3.2,
        'font-weight': 800,
        fill: card.color,
      }),
    );
    let cursor = y + 40.5;
    for (const line of wrapByChars(card.mission, 25).slice(0, 2)) {
      svg.appendChild(
        svgTextEl(line, {
          x: x + 6,
          y: cursor,
          'font-family': FONT_SANS,
          'font-size': 4,
          'font-weight': 700,
          fill: INK,
        }),
      );
      cursor += 5.2;
    }
    svg.appendChild(svgLine(x + 6, cursor, x + cardW - 6, cursor, { stroke: INK, 'stroke-width': 0.3, opacity: 0.4 }));
    cursor += 6;
    svg.appendChild(
      svgTextEl('이렇게 해요', {
        x: x + 6,
        y: cursor,
        'font-family': FONT_MONO,
        'font-size': 3.2,
        'font-weight': 800,
        fill: card.color,
      }),
    );
    cursor += 6;
    for (const duty of card.duties) {
      const lines = wrapByChars(duty, 25);
      svg.appendChild(svgRect(x + 6, cursor - 2.8, 2.2, 2.2, { rx: 0.5, fill: card.color }));
      for (let i = 0; i < lines.length; i += 1) {
        svg.appendChild(
          svgTextEl(lines[i], {
            x: x + 10.5,
            y: cursor,
            'font-family': FONT_SANS,
            'font-size': 3.6,
            'font-weight': 500,
            fill: INK,
          }),
        );
        cursor += 4.8;
      }
      cursor += 1.2;
    }
    // 메모 칸
    svg.appendChild(
      svgTextEl('메모', {
        x: x + 6,
        y: y + cardH - 18,
        'font-family': FONT_MONO,
        'font-size': 3,
        'font-weight': 700,
        fill: INK_SOFT,
      }),
    );
    for (let i = 0; i < 2; i += 1) {
      const ly = y + cardH - 12 + i * 6;
      svg.appendChild(svgLine(x + 6, ly, x + cardW - 6, ly, { stroke: INK, 'stroke-width': 0.25, opacity: 0.45 }));
    }
  });
  svg.appendChild(
    svgTextEl('만화 신문 편집국 · 모둠 역할 카드', {
      x: 196,
      y: 290.5,
      'text-anchor': 'end',
      'font-family': FONT_SANS,
      'font-size': 3.2,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  return svg;
}

export function prepareRoleCardsPrint(): void {
  const svg = renderRoleCardsSvg();
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('role-cards', svg);
}

export function printRoleCards(): void {
  prepareRoleCardsPrint();
  window.print();
}
