import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

const SHORTCUTS: Array<[string, string]> = [
  ['방향키', '선택한 요소를 1칸(1%)씩 움직여요'],
  ['Shift + 방향키', '선택한 요소를 10칸(10%)씩 움직여요'],
  ['Shift + 드래그', '드래그하는 동안 격자·중앙 스냅을 잠시 꺼요'],
  ['Ctrl/⌘ + Z', '되돌리기 (최대 20단계)'],
  ['Shift + Ctrl/⌘ + Z 또는 Ctrl + Y', '다시 실행'],
  ['Ctrl/⌘ + D', '선택한 요소 복제'],
  ['Delete 또는 Backspace', '선택한 요소 삭제'],
  ['Esc', '선택 해제, 열린 창 닫기'],
];

export function openHelpModal(): void {
  const shortcuts = el('dl', { class: 'shortcut-list' });
  for (const [keys, description] of SHORTCUTS) {
    shortcuts.appendChild(
      el('div', { class: 'shortcut-row' }, [
        el('dt', {}, el('kbd', {}, keys)),
        el('dd', {}, description),
      ]),
    );
  }

  const handle = openModal({
    title: '도움말',
    size: 'lg',
    content: el('div', { class: 'help-modal' }, [
      el('section', { class: 'help-section' }, [
        el('h3', {}, '만화 신문을 만드는 순서'),
        el('ol', { class: 'help-steps' }, [
          el('li', {}, [el('strong', {}, '소식을 골라요. '), '오늘의 소식이나 다른 예시 소식, 내가 직접 넣은 소식을 읽어요.']),
          el('li', {}, [el('strong', {}, '사실과 의견을 확인해요. '), '문장 하나를 사실이나 의견으로 골라 해설을 읽어요. 건너뛰어도 출처는 만화 아래에 남아요.']),
          el('li', {}, [el('strong', {}, '템플릿을 골라요. '), '3컷부터 6컷, 1컷 포스터까지 여섯 가지 레이아웃이 있어요.']),
          el('li', {}, [el('strong', {}, '칸을 채우고 완성해요. '), '스틱맨·말풍선·자막·소품·효과를 넣고 미리보기에서 PNG나 인쇄로 저장해요.']),
        ]),
      ]),
      el('section', { class: 'help-section' }, [
        el('h3', {}, '편집기 단축키'),
        shortcuts,
      ]),
      el('section', { class: 'help-section' }, [
        el('h3', {}, '안전하게 쓰는 방법'),
        el('ul', { class: 'help-list' }, [
          '친구나 선생님의 실명, 전화번호, 이메일, 확인되지 않은 소문은 적지 않아요.',
          '내장된 예시 소식은 모두 가상의 이야기예요. 화면과 인쇄물에 “예시 소식 · 실제 기사가 아닙니다”가 붙어요.',
          '작품과 내 소식은 이 기기의 브라우저에만 저장되고 외부로 전송되지 않아요.',
          '공용 기기에서는 설정의 “데이터 전체 삭제”로 흔적을 정리해 주세요.',
        ]),
      ]),
      el('section', { class: 'help-section' }, [
        el('h3', {}, '인쇄·저장 팁'),
        el('ul', { class: 'help-list' }, [
          'PNG 저장은 1240×1754 크기의 그림 파일로 내려받아요.',
          '인쇄 대화상자에서 용지 A4 세로, 여백 없음, 배경 그래픽 켜기를 고르면 한 장에 꼭 맞아요.',
          '흑백 인쇄에서도 말풍선과 자막 상자는 선과 명도로 구분되도록 만들었어요.',
        ]),
      ]),
    ]),
    footer: [
      el(
        'a',
        { class: 'btn btn--outline', href: '#/classroom', on: { click: () => handle.close() } },
        [icon('book'), '수업 가이드 보기'],
      ),
      el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
    ],
  });
}
