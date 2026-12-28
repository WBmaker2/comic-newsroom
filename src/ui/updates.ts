import updatelogRaw from '../../docs/UPDATELOG.md?raw';
import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

export interface UpdateListItem {
  text: string;
  children: string[];
}

export interface UpdateEntry {
  date: string;
  items: UpdateListItem[];
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^\s*[-*]\s+/, '')
    .trim();
}

/**
 * docs/UPDATELOG.md를 날짜별 항목으로 파싱한다.
 * 파일은 최신 글이 위에 있지만, 화면에는 처음 제작일부터 시간순으로 보여 준다.
 */
export function parseUpdatelog(raw: string): UpdateEntry[] {
  const entries: UpdateEntry[] = [];
  let current: UpdateEntry | null = null;
  let lastItem: UpdateListItem | null = null;

  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = /^##\s+(\d{4}-\d{2}-\d{2})\b/.exec(line);
    if (heading) {
      current = { date: heading[1], items: [] };
      entries.push(current);
      lastItem = null;
      continue;
    }
    if (/^#\s+/.test(line)) continue;
    if (!current) continue;

    const topBullet = /^[-*]\s+(.+)$/.exec(line);
    if (topBullet) {
      lastItem = { text: stripMarkdown(topBullet[1]), children: [] };
      current.items.push(lastItem);
      continue;
    }
    const nestedBullet = /^\s{2,}[-*]\s+(.+)$/.exec(line);
    if (nestedBullet && lastItem) {
      lastItem.children.push(stripMarkdown(nestedBullet[1]));
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed || !lastItem) continue;
    if (/^#{3,}\s+/.test(trimmed)) continue;
    const text = stripMarkdown(trimmed);
    if (!text) continue;
    if (lastItem.children.length) lastItem.children[lastItem.children.length - 1] += ` ${text}`;
    else lastItem.text += ` ${text}`;
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

function formatEntryDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  return `${match[1]}년 ${Number(match[2])}월 ${Number(match[3])}일`;
}

export function openUpdatesModal(): void {
  const entries = parseUpdatelog(updatelogRaw);
  const timeline = el('ol', { class: 'timeline', 'aria-label': '날짜별 업데이트 기록' });

  if (!entries.length) {
    timeline.appendChild(el('li', { class: 'timeline-empty' }, '아직 기록된 업데이트가 없어요.'));
  }

  for (const entry of entries) {
    const items = el('ul', { class: 'timeline-items' });
    for (const item of entry.items) {
      const li = el('li', {}, item.text);
      if (item.children.length) {
        const sub = el('ul', { class: 'timeline-subitems' });
        for (const child of item.children) sub.appendChild(el('li', {}, child));
        li.appendChild(sub);
      }
      items.appendChild(li);
    }
    timeline.appendChild(
      el('li', { class: 'timeline-entry' }, [
        el('div', { class: 'timeline-date' }, [
          el('time', { datetime: entry.date }, formatEntryDate(entry.date)),
        ]),
        items,
      ]),
    );
  }

  const handle = openModal({
    title: '업데이트 내역',
    size: 'lg',
    content: el('div', { class: 'updates-modal' }, [
      el('p', { class: 'modal-lead' }, [
        '처음 만든 날부터 지금까지, 만화 신문 편집국이 어떻게 바뀌었는지 시간순으로 모았어요.',
      ]),
      timeline,
    ]),
    footer: el(
      'button',
      { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } },
      [icon('check'), '닫기'],
    ),
  });
}
