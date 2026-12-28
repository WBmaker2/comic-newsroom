# 만화 신문 편집국 (Comic Newsroom)

짧은 뉴스·교내 소식을 읽고 **사실과 의견, 추측을 확인한 뒤 3~6컷 만화로 다시 표현해** ‘오늘의 만화 신문’ 한 장을 완성하는 미디어 리터러시 창작 앱입니다.

- 서버·API·AI·외부 폰트·CDN 없이 브라우저에서만 동작하는 정적 PWA
- 계정·실명·연락처를 받지 않으며, 작품과 소식은 기기에만 저장
- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- 설계 문서: [`docs/design/comic-newsroom.md`](docs/design/comic-newsroom.md)
- 1차 구현계획: [`docs/implementation-plan.md`](docs/implementation-plan.md) · 2차: [`docs/improvement-plan.md`](docs/improvement-plan.md) · 3차: [`docs/improvement-plan-v3.md`](docs/improvement-plan-v3.md)
- 교사용 활용 가이드: [`docs/teacher-guide.md`](docs/teacher-guide.md) · 빠른 시작 카드: [`docs/quick-start.md`](docs/quick-start.md)
- 기기·교실 QA 체크리스트: [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md)
- 변경 기록: [`CHANGELOG.md`](CHANGELOG.md) · 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md) (앱 홈의 ‘업데이트 내역’에서도 시간순으로 볼 수 있음)

## 주요 기능

### 소식과 확인 퀴즈

- **오늘의 소식**: 로컬 날짜 해시로 내장 예시 소식 14개 중 하나를 골라 보여 줍니다.
- **내장 예시 소식 14개**: 학교·생활·환경·과학·디지털·문화 분야 각 2개 이상. 모두 가상의 예시이며 실제 기사·인물·기관명이 아닙니다. 모든 예시 카드와 인쇄물에 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 표시됩니다. 같은 사건을 다르게 쓴 **두 시선 짝 기사 2쌍**, 학년 구분(3~4 / 5~6학년), 낱말 풀이, 기사별 확인 문항 2개가 들어 있습니다.
- **사실·의견·추측 확인 퀴즈**: 문장 하나를 고르면 정답 여부와 관계없이 해설을 보여 주고, 추가 확인 문항까지 이어서 풉니다. ‘다시 생각해 보기’와 ‘건너뛰고 만화 그리기’도 가능합니다(점수 저장 없음).
- **내 소식 직접 넣기**: 제목·3줄 요약·출처·확인 문항(추가 문항 최대 2개)·학년 구분을 넣어 최대 20개까지 저장합니다. 수정·복제·삭제와 팩 이름·설명·만든 사람·날짜 편집, 팩 JSON 가져오기(합치기/바꾸기)를 지원합니다.
- **뉴스 팩 JSON 가져오기/내보내기**: 교사가 만든 소식 묶음(최대 30개)을 검증해 가져오고 내보냅니다.

### 만화 편집기

- **템플릿 9종**: 기본 6종(3컷 가로, 4컷 2×2, 6컷 3×2, 큰컷+작은컷 2, 세로 4컷, 1컷 포스터)과 추가 3종(4컷 세로 흐름, 2컷 나란히, 제목 + 2단). 템플릿 고르기 화면에서 ‘추가 템플릿 보기’로 펼칩니다.
- **수업 모드**: 설정에서 켜면 꼭 필요한 도구 6개와 5단계 체크리스트, 처음 사용 안내만 보여 줍니다. ‘자세히 보기’로 언제든 모든 도구를 켭니다.
- **요소**
  - 스틱맨: 9포즈(서기·걷기·놀람·웃기·화남·가리키기·앉기·달리기·손 흔들기), 7표정(무표정·웃음·놀람·화남·걱정·윙크·졸림), 좌우 반전
  - 말풍선: 말풍선·생각 풍선·외침 풍선, 꼬리 4방향 + 가까운 스틱맨을 따라가는 자동 꼬리, 긴 글은 2~3줄에 맞게 폭·높이 자동 균형, 개별 글자 크기, 세로쓰기
  - 자막 상자: 위/아래, 자동 줄바꿈·자동 높이 확장, 개별 글자 크기, 세로쓰기
  - 소품 16종: 나무·집·책상·칠판·버스·컵·책·노트북·시계·화분·우산·농구공 + 급식판·사물함·태블릿·방송 마이크
  - 효과 10종: 효과선·별·물음표·느낌표·땀방울·하트·돈·비·해·반짝임
  - 칸 배경 10종: 흰색·미색·연회색, 점·대각선·물결 무늬, 봄·여름·가을·겨울 계절 배경
- **편집**: 요소 선택·드래그 이동, 모서리 크기 조절(큰 손가락 핸들), 회전(15° 스냅), 10단위 격자·중앙 가이드 스냅, 다른 요소와의 정렬 스냅 가이드, Shift+드래그로 스냅 잠시 끄기, 맨 앞/뒤 순서, 복제, 삭제, Undo/Redo 20단계. 새 요소는 겹치지 않는 자리에 자동으로 놓입니다.
- **다중 선택과 그룹 편집**: `Shift/Ctrl/⌘+클릭`이나 `Ctrl/⌘+A`로 같은 칸의 요소를 여러 개 골라 함께 이동·복제·삭제·복사/붙여넣기하고, 6가지 정렬과 가로·세로 균등 배분을 합니다. `[`·`]` 순서 이동, `PageUp/PageDown` 칸 이동.
- **편집 편의**: 캔버스 확대·축소(80~200%, 두 손가락 핀치), 다른 요소 정렬 가이드, 요소를 길게 눌러 빠른 메뉴(복제·앞으로·뒤로·삭제), 도구를 캔버스로 끌어다 놓기, 요소 잠금·숨기기, 요소 목록에서 끌어서 레이어 순서 바꾸기, 요소 두 번 눌러 글 입력란으로 이동.
- **집중 모드**: 좁은 화면에서 도구·요소 목록을 숨기고 캔버스를 넓게 보여 줍니다.
- **편집 기록과 복원 지점**: 이름이 붙은 최근 20단계 기록, 최근 3개 복원 지점(15초 간격, 썸네일 포함, 수동 저장 가능).
- **사실·의견·상상 표시와 근거 메모**: 요소·칸에 `사실`(진한 채움)·`의견`(노란 채움)·`상상`(밝은 테두리) 배지를 붙이고, 근거 메모(60자 이하)를 적으면 미리보기·인쇄물 아래 범례와 글 설명에 함께 나옵니다.
- **스토리보드 메모·모둠 컷 카드·관점 비교 전시**: 칸별 누가·어디서·무엇을·왜, 한 칸을 JSON 컷 카드로 주고받기, 두 작품 나란히 비교(같은 사건 짝 기사면 비교 질문 추가).
- **발표 모드**: 작품을 전체 화면으로 한 장씩 보여 주고 1분 타이머·이전/다음·비교 질문을 제공합니다. 점수·순위는 기록하지 않습니다.
- **자동 저장**: 1초 디바운스, 프로젝트 최대 10개, 저장 실패 시 ‘다시 시도’, 같은 작품을 두 탭에서 열면 잠금 안내·읽기 전용 보호.

### 미리보기·저장·인쇄

- **미리보기**: 편집 핸들·격자 없이 최종 페이지를 보여 주고, 150dpi/300dpi PNG 해상도, 흑백 미리보기, A3 인쇄, 내보내기 전 자기 점검 루브릭을 제공합니다.
- **PNG 저장**: 150dpi 1240×1754(기본) 또는 300dpi 2480×3508. SVG 벡터 저장도 가능합니다.
- **파일 이름**: 설정에 따라 `만화신문_제목[_별명]_YYYYMMDD.ext` 또는 짧은 `comic-news_YYYYMMDD` 형식을 씁니다.
- **글로 보기**: 만화의 제목·칸별 요소·대사·자막·근거 메모를 글 설명으로 보여 주고, 눈으로 보기 어려운 친구를 위한 설명글을 편집·저장해 `.txt`로 내보냅니다. 저장한 설명글은 만화 SVG의 접근성 설명으로도 쓰입니다.
- **인쇄 / PDF**: A4 세로 1장(또는 A3), `@page` 크기 자동. 화면 UI는 인쇄에서 숨겨지고 고대비 테두리 설정이 인쇄 만화에도 적용됩니다.
- **작품 JSON·컷 카드·전체 백업**: 프로젝트 JSON(1MB), 컷 카드(500KB, 다른 칸으로 합치기), 전체 백업(5MB, 작품·뉴스 팩·설정).
- **우리 반 만화 신문(작품집)**: 표지·차례·작품 페이지(1편·2편·4편 배치)·뒤표지를 A4 여러 장으로 인쇄합니다. 작품 묶음 파일(5MB)로 선택 작품을 내보내거나 기존 작품에 합칩니다.

### 수업 도구와 설정

- **수업안 4종**: 40분 기본, 80분 2차시, 모둠 1기기, 저학년. 수업 흐름·질문·성취기준·교사 팁이 바뀌고 A4 1장으로 인쇄합니다.
- **수업 팩**: 내 소식 팩·기본 템플릿·현수막 제목·평가 기준을 `.json`(최대 1MB) 하나로 내보내고 가져와 적용합니다.
- **벽보 키트**: 4×2·3×2·2×1 배치 가이드, 학급 제목 현수막, 동료 피드백 카드, 모둠 역할 카드(기자·화가·편집자·발표자) 인쇄.
- **이야기 프롬프트 카드**: 6가지 관점 질문.
- **설정**: 글자 크기 3단계, 모션 줄이기, 고대비 테두리, 수업 모드, 파일 이름 설정, 저장 공간 사용량·영속 저장 요청·마지막 백업 시각, 전체 백업/가져오기, 수업 종료 정리 마법사, 데이터 전체 삭제, 앱 버전(1.1.0).
- **PWA**: 첫 방문 뒤 오프라인에서도 전체 기능 동작. 런타임 외부 요청 0건, 엄격한 CSP. 새 버전이 준비되면 ‘저장 후 새로고침’ 배너로 알려 줍니다.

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
npm run validate:news   # 내장 예시 뉴스 팩 14개 검증 (문항 28개·짝 기사 2쌍·학년·낱말 풀이)
npm run typecheck       # TypeScript 검사
npm test                # Vitest 단위 테스트 (11개 파일, 172개)
npm run build           # 빌드 (dist/sw.js, CSP 포함)
npm run test:e2e        # Playwright E2E 20개 시나리오 (Chromium)
npm run test:e2e:compat # Firefox·WebKit 호환 시나리오 (@compat)
```

- `npm run test:e2e`는 Playwright 브라우저가 필요합니다. 처음 한 번 `npx playwright install chromium`을 실행하세요. 테스트는 49322 포트에 별도 미리보기 서버를 띄웁니다.
- 빌드 크기(2026-12-29 3차 개선 기준): 초기 전송량 gzip 약 137KB(JS 118.9KB + CSS 17.3KB + HTML 0.9KB)로 목표 160KB 이하입니다. 성능 예산과 측정 방법은 [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md)를 참고하세요.

## 폴더 구조

```text
comic-newsroom/
├── index.html, vite.config.ts, playwright.config.ts, vitest.config.ts
├── CHANGELOG.md, README.md
├── public/ (manifest.webmanifest, icons/*.png, favicon.svg)
├── scripts/validate-news.mjs
├── .github/workflows/ (deploy.yml — Pages 배포, e2e.yml — Chromium 전체 + Firefox/WebKit 호환)
├── src/
│   ├── main.ts
│   ├── app/ (router, store, data, bridge, tab-lock, context)
│   ├── domain/ (types, labels, news, templates, layout, elements, history, project, prompt-cards, lesson-plans, version)
│   ├── render/ (comic-svg, figure, props, text-wrap, thumbnails, svg)
│   ├── editor/ (pointer, keyboard, inspector)
│   ├── export/ (png, print, project-json, news-pack, cut-card, backup, wall-guide, feedback-cards, role-cards, lesson-plan, lesson-pack, collection, portfolio, file-names, download)
│   ├── storage/ (idb, snapshots, safety, local)
│   ├── data/ (example-news.json, sample-project.ts)
│   ├── ui/ (home, news-card, check-quiz, template-picker, template-change, editor, toolbar, element-list, preview, transcript, custom-news, settings, help, updates, classroom, prompt-cards, storyboard, history-panel, snapshots, exhibition, presentation, collection, …)
│   └── styles/ (main.css, print.css)
├── tests/unit/ (11개 파일, 172개 테스트)
├── tests/e2e/ (comic-newsroom.spec.ts, compat.spec.ts, accessibility.spec.ts)
└── docs/ (design, implementation-plan, improvement-plan, improvement-plan-v3, teacher-guide, quick-start, QA-CHECKLIST, PERFORMANCE, UPDATELOG)
```

## 개인정보·콘텐츠 안전

- 계정·이메일·전화번호를 받지 않습니다. 작가 이름은 선택 별명(최대 12자)만 쓰며, 내 소식·머리말·말풍선·자막·근거 메모·설명글·현수막 제목·평가 기준에 이메일·휴대전화·주민등록번호 형태가 들어가면 저장·입력을 막습니다.
- 모든 사용자 입력은 `textContent`/SVG `<text>`로만 렌더링하고 길이 제한·제어문자 제거를 적용합니다.
- 내장 예시 소식은 모두 가상이며 실제 기사가 아닙니다. 예시 소식이 보이는 카드·퀴즈·템플릿·편집물·프로젝트 목록·인쇄물·작품집에 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 함께 표시됩니다.
- 작품과 소식은 브라우저의 기기 저장소에만 보관되며 외부로 전송되지 않습니다. 복원 지점도 같은 기기 저장소에 최근 3개만 남습니다. 공용 기기에서는 설정의 ‘데이터 전체 삭제’나 ‘수업 종료 정리 마법사’로 정리하세요.
- 빌드 산출물 CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`

## 배포

- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- `vite.config.ts`의 `base: './'`로 하위 경로(GitHub Pages 프로젝트 페이지)에 배포합니다.
- `.github/workflows/deploy.yml`은 `main` 브랜치에 푸시하면 소식 검증 → 타입 검사 → 단위 테스트 → 빌드 후 GitHub Pages에 자동 배포합니다. 저장소 Settings → Pages → Source는 **GitHub Actions**로 설정되어 있습니다.
- `.github/workflows/e2e.yml`은 `main` 푸시·Pull Request·수동 실행 때 Chromium 전체 E2E와 Firefox·WebKit 호환 시나리오(`@compat`)를 각각 실행합니다. 실패하면 진단 자료를 아티팩트로 올립니다. 배포 워크플로와는 분리되어 있습니다.
- 서비스 워커는 `dist/sw.js`로 빌드되며, 내비게이션 요청은 네트워크 우선(오프라인 시 캐시)으로 처리하고 오프라인 캐시는 `Vary` 헤더와 무관하게 자산을 찾습니다.

## 라이선스·활용

수업과 학습 목적으로 자유롭게 활용할 수 있는 교육용 앱입니다. 앱의 모든 그림(스틱맨·소품·효과·배경·아이콘)과 예시 소식은 이 앱을 위해 직접 만들었으며 외부 이미지·폰트·아이콘 세트를 포함하지 않습니다.
