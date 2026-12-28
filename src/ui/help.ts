import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

const SHORTCUTS: Array<[string, string]> = [
  ['방향키', '선택한 요소(또는 함께 고른 요소)를 1칸(1%)씩 움직여요'],
  ['Shift + 방향키', '선택한 요소를 10칸(10%)씩 움직여요'],
  ['Shift + 드래그', '드래그하는 동안 격자·중앙 스냅을 잠시 꺼요'],
  ['Shift/Ctrl(⌘) + 클릭', '같은 칸의 요소를 여러 개 함께 골라요'],
  ['Ctrl/⌘ + A', '지금 칸의 요소를 모두 골라요'],
  ['[ / ]', '선택 요소를 맨 뒤 / 맨 앞으로 보내요'],
  ['Ctrl/⌘ + C · Ctrl/⌘ + V', '선택 요소를 복사해 다른 칸에 붙여넣어요'],
  ['Ctrl/⌘ + D', '선택한 요소 복제'],
  ['Delete 또는 Backspace', '선택한 요소 삭제'],
  ['PageUp / PageDown', '이전 칸 / 다음 칸으로 이동해요'],
  ['Ctrl/⌘ + Z', '되돌리기 (최대 20단계, 편집 기록에서 한 번에 이동)'],
  ['Shift + Ctrl/⌘ + Z 또는 Ctrl + Y', '다시 실행'],
  ['Esc', '선택 해제, 빠른 메뉴·발표 모드 닫기'],
  ['요소 두 번 누르기', '말풍선·자막 글 입력란으로 바로 이동해요'],
  ['요소 목록 끌기', '레이어 순서를 바꿔요 (터치·마우스)'],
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
          el('li', {}, [el('strong', {}, '칸을 채우고 완성해요. '), '스틱맨·말풍선·자막·소품·효과를 넣고 사실·의견·상상 표시와 근거 메모를 붙여요. 미리보기에서 자기 점검을 한 뒤 150/300dpi PNG·SVG·A4/A3 인쇄로 저장해요.']),
          el('li', {}, [el('strong', {}, '함께 나누고 전시해요. '), '관점 비교 전시와 발표 모드로 작품을 크게 보여 주고, 작품 묶음을 모아 우리 반 만화 신문(작품집)으로 인쇄해요.']),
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
          'PNG 저장은 미리보기에서 150dpi(1240×1754)와 300dpi(2480×3508) 중 골라요. 기본값은 150dpi예요.',
          '말풍선을 새로 넣으면 꼬리가 가까운 스틱맨을 자동으로 따라가요. 원하는 방향이 있으면 속성에서 ‘꼬리 자동 맞춤’을 끄고 고르세요.',
          '인쇄 대화상자에서 용지 A4 세로, 여백 없음, 배경 그래픽 켜기를 고르면 한 장에 꼭 맞아요.',
          '‘작업’ 탭에서 템플릿 바꾸기, 스토리보드 메모, 만화 글로 보기, 편집 기록, 복원 지점, 관점 비교 전시를 열 수 있어요.',
          '설정의 ‘수업 모드’를 켜면 꼭 필요한 도구와 5단계 체크리스트만 보여 줘요. 처음에는 설정에서 수업 모드를 켜 보세요.',
          '설정의 ‘전체 백업’으로 작품·소식 팩·설정을 한 파일로 저장하거나 다른 기기에서 복원할 수 있고, ‘수업 종료 정리 마법사’로 공용 기기를 정리할 수 있어요.',
          '수업 가이드에서 수업안 4종·모둠 역할 카드·벽보·현수막·피드백 카드·수업 팩을 인쇄하거나 내보내요.',
          '같은 작품을 두 탭에서 열면 뒤에 연 탭에서 ‘이 탭에서 계속 편집’을 고르기 전까지 잠금 안내가 나와요.',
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
