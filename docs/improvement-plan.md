# 만화 신문 편집국 2차 개선 구현계획

> **For agentic workers:** 실행자는 이 계획과 `docs/design/comic-newsroom.md`를 함께 읽고, 작업을 순서대로 구현한다. 각 작업은 실패하는 테스트를 먼저 쓰고 통과시킨 뒤 다음 작업으로 넘어간다.
>
> **진행 상태:** 구현 완료 (2026-12-28) — 단위 테스트 148개·빌드·ego-browser 확인·E2E 15개 CI·GitHub Pages 배포 성공

**Goal:** 1차 구현에서 확인한 개선 방향—편집기 완주 경험, 미디어 리터러시 학습 장치, 출력 품질, 접근성, 운영 안정성—을 실제 기능으로 구현한다.

**Spec:** `docs/design/comic-newsroom.md`, `docs/UPDATELOG.md`

**Tech Stack:** 기존과 동일(Vite + Vanilla TypeScript + SVG/CSS + IndexedDB + Service Worker + Vitest + Playwright). 새 런타임 의존성은 추가하지 않는다.

## 전역 제약

- 외부 뉴스 API·AI 이미지 생성·계정·서버 저장·SNS 공유·순위·좋아요·분석 도구는 계속 넣지 않는다.
- 예시 소식에는 항상 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구를 표시하고, 출처 표시를 유지한다.
- 모든 사용자 텍스트는 `textContent`/SVG `<text>`로만 렌더하고, 런타임 외부 요청 0건·CSP(`connect-src 'none'`)를 유지한다.
- IndexedDB 스키마 변경은 기존 데이터가 있는 사용자도 업그레이드되도록 `onupgradeneeded`에서 새 스토어를 추가하는 방식으로 한다.
- 키보드·스크린리더·모션 줄이기·320px 폭 요구를 유지한다. 새 버튼도 최소 44×44px, `btn-pulse`는 모션 줄이기에서 끈다.
- 단위 테스트, 타입 검사, 소식 검증, 빌드가 통과해야 하며, 브라우저 확인은 ego-browser로 한다. Playwright E2E는 GitHub Actions의 별도 워크플로에서 실행한다.

## 이번 범위에서 구현하는 것

| 영역 | 항목 |
| --- | --- |
| 편집기 완주 경험 | 요소 자동 배치, 말풍선 2~3줄 균형(폭·높이), 꼬리 자동 맞춤, 모바일 집중 모드, 작성 중 템플릿 변경(요소 유지), 다중 선택·그룹 이동·정렬/균등 배분·복사/붙여넣기, 편집 기록 패널, 최근 복원 지점 3개 |
| 리터러시 학습 | 컷·요소별 `사실 / 상상` 태그와 인쇄 범례, 스토리보드 메모(누가·어디서·무엇을·왜), 관점 비교 전시, 모둠 협동용 컷 카드 내보내기/합치기, 동료 피드백 카드 인쇄, 교사 소식 팩 이름 편집 |
| 출력 | 300dpi PNG 옵션(2480×3508), 흑백 미리보기, 벽보 3×2·2×1 배치, 학급 제목 현수막 인쇄, 전체 데이터 백업/복원 |
| 접근성 | 요소 순서·칸 이동·복사/붙여넣기·전체 선택 단축키, 선택/이동/정렬 낭독 알림, 만화 글 설명 보기·복사, 고대비 테두리 설정 |
| 운영 안정성 | 저장 실패 재시도 버튼, PWA 새 버전 안내 배너, IndexedDB v3 마이그레이션, Playwright E2E CI 워크플로, 기기·교실 QA 체크리스트 |
| 문서 | 이 계획, README, UPDATELOG, QA 체크리스트, 도움말 단축키 갱신 |

### 이번에 코드로 만들지 않는 것(후속 과제)

- 다국어 전면 번역(문자열 리소스 분리부터 별도 작업으로 진행), 서버 동기화·계정, 실시간 뉴스/AI 생성, PR별 미리보기 배포, 실제 교실 파일럿 운영(체크리스트와 질문지만 제공).

## 결정 사항

- **다중 선택은 같은 칸 안에서만** 허용한다. `Shift/Ctrl/⌘+클릭`으로 요소를 더하거나 빼며, 다른 칸 요소를 누르면 새 단일 선택으로 바뀐다. 정렬·균등 배분·그룹 이동·복사/붙여넣기·삭제·복제가 선택 묶음을 따른다.
- **자동 배치**는 칸 안의 후보 격자(10단위)를 훑어 기존 요소와의 겹침 면적이 가장 작은 자리를 고른다. 자막은 위/아래 위치를 유지하고, 빈 자리가 없으면 기존 계단식 배치로 돌아간다.
- **말풍선 균형**은 글자 입력·폰트/세로쓰기 변경 시에만 적용한다. 가로쓰기에서 줄 수가 4줄 이상이면 폭을 최대 칸 너비의 90%까지 넓혀 2~3줄에 맞추고, 그다음 높이를 키운다. 수동 크기 조절은 존중한다.
- **꼬리 자동 맞춤**은 `autoTail`이 켜진 말풍선에 대해 같은 칸에서 가장 가까운 스틱맨(없으면 칸 중앙 아래쪽)을 향하는 모서리를 렌더 시 계산한다.
- **사실/상상 태그**는 요소(`truthTag`)와 칸(`truthTag`) 모두 지원한다. 인쇄·미리보기에서 요소/칸 왼쪽 위에 작은 배지가 붙고, 태그가 하나라도 있으면 하단 출처 띠에 `● 사실 / ○ 상상` 범례가 들어간다. 스토리보드 메모(`storyboard`)는 편집 기록·JSON·컷 카드에 포함하고 인쇄물에는 넣지 않는다.
- **템플릿 변경**은 기존 칸을 앞에서부터 유지하고, 칸이 줄면 남는 칸의 요소를 마지막 칸에 이어 붙인다(요소는 최대 40개까지, 초과 시 변경 거부). 칸이 늘면 빈 칸을 추가한다.
- **편집 기록**은 `History`에 사람이 읽는 라벨을 붙여 최근 20단계를 보여 주고, 항목을 누르면 그 단계만큼 되돌린다.
- **복원 지점**은 IndexedDB `projectSnapshots`에 프로젝트별 최근 3개를 둔다. 자동 저장이 성공할 때마다 15초 간격으로 새 지점을 만들고, 간격 안의 저장은 최신 지점을 갱신한다. 편집기의 ‘지금 복원 지점 저장’으로 수동 저장도 가능하다.
- **컷 카드**는 `{format:"comic-newsroom-cut", version:1, panel}` 형식의 JSON(최대 500KB)이며, 가져오면 대상 칸을 배경·요소·태그·메모째 교체한다. 요소 ID는 새로 발급한다.
- **전체 백업**은 `{format:"comic-newsroom-backup", version:1, projects, newsPacks, settings}`(최대 5MB)이며, 가져오기 전에 전체를 검증하고 확인 후 기존 작품·팩을 백업 내용으로 교체한다.
- **300dpi PNG**는 2480×3508, 150dpi는 기존 1240×1754를 유지한다. 기본값은 150dpi다.
- **고대비 테두리**는 HTML UI와 편집·미리보기·인쇄의 인라인 SVG에 외부 CSS 클래스로 적용한다. PNG 내보내기는 기존 색·선을 유지한다.

## 작업

### Task 1: 도메인 모델 확장과 순수 로직

**Files:** `src/domain/{types,labels,history,elements,layout,project}.ts`, `tests/unit/{elements,text-wrap,history,project-json}.test.ts`

- [x] 타입 확장: `TruthTag = 'fact' | 'imagination'`, `ElementBase.truthTag?`, `BubbleElement.autoTail?`, `Panel.truthTag?`, `Panel.storyboard?: { who; where; what; why }`, `Settings.highContrast: boolean`.
- [x] `elements.ts`
  - `findFreePlacement(panel, slot, box, opts?)`: 10단위 후보 + 가장자리 후보 중 겹침이 최소인 `{x,y}`.
  - `alignElements(elements, ids, mode)`(left/centerX/right/top/centerY/bottom), `distributeElements(elements, ids, axis)`(가로/세로).
  - `duplicateElements(panel, ids, slot)`(새 ID, z 연속, +4 오프셋), `pasteElements(panel, copies, slot)`(새 ID, 자동 배치, 상한 검사).
  - `resolveBubbleTail(element, panel, slot)`(가까운 스틱맨 방향).
- [x] `layout.ts`: `autoSizeElement(el, slot, { shrink?, balance?, maxLines? })` — 가로 말풍선 균형 확장, 세로쓰기 폭 확장, 자막 높이 확장.
- [x] `history.ts`: `push(before, label?)`, `undo(current, label?)`, `redo(current, label?)`, `pastLabels`, `futureLabels`를 추가(기존 호출·테스트 호환).
- [x] `project.ts`: `validateComicProject`에 `truthTag`·`storyboard`·요소 `autoTail` 검증 추가, `validatePanelData` 분리·공개, `changeTemplateWithElements(project, templateId)` 추가.
- [x] 단위 테스트: 자동 배치가 겹침을 줄이는지, 정렬/균등 배분 좌표, 다중 복제·붙여넣기 ID, 꼬리 자동 방향, 말풍선 2~3줄 균형, 히스토리 라벨, 템플릿 변경(유지·축소·확대·40개 초과 거부), 새 필드 검증.

### Task 2: 저장소 v3·스냅샷·백업·컷 카드·벽보/피드백/현수막 렌더

**Files:** `src/storage/idb.ts`, `src/app/data.ts`, `src/export/{cut-card,backup,wall-guide,feedback-cards}.ts`, `tests/unit/{storage,data,project-json,exports}.test.ts`

- [x] IndexedDB `DB_VERSION = 3`: `projectSnapshots` 스토어(keyPath `id`, index `projectId`) 추가. 기존 stores는 없을 때만 생성.
- [x] 스냅샷 API: `listProjectSnapshots(projectId)`, `recordProjectSnapshot(project, { force?, now?, minIntervalMs? })`(최근 3개, 15초 간격, 최신 갱신), `deleteProjectSnapshots(projectId)`(프로젝트 삭제 시 정리).
- [x] 데이터 계층: 로컬 팩 제목 유지·`renameLocalPack(title)`, 백업 복원 시 스냅샷 정리.
- [x] `cut-card.ts`: `serializeCutCard(project, panelIndex)`, `parseCutCardImport(text)`, `mergeCutIntoProject(project, panelId, cutPanel)`(40개 상한·새 ID).
- [x] `backup.ts`: `createBackup()`, `parseBackupImport(text)`(5MB·전체 검증), `restoreBackup(backup)`(작품·팩 교체, ID 충돌 방지).
- [x] `wall-guide.ts`: `WALL_LAYOUTS`(4×2·3×2·2×1), `renderWallGuideSvg(layoutId)`, `renderWallBannerSvg(title)`.
- [x] `feedback-cards.ts`: A4 1장에 동료 피드백 카드 4장(칭찬 한 가지·질문 한 가지)을 그리는 `renderFeedbackCardsSvg()`.
- [x] 단위 테스트: 스냅샷 3개 유지·15초 갱신·프로젝트 삭제 정리, 팩 이름 변경, 컷 카드 왕복·손상 거부·병합, 백업 왕복·손상/용량/27개 초과 거부, 벽보 레이아웃 메타.

### Task 3: 편집 상태 저장소 확장

**Files:** `src/app/store.ts`, `tests/unit/store.test.ts`

- [x] `selectedIds: string[]`(같은 칸 다중 선택), `toggleElementSelection(id)`, `selectMany(ids, panelId)`. 기존 `selectedId`는 주 선택 요소로 유지.
- [x] `apply(mutator, { select?, selectIds?, panelId?, label? })`, `beginTransaction(label?)`, `updateCoalesced(mutator, label?)`, `commitTransaction()`, `cancelTransaction()` — 히스토리 라벨 전달.
- [x] `history` 라벨 조회: `getHistoryEntries()`(되돌리기 단계·라벨·다시 실행 수), `jumpBack(steps)`.
- [x] `addElement(element, label='요소 추가')` 상한 검사 유지, 다중 추가는 편집기에서 `apply`로 처리.
- [x] `retrySave()`(error 상태에서 즉시 재시도).
- [x] 단위 테스트: 다중 선택 토글·다른 칸 전환·undo 후 선택 정리, 라벨 히스토리·jumpBack, apply selectIds, retrySave.

### Task 4: 렌더러 확장

**Files:** `src/render/{comic-svg,figure,props,thumbnails}.ts`, `src/export/print.ts`, `src/export/png.ts`

- [x] `RenderComicOptions`: `selectedIds?: string[]`, `highContrast?: boolean`.
- [x] `resolveBubbleTail` 적용, 선택된 추가 요소 점선 박스(핸들은 주 선택 요소만), 편집 모드 칸 태그에 스토리보드 메모 점 표시.
- [x] 사실/상상 배지(요소 왼쪽 위, 칸 오른쪽 위)와 하단 범례(● 사실 / ○ 상상) — 흑백에서도 구분되는 채움/테두리.
- [x] 고대비 클래스 `comic-svg--high-contrast` 부여.
- [x] PNG: `downloadProjectPng(project, { resolution?: 150 | 300 })`, `renderProjectPngBlob` 크기 1240×1754 또는 2480×3508. `prepareComicPrint(project, opts?)`로 고대비 전달.

### Task 5: 편집기 상호작용·접근성 패널

**Files:** `src/editor/{pointer,keyboard,inspector}.ts`, `src/ui/{editor,toolbar,element-list}.ts`, `src/editor/commands.ts`

- [x] `pointer.ts`: Shift+클릭 다중 선택, 선택 묶음 이동(같은 칸), 다른 칸 요소 클릭 시 새 선택, `beginTransaction(label)`.
- [x] `keyboard.ts`: 방향키 그룹 이동(1/10칸), `PageUp/PageDown` 칸 이동, `[`/`]` 맨 뒤/앞, `Ctrl/⌘+A` 칸 전체 선택, `Ctrl/⌘+C`/`V` 복사·붙여넣기, `Delete` 묶음 삭제, `Esc` 전체 해제.
- [x] `element-list.ts`: `selectedIds` 기반 `aria-selected`, Shift/Ctrl/⌘+클릭 추가 선택, 다중 선택 안내.
- [x] `toolbar.ts`: `more`(‘작업’) 탭 추가 — 템플릿 바꾸기·스토리보드·만화 글로 보기·편집 기록·복원 지점·관점 비교 전시.
- [x] `inspector.ts`
  - 선택 요소: 꼬리 자동 맞춤 토글, 사실/상상 표시(없음/사실/상상), 다중 선택 시 ‘정렬·균등 배분’ 8버튼, 복사/붙여넣기 버튼, 다중 선택 인원 표시.
  - 선택 없음: 칸 사실/상상 표시, 컷 카드 내보내기/가져오기 버튼·숨은 파일 입력.
  - 다중 선택 시 속성 변경은 주 선택 요소에 적용하고, 이동·정렬·복제·삭제·복사는 선택 묶음에 적용.
- [x] `editor.ts`: 자동 배치·말풍선 균형·템플릿 변경·스토리보드·기록·스냅샷·전사 보기·정렬·복사/붙여넣기·컷 카드·저장 재시도·스냅샷 기록(저장 성공 시) 오케스트레이션. 새 모달은 별도 UI 모듈로 분리.
- [x] 저장 배너에 ‘다시 시도’ 버튼(`save-retry`), 상단 바에 편집 기록(`history-open`)·복원 지점(`snapshots-open`) 아이콘 버튼, 모바일 집중 모드 토글(`focus-mode-toggle`, `.editor-shell.is-focus-mode`).

### Task 6: 새 모달·화면 기능

**Files:** `src/ui/{template-change,storyboard,history-panel,snapshots,transcript,exhibition,preview,home,settings,custom-news,classroom}.ts`, `src/styles/main.css`

- [x] `template-change.ts`: 6개 템플릿 카드 + 요소 유지/이동 안내, 변경 시 `changeTemplateWithElements`, 40개 초과 오류 안내.
- [x] `storyboard.ts`: 칸별 누가/어디서/무엇을/왜 입력, 현재 요소 요약 표시, 저장 시 빈 칸은 메모 제거.
- [x] `history-panel.ts`: 현재 상태, 되돌리기 단계별 라벨, 다시 실행 가능 단계, 클릭 시 `jumpBack`.
- [x] `snapshots.ts`: 최근 복원 지점 3개(시각·제목·요소 수), 지금 저장, 복원 확인. 프로젝트 삭제 시 스냅샷도 삭제.
- [x] `transcript.ts`: 만화 요약·글 설명 보기, 클립보드 복사(실패 시 대체 복사).
- [x] `exhibition.ts`: 저장 작품 2개 선택(A/B)·맞바꾸기, 나란히 최종 SVG 전시, 비교 질문, 2개 미만 안내. 홈 ‘관점 비교 전시’ 버튼과 편집기 ‘작업’ 탭에서 연다.
- [x] `preview.ts`: 150/300dpi 선택, 흑백 미리보기 토글, ‘글로 보기’ 버튼, 고대비 전달.
- [x] `settings.ts`: 고대비 테두리 토글, 전체 백업 내보내기/가져오기(파일 선택·확인·복원·새로고침), 라이선스·도움말 링크 유지.
- [x] `custom-news.ts`: 내 소식 팩 이름 편집·저장.
- [x] `classroom.ts`: 벽보 배치 4×2/3×2/2×1 선택과 다이어그램 갱신, 배치별 가이드 인쇄, 학급 제목 현수막 인쇄(제목 입력 모달), 동료 피드백 카드 인쇄. 인쇄 provider가 마지막으로 고른 인쇄물을 반영.
- [x] CSS: 새 모달·정렬 버튼·사실/상상 배지·집중 모드·고대비 테두리·업데이트 배너·전시 레이아웃, 320px 대응.

### Task 7: 앱 셸·서비스 워커·CI

**Files:** `src/main.ts`, `src/storage/local.ts`, `src/styles/main.css`, `.github/workflows/e2e.yml`, `docs/QA-CHECKLIST.md`

- [x] 설정 `highContrast` 기본값·직렬화·`data-contrast` 적용, 모든 렌더 호출에 고대비 전달.
- [x] `main.ts`: 서비스 워커 `controllerchange` 감지(첫 설치 제외) → “새 버전이 준비됐어요” + ‘새로고침’ 배너, 30분마다 `registration.update()`.
- [x] `.github/workflows/e2e.yml`: push(main)·PR·수동 실행 시 `npm ci` → Playwright Chromium 설치 → `npm run test:e2e`.
- [x] `docs/QA-CHECKLIST.md`: Safari/Firefox/iOS/Android·인쇄·스크린리더·교실 파일럿 체크리스트.
- [x] E2E 스펙에 2차 기능 시나리오 추가(다중 선택·정렬, 템플릿 변경, 스냅샷 복원, 백업, 사실/상상 태그, 컷 카드, 벽보/전시 등 핵심 흐름).

### Task 8: 문서·배포 검증

**Files:** `README.md`, `docs/UPDATELOG.md`, `docs/improvement-plan.md`, `src/ui/help.ts`

- [x] 도움말 단축키·새 기능 안내, README 기능·명령·CI 설명 갱신.
- [x] `docs/UPDATELOG.md` 오늘 날짜 섹션에 2차 개선 내역 기록(배포 전 필수).
- [x] `npm run validate:news && npm run typecheck && npm test && npm run build`, ego-browser로 신규 기능(다중 선택·정렬·템플릿 변경·스냅샷·백업·태그·스토리보드·컷 카드·전시·벽보/현수막/피드백·300dpi PNG·흑백·고대비·저장 재시도·키보드 단축키·320px) 확인.
- [x] 커밋·푸시 후 GitHub Actions 배포와 E2E 워크플로 성공 확인, 배포 URL에서 스모크 확인.

## 완료 기준

- [x] 위 표의 모든 기능이 동작하고 단위 테스트·타입 검사·빌드가 통과한다.
- [x] 기존 기능(홈·퀴즈·템플릿·편집·미리보기·PNG·인쇄·JSON·오프라인·설정)이 회귀 없이 동작한다.
- [x] ego-browser 확인 내역과 배포 URL을 `docs/UPDATELOG.md`와 최종 보고에 남긴다.
- [x] E2E GitHub Actions 워크플로가 성공한다.
