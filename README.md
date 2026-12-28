# 만화 신문 편집국 (Comic Newsroom)

짧은 뉴스·교내 소식을 읽고 **사실과 의견을 확인한 뒤 3~6컷 만화로 다시 표현해** ‘오늘의 만화 신문’ 한 장을 완성하는 미디어 리터러시 창작 앱입니다.

- 서버·API·AI·외부 폰트·CDN 없이 브라우저에서만 동작하는 정적 PWA
- 계정·실명·연락처를 받지 않으며, 작품과 소식은 기기에만 저장
- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- 설계 문서: [`docs/design/comic-newsroom.md`](docs/design/comic-newsroom.md)
- 구현계획: [`docs/implementation-plan.md`](docs/implementation-plan.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md) (앱 홈의 ‘업데이트 내역’에서도 시간순으로 볼 수 있음)

## 주요 기능

### 소식과 확인 퀴즈

- **오늘의 소식**: 로컬 날짜 해시로 내장 예시 소식 12개 중 하나를 골라 보여 줍니다.
- **내장 예시 소식 12개**: 학교·생활·환경·과학·디지털·문화 분야 각 2개. 모두 가상의 예시이며 실제 기사·인물·기관명이 아닙니다. 모든 예시 카드와 인쇄물에 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 표시됩니다.
- **내 소식 직접 넣기**: 제목·3줄 요약·출처·확인 문장·해설을 넣어 최대 20개까지 저장합니다. 허구·예시 소식은 확인 체크가 필수이고, 공개 자료의 실제 소식은 출처가 필수입니다. 이메일·휴대전화·주민등록번호 형태가 들어가면 저장을 막습니다.
- **사실/의견 확인 퀴즈**: 문장 하나를 고르면 정답 여부와 관계없이 해설을 보여 주고, ‘다시 생각해 보기’로 접을 수 있습니다. 점수는 저장하지 않으며 ‘건너뛰고 만화 그리기’도 가능합니다(출처 표시는 유지).
- **뉴스 팩 JSON 가져오기/내보내기**: 교사가 만든 소식 묶음(최대 30개)을 검증해 가져오고 내보냅니다.

### 만화 편집기

- **템플릿 6종**: 3컷 가로, 4컷 2×2, 6컷 3×2, 큰컷+작은컷 2, 세로 4컷, 1컷 포스터. A4 세로(210:297) 페이지 좌표계와 여백·머리말·출처 띠·칸 간격을 자동 계산합니다.
- **요소**
  - 스틱맨: 8포즈(서기·걷기·놀람·웃기·화남·가리키기·앉기·달리기), 6표정, 좌우 반전
  - 말풍선: 말풍선·생각 풍선·외침 풍선, 꼬리 4방향, 자동 줄바꿈·자동 높이 확장, 개별 글자 크기, 세로쓰기
  - 자막 상자: 위/아래, 자동 줄바꿈·자동 높이 확장, 개별 글자 크기, 세로쓰기
  - 소품 12종: 나무·집·책상·칠판·버스·컵·책·노트북·시계·화분·우산·농구공
  - 효과 10종: 효과선·별·물음표·느낌표·땀방울·하트·돈·비·해·반짝임
  - 칸 배경 10종: 흰색·미색·연회색, 점·대각선·물결 무늬, 봄·여름·가을·겨울 계절 배경
- **편집**: 요소 선택·드래그 이동, 모서리 크기 조절, 회전(15° 스냅), 10단위 격자·중앙 가이드 스냅(화면 10px, Shift+드래그로 잠시 끄기), 맨 앞/뒤 순서, 복제, 삭제, Undo/Redo 20단계
- **접근성 편집 패널**: 요소 목록(`aria-selected`), 속성 숫자 입력(X·Y·너비·높이·회전), 방향키 1칸·Shift+방향키 10칸 이동, ‘속성 편집으로’ 초점 이동 버튼
- **머리말**: 제호(기본 ‘오늘의 만화 신문’), 오늘 날짜, 소식 제목, 부제, 작가 별명(선택)
- **자동 저장**: 1초 디바운스, 프로젝트 최대 10개(11번째는 가장 오래된 작품 정리 확인), 텍스트 입력은 500ms 단위로 히스토리 병합

### 미리보기·저장·인쇄

- **미리보기**: 편집 핸들·격자 없이 최종 페이지를 보여 줍니다.
- **PNG 저장**: 1240×1754, 파일명 `comic-news_{YYYYMMDD}.png`. 편집 화면·미리보기·PNG가 같은 SVG 렌더러를 씁니다.
- **인쇄 / PDF**: A4 세로 1장, `@page { size: A4 portrait; margin: 0 }`. 화면 UI는 인쇄에서 숨겨집니다.
- **프로젝트 JSON 가져오기/내보내기**: `{ format: "comic-newsroom", version: 1, ... }`, 최대 1MB, 스키마 검증 실패 시 전체 거부·이유 안내.

### 수업 도구와 설정

- **교사용 40분 수업 가이드**: 소식 읽기 5분 → 사실·의견 5분 → 템플릿·스케치 10분 → 제작 15분 → 전시·감상 5분, 발표 질문, 안전 수칙, 자기 점검
- **학급 만화 신문 벽보 인쇄 키트**: A4 8장을 4열×2행으로 붙이는 안내서와 배치도 인쇄
- **이야기 프롬프트 카드**: 관찰자·당사자·반대 입장·미래의 시선·기록자·사물/동물의 시선 6가지 관점 질문
- **설정**: 글자 크기 3단계, 모션 줄이기, 데이터 전체 삭제(2차 확인), 도움말·라이선스 안내
- **PWA**: 첫 방문 뒤 오프라인에서도 전체 기능 동작. 런타임 외부 요청 0건, 빌드 산출물에 엄격한 CSP 적용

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
npm test                # Vitest 단위 테스트
npm run build           # 빌드 (dist/sw.js, CSP 포함)
npm run test:e2e        # Playwright E2E 11개 시나리오
```

- `npm run test:e2e`는 Playwright 브라우저가 필요합니다. 처음 한 번 `npx playwright install chromium`을 실행하세요. 테스트는 49322 포트에 별도 미리보기 서버를 띄웁니다.
- 빌드 크기(2026-12-28 기준): 초기 전송량 gzip 약 78KB(JS 64.5KB + CSS 12.8KB + HTML 0.9KB)로 목표 160KB 이하입니다.

## 폴더 구조

```text
comic-newsroom/
├── index.html, vite.config.ts, playwright.config.ts, vitest.config.ts
├── public/ (manifest.webmanifest, icons/*.png, favicon.svg)
├── scripts/validate-news.mjs
├── src/
│   ├── main.ts
│   ├── app/ (router, store, data, context — 해시 라우터·편집 상태·저장소 연결)
│   ├── domain/ (types, labels, news, templates, layout, elements, history, project, prompt-cards)
│   ├── render/ (comic-svg, figure, props, text-wrap, thumbnails, svg — 공용 SVG 렌더러)
│   ├── editor/ (pointer, keyboard, inspector)
│   ├── export/ (png, print, project-json, news-pack, wall-guide, download)
│   ├── storage/ (idb, local)
│   ├── data/ (example-news.json, sample-project.ts)
│   ├── ui/ (home, news-card, check-quiz, template-picker, editor, toolbar, element-list, preview, custom-news, settings, help, updates, classroom, prompt-cards, …)
│   └── styles/ (main.css, print.css)
├── tests/unit/ (9개 파일, 118개 테스트)
├── tests/e2e/comic-newsroom.spec.ts (11개 시나리오)
└── docs/ (design, implementation-plan, UPDATELOG)
```

## 개인정보·콘텐츠 안전

- 계정·이메일·전화번호를 받지 않습니다. 작가 이름은 선택 별명(최대 12자)만 쓰며, 내 소식·머리말·말풍선·자막에 이메일·휴대전화·주민등록번호 형태가 들어가면 저장·입력을 막습니다.
- 모든 사용자 입력은 `textContent`/SVG `<text>`로만 렌더링하고 길이 제한·제어문자 제거를 적용합니다.
- 내장 예시 소식은 모두 가상이며 실제 기사가 아닙니다. 예시 소식이 보이는 카드·퀴즈·템플릿·편집물·프로젝트 목록·인쇄물에는 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구가 함께 표시됩니다.
- 작품과 소식은 브라우저의 기기 저장소에만 보관되며 외부로 전송되지 않습니다. 공용 기기에서는 설정의 ‘데이터 전체 삭제’로 정리하세요.
- 빌드 산출물 CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`

## 배포

- 배포 주소: <https://wbmaker2.github.io/comic-newsroom/>
- `vite.config.ts`의 `base: './'`로 하위 경로(GitHub Pages 프로젝트 페이지)에 배포합니다.
- `.github/workflows/deploy.yml`은 `main` 브랜치에 푸시하면 소식 검증 → 타입 검사 → 단위 테스트 → 빌드 후 GitHub Pages에 자동 배포합니다. 저장소 Settings → Pages → Source는 **GitHub Actions**로 설정되어 있습니다.
- 서비스 워커는 `dist/sw.js`로 빌드되며, 내비게이션 요청은 네트워크 우선(오프라인 시 캐시)으로 처리해 새 버전이 바로 반영됩니다.

## 라이선스·활용

수업과 학습 목적으로 자유롭게 활용할 수 있는 교육용 앱입니다. 앱의 모든 그림(스틱맨·소품·효과·배경·아이콘)과 예시 소식은 이 앱을 위해 직접 만들었으며 외부 이미지·폰트·아이콘 세트를 포함하지 않습니다.
