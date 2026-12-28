import type { ComicProject } from '../domain/types';
import { formatLocalDateLabel } from '../domain/news';
import { serializeComicSvg } from '../render/comic-svg';
import { downloadBlob } from './download';
import { projectFileStem, projectSvgFilename } from './file-names';

export const PNG_WIDTH = 1240;
export const PNG_HEIGHT = 1754;
export const PNG_300_WIDTH = 2480;
export const PNG_300_HEIGHT = 3508;
export type PngResolution = 150 | 300;
export const PNG_SIZES: Record<PngResolution, { width: number; height: number }> = {
  150: { width: PNG_WIDTH, height: PNG_HEIGHT },
  300: { width: PNG_300_WIDTH, height: PNG_300_HEIGHT },
};

export function pngFilename(project: ComicProject, descriptive = true): string {
  if (descriptive) return `${projectFileStem(project)}.png`;
  const label = /^\d{4}-\d{2}-\d{2}$/.test(project.masthead.dateLabel)
    ? project.masthead.dateLabel
    : formatLocalDateLabel();
  return `comic-news_${label.replace(/-/g, '')}.png`;
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('만화 이미지를 불러오지 못했어요.'));
    image.src = url;
  });
}

/**
 * 같은 SVG 렌더러의 결과를 1240×1754 Canvas에 그려 PNG Blob으로 만든다.
 * SVG 직렬화 → Blob URL → Image → Canvas → toBlob("image/png").
 */
export async function renderProjectPngBlob(
  project: ComicProject,
  width = PNG_WIDTH,
  height = PNG_HEIGHT,
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('이 환경에서는 PNG를 만들 수 없어요.');
  }
  const svgString = serializeComicSvg(project, { width, height });
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const image = await loadImageFromUrl(url);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas를 사용할 수 없어요.');
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('PNG 파일을 만들지 못했어요.'));
      }, 'image/png');
    });
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadProjectPng(
  project: ComicProject,
  options: { resolution?: PngResolution; descriptive?: boolean } = {},
): Promise<{ filename: string; blob: Blob; resolution: PngResolution }> {
  const resolution: PngResolution = options.resolution === 300 ? 300 : 150;
  const size = PNG_SIZES[resolution];
  const blob = await renderProjectPngBlob(project, size.width, size.height);
  const filename = pngFilename(project, options.descriptive !== false);
  downloadBlob(filename, blob);
  return { filename, blob, resolution };
}

/** 벡터 편집·확대 인쇄용 SVG 파일을 내려받는다. */
export function downloadProjectSvg(
  project: ComicProject,
  options: { descriptive?: boolean } = {},
): { filename: string; blob: Blob } {
  const svgString = serializeComicSvg(project, { width: PNG_WIDTH, height: PNG_HEIGHT });
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const filename = projectSvgFilename(project, { descriptive: options.descriptive !== false });
  downloadBlob(filename, blob);
  return { filename, blob };
}
