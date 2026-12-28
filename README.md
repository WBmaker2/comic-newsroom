# 만화 신문 편집국 (Comic Newsroom)

짧은 뉴스·교내 소식을 읽고 **사실과 의견을 확인한 뒤 3~6컷 만화로 다시 표현해** ‘오늘의 만화 신문’ 한 장을 완성하는 미디어 리터러시 창작 앱입니다.

- 서버·API·AI·외부 폰트·CDN 없이 브라우저에서만 동작하는 정적 PWA
- 계정·실명·연락처를 받지 않으며, 작품과 소식은 기기에만 저장
- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- 설계 문서: [`docs/design/comic-newsroom.md`](docs/design/comic-newsroom.md)
- 1차 구현계획: [`docs/implementation-plan.md`](docs/implementation-plan.md)
- 2차 개선계획: [`docs/improvement-plan.md`](docs/improvement-plan.md)
- 기기·교실 QA 체크리스트: [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md) (앱 홈의 ‘업데이트 내역’에서도 시간순으로 볼 수 있음)

## 주요 기능

### 소식과 확인 퀴즈

- **오늘의 소식**: 로컬 날짜 해시로 내장 예시 소식 12개 중 하나를 골라 보여 줍니다.
- **내장 예시 소식 12개**: 학교·생활·환경·과학·디지털·문화 분야 각 2개. 모두 가상의 예시이며 실제 기사·인물·기관명이 아닙니다. 모든 예시 카드와 인쇄물에 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 표시됩니다.
- **내 소식 직접 넣기**: 제목·3줄 요약·출처·확인 문장·해설을 넣어 최대 20개까지 저장합니다. 허구·예시 소식은 확인 체크가 필수이고, 공개 자료의 실제 소식은 출처가 필수입니다. 이메일·휴대전화·주민등록번호 형태가 들어가면 저장을 막습니다. 내 소식 팩 이름도 바꿀 수 있습니다.
- **사실/의견 확인 퀴즈**: 문장 하나를 고르면 정답 여부와 관계없이 해설을 보여 주고, ‘다시 생각해 보기’로 접을 수 있습니다. 점수는 저장하지 않으며 ‘건너뛰고 만화 그리기’도 가능합니다(출처 표시는 유지).
- **뉴스 팩 JSON 가져오기/내보내기**: 교사가 만든 소식 묶음(최대 30개)을 검증해 가져오고 내보냅니다.

### 만화 편집기

- **템플릿 6종**: 3컷 가로, 4컷 2×2, 6컷 3×2, 큰컷+작은컷 2, 세로 4컷, 1컷 포스터. A4 세로(210:297) 페이지 좌표계와 여백·머리말·출처 띠·칸 간격을 자동 계산합니다.
- **작성 중 템플릿 바꾸기**: ‘작업’ 탭에서 템플릿을 바꿔도 기존 칸의 요소는 그대로 남습니다. 칸이 늘면 빈 칸이 뒤에 추가되고, 줄면 남는 요소를 마지막 칸에 모읍니다(한 칸 40개 초과 시 변경 거부).
- **요소**
  - 스틱맨: 8포즈(서기·걷기·놀람·웃기·화남·가리키기·앉기·달리기), 6표정, 좌우 반전
  - 말풍선: 말풍선·생각 풍선·외침 풍선, 꼬리 4방향 + 가까운 스틱맨을 따라가는 자동 꼬리, 긴 글은 2~3줄에 맞게 폭·높이 자동 균형, 개별 글자 크기, 세로쓰기
  - 자막 상자: 위/아래, 자동 줄바꿈·자동 높이 확장, 개별 글자 크기, 세로쓰기
  - 소품 12종: 나무·집·책상·칠판·버스·컵·책·노트북·시계·화분·우산·농구공
  - 효과 10종: 효과선·별·물음표·느낌표·땀방울·하트·돈·비·해·반짝임
  - 칸 배경 10종: 흰색·미색·연회색, 점·대각선·물결 무늬, 봄·여름·가을·겨울 계절 배경
- **편집**: 요소 선택·드래그 이동, 모서리 크기 조절, 회전(15° 스냅), 10단위 격자·중앙 가이드 스냅(화면 10px, Shift+드래그로 잠시 끄기), 맨 앞/뒤 순서, 복제, 삭제, Undo/Redo 20단계. 새 요소는 기존 요소와 겹치지 않는 빈 자리에 자동으로 놓입니다.
- **다중 선택과 그룹 편집**: 요소 목록이나 캔버스에서 `Shift/Ctrl/⌘+클릭`으로 같은 칸의 요소를 여러 개 고릅니다. 선택 묶음 전체를 함께 이동·복제·삭제·복사/붙여넣기하고, 왼쪽/가운데/오른쪽/위/중간/아래 정렬과 가로·세로 균등 배분을 할 수 있습니다.
- **접근성 편집 패널**: 요소 목록(`aria-selected`), 속성 숫자 입력(X·Y·너비·높이·회전), 방향키 1칸·Shift+방향키 10칸 이동, `Ctrl/⌘+A` 전체 선택, `Ctrl/⌘+C`·`V` 복사/붙여넣기, `[`·`]` 순서 이동, `PageUp/PageDown` 칸 이동, ‘속성 편집으로’ 초점 이동 버튼
- **집중 모드**: 좁은 화면에서 도구·요소 목록을 숨기고 캔버스를 넓게 보여 줍니다.
- **편집 기록과 복원 지점**: ‘요소 추가’, ‘텍스트 입력’, ‘요소 정렬’ 같은 이름이 붙은 최근 20단계 기록에서 원하는 단계로 한 번에 되돌아갑니다. 자동 저장이 성공할 때마다 최근 3개의 복원 지점을 15초 간격으로 남기며, ‘지금 복원 지점 저장’으로 바로 만들 수도 있습니다.
- **사실/상상 표시**: 요소와 칸에 `사실`(진한 채움)·`상상`(밝은 테두리) 배지를 붙일 수 있고, 태그가 하나라도 있으면 미리보기·인쇄물 아래 출처 띠에 범례가 붙습니다.
- **스토리보드 메모**: 칸마다 누가·어디서·무엇을·왜를 적어 두면 편집 화면 칸 모서리에 작은 점으로 표시됩니다. 메모는 JSON·컷 카드에 저장되고 인쇄물에는 나오지 않습니다.
- **모둠 컷 카드**: 한 칸을 JSON 컷 카드로 내보내고 다른 작품의 칸에 가져와 배경·요소·태그·메모를 한 번에 바꿉니다.
- **관점 비교 전시**: 저장한 작품 두 개를 나란히 놓고 A/B를 맞바꿔 보며 비교 질문으로 이야기합니다.
- **머리말**: 제호(기본 ‘오늘의 만화 신문’), 오늘 날짜, 소식 제목, 부제, 작가 별명(선택)
- **자동 저장**: 1초 디바운스, 프로젝트 최대 10개(11번째는 가장 오래된 작품 정리 확인), 텍스트 입력은 500ms 단위로 히스토리 병합. 저장이 실패하면 ‘다시 시도’ 버튼으로 바로 재시도합니다.

### 미리보기·저장·인쇄

- **미리보기**: 편집 핸들·격자 없이 최종 페이지를 보여 주고, 150dpi/300dpi PNG 해상도와 흑백 미리보기를 고를 수 있습니다.
- **PNG 저장**: 150dpi 1240×1754(기본) 또는 300dpi 2480×3508, 파일명 `comic-news_{YYYYMMDD}.png`. 편집 화면·미리보기·PNG가 같은 SVG 렌더러를 씁니다.
- **글로 보기**: 만화의 제목·칸별 요소와 대사·자막을 글 설명으로 보여 주고 복사할 수 있습니다.
- **인쇄 / PDF**: A4 세로 1장, `@page { size: A4 portrait; margin: 0 }`. 화면 UI는 인쇄에서 숨겨지고, 고대비 테두리 설정이 인쇄 만화에도 적용됩니다.
- **작품 JSON 가져오기/내보내기**: `{ format: "comic-newsroom", version: 1, ... }`, 최대 1MB, 스키마 검증 실패 시 전체 거부·이유 안내.
- **컷 카드 JSON**: `{ format: "comic-newsroom-cut", version: 1, ... }`, 최대 500KB. 형식이 다르거나 40개를 넘으면 거부합니다.
- **전체 백업 JSON**: 작품·뉴스 팩·설정을 `{ format: "comic-newsroom-backup", version: 1, ... }` 파일 하나(최대 5MB)로 저장하고 다른 기기에서 복원합니다. 복원 전 확인을 거쳐 기존 데이터를 교체합니다.

### 수업 도구와 설정

- **교사용 40분 수업 가이드**: 소식 읽기 5분 → 사실·의견 5분 → 템플릿·스케치 10분 → 제작 15분 → 전시·감상 5분, 발표 질문, 안전 수칙, 자기 점검
- **학급 만화 신문 벽보 인쇄 키트**: 4×2(8장)·3×2(6장)·2×1(2장) 배치를 고르고, 배치에 맞는 A4 안내서와 배치도를 인쇄합니다. 학급 제목 현수막(A4 1장)과 동료 피드백 카드(칸마다 ‘칭찬 한 가지’·‘질문 한 가지’, A4 1장에 4장)도 인쇄합니다.
- **이야기 프롬프트 카드**: 관찰자·당사자·반대 입장·미래의 시선·기록자·사물/동물의 시선 6가지 관점 질문
- **설정**: 글자 크기 3단계, 모션 줄이기, 고대비 테두리, 전체 백업 내보내기/가져오기, 데이터 전체 삭제(2차 확인), 도움말·라이선스 안내
- **PWA**: 첫 방문 뒤 오프라인에서도 전체 기능 동작. 런타임 외부 요청 0건, 빌드 산출물에 엄격한 CSP 적용. 새 버전이 준비되면 ‘새 버전이 준비됐어요’ 배너로 알려 줍니다.

## 실행과 빌드

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev          # 개발 서버
npm run build        # 프로덕션 빌드 (CSP 메타 태그·서비스 워커 자동 생성)
npm run preview      # 빌드 미리보기
```

### 검증 명령

```bash
npm run validate:news   # 내장 예시 뉴스 팩 12개 검증
npm run typecheck       # TypeScript 검사
npm test                # Vitest 단위 테스트 (10개 파일, 148개)
npm run build           # 빌드 (dist/sw.js, CSP 포함)
npm run test:e2e        # Playwright E2E 15개 시나리오
```

- `npm run test:e2e`는 Playwright 브라우저가 필요합니다. 처음 한 번 `npx playwright install chromium`을 실행하세요. 테스트는 49322 포트에 별도 미리보기 서버를 띄웁니다.
- 빌드 크기(2026-12-28 2차 개선 기준): 초기 전송량 gzip 약 102KB(JS 85.7KB + CSS 14.9KB + HTML 0.9KB)로 목표 160KB 이하입니다.

## 폴더 구조

```text
comic-newsroom/
├── index.html, vite.config.ts, playwright.config.ts, vitest.config.ts
├── public/ (manifest.webmanifest, icons/*.png, favicon.svg)
├── scripts/validate-news.mjs
├── .github/workflows/ (deploy.yml — Pages 배포, e2e.yml — Playwright E2E)
├── src/
│   ├── main.ts
│   ├── app/ (router, store, data, context — 해시 라우터·편집 상태·저장소 연결)
│   ├── domain/ (types, labels, news, templates, layout, elements, history, project, prompt-cards)
│   ├── render/ (comic-svg, figure, props, text-wrap, thumbnails, svg — 공용 SVG 렌더러)
│   ├── editor/ (pointer, keyboard, inspector)
│   ├── export/ (png, print, project-json, news-pack, cut-card, backup, wall-guide, feedback-cards, download)
│   ├── storage/ (idb, snapshots, local — IndexedDB v3·복원 지점·설정)
│   ├── data/ (example-news.json, sample-project.ts)
│   ├── ui/ (home, news-card, check-quiz, template-picker, editor, toolbar, element-list, preview, custom-news, settings, help, updates, classroom, prompt-cards, template-change, storyboard, history-panel, snapshots, transcript, exhibition, …)
│   └── styles/ (main.css, print.css)
├── tests/unit/ (10개 파일, 148개 테스트)
├── tests/e2e/comic-newsroom.spec.ts (15개 시나리오)
└── docs/ (design, implementation-plan, improvement-plan, QA-CHECKLIST, UPDATELOG)
```

## 개인정보·콘텐츠 안전

- 계정·이메일·전화번호를 받지 않습니다. 작가 이름은 선택 별명(최대 12자)만 쓰며, 내 소식·머리말·말풍선·자막·현수막 제목에 이메일·휴대전화·주민등록번호 형태가 들어가면 저장·입력을 막습니다.
- 모든 사용자 입력은 `textContent`/SVG `<text>`로만 렌더링하고 길이 제한·제어문자 제거를 적용합니다.
- 내장 예시 소식은 모두 가상이며 실제 기사가 아닙니다. 예시 소식이 보이는 카드·퀴즈·템플릿·편집물·프로젝트 목록·인쇄물에는 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 함께 표시됩니다.
- 작품과 소식은 브라우저의 기기 저장소에만 보관되며 외부로 전송되지 않습니다. 복원 지점도 같은 기기 저장소에 최근 3개만 남습니다. 공용 기기에서는 설정의 ‘데이터 전체 삭제’로 정리하세요.
- 빌드 산출물 CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`

## 배포

- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- `vite.config.ts`의 `base: './'`로 하위 경로(GitHub Pages 프로젝트 페이지)에 배포합니다.
- `.github/workflows/deploy.yml`은 `main` 브랜치에 푸시하면 소식 검증 → 타입 검사 → 단위 테스트 → 빌드 후 GitHub Pages에 자동 배포합니다. 저장소 Settings → Pages → Source는 **GitHub Actions**로 설정되어 있습니다.
- `.github/workflows/e2e.yml`은 `main` 푸시·Pull Request·수동 실행 때 Playwright Chromium을 설치해 `npm run test:e2e`를 실행합니다. 실패하면 `test-results/`와 `playwright-report/`를 아티팩트로 올립니다. 배포 워크플로와는 분리되어 있습니다.
- 서비스 워커는 `dist/sw.js`로 빌드되며, 내비게이션 요청은 네트워크 우선(오프라인 시 캐시)으로 처리해 새 버전이 바로 반영됩니다.

## 라이선스·활용

수업과 학습 목적으로 자유롭게 활용할 수 있는 교육용 앱입니다. 앱의 모든 그림(스틱맨·소품·효과·배경·아이콘)과 예시 소식은 이 앱을 위해 직접 만들었으며 외부 이미지·폰트·아이콘 세트를 포함하지 않습니다.
