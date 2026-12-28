import type { ComicProject } from '../domain/types';
import { containsPersonalPattern } from '../domain/news';
import { userProjectTexts } from '../domain/project';
import { compactDateLabel } from './download';

/** 파일 이름에 쓸 수 없는 문자와 제어문자를 없앤다. */
export function sanitizeFileNamePart(input: string, max = 24): string {
  const cleaned = input
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return Array.from(cleaned).slice(0, max).join('');
}

function projectDate(project: ComicProject): string {
  return compactDateLabel(project.masthead.dateLabel);
}

/**
 * 내보내기 파일의 공통 줄기.
 * descriptive=false면 예전처럼 짧은 이름(comic-news_YYYYMMDD)을 쓴다.
 */
export function projectFileStem(
  project: ComicProject,
  options: { descriptive?: boolean } = {},
): string {
  const date = projectDate(project);
  if (options.descriptive === false) return `comic-news_${date}`;
  const title = sanitizeFileNamePart(project.title, 24) || '만화신문';
  const alias = sanitizeFileNamePart(project.masthead.authorAlias, 12);
  return `만화신문_${title}${alias ? `_${alias}` : ''}_${date}`;
}

export function projectCutCardFilename(
  project: ComicProject,
  panelIndex: number,
  options: { descriptive?: boolean } = {},
): string {
  const n = panelIndex + 1;
  if (options.descriptive === false) {
    return `comic-newsroom-cut_${projectDate(project)}_${n}컷.json`;
  }
  return `${projectFileStem(project)}_${n}컷.json`;
}

export function projectJsonFilename(
  project: ComicProject,
  options: { descriptive?: boolean } = {},
): string {
  if (options.descriptive === false) return `comic-newsroom-project_${projectDate(project)}.json`;
  return `${projectFileStem(project)}.json`;
}

export function projectTranscriptFilename(
  project: ComicProject,
  options: { descriptive?: boolean } = {},
): string {
  return `${projectFileStem(project, options)}_설명.txt`;
}

export function projectSvgFilename(
  project: ComicProject,
  options: { descriptive?: boolean } = {},
): string {
  return `${projectFileStem(project, options)}.svg`;
}

/** 저장된 작품 글에 개인정보로 보이는 내용이 있으면 안내 문구를 돌려준다. */
export function projectPrivacyWarning(project: ComicProject): string | null {
  const hit = userProjectTexts(project).some((text) => containsPersonalPattern(text));
  return hit
    ? '작품 글에서 이메일·전화번호처럼 개인정보로 보이는 내용이 발견됐어요. 내보내기 전에 확인해 주세요.'
    : null;
}
