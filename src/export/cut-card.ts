import type { ComicProject, Panel } from '../domain/types';
import { ValidationError, cleanText } from '../domain/news';
import { clampToPanel, newId } from '../domain/elements';
import { isTemplateId } from '../domain/templates';
import { validatePanelData } from '../domain/project';

export const CUT_CARD_FORMAT = 'comic-newsroom-cut';
export const CUT_CARD_VERSION = 1;
export const MAX_CUT_CARD_BYTES = 500_000;

export interface CutCardFile {
  format: typeof CUT_CARD_FORMAT;
  version: typeof CUT_CARD_VERSION;
  exportedAt: string;
  sourceTitle: string;
  templateId: ComicProject['templateId'];
  panelIndex: number;
  panel: Panel;
}

export type CutCardImportResult =
  | { ok: true; cut: CutCardFile }
  | { ok: false; error: string };

/** 선택한 칸을 모둠 친구에게 건넬 ‘컷 카드’ JSON 문자열로 만든다. */
export function serializeCutCard(project: ComicProject, panelIndex: number): string {
  const panel = project.panels[panelIndex];
  if (!panel) throw new ValidationError('내보낼 칸을 찾지 못했어요.');
  const cut: CutCardFile = {
    format: CUT_CARD_FORMAT,
    version: CUT_CARD_VERSION,
    exportedAt: new Date().toISOString(),
    sourceTitle: cleanText(project.title, 30),
    templateId: project.templateId,
    panelIndex,
    panel: JSON.parse(JSON.stringify(panel)) as Panel,
  };
  return JSON.stringify(cut, null, 2);
}

export function parseCutCardImport(text: string): CutCardImportResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_CUT_CARD_BYTES) {
    return { ok: false, error: '컷 카드는 500KB 이하여야 해요.' };
  }
  if (!text.trim()) return { ok: false, error: '파일이 비어 있어요.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 형식이 올바르지 않아요. 파일이 손상되지 않았는지 확인해 주세요.' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: '컷 카드 형식이 올바르지 않아요.' };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== CUT_CARD_FORMAT) {
    return { ok: false, error: '만화 신문 편집국의 컷 카드 파일이 아니에요.' };
  }
  if (root.version !== CUT_CARD_VERSION) {
    return { ok: false, error: `지원하지 않는 컷 카드 버전이에요. version은 ${CUT_CARD_VERSION}이어야 해요.` };
  }
  if (!isTemplateId(root.templateId)) {
    return { ok: false, error: '컷 카드의 템플릿 정보가 올바르지 않아요.' };
  }
  if (typeof root.panelIndex !== 'number' || !Number.isInteger(root.panelIndex) || root.panelIndex < 0) {
    return { ok: false, error: '컷 카드의 칸 번호가 올바르지 않아요.' };
  }
  let panel: Panel;
  try {
    panel = validatePanelData(root.panel, root.panelIndex);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '컷 카드의 칸 내용이 올바르지 않아요.',
    };
  }
  return {
    ok: true,
    cut: {
      format: CUT_CARD_FORMAT,
      version: CUT_CARD_VERSION,
      exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : new Date().toISOString(),
      sourceTitle: typeof root.sourceTitle === 'string' ? cleanText(root.sourceTitle, 30) : '',
      templateId: root.templateId,
      panelIndex: root.panelIndex,
      panel,
    },
  };
}

/**
 * 가져온 컷 카드를 대상 칸에 합친다. 배경·요소·사실/상상 표시·스토리보드 메모를 그대로 옮기고
 * 요소 ID는 겹치지 않게 새로 발급한다.
 */
export function mergeCutIntoProject(
  project: ComicProject,
  targetPanelId: string,
  cutPanel: Panel,
): ComicProject {
  const target = project.panels.find((panel) => panel.id === targetPanelId);
  if (!target) throw new ValidationError('컷 카드를 넣을 칸을 찾지 못했어요.');
  if (cutPanel.elements.length > 40) {
    throw new ValidationError('컷 카드에는 요소를 40개까지 넣을 수 있어요.');
  }
  const elements = cutPanel.elements.map((element, index) =>
    clampToPanel({ ...element, id: newId(), z: index }),
  );
  const mergedPanel: Panel = {
    id: target.id,
    background: cutPanel.background,
    elements,
    ...(cutPanel.truthTag ? { truthTag: cutPanel.truthTag } : {}),
    ...(cutPanel.storyboard ? { storyboard: { ...cutPanel.storyboard } } : {}),
  };
  return {
    ...project,
    panels: project.panels.map((panel) => (panel.id === targetPanelId ? mergedPanel : panel)),
  };
}
