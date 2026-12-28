/** Blob을 임시 링크로 내려받게 하고 URL을 해제한다. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.className = 'download-anchor';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadTextFile(
  filename: string,
  text: string,
  mime = 'application/json',
): void {
  downloadBlob(filename, new Blob([text], { type: `${mime};charset=utf-8` }));
}

/** JSON 파일명에 쓸 날짜 조각(YYYYMMDD). */
export function compactDateLabel(dateLabel?: string): string {
  if (dateLabel && /^\d{4}-\d{2}-\d{2}$/.test(dateLabel)) return dateLabel.replace(/-/g, '');
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}
