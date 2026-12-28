import type { ComicElement, ComicProject, Panel } from '../domain/types';
import { autoSizeElement } from '../domain/layout';
import { createElement } from '../domain/elements';
import { getBuiltinPack, formatLocalDateLabel } from '../domain/news';
import { createProject } from '../domain/project';
import { slotsForTemplate } from '../domain/templates';

function withZ(panel: Panel, elements: ComicElement[]): void {
  panel.elements = elements.map((el, index) => ({ ...el, z: index }));
}

/** 홈 히어로에 보여 주는 견본 만화 신문. 실제 렌더러로 그린다. */
export function buildSampleProject(): ComicProject {
  const news = getBuiltinPack().items[0];
  const project = createProject(news, 'four-grid', false, {
    id: 'sample-hero',
    now: 1_700_000_000_000,
    dateLabel: formatLocalDateLabel(),
    authorAlias: '만화반',
    subtitle: '우리 급식실 이야기',
  });
  const slots = slotsForTemplate('four-grid');

  // 1칸: 점심시간, 채식 메뉴 소식
  const p0: ComicElement[] = [];
  const cap0 = autoSizeElement(
    createElement('caption', { position: 'top', x: 6, y: 4, w: 62, h: 11, text: '수요일 점심시간' }, slots[0]),
    slots[0],
    { shrink: true },
  );
  const b0 = autoSizeElement(
    createElement('bubble', { tail: 'bl', x: 37, y: 5, w: 56, h: 17, text: '채식 메뉴가 두 가지로 늘었대!' }, slots[0]),
    slots[0],
    { shrink: true },
  );
  const f0a = createElement('figure', { pose: 'stand', face: 'happy', x: 10, y: 48, w: 19, h: 33 }, slots[0]);
  const f0b = createElement('figure', { pose: 'laugh', face: 'happy', x: 67, y: 49, w: 19, h: 33 }, slots[0]);
  const cup = createElement('prop', { kind: 'cup', x: 42, y: 62, w: 15, h: 15 }, slots[0]);
  p0.push(cap0, b0, f0a, f0b, cup);
  withZ(project.panels[0], p0);

  // 2칸: 학생 설문
  const b1 = autoSizeElement(
    createElement('bubble', { tail: 'br', x: 6, y: 10, w: 62, h: 19, text: '학생 설문으로 인기 메뉴를 골랐대!' }, slots[1]),
    slots[1],
    { shrink: true },
  );
  const f1 = createElement('figure', { pose: 'point', face: 'neutral', x: 52, y: 42, w: 21, h: 36 }, slots[1]);
  const f1b = createElement('figure', { pose: 'stand', face: 'wink', x: 13, y: 46, w: 19, h: 33 }, slots[1]);
  const cap1 = autoSizeElement(
    createElement('caption', { position: 'bottom', x: 8, y: 82, w: 62, h: 11, text: '다음 달부터 매주 수요일!' }, slots[1]),
    slots[1],
    { shrink: true },
  );
  withZ(project.panels[1], [b1, f1, f1b, cap1]);

  // 3칸: 환경을 생각하는 변화
  const prop2 = createElement('prop', { kind: 'plant', x: 34, y: 20, w: 32, h: 32 }, slots[2]);
  const f2 = createElement('figure', { pose: 'surprise', face: 'surprised', x: 7, y: 44, w: 20, h: 34 }, slots[2]);
  const b2 = autoSizeElement(
    createElement('bubble', { kind: 'thought', tail: 'tl', x: 44, y: 4, w: 52, h: 20, text: '환경을 생각하는 좋은 변화야!' }, slots[2]),
    slots[2],
    { shrink: true },
  );
  const cap2 = autoSizeElement(
    createElement('caption', { position: 'bottom', x: 8, y: 82, w: 58, h: 11, text: '왜 좋을까? 함께 생각해 봐요' }, slots[2]),
    slots[2],
    { shrink: true },
  );
  withZ(project.panels[2], [prop2, b2, f2, cap2]);

  // 4칸: 기대되는 다음 수요일
  const effect3 = createElement('effect', { kind: 'heart', x: 6, y: 10, w: 18, h: 18 }, slots[3]);
  const f3 = createElement('figure', { pose: 'laugh', face: 'happy', x: 12, y: 40, w: 22, h: 38 }, slots[3]);
  const f3b = createElement('figure', { pose: 'surprise', face: 'wink', x: 64, y: 46, w: 19, h: 33 }, slots[3]);
  const b3 = autoSizeElement(
    createElement('bubble', { kind: 'shout', tail: 'bl', x: 34, y: 5, w: 58, h: 22, text: '다음 주 수요일도 기대돼!' }, slots[3]),
    slots[3],
    { shrink: true },
  );
  const cap3 = autoSizeElement(
    createElement('caption', { position: 'bottom', x: 13, y: 83, w: 70, h: 11, text: '우리 학교 급식실 이야기 · 끝' }, slots[3]),
    slots[3],
    { shrink: true },
  );
  withZ(project.panels[3], [effect3, f3, f3b, b3, cap3]);

  return project;
}
