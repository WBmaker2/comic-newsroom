import { describe, expect, it } from 'vitest';
import exampleRaw from '../../src/data/example-news.json';
import { getBuiltinPack } from '../../src/domain/news';
import { changeTemplateWithElements, createProject, validateComicProject } from '../../src/domain/project';
import { createElement } from '../../src/domain/elements';
import { slotsForTemplate } from '../../src/domain/templates';
import type { ComicProject, NewsPack } from '../../src/domain/types';
import {
  MAX_PROJECT_JSON_BYTES,
  parseProjectImport,
  prepareImportedProject,
  projectExportFilename,
  serializeProject,
} from '../../src/export/project-json';
import {
  parseNewsPackImport,
  prepareImportedPack,
  serializeNewsPack,
} from '../../src/export/news-pack';

function sampleProject(): ComicProject {
  const news = getBuiltinPack().items[0];
  const project = createProject(news, 'four-grid', false, {
    id: 'project-1',
    now: 1_700_000_000_000,
    dateLabel: '2026-12-28',
    authorAlias: '만화반',
    subtitle: '우리 급식실 이야기',
  });
  const slots = slotsForTemplate('four-grid');
  const figure = { ...createElement('figure', { pose: 'laugh', face: 'happy' }, slots[0]), z: 0 };
  const bubble = {
    ...createElement('bubble', { kind: 'speech', text: '채식 메뉴가 두 가지나 늘었대!' }, slots[0]),
    z: 1,
  };
  const caption = {
    ...createElement('caption', { position: 'top', text: '수요일 점심시간' }, slots[1]),
    z: 0,
  };
  const prop = { ...createElement('prop', { kind: 'cup' }, slots[1]), z: 1 };
  project.panels[0].elements = [figure, bubble];
  project.panels[1].elements = [caption, prop];
  project.panels[2].background = { pattern: 'spring', base: 'cream' };
  return project;
}

function withProject(project: unknown, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    format: 'comic-newsroom',
    version: 1,
    exportedAt: '2026-12-28T00:00:00.000Z',
    project,
    ...extra,
  });
}

describe('프로젝트 JSON 내보내기·가져오기', () => {
  it('직렬화와 가져오기가 왕복한다', () => {
    const project = sampleProject();
    const text = serializeProject(project);
    const result = parseProjectImport(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.id).toBe(project.id);
    expect(result.project.title).toBe(project.title);
    expect(result.project.subtitle).toBe('우리 급식실 이야기');
    expect(result.project.masthead.authorAlias).toBe('만화반');
    expect(result.project.panels).toHaveLength(4);
    expect(result.project.panels[0].elements).toHaveLength(2);
    expect(result.project.panels[2].background).toEqual({ pattern: 'spring', base: 'cream' });
    const bubble = result.project.panels[0].elements[1];
    expect(bubble.type === 'bubble' && bubble.text).toBe('채식 메뉴가 두 가지나 늘었대!');
  });

  it('파일명은 날짜 기반이며 개인정보를 넣지 않는다', () => {
    expect(projectExportFilename(sampleProject())).toMatch(/^만화신문_.*_20261228\.json$/);
    expect(projectExportFilename(sampleProject(), false)).toBe('comic-newsroom-project_20261228.json');
    expect(projectExportFilename(sampleProject())).not.toMatch(/@|010/);
  });

  it('가져온 프로젝트에는 새 ID와 현재 시각을 부여한다', () => {
    const result = parseProjectImport(serializeProject(sampleProject()));
    if (!result.ok) throw new Error('파싱 실패');
    const imported = prepareImportedProject(result.project, 2_000_000_000_000, 'new-project-id');
    expect(imported.id).toBe('new-project-id');
    expect(imported.id).not.toBe(result.project.id);
    expect(imported.createdAt).toBe(2_000_000_000_000);
    expect(imported.updatedAt).toBe(2_000_000_000_000);
    expect(imported.panels).toEqual(result.project.panels);
    expect(imported.newsItem).toEqual(result.project.newsItem);
  });

  it('형식·버전·JSON 문법 오류를 거부한다', () => {
    expect(parseProjectImport('not json').ok).toBe(false);
    expect(parseProjectImport('').ok).toBe(false);
    expect(parseProjectImport('[]').ok).toBe(false);
    const wrongFormat = parseProjectImport(
      JSON.stringify({ format: 'other-app', version: 1, project: sampleProject() }),
    );
    expect(wrongFormat.ok).toBe(false);
    if (!wrongFormat.ok) expect(wrongFormat.error).toMatch(/format/);

    const wrongVersion = parseProjectImport(
      JSON.stringify({ format: 'comic-newsroom', version: 2, project: sampleProject() }),
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.error).toMatch(/버전/);

    const noProject = parseProjectImport(JSON.stringify({ format: 'comic-newsroom', version: 1 }));
    expect(noProject.ok).toBe(false);
  });

  it('1MB를 넘으면 JSON을 해석하지 않고 거부한다', () => {
    const huge = ' '.repeat(MAX_PROJECT_JSON_BYTES + 1);
    const result = parseProjectImport(huge);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/1MB/);
  });

  it('패널 수가 템플릿과 다르면 거부한다', () => {
    const project = sampleProject();
    project.panels.pop();
    const result = parseProjectImport(withProject(project));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/4칸/);
  });

  it('요소 ID 중복·범위 밖 좌표·알 수 없는 종류를 거부한다', () => {
    const duplicate = sampleProject();
    duplicate.panels[1].elements[0].id = duplicate.panels[0].elements[0].id;
    expect(parseProjectImport(withProject(duplicate)).ok).toBe(false);

    const outside = sampleProject();
    outside.panels[0].elements[0].x = 95;
    outside.panels[0].elements[0].w = 20;
    const outsideResult = parseProjectImport(withProject(outside));
    expect(outsideResult.ok).toBe(false);
    if (!outsideResult.ok) expect(outsideResult.error).toMatch(/벗어났/);

    const badKind = JSON.parse(withProject(sampleProject()));
    badKind.project.panels[1].elements[1].kind = 'spaceship';
    const badKindResult = parseProjectImport(JSON.stringify(badKind));
    expect(badKindResult.ok).toBe(false);
    if (!badKindResult.ok) expect(badKindResult.error).toMatch(/소품/);

    const badPose = JSON.parse(withProject(sampleProject()));
    badPose.project.panels[0].elements[0].pose = 'fly';
    expect(parseProjectImport(JSON.stringify(badPose)).ok).toBe(false);

    const badRot = sampleProject();
    badRot.panels[0].elements[0].rot = 270;
    expect(parseProjectImport(withProject(badRot)).ok).toBe(false);
  });

  it('요소 글자 수 상한과 개인정보 패턴을 검사한다', () => {
    const longText = sampleProject();
    const bubble = longText.panels[0].elements[1];
    if (bubble.type !== 'bubble') throw new Error('말풍선이 아님');
    bubble.text = '가'.repeat(81);
    const longResult = parseProjectImport(withProject(longText));
    expect(longResult.ok).toBe(false);
    if (!longResult.ok) expect(longResult.error).toMatch(/80자/);

    const personal = sampleProject();
    personal.masthead.authorAlias = '010-1234-5678';
    const personalResult = parseProjectImport(withProject(personal));
    expect(personalResult.ok).toBe(false);
    if (!personalResult.ok) expect(personalResult.error).toMatch(/개인정보/);

    const bubblePersonal = JSON.parse(withProject(sampleProject()));
    bubblePersonal.project.panels[0].elements[1].text = '메일 보내 줘: a@b.com';
    expect(parseProjectImport(JSON.stringify(bubblePersonal)).ok).toBe(false);
  });

  it('한 칸 40개, 전체 100개 요소 상한을 검사한다', () => {
    const tooManyInPanel = sampleProject();
    const slot = slotsForTemplate('four-grid')[0];
    tooManyInPanel.panels[0].elements = Array.from({ length: 41 }, (_, i) => ({
      ...createElement('effect', { kind: 'star' }, slot),
      id: `effect-${i}`,
      z: i,
    }));
    const panelResult = parseProjectImport(withProject(tooManyInPanel));
    expect(panelResult.ok).toBe(false);
    if (!panelResult.ok) expect(panelResult.error).toMatch(/40개/);

    const tooManyTotal = sampleProject();
    const slots = slotsForTemplate('four-grid');
    let counter = 0;
    for (let p = 0; p < 4; p += 1) {
      const count = p === 3 ? 11 : 30;
      tooManyTotal.panels[p].elements = Array.from({ length: count }, (_, i) => ({
        ...createElement('effect', { kind: 'heart' }, slots[p]),
        id: `heart-${p}-${i}`,
        z: i,
      }));
      counter += count;
    }
    expect(counter).toBe(101);
    const totalResult = parseProjectImport(withProject(tooManyTotal));
    expect(totalResult.ok).toBe(false);
    if (!totalResult.ok) expect(totalResult.error).toMatch(/100개/);
  });

  it('z 순서를 0부터 다시 매기고 프로젝트 제목·별명 길이를 검사한다', () => {
    const project = sampleProject();
    project.panels[0].elements[0].z = 9;
    project.panels[0].elements[1].z = 3;
    const result = parseProjectImport(withProject(project));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.panels[0].elements.map((el) => el.z)).toEqual([0, 1]);
    expect(result.project.panels[0].elements[1].id).toBe(project.panels[0].elements[0].id);

    const longTitle = { ...sampleProject(), title: '가'.repeat(31) };
    expect(parseProjectImport(withProject(longTitle)).ok).toBe(false);

    const longAlias = sampleProject();
    longAlias.masthead.authorAlias = '가'.repeat(13);
    expect(parseProjectImport(withProject(longAlias)).ok).toBe(false);
  });

  it('validateComicProject는 직접 호출해도 검증한다', () => {
    expect(() => validateComicProject(sampleProject())).not.toThrow();
    expect(() => validateComicProject({})).toThrow(/프로젝트 파일/);
  });
});

describe('뉴스 팩 JSON 가져오기·내보내기', () => {
  it('내장 팩을 직렬화했다가 다시 가져올 수 있다', () => {
    const pack = getBuiltinPack();
    const parsed = parseNewsPackImport(serializeNewsPack(pack));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.pack.items).toHaveLength(14);
    expect(parsed.pack.isExample).toBe(true);
  });

  it('교사용 팩은 예시 여부와 출처를 요구하고 30개까지 허용한다', () => {
    const custom: NewsPack = {
      version: 1,
      packId: 'teacher-pack-1',
      title: '우리 반 소식 팩',
      isExample: false,
      items: [
        {
          ...getBuiltinPack().items[0],
          id: 'class-01',
          isExample: false,
          sourceLabel: '학급 게시판',
        },
      ],
    };
    const ok = parseNewsPackImport(JSON.stringify(custom));
    expect(ok.ok).toBe(true);

    const emptySource = JSON.parse(JSON.stringify(custom));
    emptySource.items[0].sourceLabel = '';
    const bad = parseNewsPackImport(JSON.stringify(emptySource));
    expect(bad.ok).toBe(false);

    const tooMany = JSON.parse(JSON.stringify(custom));
    tooMany.items = Array.from({ length: 31 }, (_, i) => ({
      ...custom.items[0],
      id: `class-${i}`,
    }));
    const many = parseNewsPackImport(JSON.stringify(tooMany));
    expect(many.ok).toBe(false);
    if (!many.ok) expect(many.error).toMatch(/30개/);
  });

  it('예시 팩에 실제 소식 표시가 섞이면 거부한다', () => {
    const raw = JSON.parse(JSON.stringify(exampleRaw));
    raw.items[0].isExample = false;
    const result = parseNewsPackImport(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/예시 소식/);
  });

  it('개인정보 패턴이 든 소식은 가져오지 않는다', () => {
    const raw = JSON.parse(JSON.stringify(exampleRaw));
    raw.items[0].summary[0] = '문의는 010-1234-5678로 해 주세요.';
    const result = parseNewsPackImport(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/개인정보|연락처/);
  });

  it('가져온 팩은 새 팩 ID와 소식 ID를 받는다', () => {
    const pack = getBuiltinPack();
    const prepared = prepareImportedPack(pack, 'abc123');
    expect(prepared.packId).toBe('imported-abc123');
    expect(prepared.items[0].id).toBe('imp-abc123-1');
    expect(prepared.items[11].id).toBe('imp-abc123-12');
    expect(prepared.items.some((item) => item.id.startsWith('example-'))).toBe(false);
    expect(prepared.title).toBe(pack.title);
    expect(prepared.isExample).toBe(true);
  });

  it('잘못된 JSON과 1MB 초과 파일을 거부한다', () => {
    expect(parseNewsPackImport('{oops').ok).toBe(false);
    const huge = parseNewsPackImport(' '.repeat(1_000_001));
    expect(huge.ok).toBe(false);
    if (!huge.ok) expect(huge.error).toMatch(/1MB/);
  });
});

describe('사실/상상 태그·스토리보드·템플릿 변경', () => {
  it('요소와 칸의 사실/상상 태그, 자동 꼬리, 스토리보드 메모가 왕복한다', () => {
    const project = sampleProject();
    project.panels[0].truthTag = 'fact';
    project.panels[1].truthTag = 'imagination';
    project.panels[0].elements[0].truthTag = 'fact';
    project.panels[0].elements[1].truthTag = 'imagination';
    const bubble = project.panels[0].elements[1];
    if (bubble.type === 'bubble') bubble.autoTail = true;
    project.panels[0].storyboard = { who: '급식실 친구들', where: '점심시간 급식실', what: '채식 메뉴를 먹어 봄', why: '새 메뉴가 궁금해서' };
    const result = parseProjectImport(withProject(project));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.panels[0].truthTag).toBe('fact');
    expect(result.project.panels[1].truthTag).toBe('imagination');
    expect(result.project.panels[0].elements[0].truthTag).toBe('fact');
    expect(result.project.panels[0].elements[1].truthTag).toBe('imagination');
    const parsedBubble = result.project.panels[0].elements[1];
    expect(parsedBubble.type === 'bubble' && parsedBubble.autoTail).toBe(true);
    expect(result.project.panels[0].storyboard).toEqual({
      who: '급식실 친구들',
      where: '점심시간 급식실',
      what: '채식 메뉴를 먹어 봄',
      why: '새 메뉴가 궁금해서',
    });
  });

  it('잘못된 사실/상상 값과 스토리보드 길이·개인정보를 거부한다', () => {
    const badTag = JSON.parse(withProject(sampleProject()));
    badTag.project.panels[0].truthTag = 'rumor';
    expect(parseProjectImport(JSON.stringify(badTag)).ok).toBe(false);

    const badElementTag = JSON.parse(withProject(sampleProject()));
    badElementTag.project.panels[0].elements[0].truthTag = 'maybe';
    expect(parseProjectImport(JSON.stringify(badElementTag)).ok).toBe(false);

    const longMemo = sampleProject();
    longMemo.panels[0].storyboard = { who: '가'.repeat(41), where: '', what: '', why: '' };
    expect(parseProjectImport(withProject(longMemo)).ok).toBe(false);

    const personalMemo = sampleProject();
    personalMemo.panels[0].storyboard = { who: '010-1234-5678', where: '', what: '', why: '' };
    expect(parseProjectImport(withProject(personalMemo)).ok).toBe(false);
  });

  it('changeTemplateWithElements는 칸이 늘면 빈 칸을 추가하고 기존 요소를 유지한다', () => {
    const project = sampleProject();
    const changed = changeTemplateWithElements(project, 'six-grid');
    expect(changed.templateId).toBe('six-grid');
    expect(changed.panels).toHaveLength(6);
    expect(changed.panels[0].elements).toEqual(project.panels[0].elements);
    expect(changed.panels[4].elements).toEqual([]);
    expect(() => validateComicProject(changed)).not.toThrow();
  });

  it('changeTemplateWithElements는 칸이 줄면 남는 요소를 마지막 칸에 모으고 40개 초과를 거부한다', () => {
    const project = sampleProject();
    // 4컷 → 1컷 포스터: 나머지 칸 요소 3개가 첫 칸으로 모인다
    project.panels[2].elements = [{ ...project.panels[1].elements[0], id: 'extra-1', z: 0 }];
    const changed = changeTemplateWithElements(project, 'poster');
    expect(changed.templateId).toBe('poster');
    expect(changed.panels).toHaveLength(1);
    expect(changed.panels[0].elements).toHaveLength(5);
    expect(changed.panels[0].elements.map((el) => el.z)).toEqual([0, 1, 2, 3, 4]);
    expect(() => validateComicProject(changed)).not.toThrow();

    // 31개 + 10개 = 41개가 한 칸에 모이면 거부
    const crowded = sampleProject();
    crowded.panels[0].elements = Array.from({ length: 31 }, (_, i) => ({
      ...createElement('effect', { kind: 'star' }, slotsForTemplate('four-grid')[0]),
      id: `c0-${i}`,
      z: i,
    }));
    crowded.panels[3].elements = Array.from({ length: 10 }, (_, i) => ({
      ...createElement('effect', { kind: 'heart' }, slotsForTemplate('four-grid')[3]),
      id: `c3-${i}`,
      z: i,
    }));
    expect(() => changeTemplateWithElements(crowded, 'poster')).toThrow(/40개/);
  });

  it('같은 템플릿이면 원본을 그대로 돌려준다', () => {
    const project = sampleProject();
    expect(changeTemplateWithElements(project, 'four-grid')).toBe(project);
  });
});
