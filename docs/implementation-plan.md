# 만화 신문 편집국 구현계획

> **For agentic workers:** 실행자는 `docs/design/comic-newsroom.md`를 기준 문서로 두고 이 계획의 작업을 순서대로 구현한다. 각 작업은 실패하는 테스트를 먼저 쓰고 통과시킨 뒤 다음 작업으로 넘어간다.

**Goal:** 짧은 소식을 읽고 사실·의견을 확인한 뒤, 3~6컷 만화 신문을 완성해 PNG·인쇄로 내보내는 오프라인 정적 웹 앱(PWA)을 만든다.

**Architecture:** Vite + Vanilla TypeScript + CSS만 사용한다. 순수 도메인 모듈(소식 검증·템플릿·텍스트 줄바꿈·요소·히스토리)이 데이터를 다루고, 하나의 SVG 렌더러가 편집·미리보기·PNG·인쇄를 모두 담당한다. 화면은 해시 라우터로 전환하며 IndexedDB에 작품·뉴스 팩을, localStorage에 설정만 저장한다. 외부 API·폰트·이미지·CDN·분석 도구는 쓰지 않는다.

**Tech Stack:** Vite, TypeScript(strict), Vanilla DOM/SVG, CSS, IndexedDB, Service Worker, Vitest, Playwright(스펙 작성), Node 검증 스크립트

**Spec:** `docs/design/comic-newsroom.md`

> **진행 상태 (2026-12-28):** 계획한 구현 작업을 모두 마쳤습니다. 소식 검증·타입 검사·단위 테스트 118개·프로덕션 빌드가 통과했고, 핵심 흐름·PNG·인쇄·오프라인·320px·키보드 전용 조작은 ego-browser로 확인했습니다. Playwright E2E 11개 시나리오는 스펙을 추가하고 `playwright test --list`로 로딩을 확인했습니다(브라우저 자동화는 작업 규칙에 따라 ego-browser로 수행). 실제 GitHub Pages 배포는 원격 저장소 연결 후 `.github/workflows/deploy.yml`로 진행합니다.

## Global Constraints

- 외부 요청 0건. 런타임에 뉴스 API·이미지 CDN·외부 폰트·분석 도구를 호출하지 않는다.
- CSP(빌드 산출물): `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`.
- 모든 사용자 텍스트는 `textContent`/SVG `<text>`로만 렌더한다. HTML·스크립트를 해석하지 않는다.
- 내장 예시 소식 12개는 모두 가상이며 실제 기사·인물·기관명을 쓰지 않는다. 예시 소식 카드와 인쇄물에는 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구를 표시한다.
- 계정·실명·연락처를 받지 않는다. 작가 이름은 선택 별명(≤12자)만 쓰고, 작품·소식은 기기에만 저장한다.
- 페이지 좌표계는 A4 비율 `210 × 297`, 여백 10, 머리말 34, 하단 출처 띠 12, 칸 간격 4, 칸 테두리 1.2. 사용 가능 영역은 `x=10, y=44, w=190, h=231`.
- 요소 좌표는 칸 기준 정규화 값(x, y, w, h: 0~100), 회전은 -180~180. 요소 상한은 칸당 40개·전체 100개.
- 말풍선 ≤80자, 자막 ≤100자, 제목 4~40자, 요약 3줄 각 10~60자, 출처 1~30자, 확인 문장 ≤70자, 해설 2~3문장 ≤180자.
- 자동 저장은 1초 디바운스, 프로젝트 최대 10개, Undo/Redo 20단계(메모리), 텍스트 히스토리 병합 500ms.
- PNG는 1240×1754, 파일명 `comic-news_{YYYYMMDD}.png`. 인쇄는 A4 세로 1장, `@page { size: A4 portrait; margin: 0 }`.
- 버튼 최소 44×44px, 키보드·스크린리더 조작 가능, 대비 4.5:1 이상, `prefers-reduced-motion`과 모션 줄이기 설정을 존중한다. 320px 폭에서 가로 스크롤이 없어야 한다.
- 초기 전송량(gzip) 160KB 이하. 빌드 전 `npm run validate:news && npm test && npm run build`를 통과한다.
- 모든 화면의 주요 다음 단계 버튼에는 `btn-pulse`로 안내하고 모션 줄이기에서 끈다.
- 홈(랜딩)에는 `업데이트 내역` 버튼과 모달을 두며, `docs/UPDATELOG.md`를 처음 제작일부터 시간순으로 보여준다.

## Review Focus

1. **빈 문자열·긴 한영 혼합 텍스트**: 말풍선/자막에 공백만 있거나 80~100자에 가까운 한글·영문·줄바꿈이 들어와도 줄바꿈과 자동 크기 계산이 무한 루프·NaN 없이 칸 안에 머물러야 한다. → `text-wrap.test.ts`, `elements.test.ts`
2. **10개 상한과 취소**: 작품이 이미 10개일 때 새 작품 생성·JSON 가져오기에서 확인을 취소하면 기존 작품이 그대로 남고, 확인하면 가장 오래된 작품 하나만 정리되어야 한다. → `storage.test.ts`, E2E
3. **악의적/손상된 JSON**: 1MB 초과, 잘못된 패널 수, 중복 ID, 알 수 없는 포즈·소품, 범위 밖 좌표, 40개 초과 요소가 든 프로젝트·뉴스 팩은 일부만 저장하지 않고 전체를 거부하며 이유를 보여줘야 한다. → `project-json.test.ts`, `news.test.ts`
4. **개인정보 패턴**: 내 소식의 어느 필드, 가져온 팩, 작가 별명에 이메일·전화번호·주민등록번호 형태가 있으면 저장을 막아야 하며, 날짜·일반 숫자는 오탐하지 않아야 한다. → `news.test.ts`, E2E
5. **포인터 경계·취소**: 회전·확대 상태에서 모서리를 끌거나 칸 밖으로 빼거나 `pointercancel`이 나도 좌표가 0~100 안에 남고, 히스토리에는 한 단계만 쌓여야 한다. → `elements.test.ts`, `history.test.ts`, ego-browser QA
6. **저장 실패**: IndexedDB 저장이 실패해도 편집은 계속되고, 요구된 저장 공간 부족 배너와 `저장 실패` 상태가 보이며, 다음 저장이 성공하면 배너가 사라져야 한다. → E2E(모의 저장 실패), 수동 QA

## 확정한 해석 (설계 문서의 모호한 부분)

- `checkSkipped`를 정식 필드명으로 쓴다(§4.6의 `showCheckSkipped`와 §6.1의 `checkSkipped`를 통합).
- 템플릿 `6컷 3×2`는 A4 세로에서 칸이 너무 좁아지지 않도록 **3줄 × 2열**(3행 2열)로 계산한다. `3컷 가로`는 가로로 긴 칸 3개를 위아래로 쌓고, `세로 4컷`은 세로로 긴 칸 4개를 나란히 둔다.
- 요소의 x·y·w·h는 모두 칸 기준 0~100 정규화 값이다. 그림(스틱맨·소품·효과)은 정규화 박스 안에서 종횡비를 유지해 맞추고(`preserveAspectRatio`), 기본 크기는 선택된 칸의 실제 크기를 이용해 페이지 단위(스틱맨 16×26 등)를 정규화 값으로 환산한다.
- 저장 디바운스는 비기능 요구와 §4.6에 맞춰 **1초**로 한다(§5.4의 300ms 문구보다 우선).
- 격자 스냅은 칸 정규화 좌표 10단위 격자와 중앙(50) 가이드에 대해 **화면 10px 이내**일 때 적용하고, Shift를 누른 채 끌면 잠시 끈다. 방향키는 1단위, Shift+방향키는 10단위 이동이다.
- 내 소식 입력은 `허구·예시` / `공개 자료의 실제 소식` 중 하나를 고르고 확인 체크박스를 필수로 한다. 예시는 `isExample: true`, 실제 소식은 출처 라벨 필수(`isExample: false`).
- PNG/인쇄는 `<foreignObject>` 없이 줄바꿈을 계산한 SVG `<text>/<tspan>`만 사용해 브라우저 간 결과 차이를 줄인다.
- Phase 2 확장까지 모두 구현한다: JSON 가져오기/내보내기, 8포즈·6표정·12소품·계절 배경 4종, 말풍선 자동 크기·꼬리 방향, 세로쓰기, 개별 글자 크기, 작품 제목·부제, 교사용 수업 가이드, 벽보 인쇄 키트, 이야기 프롬프트 카드.

## 파일 구조

```text
comic-newsroom/
├── index.html, package.json, vite.config.ts, playwright.config.ts, tsconfig.json
├── public/ (manifest.webmanifest, icons/*.png, favicon.svg)
├── scripts/validate-news.mjs
├── src/
│   ├── main.ts
│   ├── app/ (router.ts, store.ts, data.ts, settings.ts)
│   ├── domain/ (types.ts, labels.ts, news.ts, templates.ts, layout.ts, elements.ts, history.ts, project.ts, prompt-cards.ts)
│   ├── render/ (comic-svg.ts, figure.ts, props.ts, text-wrap.ts, svg.ts, thumbnails.ts)
│   ├── editor/ (pointer.ts, keyboard.ts, inspector.ts)
│   ├── export/ (png.ts, project-json.ts, news-pack.ts, print.ts, wall-guide.ts, download.ts)
│   ├── storage/ (idb.ts, local.ts)
│   ├── data/ (example-news.json, sample-project.ts)
│   ├── ui/ (dom.ts, icons.ts, modal.ts, toast.ts, site-header.ts, home.ts, news-card.ts, custom-news.ts, check-quiz.ts, template-picker.ts, editor.ts, toolbar.ts, element-list.ts, preview.ts, settings.ts, help.ts, updates.ts, classroom.ts, prompt-cards.ts, background-picker.ts)
│   └── styles/ (main.css, print.css)
├── tests/unit/*.test.ts, tests/e2e/comic-newsroom.spec.ts
└── docs/ (design/comic-newsroom.md, implementation-plan.md, UPDATELOG.md)
```

## 작업

### Task 1: 프로젝트 뼈대와 빌드·PWA 설정

**Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `public/manifest.webmanifest`, `public/icons/*`, `public/favicon.svg`, `src/main.ts`, `src/styles/main.css`, `src/styles/print.css`, `src/vite-env.d.ts`

**Interfaces:** `npm run dev`, `build`, `preview`, `typecheck`, `test`, `validate:news`; Vite 플러그인이 빌드 시 CSP 메타 태그와 `dist/sw.js`(앱 셸 precache 목록 포함)를 생성한다. `base: './'`로 하위 경로 배포를 지원한다.

- [x] Vite + TypeScript strict + Vitest 설정, `index.html`에 `#app`, `#print-root`, `#modal-root`, `#toast-root`를 둔다.
- [x] PNG 아이콘 192·512·180을 코드로 생성하고(외부 이미지 없음) manifest를 작성한다.
- [x] 빌드 플러그인: `transformIndexHtml`로 CSP 메타 추가, `closeBundle`에서 dist 파일 목록 기반 `sw.js` 생성.
- [x] `npm run build`와 `npm run typecheck`가 통과하는 빈 셸을 만든다.

### Task 2: 도메인 핵심 + 단위 테스트

**Files:** `src/domain/{types,labels,news,templates,layout,elements,history,project}.ts`, `src/render/text-wrap.ts`, `src/data/example-news.json`, `scripts/validate-news.mjs`, `tests/unit/{news,templates,elements,text-wrap,history}.test.ts`

**Interfaces (Produces):**
- `validateNewsItem(raw, opts?)`, `validateNewsPack(raw, opts?)`, `pickDailyNews(items, date)`, `containsPersonalPattern(text)`, `cleanText(text, maxLen)`, `sanitizeMultiline(text, maxLen)`
- `TEMPLATES`, `slotsForTemplate(id)`, `getTemplate(id)`, `isTemplateId(v)`
- `createElement(type, partial?, panel?)`, `clampToPanel(el, panel)`, `moveElement(el, dx, dy, panel)`, `resizeElementBox(box, handle, dx, dy, minW, minH)`, `snapBoxPosition(box, panel, threshold, step)`, `reorderZ(panel, id, dir)`, `duplicateElement(panel, id, panel?)`, `buildElementNames(project)`, `backgroundKey(bg)`, `parseBackgroundKey(key)`, `BACKGROUND_OPTIONS`
- `wrapBubbleText(text, maxCharsPerLine, maxTotalChars?)`, `wrapTextToWidth(text, maxWidth, fontSize, opts?)`, `bubbleRequiredHeight(...)`, `layoutBubbleText(...)`, `layoutCaptionText(...)`, `autoSizeElement(el, panel, opts?)`, `fitFontSize(text, maxWidth, base, min)`
- `History<T>` (`push`, `undo`, `redo`, `canUndo`, `canRedo`, `clear`, 20단계)
- `createProject(news, templateId, checkSkipped, opts?)`, `validateComicProject(raw)`, `updateElement(project, panelId, id, updater)`

**Tests (RED→GREEN):**
- `news.test.ts`: 내장 팩 12개 통과, 중복 ID·요약 2줄/4줄·길이 초과·`answer` 오류·예시 팩의 `isExample:false`·빈 출처·해설 문장 수 위반 거부; 이메일·전화번호·주민번호 검출 및 날짜/일반 숫자 오탐 없음; `pickDailyNews` 같은 날짜 동일·날짜 변화 시 인덱스 변화·1개 처리.
- `templates.test.ts`: 6개 템플릿 칸 수(3,4,6,2,4,1), 모든 칸이 `USABLE_BOX` 안, 겹침 없음, 인접 간격 4, 면적 합이 사용 가능 영역과 일치.
- `text-wrap.test.ts`: 한글 글자 단위, 영문 단어 단위, 80자 제한, 빈 문자열 `[]`, 줄 수에 따른 말풍선 높이 증가, 자막 100자 제한, 세로쓰기 필요 폭.
- `elements.test.ts`: 기본값, 경계 클램프, 최소 크기, 스냅·중앙 가이드, z-order, 복제 ID 새 부여, 배경 키 왕복.
- `history.test.ts`: 20단계 상한, undo/redo, 새 편집 시 redo 초기화.
- `npm run validate:news`가 12개 내장 소식을 검사한다.

### Task 3: SVG 렌더러와 견본

**Files:** `src/render/{svg,figure,props,comic-svg,thumbnails}.ts`, `src/data/sample-project.ts`

**Interfaces (Produces):**
- `renderComicSvg(project, opts)` — `mode: 'edit'|'final'`, `selectedId`, `activePanelId`, `guides`, `asString`, `width`, `height`, `idPrefix`; DOM 또는 직렬화 문자열.
- `serializeComicSvg(project, opts?)`, `comicSummary(project)`, `renderFigureInto(pose, face)`, `renderPropInto(kind)`, `renderEffectInto(kind)`, `renderBackgroundGraphic(bg, rect, uid)`, `backgroundPreviewSvg(bg)`, `renderTemplateThumb(templateId)`.
- 편집 모드: 격자(10단위), 중앙 가이드, 선택 점선 박스, 모서리 핸들 4개(`data-handle`), 회전 핸들, 칸 번호 태그(`data-panel-id`), 요소 `<g data-id data-element-id>`.
- 최종 모드: 핸들·격자·번호 태그 없음. 머리말(제호·날짜·별명·부제·제목), 칸, 출처 띠, `예시 소식 · 실제 기사가 아닙니다` 배지. `role="img"` + 요약 `aria-label` + `<desc>` 텍스트 전사.

- [x] 스틱맨 8포즈(관절 각도 표)와 6표정, 소품 12종, 효과 10종, 배경 7패턴+계절 4종을 SVG 도형으로 그린다.
- [x] 말풍선(말풍선·생각·외침, 꼬리 4방향, 세로쓰기, 글자 크기)과 자막(위/아래)을 페이지 좌표에 그린다.
- [x] 견본 프로젝트(4컷, 실제 렌더러 사용)를 만들어 홈 히어로에 쓴다.

### Task 4: 저장소·내보내기·가져오기

**Files:** `src/storage/{idb,local}.ts`, `src/app/{data,settings}.ts`, `src/export/{project-json,news-pack,png,download,print,wall-guide}.ts`, `tests/unit/{project-json,storage}.test.ts`

**Interfaces (Produces):**
- IDB `comic-newsroom`: `projects`(keyPath `id`, index `updatedAt`), `newsPacks`(keyPath `packId`); `listProjects`, `getProject`, `putProject`, `deleteProject`, `listPacks`, `putPack`, `deletePack`, `clearAllData`.
- 설정 키 `comic-newsroom:v1:settings`, 기본값 `{fontSize:'normal', reducedMotion:false, lastProjectId:null}`.
- `loadNewsCatalog()`, `findNewsItem(id)`, `saveCustomNews(item)`, `deleteCustomNews(id)`, `saveImportedPack(pack)`, `deleteImportedPack(packId)`, `getLocalPack()`.
- `serializeProject(project)`, `parseProjectImport(text)` → `{ok:true, project}|{ok:false, error}` (≤1MB), `serializeNewsPack(pack)`, `parseNewsPackImport(text)` (≤30개, ≤1MB).
- `pngFilename(project)`, `renderProjectPngBlob(project)`, `downloadProjectPng(project)`, `downloadTextFile(name, text, mime)`.
- `printComic(project)`, `renderWallGuideSvg()`.

- [x] `project-json.test.ts`: 직렬화 왕복, 1MB 초과·형식/버전 불일치·패널 수 불일치·요소 종류/범위/상한 위반·중복 요소 ID 거부, 가져온 프로젝트의 새 ID 발급.
- [x] `storage.test.ts`(fake-indexeddb): 프로젝트 왕복, `updatedAt` 정렬, 10개 상한에서 가장 오래된 항목 선택, 설정 저장 왕복.
- [x] 내 소식 20개 상한, 개인정보 패턴 차단, 가져온 팩 ID 재발급을 구현한다.
- [x] PNG는 SVG 직렬화 → Blob URL → `Image` → 1240×1754 Canvas → `image/png` Blob → 다운로드. 사용한 URL은 해제한다.

### Task 5: 앱 셸·공통 UI·홈·내 소식·설정·도움말·업데이트 내역

**Files:** `src/app/router.ts`, `src/ui/{dom,icons,modal,toast,site-header,home,news-card,custom-news,settings,help,updates}.ts`, `src/styles/main.css`

- [x] 해시 라우터: `#/home`, `#/check/:newsId`, `#/template/:newsId?skipped=1`, `#/editor/:projectId`, `#/classroom`; 화면 전환 전 이전 화면 cleanup(저장 flush 포함)을 기다린다.
- [x] Lo-Fi 인쇄 지면 스타일: 종이 노란 바탕, 잉크 검정, 리소 오렌지·틸, 명조 제호, 모노 날짜, 하프톤 질감, 단단한 오프셋 그림자. 외부 폰트·이미지 없음.
- [x] 홈: 오늘의 소식(날짜 시드, 카드·배지·문구), 분야 필터가 있는 소식 카드 목록, 내 소식 넣기, 소식 팩 가져오기/내보내기, 최근 작품 10개(썸네일·제목·수정 시각·삭제 2차 확인), 작품 JSON 가져오기.
- [x] 내 소식 모달: 필수 확인 체크, 길이 검사, 개인정보 패턴 차단, 20개 상한, 내 소식·가져온 팩 관리.
- [x] 모달 공통: `role="dialog" aria-modal="true"`, 포커스 트랩, `Esc`, 초점 복귀, 중첩 지원. 토스트 `role="status"`.
- [x] 설정 모달: 글자 크기 3단계(`data-font-size`), 모션 줄이기(`data-motion`), 전체 삭제 2차 확인, 도움말·수업 가이드·라이선스 안내. 도움말 모달: 사용법·단축키·안전 수칙.
- [x] 업데이트 내역 모달: `docs/UPDATELOG.md?raw`를 파싱해 오래된 날짜부터 표시.

### Task 6: 확인 퀴즈·템플릿 선택·작품 생성

**Files:** `src/ui/{check-quiz,template-picker}.ts`

- [x] 확인 퀴즈: 문장·사실/의견 선택, 즉시 해설(2~3문장), 정답/다시 생각하기를 아이콘+문구로 표시, `다시 생각해 보기`로 접기, `건너뛰고 만화 그리기`(→ `?skipped=1`), `aria-live="polite"`, 점수 저장 없음.
- [x] 템플릿 선택: 6개 카드(방사형 선택 input, 썸네일 SVG, 컷 수·설명·추천 용도), 기본 선택 `four-grid`, `이 템플릿으로 만화 시작하기`(btn-pulse).
- [x] 작품 생성 시 10개 상한이면 가장 오래된 작품 제목과 함께 삭제 확인; 취소하면 아무것도 바꾸지 않는다. 생성 후 IDB 저장 → `#/editor/:id`.
- [x] 템플릿 화면에서 `이야기 카드` 모달 열기.

### Task 7: 편집기 — 상태·캔버스·도구·접근성 패널

**Files:** `src/app/store.ts`, `src/editor/{pointer,keyboard,inspector}.ts`, `src/ui/{editor,toolbar,element-list,preview,background-picker}.ts`

**Interfaces (Produces):**
- `EditorStore`: `apply`, `beginTransaction`, `updateLive`, `commitTransaction`, `updateCoalesced`, `undo`, `redo`, `selectElement`, `selectPanel`, `addElement`, `flushSave`, `flushHistory`, 이벤트(`live`/`change`/`select`/`history`/`saveStatus`). 1초 저장, 500ms 히스토리 병합, 20단계, 실패 시 `error` 상태.
- `attachCanvasPointer(stage, callbacks)`: `pointerdown`→`setPointerCapture(stage)`→`pointermove` 스냅·`requestAnimationFrame` 렌더→`pointerup/cancel`에서 한 번 커밋.
- `attachEditorKeyboard(callbacks)`: 방향키 1/Shift 10, Delete/Backspace, Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z·Ctrl+Y, Ctrl/Cmd+D, Esc. 입력 요소에 포커스가 있거나 모달이 열려 있으면 무시.
- `Inspector`: 선택 요소 유형별 속성(포즈·표정·뒤집기, 말풍선 종류·꼬리·텍스트·글자 크기·세로쓰기, 자막 위치·텍스트, 소품·효과 선택), X/Y/W/H/회전 숫자 입력, 앞으로/뒤로/복제/삭제. 선택 없음: 칸 배경 10종 + 머리말(제호·작품 제목·부제·작가 별명·날짜).

- [x] 도구 탭: 스틱맨(8포즈)·말풍선(3종)·자막(위/아래)·소품(12종)·효과(10종)·배경(10종)·머리말. 옵션 클릭 시 활성 칸 중앙에 계단식 배치, 칸 40개/전체 100개 상한 안내.
- [x] 편집 SVG 클릭으로 칸·요소 선택, 드래그 이동, 모서리 리사이즈(회전 보정), 회전 ±15° 스냅. 중앙 스냅 시 가이드 강조.
- [x] 요소 목록(`role="listbox"`/`option`, `aria-selected`), `속성 편집으로 이동` 버튼, 이름·말풍선/자막 텍스트 요약 표시.
- [x] 텍스트 입력은 캔버스만 즉시 갱신, 자동 높이 확장, 글자 수 표시, 500ms 히스토리 병합. 숫자 입력으로 드래그 없이 완성 가능.
- [x] 머리말 입력과 별명에 개인정보 패턴이 있으면 인라인 오류로 막는다.
- [x] `미리보기` 모달(최종 SVG, PNG 저장, 인쇄/PDF, 닫기), PNG·인쇄·JSON 내보내기 버튼, 저장 상태 칩, 저장 실패 배너, `beforeunload`/화면 이탈 시 flush.
- [x] 모바일(≤960px): 도구 → 캔버스 → 요소 목록(가로 스크롤) → 속성 시트 순서, 320px 가로 스크롤 없음.

### Task 8: 수업 가이드·벽보 키트·이야기 카드

**Files:** `src/ui/{classroom,prompt-cards}.ts`, `src/domain/prompt-cards.ts`, `src/export/wall-guide.ts`

- [x] `#/classroom`: 40분 흐름(5·5·10·15·5분), 발표 질문 5개, 안전·개인정보 수칙, 오프라인 활용 팁, 자기 점검 목록.
- [x] 벽보 키트: 4열×2행(8편) 배치 설명, A4 인쇄용 가이드 SVG(`renderWallGuideSvg`)와 `벽보 가이드 인쇄` 버튼.
- [x] 이야기 프롬프트 카드: 6가지 관점(관찰자·당사자·반대 입장·미래·기록자·사물/동물), 관점별 핵심 질문과 도우미 질문, 관점 전환 버튼.

### Task 9: PWA 완성·E2E 스펙·문서·최종 검증

**Files:** `tests/e2e/comic-newsroom.spec.ts`, `playwright.config.ts`, `README.md`, `.github/workflows/deploy.yml`, `docs/UPDATELOG.md`

- [x] 서비스 워커 등록(프로덕션만), 오프라인 내비게이션 캐시 폴백, 이전 캐시 정리, `sw.js` 업데이트 시 캐시 버전 변경.
- [x] Playwright 스펙: 설계 §9.2의 9개 시나리오(홈→퀴즈→템플릿, 편집기, 접근성 패널, 내 소식·개인정보 차단, 미리보기, PNG 다운로드·인쇄 미디어, 새로고침 복원·10개 상한·2차 삭제, 오프라인·외부 요청 0건, 키보드 전용·320px·모션 줄이기).
- [x] README: 실행·빌드·테스트·배포·개인정보·라이선스 안내. GitHub Pages 워크플로 추가(실제 배포는 원격 저장소가 있을 때).
- [x] `docs/UPDATELOG.md`에 오늘 날짜 섹션으로 구현·계획 문서·검증 내역을 기록한다.
- [x] 검증: `npm run validate:news && npm run typecheck && npm test && npm run build`, 초기 전송량 gzip 160KB 이하 확인, ego-browser로 홈→퀴즈→템플릿→편집→키보드 조작→미리보기→PNG 다운로드→인쇄 CSS→새로고침 복원→오프라인 새로고침→320px/모션 줄이기 확인, 외부 요청 0건 확인.

## 완료 기준

- [x] 설계 문서 §3.1(MVP)과 §3.2(확장)의 모든 체크 항목이 동작한다.
- [x] 단위 테스트 전부 통과, 타입 검사·소식 검증·프로덕션 빌드 통과.
- [x] ego-browser에서 핵심 흐름과 PNG·인쇄·오프라인·접근성·모바일 확인.
- [x] 업데이트 내역 모달이 최신 `docs/UPDATELOG.md`를 시간순으로 표시한다.
