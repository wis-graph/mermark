---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# 알려진 구조 부채

ROI = 심각도 × 변경빈도 × 영향범위 ÷ 개발비용 (H=3, M=2, L=1). ≥9 매우 높음 · 4–8 높음 · 2–3 보통 · <2 낮음.
변경빈도의 근거는 `git-metrics.py` 결과다. 기간은 12개월(639커밋)과 2026-09-26 이후 8주(85커밋) 두 가지다.

| ID | 제목 | 도메인 | P | Conf | 심각도 | 변경빈도 | 영향범위 | 개발비용 | ROI | 상태 |
|---|---|---|---|---|---|---|---|---|---|---|
| D-001 | 문서의 소속 볼트를 정하는 규칙이 둘(읽기 vs 마운트) + 진입점마다 다른 fallback | workspace-vault, document | P1 | HIGH | H | H | H | M | 13.5 매우 높음 | open |
| D-014 | 릴리스·CI에 자동 테스트 게이트 없음 | (전체) | P1 | HIGH | M | H | H | L | 18 매우 높음 | open |
| D-002 | 타입 있는 단일 IPC 클라이언트 없음, 테스트 mock 45벌 | (전체), remote | P2 | HIGH | M | M | H | H | 4 높음 | open |
| D-004 | `main.ts` boot()에 조합 이상의 애플리케이션 로직 잔존 | app-shell | P2 | HIGH | M | M | M | M | 4 높음 | open |
| D-005 | 소스 텍스트를 단언하는 테스트(12파일, main-wiring 77건) | app-shell, document | P2 | MEDIUM | M | M | M | M | 4 높음 | open |
| D-010 | 로컬/원격 자산 접근이 FileHost 밖에서 매체마다 분기 | remote, markdown-editor, viewers | P2 | MEDIUM | M | M | H | H | 4 높음 | open |
| D-011 | 코드 주석 421곳이 저장소 밖(gitignore된 `_workspace*`)·휘발성 설계 번호를 참조 | (전체) | P3 | HIGH | L | M | M | L | 4 높음 | open |
| D-003 | 와이어 계약(확장자·아티팩트 접미사·깊이·제외 목록·오류 접두사)을 Rust·TS·mock에 손으로 복사 | file-navigation, markdown-editor, remote | P2 | HIGH | M | L | M | M | 2 보통 | open |
| D-007 | 창 간 상태 동기화 없음(설정·워크스페이스·탭을 창마다 캐시, 전체 덮어쓰기) | workspace-vault, settings-theme | P2 | MEDIUM | M | L | M | M | 2 보통 | open |
| D-009 | 경로 포함 판정 구현 7벌(Rust 4, TS 3), 그중 1곳은 순진한 접두사 비교 | workspace-vault, native-host | P2 | MEDIUM | M | L | M | M | 2 보통 | open |
| D-008 | 원격 호스트 async 핸들러 5개가 동기 fs IO 직접 호출 | remote | P3 | HIGH | M | L | L | L | 2 보통 | open |
| D-006 | 테마 권위 이중(프리셋 이름 + 전체 스냅샷) → 프리셋 변경마다 retirement 기록 필요 | settings-theme | P2 | HIGH | M | L | L | M | 1 낮음 | open |
| D-012 | 스코프 AGENTS.md가 fs/ 분할·IPC 현황과 어긋남 | native-host | P3 | HIGH | L | L | L | L | 1 낮음 | open |
| D-013 | highlight.js 로더·HTML 줄 분할기 2벌 | markdown-editor, viewers | P3 | MEDIUM | L | L | L | L | 1 낮음 | open |

**검토 후 부채로 올리지 않은 것(현재 구조 유지)**: `src/styles.css`(12개월 churn 1위지만 시각 반복 작업 때문이고, cascade 충돌 수정 이력이 없다) · CM6 live-preview 구조 · 확장 → `src/api` 경계 · `explorer-panel.ts`(응집) · `remote_host.rs` 라우트 표와 인라인 `authorize`(7개 핸들러 전부 적용) · htmlview/epubview CORS 코드 중복(`epubview.rs:9-17`에 의도라고 명시) · 오버레이별 Escape 리스너(dialog 양보 규약이 있음).

---

### D-001 문서의 소속 볼트를 정하는 규칙이 둘이고, 진입점마다 fallback이 다르다   [P1 · HIGH]

**Observation** "이 문서는 어느 볼트에 속하나"에 답하는 방식이 두 가지다. 하나는 현재 볼트를 따르는 `resolveTargetVault(explicit, currentVault(), global)`이고, 다른 하나는 경로에서 다시 구하는 `routeDocumentPath(path)`다. 한 번의 열기 트랜잭션 안에서 읽기·감시는 앞의 규칙을, 마운트·탭 기록은 뒤의 규칙을 쓴다. 게다가 진입점마다 `vault`를 넘길지 말지를 각자 정한다.
**Evidence**
- `src/document/session.ts:572` 읽기 볼트 = `resolveTargetVault(targetVault, currentVault(), global)`. 같은 함수의 감시 handoff `:579`도 `readVault`를 쓴다
- `src/document/session.ts:422` 마운트 볼트 = `targetVault ?? routeDocumentPath(file)`. `:438`에서 그 볼트에 탭을 기록한다
- `src/workspace/vault-selection.ts:39-45` `routeDocumentPath`는 Vault를 반환하는 조회 이름인데, `routedVault`를 바꾸고 `routeCliFile`을 거쳐 `store.selectVault`까지 호출한다(`src/workspace/cli-routing.ts:40,43`). §9 기준 ⭐(CQS 위반)
- `src/main.ts:731,802,816,850,1195,1202,1209` `currentVault() ?? workspaceStore.getGlobalVault()`가 인라인으로 7번 있다. 같은 의미의 명명 함수 `resolveTargetVault`(`src/workspace/vault-routing.ts:95`)가 이미 있는데도 그렇다
- 진입점별 정책이 다르다. 탐색기는 원격일 때만 `vault`를 넘긴다(`main.ts:818-830`). 검색은 항상 넘기고(`:1202`), 최근 문서는 항목의 vault를, 히스토리는 `resolveTargetVault`를(`session.ts:773`) 쓴다
- git: `bcd4e5a`(2026-11-14) "closeActiveTab opened the next tab without passing its vault, so openInWindow re-derived it from the path"가 이 이원화 때문에 생긴 회귀다. 볼트 관련 fix 커밋은 24건이다
- 변경빈도: `src/document/session.ts` 8주 12커밋(코드 파일 중 1위), `src/main.ts` 8주 10커밋

**Interpretation** 볼트 판정의 Canonical Owner가 없다. 새 진입점(예: 백링크 패널, 플러그인 `openPath`)을 추가할 때마다 "vault를 넘길지"를 다시 정해야 한다. 넘기지 않으면 읽은 볼트와 탭을 기록하는 볼트가 조용히 갈라질 수 있다. 원격 볼트·하위 폴더 볼트(`f64e057`)처럼 볼트 종류가 늘수록 이 조합도 늘어난다.
**Confidence** HIGH — 코드 직접 근거, 실제 회귀 이력.
**Recommendation** 열기 요청 하나가 볼트를 한 번만 정하게 하는 방안을 검토한다. 예를 들어 열기 요청이 `{path, vault}`를 필수로 갖게 하고 각 진입점이 그 값을 채우는 식이다. `routeDocumentPath`의 조회와 선택(쓰기)을 나누는 것도 함께 검토한다. 구체 설계는 Planner 몫이다.

### D-014 릴리스·CI에 자동 테스트 게이트가 없다   [P1 · HIGH]

**Observation** vitest 2,735건과 cargo 489건이 있지만, 어떤 스크립트도 이를 강제하지 않는다.
**Evidence**
- `scripts/release.sh:166-167`은 `npm run release:build`만 실행한다. 그 안의 `tauri build`가 `src-tauri/tauri.conf.json:9 beforeBuildCommand: npm run build`(= typecheck + vite build)를 돈다. `npm test`·`cargo test` 호출은 없다(`grep -n "test" scripts/release.sh` 결과 없음)
- CI는 `.github/workflows/release-windows.yml` 하나뿐이고 `npm run build`(L84)만 돈다
- 테스트 실행은 에이전트 파이프라인 `.claude/skills/mermark-verify/SKILL.md`(Gate 2·3)에만 있다
- 변경빈도: 8주 동안 릴리스 14회(`chore(release)`), 그중 style/fix/feat 커밋 44건. memory "릴리스는 묻지 말고"에 따라 커밋하면 바로 릴리스한다
**Interpretation** 파이프라인을 거치지 않은 변경(작은 style 수정 등 — memory "verification lighter touch")이 테스트 없이 배포될 수 있다. D-001·D-004 같은 리팩터링의 안전망이 사람의 기억에 달려 있다. 사용자 원칙 "반복 규칙은 스크립트 게이트로"(memory)와도 어긋난다.
**Confidence** HIGH.
**Recommendation** release.sh 앞단에 `npm test`와 `cargo test`를 넣는 방안을 검토한다. 소요 시간이 문제면 빠른 부분 집합만 넣어도 된다.

### D-002 타입 있는 단일 IPC 클라이언트가 없고, 테스트 mock이 45벌이다   [P2 · HIGH]

**Observation** IPC 커맨드 52개가 문자열 이름과 `any` 인자로 호출된다. 프론트 20개 파일이 `@tauri-apps/api/core`를 직접 import한다.
**Evidence**
- 3경계 대조(HEAD): Rust 등록 52개(`src-tauri/src/lib.rs:435-486`). 프론트 호출 52/52(`invoke(` 39종 + 주입된 `call(` 13종: `remote_*`, attachment 3종). mock case 56개(`src/mocks/tauri-core.ts`, 플러그인 `open_url`/`check`과 SQLite 픽스처 이름 `users`/`orders`/`active_users` 포함)
- mock 누락: `create_markdown_file`(호출처 `src/markdown/wikilink.ts:204`). 기본 분기 `src/mocks/tauri-core.ts:1507-1509`가 경고만 남기고 `undefined`를 반환하므로 브라우저 모드에서 조용히 성공한 것처럼 보인다
- `#[tauri::command]`가 붙었지만 등록되지 않은 함수는 없다(`epubview.rs:200 read_text_entry`는 inherent 메서드라서 grep에 잡혔을 뿐 오탐이다)
- 45개 테스트 파일이 각자 `vi.mock("@tauri-apps/api/core")`를 쓴다. 공용 mock을 쓰는 테스트는 8개다. `tests/mock-parity.test.ts`는 동작 3묶음(remote_pair 거절, list_drives 모양, share 상태)만 검증한다
- `src/AGENTS.md` "Tauri calls are isolated behind the existing API/mocks"와 실제가 다르다(Drift DR-1)
- git: `89b141f` "tighten src/mocks/tauri-core.ts to the real wire contract", `7382b66` "verify byte-for-byte parity" 등 mock 정합 수정 이력. `src/mocks/tauri-core.ts`는 12개월 57커밋이고 `src-tauri/src/lib.rs`와 19회, `commands.rs`와 17회 동시 변경됐다
**Interpretation** 인자 키(snake↔camel)나 반환 모양이 바뀌면 tsc가 잡지 못한다. 손으로 쓴 테스트 mock이 백엔드와 얼마나 다른지 아무도 모른다. 09-25 진단 §3.3(단계 11–13)이 착수되지 않았다(`src/ipc/` 없음).
**Confidence** HIGH.
**Recommendation** 커맨드별 타입 함수를 모은 모듈 하나를 두고, 테스트 mock 대상을 그 모듈로 옮기는 방안을 검토한다. 시그니처 생성(tauri-specta 등) 도입 여부는 Planner가 판단한다.

### D-004 `main.ts` boot()에 조합 이상의 애플리케이션 로직이 남아 있다   [P2 · HIGH]

**Observation** DocumentSession 추출(09-26) 뒤에도 `boot()`가 L157–1693(1,537줄, 그중 주석 554줄)이다. 뷰어 열기 디스패치, 복구 모달, 외부 변경 해석, 볼트 fallback, 단축키 핸들러 19개가 클로저 안에 있다.
**Evidence**
- 뷰어 디스패치 `src/main.ts:587-776`(`viewerForEntry`, `openWithViewer`, `openPathEntry`, `openImageFromEditor`, `closeOpenViewer`, `openInNewWindow`)
- 복구·충돌 `main.ts:416-520`, `1068-1100`, `1384-1440`(`resolveExternalChange` + `onFileChanged`/`onFileUnavailable`)
- 단축키 `registerHandler(` 19회. 설정 `subscribe`/`bind` 17회. 패널 배선은 `createExplorerPanel` L799–932(약 130줄)
- 볼트 종류 `switch` 3곳(`main.ts:372,399,1060`)
- churn: 12개월 135커밋(코드 1위). 8주 10커밋으로 식는 중이다. 공동 변경은 `src/styles.css` 67회, `docs/FEATURES.md` 46회, `tests/main-wiring.test.ts` 40회(87%)
**Interpretation** 기능 하나를 추가해도 main.ts를 고쳐야 하는 경우가 많다. 이것이 FEATURES·styles와 함께 변경되는 이유다. 다만 핫스팟이 식고 있고 주석이 회귀 기록 역할을 하므로, 급한 분할보다 다음 기능이 닿는 조각부터 떼는 편이 ROI가 맞다.
**Confidence** HIGH.
**Recommendation** 09-25 진단 §3.1의 남은 조각(open-dispatch, recovery/external-change flow, app-commands)을 기능 작업과 함께 하나씩 떼는 방안을 검토한다. D-001과 D-005를 먼저 정리하면 비용이 줄어든다.

### D-005 소스 텍스트를 단언하는 테스트   [P2 · MEDIUM]

**Observation** 테스트 12개 파일이 `readFileSync("src/...")`로 소스 코드를 문자열로 읽어 `toContain`으로 단언한다.
**Evidence**
- `tests/main-wiring.test.ts:212-215`가 `src/main.ts`, `src/workspace/folder-vault-bookmark.ts`, `src/workspace/vault-selection.ts`, `src/document/session.ts`를 읽는다. 소스 단언은 77건(전체 `expect(` 383건 중)
- `src/workspace/vault-selection.ts:9-11` 주석: "tests/main-wiring.test.ts's `vaultSelectionSource` assertion pins the exact text"
- 그 밖에 `tests/document-transactions.test.ts`(6건), `tests/embed.test.ts`, `tests/guide-alignment.test.ts`, `tests/theme-contrast.test.ts`, `tests/typography-pass.test.ts` 등
- `src/main.ts` ↔ `tests/main-wiring.test.ts` 공동 변경 40회(87%)
**Interpretation** 동작은 그대로인데 이름이나 위치만 바꾸는 리팩터링이 테스트를 깬다. D-001·D-004를 정리할 때 마찰이 된다. 반면 "이 인라인을 다시 쓰지 마라"는 회귀 방지선(`not.toContain`)으로 쓰는 의도도 보인다. 그래서 일괄 제거가 아니라 분류가 필요하다.
**Confidence** MEDIUM — 의도된 관행일 수 있음(인간 확인 질문 Q4).
**Recommendation** 소스 단언을 (a) 금지 패턴 탐지와 (b) 배선 확인으로 나누는 방안을 검토한다. (a)는 lint성 스크립트로, (b)는 동작 테스트로 옮길 수 있다.

### D-010 로컬/원격 자산 접근이 FileHost 밖에서 매체마다 분기한다   [P2 · MEDIUM]

**Observation** 텍스트·목록 읽기는 `FileHostBackend`(`src/document/file-host.ts:20-28`) 하나로 볼트 종류를 숨긴다. 반면 바이트·이미지·동영상·뷰어 무장(arm)은 매체마다 로컬/원격을 따로 구현한다.
**Evidence**
- 이미지: `src/markdown/image.ts:32 isHostFetchedEmbed`, `:200-249`(원격은 `loadRemoteEmbed`, 로컬은 `convertFileSrc`). `src/markdown/remote-image.ts:46 remote_read_image`. 두 파일이 런타임에 서로 import한다(`image.ts:9` ↔ `remote-image.ts:15`)
- 동영상: `src/markdown/embed.ts:94,131,169` + `src/markdown/remote-video.ts:23`
- 뷰어 바이트: `src/chrome/viewer/file-bytes.ts:36`(로컬 fetch) / `:84,118`(`remote_read_asset`). 확장 5종이 각각 `open`/`openRemote` 쌍을 둔다(`src/extensions/pdf-viewer/index.ts:1375,1381` 등)
- 뷰어 무장: `hwp_open`/`hwp_open_remote`(`src/chrome/viewer/hwp-viewer.ts:192,200`), `arm_epub_view`/`arm_remote_epub_view`(`epub-viewer.ts:247-248`), `arm_html_view_root`/`arm_remote_html_view_root`(`src/extensions/html-viewer/index.ts:407,424`)
- 볼트 종류 분기(`isRemoteVault`·`persistenceKind` 비교)가 프론트 22개 파일에 있다
- git: fix 165건 중 remote 계열 39건(24%). 10-18 확인 결함 4(원격 동영상 미동작)가 이 구조에서 나왔다
**Interpretation** 원격 동등성(memory: 원격 뷰어 동등성)은 사용자 원칙이다. 지금 구조에서는 새 매체나 뷰어를 추가할 때마다 원격 경로를 따로 기억해서 만들어야 한다. 다만 `Viewer.openRemote?`를 선택 메서드로 두어 지원 여부를 표현한 설계(`registry.ts:73-94`)는 좋다.
**Confidence** MEDIUM — 분기 자체는 확실하다. 통합 비용 대비 이득은 로드맵(원격 확장 계획)에 달려 있다.
**Recommendation** FileHost에 바이트·자산 URL 읽기를 추가하는 방안을 검토한다. 뷰어는 `open(source)` 하나를 받고 바이트 로더는 셸이 넘기는 식이다.

### D-011 코드 주석이 저장소 밖 문서와 휘발성 설계 번호를 참조한다   [P3 · HIGH]

**Observation** `src/**/*.ts`에 `_workspace…/…`, `design §`, `Task N`, `Ruling N`, `task-8a` 같은 참조가 421곳 있다.
**Evidence**
- 파일별 상위: `src/main.ts` 47, `src/extensions/html-viewer/index.ts` 36, `src/chrome/viewer/epub-viewer.ts` 34, `src/mocks/tauri-core.ts` 22, `src/document/session.ts` 20
- `.gitignore`가 `_workspace*/`를 제외한다. 그래서 `_workspace/01_architect_design.md` 같은 경로 참조 25종은 저장소에서 따라갈 수 없다. `_workspace/`는 실행할 때마다 덮어써지므로 로컬에서도 다른 문서를 가리킨다
**Interpretation** 주석의 "왜"는 가치가 있지만 그 근거로 가는 링크가 끊겨 있다. AI와 사람 모두 같은 맥락을 되찾지 못한다(AI Navigability: Documentation Coverage).
**Confidence** HIGH.
**Recommendation** 장기 근거는 `docs/` 아래의 추적되는 결정 기록(ADR)으로 옮기는 방안을 검토한다. 그다음 주석은 그 ID를 가리키게 한다.

### D-003 와이어 계약을 Rust·TS·mock에 손으로 복사한다   [P2 · HIGH]

**Observation** 경계 양쪽이 지켜야 하는 상수와 오류 코드가 공유 원천 없이 복사돼 있다.
**Evidence**
- 이미지 확장자: `src-tauri/src/fs/link_targets.rs:32`, `src-tauri/src/attachment_import.rs:74`, `src/markdown/wikilink.ts:50`(정규식), `src/sidebar/explorer/file-icons.ts:35`. 잠금 테스트 `link_targets.rs:273`은 Rust 쪽에 하드코딩된 목록만 본다
- 편집 가능 텍스트: `link_targets.rs:43-44 is_editor_text_ext` ↔ `file-icons.ts:57 EDITABLE_TEXT_EXTENSIONS`(주석으로만 동기화)
- 아티팩트 접미사: `src-tauri/src/fs/listing.rs:10`, `fs/file_io.rs:122`, `attachment_import.rs:231` ↔ `src/editor.ts:108` ↔ `src/mocks/tauri-core.ts:376`
- 스캔 깊이: `src-tauri/src/fs/image_resolve.rs:62` ↔ `src/markdown/image-search-root.ts:15`. 제외 디렉터리: `fs/listing.rs:161` ↔ `src/mocks/tauri-core.ts:826`
- 오류 접두사 18종(`REMOTE:`, `CONFLICT:`, `MISSING:`, `SSH_TUNNEL_*:`, `PORT_*:`, `ATTACH_*:`, `ROLLBACK_*:` 등)을 TS 8개 파일이 `startsWith`로 파싱한다(`src/editor.ts:157,233`, `src/document/file-host.ts`, `src/workspace/remote-vault-dialog.ts`, `src/settings/remote-share-port.ts` 등)
- 도메인 규칙(`isEditableTextFile`, `IMAGE_EXTENSIONS`, `extensionOf`)이 아이콘 UI 파일 `src/sidebar/explorer/file-icons.ts`에 있다. document·markdown·chrome의 9개 파일이 이를 import한다(Drift DR-4)
- 선례: `tests/fixtures/remote-host-truth-table.json`은 Rust·TS·mock이 같은 파일을 읽는 공유 원천이다
**Interpretation** 값이 거의 바뀌지 않아 변경빈도는 낮다. 하지만 한쪽만 바꾸면 테스트가 통과한 채로 경계가 어긋난다.
**Confidence** HIGH.
**Recommendation** truth-table 픽스처 패턴을 확장자·접미사·오류 코드로 넓히는 방안을 검토한다(Rust·TS 테스트가 같은 JSON을 읽음). 파일 종류 규칙은 UI가 아닌 위치로 옮기는 것도 함께 검토한다.

### D-007 창 간 상태 동기화가 없다   [P2 · MEDIUM]

**Observation** 문서 창은 여러 개일 수 있다(`src-tauri/src/window.rs:21 open_path`, `src-tauri/capabilities/default.json` `"windows": ["main", "w*"]`). 그런데 설정·워크스페이스·탭 상태는 창마다 부팅할 때 한 번 읽고, 쓸 때는 전체를 덮어쓴다.
**Evidence**
- `src/settings/store.ts` `defineSetting`은 생성 시 한 번 `localStorage.getItem`을 한다. `src/workspace/workspace-state.ts:207` `constructor() { this.state = readState(); }`, `:288 commit`은 상태 전체를 쓴다
- `addEventListener("storage")`는 저장소 어디에도 없다
- 코드가 직접 인정한다: `src/workspace/workspace-state.ts:199-201` "창별 `WorkspaceStore` 캐시는 다른 창의 변경에 낡을 수 있어". 우회 처리는 CLI 공유 경로 하나뿐이다(`readPersistedWorkspaceState`)
**Interpretation** 창 A에서 볼트를 등록하고 창 B에서 탭을 바꾸면, B가 쓸 때 A의 등록이 사라질 수 있다(last-writer-wins). 재현 이력은 찾지 못했다.
**Confidence** MEDIUM — 구조적 잠재 불일치. 실제 사용 패턴 확인이 필요하다(Q5).
**Recommendation** 다중 창이 실사용 경로라면 `storage` 이벤트로 다시 읽기, 또는 쓰기 직전 병합하는 방안을 검토한다. 그렇지 않다면 "창 1개 전제"를 문서화하고 유지한다.

### D-009 경로 포함 판정 구현이 7벌이다   [P2 · MEDIUM]

**Observation** "경로 B가 루트 A 안에 있는가"를 여러 곳에서 서로 다른 엄격도로 구현한다.
**Evidence**
- Rust: `src-tauri/src/fs/paths.rs:339 is_within_base`(어휘적, normalize), `:355 file_target_is_within_base`(심링크면 canonicalize), `src-tauri/src/htmlview.rs:276 is_within_armed_root`(양쪽 canonicalize), `src-tauri/src/attachment_import.rs:200 picked_source_is_inside_vault`, `src-tauri/src/remote_host.rs:62 resolve_within` / `:91 canonicalize_within`(canonical 경로 반환으로 TOCTOU 회피)
- TS: `src/document/path.ts:30 isPathWithin`(루트 자신 포함, `\` 처리), `src/markdown/local-doc-link.ts:212 isPathInsideRoot`(루트 제외, `/`만)
- 순진한 접두사 비교: `src/sidebar/explorer/open-files-view.ts:45` `dir.startsWith(vaultRoot)`. 루트 `/a/b`, 파일 `/a/bc/x.md`이면 폴더 힌트가 `"c/"`로 나온다(표시만 잘못됨, 10-18 U10이 위치를 옮겨 남아 있음 — `710b24f`)
**Interpretation** Rust 쪽 차이는 대부분 의도(어휘적 스캔 vs 보안 경계)이고 각각 테스트가 있다. 위험은 새 호출자가 어느 변형을 써야 할지 모른다는 것이다. 실제로 TS에서 공용 함수가 있는데도 인라인 비교가 새로 생겼다.
**Confidence** MEDIUM.
**Recommendation** 변형별 용도(어휘적 / 보안 경계)를 이름으로 구분해 각 1개로 수렴하는 방안을 검토한다. `open-files-view.ts:45`는 `isPathWithin`을 재사용하면 된다.

### D-008 원격 호스트 async 핸들러 5개가 동기 fs IO를 직접 호출한다   [P3 · HIGH]

**Observation** `read_file_handler`만 `spawn_blocking`을 쓰고(`src-tauri/src/remote_host.rs:765`), 형제 핸들러는 async 본문에서 동기 IO를 한다.
**Evidence** `remote_host.rs:860 read_asset_handler`(L878 `std::fs::File::open`, L891 `read_to_end` — 최대 20 MiB), `:905 list_dir_handler`(L917), `:930 list_files_recursive_handler`(L942, 최대 1만 항목 walk), `:952 resolve_image_handler`(L961), `:966 list_link_targets_handler`(L974).
**Interpretation** 피어의 큰 요청이 tokio 워커를 잡는다. LAN 1:1 사용이라 실제 영향은 작지만, 같은 파일 안에 규칙이 둘이다(09-25 진단 §2.6이 아직 열려 있음).
**Confidence** HIGH(불일치) / MEDIUM(체감 영향).
**Recommendation** 5개 핸들러를 `spawn_blocking`으로 통일하는 방안을 검토한다(단순 작업).

### D-006 테마 권위가 둘이다(프리셋 이름 + 전체 스냅샷)   [P2 · HIGH]

**Observation** 테마는 `mermark.theme`(프리셋 이름)과 `mermark.themeJson`(토큰 전체 스냅샷, `name` 포함) 두 설정에 저장된다. 사용자가 프리셋을 고르기만 해도 스냅샷이 통째로 저장된다.
**Evidence**
- `src/settings/app.ts:25-28`, `:50-54` 두 설정. 동기화는 `loadPreset`(`:72-75`)과 `syncJsonToPreset`(`:85-87`, 이름이 다를 때만 덮어씀)
- `src/settings/theme-schema.ts:398 upgradePristinePreset`, `:437 PRESET_RETIREMENTS`, `:462 isRetiredPresetSnapshot`, `:473 snapRetiredPreset`
- git: `e9eabc8`(2026-11-14) "themeJson stores a full preset snapshot, so users who once loaded a preset stayed frozen on old values … A pinned-preset test fails if a preset changes without recording its retired values"
**Interpretation** 프리셋 색을 바꿀 때마다 이전 세대 값을 기록해야 하는 유지비가 생겼다(테스트로 강제됨). 근본 원인은 "사용자가 바꾼 것"과 "프리셋 기본값"이 한 스냅샷에 섞여 있다는 점이다.
**Confidence** HIGH(구조) — 변경빈도가 낮아 ROI는 낮다.
**Recommendation** 프리셋 이름 + 사용자 오버라이드만 저장하는 모델을 검토한다. 다만 지금의 retirement 테스트가 비용을 통제하고 있으므로 "현재 구조 유지"도 타당하다.

### D-012 스코프 AGENTS.md가 현재 코드와 어긋난다   [P3 · HIGH]

**Evidence** `src-tauri/src/AGENTS.md` WHERE TO LOOK "commands.rs: filesystem, paths, watchers, clipboard, bundles, and recursive scans"라고 하지만 실제 로직은 `src-tauri/src/fs/*.rs`에 있다. 루트 `AGENTS.md`(Generated 2026-08-11, commit e3cd43d) CODE MAP의 `read_file`/`write_file` → `commands.rs`도 같다. `src/AGENTS.md`의 IPC 격리 문구는 DR-1과 같다.
**Interpretation** 에이전트가 가장 먼저 읽는 지도가 낡았다.
**Recommendation** 이 index를 baseline으로 확정할 때 함께 갱신하는 방안을 검토한다.

### D-013 highlight.js 로더·HTML 줄 분할기가 2벌이다   [P3 · MEDIUM]

**Evidence** `src/markdown/code-highlight.ts:15-28 loadHljs`, `:44 splitHighlightedLines`("Unlike the code viewer's splitter…") ↔ `src/extensions/code-viewer/index.ts:149-165 hljsLoader` + 자체 splitter. 확장은 `src/api`만 import할 수 있어서 공유하려면 api에 노출해야 한다. 마크다운 쪽은 2026-11-14(`17d8fc0`)에 생겼다.
**Interpretation** 같은 hljs를 두 번 로드하지는 않지만(같은 동적 import 캐시), 언어 alias와 줄 분할 규칙이 갈라질 수 있다.
**Recommendation** 세 번째 소비자가 생기면 공용 primitive를 `src/api`로 올리는 방안을 검토한다. 지금은 유지해도 된다.
