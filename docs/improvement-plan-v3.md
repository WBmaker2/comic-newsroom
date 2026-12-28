# 만화 신문 편집국 3차 개선 구현계획

> **진행 상태:** 구현 완료 (2026-12-29) — 단위 테스트 172개·빌드·ego-browser 확인·E2E Chromium 24개·Firefox/WebKit 호환 6개·GitHub Pages 배포 성공
>
> 2차 개선 뒤 제안한 발전 방향(학습 흐름·접근성·수업 운영·출판·안정성·콘텐츠)을 모두 구현한다.

**Goal:** 기능을 더 얹는 데서 멈추지 않고, 학생이 적은 부담으로 끝까지 완주하고 교사가 한 차시 수업과 학급 출판까지 오프라인에서 마칠 수 있게 한다.

**Spec:** `docs/design/comic-newsroom.md`, `docs/improvement-plan.md`, `docs/UPDATELOG.md`

**Tech Stack:** 기존과 동일(Vite + Vanilla TypeScript + SVG/CSS + IndexedDB + Service Worker + Vitest + Playwright). 새 런타임 의존성은 추가하지 않는다.

## 전역 제약

- 외부 뉴스 API·AI 생성·계정·서버 저장·SNS 공유·순위·좋아요·분석 도구는 계속 넣지 않는다.
- 예시 소식에는 항상 `예시 소식` 배지와 `실제 기사가 아닙니다` 문구·출처를 표시한다.
- 모든 사용자 텍스트는 `textContent`/SVG `<text>`로만 렌더하고, 런타임 외부 요청 0건·CSP(`connect-src 'none'`)를 유지한다.
- 기존 저장 데이터(IndexedDB v3, 프로젝트 JSON v1, 컷 카드 v1, 백업 v1, 뉴스 팩 v1)는 새 버전에서도 읽을 수 있어야 한다. 새 필드는 모두 선택적이다.
- 키보드·스크린리더·모션 줄이기·320px 폭·44px 버튼을 유지한다. 브라우저 확인은 ego-browser로 하고, Playwright E2E는 GitHub Actions에서 실행한다.
- 새 파일 형식·스키마·개인정보 규칙은 단위 테스트와 문서에 남긴다.

## 구현 범위

| 영역 | 항목 |
| --- | --- |
| 학습 흐름·온보딩 | 편집기 `수업 모드`(점진적 공개 + 5단계 체크리스트), 처음 사용 안내 팁, 기본/추가 템플릿 구분 |
| 편집기 | 캔버스 확대·축소와 두 손가락 핀치, 길게 눌러 빠른 메뉴, 도구에서 캔버스로 끌어 놓기, 요소 잠금·숨기기, 레이어 끌어서 순서 바꾸기, 다른 요소 정렬·간격 가이드, 두 번 눌러 글 편집, 더 큰 손가락 핸들, 템플릿 3종·소품 4종·포즈/표정 추가, 복원 지점 썸네일 |
| 리터러시 | 사실·의견·추측 3단계 퀴즈와 `사실/의견/상상` 만화 표시, 요소·칸 근거 메모와 인쇄 범례, 같은 사건 두 시선 예시 뉴스 2쌍, 기사별 확인 문항 2~3개, 학년 구분·낱말 풀이, 내보내기 전 자기 점검 루브릭, 관점 비교 질문 확장 |
| 교실 운영 | 수업 팩(`.lesson`) 내보내기/가져오기(소식·기본 템플릿·현수막 제목·평가 기준), 작품 묶음(`.collection`) 선택 내보내기·합치기, 수업 종료 정리 마법사, 발표 모드(전체 화면·타이머·질문), 모둠 역할 카드 인쇄, 수업안 4종(40분·80분·모둠 1기기·저학년)과 수업안 인쇄 |
| 출력·출판 | 우리 반 만화 신문·작품집 인쇄(표지·차례·작품 페이지·뒤표지, 1·2·4편 모아 찍기), SVG 내보내기, A3 인쇄, 파일 이름에 제목·별명·날짜 포함 설정, 내보내기 전 개인정보 확인, 만화 글 설명 편집·저장·`.txt` 내보내기 |
| 안전·접근성 | 영속 저장 요청·저장 공간 사용량·부족 경고, 백업 알림, 같은 작품 다중 탭 편집 잠금/읽기 전용, 새 버전 새로고침 전 저장, 손상 파일 무작위 테스트(fuzz), 이전 IndexedDB 마이그레이션 테스트, 접근성 자동 점검, 200% 확대 점검, Firefox·WebKit 호환 E2E, 한국어 IME 조합 입력 처리 |
| 콘텐츠·문서 | 내 소식 수정·복제·추가 확인 문항·팩 설명/만든 사람/날짜·가져오기 합치기, `validate:news` 강화, 맥락 도움말, 교사 빠른 시작 카드·수업 팩 가이드, 앱 버전·CHANGELOG, GitHub Actions 최신화, README·UPDATELOG 갱신 |

## 이번에 하지 않는 것

- 계정·서버 동기화, 실시간 뉴스 연동, AI 생성, 좋아요·순위·경쟁 요소, SNS 공유, 분석 도구. 오프라인·개인정보 보호·CSP 원칙을 지키기 위해 파일 기반(수업 팩·작품 묶음·백업)으로 해결한다.

## 결정 사항

- **수업 모드**는 설정의 `simpleMode`로 켜고 끈다. 기본값은 자세히 보기(기존 사용자·테스트 호환)이며, 켜면 `배경`·`머리말` 도구 탭과 고급 속성(정렬·균등 배분·컷 카드)을 숨기고 5단계 체크리스트와 시작 안내를 보여 준다.
- **확대/축소**는 80%~200% 범위, 캔버스를 스크롤 영역 안에서 확대한다. 두 손가락 터치 핀치와 버튼으로 조절한다.
- **잠금**은 이동·크기·회전·삭제·정렬을 막고, **숨기기**는 편집·인쇄·미리보기에서 요소를 그리지 않는다. 둘 다 속성 패널에서 해제한다.
- **사실/의견/상상**은 `TruthTag = fact | opinion | imagination`, 퀴즈 정답 `CheckAnswer = fact | opinion | inference`로 확장한다. 기존 값은 그대로 유효하다.
- **근거 메모**는 요소·칸마다 60자 이하 선택 입력. 글 설명과 인쇄 하단 범례에 함께 표시하고, 없으면 표시하지 않는다.
- **같은 사건 두 시선**은 기존 급식·도서관 예시 소식에 짝 기사를 추가해 14개(2쌍 포함)로 만든다. 모든 내장 예시 소식은 확인 문항 2개(기본 + 추가 1개)를 가진다.
- **수업 팩**은 `{format:"comic-newsroom-lesson", version:1, title, newsPack, defaultTemplate, bannerTitle, rubric}` 형식(최대 1MB). 가져오면 내 소식에 합치고(중복 ID 제외, 20개 상한), 기본 템플릿·현수막 제목·평가 기준을 설정에 저장한다.
- **작품 묶음**은 `{format:"comic-newsroom-collection", version:1, projects}` 형식(최대 5MB). 가져오면 기존 작품을 유지한 채 합치고, ID가 겹치면 새 ID를 발급하며, 전체 10개 상한을 넘으면 거부한다.
- **작품집 인쇄**는 표지·차례·작품 페이지(1·2·4편 배치)·뒤표지를 여러 A4 페이지로 인쇄 영역에 넣는다. `@media print`에서 페이지마다 나눠 인쇄한다.
- **A3 인쇄**는 인쇄 루트의 `data-paper="a3"`와 명명된 `@page` 규칙으로 처리한다.
- **파일 이름**은 설정 `descriptiveFileNames`(기본 켜짐)에 따라 `만화신문_제목[_별명]_YYYYMMDD.ext`를 쓴다. 백업 파일 이름은 기존 형식을 유지한다.
- **다중 탭 잠금**은 `sessionStorage`의 탭 ID, `localStorage` 잠금(6초 만료), `BroadcastChannel` 하트비트를 쓴다. 다른 탭이 편집 중이면 잠금 화면에서 `이 탭에서 계속 편집` 또는 `홈으로`를 고르고, 잠금을 빼앗긴 탭은 읽기 전용 배너를 보여 준다.
- **발표 모드**는 전체 화면(가능하면 Fullscreen API, 아니면 고정 오버레이)으로 작품을 한 장씩 보여 주고 1분 타이머·이전/다음·비교 질문을 제공한다.
- **수업안 인쇄**와 **역할 카드 인쇄**는 기존 SVG 인쇄 파이프라인(`PrintKind`)에 추가한다.

## 작업

### Task 1: 도메인 모델·뉴스·템플릿·요소 확장

**Files:** `src/domain/{types,labels,news,templates,elements,project,lesson-plans,version}.ts`, `src/domain/news.ts`, `src/data/example-news.json`, `src/render/{figure,props,comic-svg}.ts`, `tests/unit/*`

- [x] 타입: `CheckAnswer`에 `inference`, `NewsItem`에 `gradeBand`·`glossary`·`pairId`·`perspectiveLabel`·`extraChecks`, `NewsPack` 메타(설명·만든 사람·날짜), `TruthTag`에 `opinion`, 요소 `locked`·`hidden`·`evidence`, 칸 `evidence`, 프로젝트 `altText`, 설정 `simpleMode`·`descriptiveFileNames`·`classTitle`·`defaultTemplate`·`lessonRubric`.
- [x] 뉴스 검증: 3지선다 정답, 추가 확인 문항(최대 2개), 학년 구분, 낱말 풀이, 짝 기사, 팩 메타 검증. `NEWS_LIMITS.builtinItems = 16` 대신 실제 14개에 맞춘 상수.
- [x] 예시 소식: 급식·도서관 짝 기사 2개 추가(총 14개), 모든 기사에 추가 확인 문항, 일부에 학년·낱말 풀이. `validate:news`에 정답 균형·해설 길이·짝 무결성·추가 문항·금칙어 검사 추가.
- [x] 템플릿 3종 추가(`four-row`, `two-col`, `title-two`)와 기본/추가 구분(`isExtra`), 소품 4종(`lunchtray`, `locker`, `tablet`, `microphone`), 포즈 `wave`·표정 `sleepy` 추가 및 렌더.
- [x] 프로젝트 검증: 새 요소/칸/프로젝트 필드, 개인정보 패턴 검사 포함. 기존 v1 JSON과 호환.
- [x] 요소 순서 변경 순수 함수, 잠금 요소 제외 도우미 추가.
- [x] 수업안 데이터 4종(40분·80분·모둠 1기기·저학년)과 앱 버전 상수.

### Task 2: 저장소·안전·브리지·탭 잠금

**Files:** `src/storage/{safety,local,idb}.ts`, `src/app/{bridge,tab-lock,data}.ts`, `src/ui/editor.ts`, `src/main.ts`, `tests/unit/*`

- [x] `storage/safety.ts`: 저장 공간 사용량 추정, 영속 저장 요청, 마지막 백업 시각과 백업 알림 판단, 사람이 읽는 용량 표기.
- [x] 설정 저장에 새 필드 추가·검증, `data-*` 반영.
- [x] `app/bridge.ts`: 저장 flush 콜백 등록, 새 버전 배너 새로고침 전에 저장 완료 대기.
- [x] `app/tab-lock.ts`: 탭 ID·잠금·하트비트·강탈/양보 이벤트. 편집기에서 다른 탭이 편집 중이면 잠금 화면, 잠금을 잃으면 읽기 전용 배너·편집 차단.
- [x] 데이터 계층: 내 소식 수정·복제·추가 문항·팩 메타 저장, 뉴스 팩 가져오기 합치기/바꾸기, 수업 팩 적용(합치기), 작품 묶음 합치기.
- [x] 단위 테스트: 설정 마이그레이션, 탭 잠금 상태 전이, 저장 공간 경고 임계값, 백업 알림, 내 소식 수정·복제·합치기.

### Task 3: 새 내보내기·인쇄 모듈

**Files:** `src/export/{file-names,lesson-pack,collection,portfolio,role-cards,lesson-plan,print,png,download}.ts`, `src/styles/print.css`, `src/app/tab-lock.ts`, `tests/unit/*`

- [x] `file-names.ts`: 제목·별명·날짜 파일 줄기, 금지 문자 제거, 간단/자세한 이름 선택.
- [x] PNG·SVG·글 설명·컷 카드·프로젝트 JSON 파일 이름에 적용. PNG 150/300dpi, SVG 내보내기 추가.
- [x] `lesson-pack.ts`: 내보내기·검증·파싱(1MB·뉴스 팩·평가 기준·템플릿·현수막 제목).
- [x] `collection.ts`: 선택 작품 묶음 내보내기·검증·파싱(5MB)·충돌 ID 재발급·10개 상한 병합.
- [x] `print.ts` + `print.css`: 다중 페이지 인쇄(`setPrintPages`), A3 명명 페이지, `portfolio`·`role-cards`·`lesson-plan` 종류 추가, `clearPrintRoot` 초기화.
- [x] `portfolio.ts`: 표지·차례·작품(1·2·4편 배치)·뒤표지 SVG 페이지 생성.
- [x] `role-cards.ts`: 모둠 역할 카드 4종 A4 1장 SVG.
- [x] `lesson-plan.ts`: 수업안 4종 A4 SVG(흐름·질문·성취기준·자기 점검).
- [x] 내보내기 개인정보 확인 도우미와 관련 단위 테스트.

### Task 4: 퀴즈·소식·템플릿·홈 UI

**Files:** `src/ui/{check-quiz,news-card,template-picker,template-change,home,custom-news,exhibition,presentation}.ts`, `src/render/thumbnails.ts`, `src/styles/main.css`

- [x] 확인 퀴즈: 사실/의견/추측 3선택, 추가 확인 문항 순차 풀이, 학년·낱말 풀이 표시, 진행 표시.
- [x] 소식 카드: 학년 구분·짝 기사·문항 수 배지, 내 소식 수정·복제 버튼.
- [x] 템플릿 고르기·바꾸기: 기본 6종 + `추가 템플릿 보기`(3종), 설정 기본 템플릿 반영, 카드에 학년/기본 배지.
- [x] 내 소식 폼: 수정 모드, 복제, 선택적 두 번째 확인 문항, 팩 정보(설명·만든 사람·날짜), 팩 가져오기 합치기/바꾸기 선택.
- [x] 홈: 백업 알림 배너, ‘작품 묶음’ 모달(작품 선택 내보내기·가져오기·작품집 인쇄), ‘발표 모드’ 진입, 새 템플릿 이름 표시.
- [x] 관점 비교 전시: 같은 사건 짝 기사 비교 질문과 배지, ‘발표 모드로 크게 보기’ 버튼.
- [x] `presentation.ts`: 전체 화면/오버레이, 1분 타이머(시작·일시정지·초기화), 이전/다음, 질문 접기, `Esc` 종료.
- [x] CSS: 새 모달·퀴즈 3선택·템플릿 더 보기·오디오 없음·320px 대응.

### Task 5: 편집기·속성 패널·요소 목록·접근성

**Files:** `src/ui/{editor,toolbar,element-list,preview,transcript,snapshots,settings,classroom,help}.ts`, `src/editor/{inspector,pointer,keyboard}.ts`, `src/render/comic-svg.ts`, `src/styles/main.css`

- [x] 수업 모드: 설정 연동, 5단계 체크리스트(소식·확인·템플릿·제작·전시), 처음 사용 팁 배너, 도구/고급 속성 숨김.
- [x] 캔버스 확대/축소 버튼·핀치·스크롤 래퍼, 길게 눌러 복제/삭제/앞으로/취소 메뉴, 트레이에서 캔버스로 끌어 놓기, 두 번 눌러 글 편집 초점.
- [x] 요소 잠금·숨기기·근거 메모 속성, 칸 근거 메모, 사실/의견/상상 버튼, 잠금/숨김 표시와 잠금 차단.
- [x] 레이어 끌어서 순서 바꾸기(요소 목록)와 키보드 대체 버튼.
- [x] 이동 중 다른 요소 가장자리/가운데 스냅과 가이드 선.
- [x] 만화 렌더: 사실/의견/상상 배지·범례, 근거 메모 범례, 숨긴 요소 제외, 고대비·큰 손가락 핸들.
- [x] 미리보기: 자기 점검 체크리스트, SVG 저장, 150/300dpi·A3 인쇄 선택, 파일 이름 설정 반영, 개인정보 의심 시 확인, 글 설명 편집·저장·`.txt` 내보내기.
- [x] `transcript.ts`: 편집 가능한 설명 저장, 복사, `.txt` 저장.
- [x] `snapshots.ts`: 복원 지점 카드에 미리보기 썸네일.
- [x] 설정: 수업 모드·파일 이름 토글, 저장 공간 사용량·영속 저장·백업 시각, 수업 종료 정리 마법사, 앱 버전.
- [x] 수업 가이드: 수업안 4종 선택·인쇄, 수업 팩 내보내기·가져오기, 내 소식 팩과 연동, 역할 카드 인쇄, 벽보 기본 제목 설정 반영, 평가 기준 표시.
- [x] 도움말: 새 기능·단축키·수업 모드·발표 모드 안내. 한국어 IME 조합 중에는 텍스트 반영을 잠시 미루고 조합 종료 뒤 반영.

### Task 6: CI·테스트·문서

**Files:** `.github/workflows/{deploy,e2e}.yml`, `playwright.config.ts`, `tests/e2e/*`, `tests/unit/*`, `docs/{teacher-guide,quick-start,QA-CHECKLIST,CHANGELOG,UPDATELOG,improvement-plan-v3}.md`, `README.md`, `package.json`

- [x] 단위 테스트: 새 검증·뉴스·템플릿·소품·요소 잠금·파일 이름·수업 팩·작품 묶음·인쇄 페이지·역할 카드·수업안·탭 잠금·저장 공간·데이터 수정/복제/합치기·fuzz·IndexedDB 마이그레이션.
- [x] E2E: 기존 15개 시나리오 갱신(템플릿 9종·소식 14개·파일 이름·내 소식 문항 등), 3차 기능 시나리오(20개 내외), 접근성 자동 점검(접근 가능한 이름·중복 ID·초점 복귀·200% 확대 상당 뷰포트), 호환 태그(`@compat`) 시나리오.
- [x] Playwright 설정에 chromium·firefox·webkit 프로젝트, E2E 워크플로에서 Chromium 전체 + Firefox/WebKit 호환 시나리오 실행. Actions 최신 버전으로 Node 20 경고 정리.
- [x] `docs/teacher-guide.md`(수업 팩·작품집·수업안 활용), `docs/quick-start.md`(1쪽 빠른 시작), `CHANGELOG.md`, README·도움말·QA 체크리스트 갱신, 앱 버전 1.1.0.
- [x] `npm run validate:news && npm run typecheck && npm test && npm run build`, ego-browser 신규 기능·320px 확인, 커밋·푸시 후 Pages 배포와 E2E(Chromium+호환) 성공 확인.

## 완료 기준

- [x] 위 표의 모든 기능이 동작하고 기존 2차 기능이 회귀 없이 동작한다.
- [x] 단위 테스트·타입 검사·소식 검증·빌드·E2E CI(호환 브라우저 포함)가 통과한다.
- [x] ego-browser 확인 내역과 배포 URL을 `docs/UPDATELOG.md`와 최종 보고에 남긴다.
