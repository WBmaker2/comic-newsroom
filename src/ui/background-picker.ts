import type { PanelBackground } from '../domain/types';
import { BACKGROUND_OPTIONS } from '../domain/labels';
import { backgroundKey } from '../domain/elements';
import { backgroundPreviewSvg } from '../render/props';
import { el } from './dom';

/** 칸 배경 10종(단색 3·패턴 3·계절 4)을 고르는 공용 격자. */
export function createBackgroundPicker(
  current: PanelBackground,
  onSelect: (background: PanelBackground) => void,
  ariaLabel = '칸 배경 고르기',
): HTMLElement {
  const currentKey = backgroundKey(current);
  const wrapper = el('div', { class: 'bg-picker', role: 'group', 'aria-label': ariaLabel });
  for (const option of BACKGROUND_OPTIONS) {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'bg-option',
        'aria-pressed': String(option.key === currentKey),
        title: option.label,
        dataset: {
          bgKey: option.key,
          testid: `bg-${option.key.replace(':', '-')}`,
        },
        on: { click: () => onSelect(option.value) },
      },
      [
        el('span', { class: 'bg-swatch', 'aria-hidden': 'true' }, [backgroundPreviewSvg(option.value)]),
        el('span', { class: 'bg-label' }, option.label),
      ],
    );
    wrapper.appendChild(button);
  }
  return wrapper;
}
