---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# 주요 데이터 흐름

호출 체인은 실제 코드를 따라가며 확인한 것이다(`파일:라인`).

## UC1. 탐색기에서 문서 열기 (로컬 볼트)
1. `src/sidebar/explorer/explorer-panel.ts` 행 클릭 → 주입된 `onOpenFile`
2. `src/main.ts:818` `onOpenFile` → `session.openFromPanel(absPath, {panelVault: currentVault(), vault: 원격일 때만})`
3. `src/document/session.ts:605` `openFromPanel` — 아직 연 문서가 없고 원격이 아니면 `location.href = createDocumentReloadUrl(...)`(L608, 페이지 리로드). 그 밖에는 →
4. `session.ts:587` `openDocumentSafely` → `:564` `openDocument`
   - 읽기 볼트: `:572` `resolveTargetVault(opts.vault, currentVault(), global)`
   - `:269` `runTransition`: 토큰 발급 → `read` → `commitBeforeSwitch`(이전 버퍼 저장) → 감시 handoff → commit
5. read: `src/document/file-host.ts:33` `invoke("read_file")` → `src-tauri/src/commands.rs:14` → `src-tauri/src/fs/file_io.rs`
6. handoff: `src/document/file-watch.ts:47` `invoke("watch_file")` → `commands.rs:53` → `src-tauri/src/watcher.rs`(슬롯 교체)
7. commit: `session.ts:407` `openInWindow` — **마운트 볼트는 `:422` `targetVault ?? routeDocumentPath(file)`로 다시 구한다**(경로 기반이고 `store.selectVault`를 부수효과로 호출, `src/workspace/vault-selection.ts:39-45`, `src/workspace/cli-routing.ts:31-45`) → `vaultTabs.open` → `src/editor.ts:337` `mountEditor`
- **관찰**: 4단계와 7단계의 볼트 규칙이 다르다. 호출자가 `vault`를 안 넘기면 읽기·감시는 "현재 볼트"로, 마운트·탭은 "경로가 속한 볼트"로 간다 → [D-001](known-debts.md#d-001).

## UC2. 자동 저장
1. CM6 변경 → `src/editor.ts` 디바운스 → `save(text)`(L143)
2. `editor.ts:149` `invoke("write_file", {path, text, baseline})`
3. `src-tauri/src/commands.rs:38` → `src-tauri/src/fs/file_io.rs:94` `write_file_with_state`: 절대경로 확인 → baseline mtime 비교(다르면 `CONFLICT:`, 원본이 사라졌으면 `MISSING:`) → `<file>.mermark-tmp.N`(L122)에 쓰고 rename → self-write 기록
4. 성공하면 새 mtime이 `baseline`이 되고 `onStatus("saved")` → `src/main.ts:331` `save.set` → `src/chrome/status-bar/save-status.ts`
5. 실패하면 `editor.ts:157` `msg.startsWith("CONFLICT")`로 판정하고 자동 저장을 멈춘다(문자열 접두사 프로토콜 → [D-003](known-debts.md#d-003))

## UC3. 외부 변경 감지
1. `src-tauri/src/watcher.rs:188` `emit("file-changed", {path, generation, text, mtime})`(자기 쓰기는 억제). 삭제·읽기 불가는 `:154,166` `file-unavailable`
2. `src/document/file-watch.ts:158` `listen` → `src/main.ts:1432` `onFileChanged` → generation 확인(`session.acceptsWatchEvent`) → `main.ts:1384` `resolveExternalChange`
3. 미저장 편집이 없으면 `reloadFromFile`. 있으면 `conflictRecovery.detect` → `openConflictModal`(keep mine / apply external / merge)

## UC4. 원격 볼트 문서 읽기
1. 등록: `src/workspace/remote-vault-dialog.ts:175-177` `remote_ssh_connect` → `remote_pair` → `src-tauri/src/remote_client.rs:296` → 토큰은 `remote_token.rs` `ClientTokens`(config dir)
2. 열기: UC1과 같은 트랜잭션. 읽기는 `fileHostFor(remoteVault)` → `src/document/file-host.ts:235` `afterTunnel(...) → invoke("remote_read_file")` → `remote_client.rs:374` → `send_authorized`(L245) → HTTP
3. 호스트: `src-tauri/src/remote_host.rs:747` `read_file_handler`: `authorize`(L752) → `armed_vault` → `safe_path`(canonicalize 봉쇄) → `spawn_blocking(read_file_bounded)`(L765)
4. 오류: 문자열 `REMOTE:<kind>` → `file-host.ts:55` `classifyRemoteError` → 사이드바 배지·복구 모달
5. 원격 문서는 읽기 전용이다. `editor.ts`의 `readOnly` 가드 7곳(L124,144,201,219,267,286,297)이 `REMOTE_READONLY_MESSAGE`로 쓰기를 거절한다

## UC5. 뷰어로 열기 (PDF 예)
1. 탐색기 `onOpenWithViewer` → `src/main.ts:850` `openWithViewer(absPath, currentVault() ?? global)` → `main.ts:608`
2. `main.ts:587` `viewerForEntry` → `src/chrome/viewer/registry.ts:139` `viewerFor(ext)` (사용자가 끈 뷰어는 걸러냄)
3. 원격이면 `viewerSupportsRemote`(`registry.ts:94`)를 확인한 뒤 `openRemote(source)`, 로컬이면 `open(absPath)`. 슬롯은 `src/chrome/viewer/dont-stack-slot.ts`
4. 바이트: 로컬 `src/chrome/viewer/file-bytes.ts:36` `fetch(convertFileSrc(path))`(asset 프로토콜) / 원격 `file-bytes.ts:84,118` `invoke("remote_read_asset")` → `remote_host.rs:860` `read_asset_handler`(**동기 IO**, [D-008](known-debts.md#d-008))
5. `src/extensions/pdf-viewer/index.ts:1375/1381` → `openPdfViewerFromBytes` → `openViewerShell`

## UC6. CLI로 파일 열기 (앱이 이미 떠 있을 때)
1. `mermark note.md` → `src-tauri/src/lib.rs` `run()` → `cli.rs:196` `classify_launch` → single-instance 플러그인 → `src-tauri/src/single_instance.rs:497` `emit_to(<ready 창>, "cli-open-request", {id, path})`
2. `src/main.ts:956` `listen("cli-open-request", {target: label})` → `openPathEntry` → `openDocumentSafely` → `invoke("acknowledge_open_request", {id, outcome})`(L960)
3. 창 준비 신호: `invoke("register_window_ready")`(L967)는 listen을 걸고 **나서** 보낸다(순서가 바뀌면 요청이 유실된다는 주석 L964–965)

## UC7. 설정 변경 → 화면 반영
1. `src/settings/panel/controls.ts` 컨트롤 → `setting.set(v)`(`src/settings/store.ts` `defineSetting`: 같은 값이면 무시 → localStorage 저장 → listener 통지)
2. `src/settings/boot-sinks.ts` 바인딩 → `cssVarSink("--editor-font-size")` 등 → `document.documentElement.style`
3. 에디터 관련 설정은 `editor.ts:400-402` Compartment를 reconfigure하거나, `refreshBlocks`(`editor.ts:425`)로 블록 위젯을 다시 그린다

---

## 이벤트 지도

### Tauri 이벤트 (Rust → TS)
| 이벤트 | emit | listen | 비고 |
|---|---|---|---|
| `file-changed` | `src-tauri/src/watcher.rs:188` | `src/document/file-watch.ts:158` | generation으로 낡은 이벤트 거름 |
| `file-unavailable` | `watcher.rs:154,166` | `file-watch.ts:162` | deleted / unreadable |
| `cli-open-request` | `src-tauri/src/single_instance.rs:497`(emit_to 창) | `src/main.ts:956` | ack 커맨드로 응답 |
| `cli-share-request` | `src-tauri/src/cli_control.rs:339`(emit_to 창) | `src/main.ts:966` | `complete_cli_request`로 응답 |
| `remote-share-changed` | `src-tauri/src/remote_share.rs:522` | `src/settings/remote-share-panel.ts:635` | 공유 상태 SSOT는 Rust |

이벤트 이름은 양쪽 모두 문자열 리터럴이다. 5개뿐이고 핸들러가 각각 하나라 명령 분산은 없다.

### DOM CustomEvent
| 이벤트 | 발행 | 소비 |
|---|---|---|
| `mermaid-open-fullscreen` | `src/markdown/mermaid-widget.ts:146` | main.ts의 라이트박스 배선 |
| `mermaid-rendered` | `mermaid-widget.ts:289` | 높이 재측정·골든 |

### 모듈 슬롯 (렌더러 → 앱 명령 역주입)
`src/markdown/document-open.ts:23 setDocumentOpenHandler`, `src/markdown/image-open.ts:13 setImageOpenHandler`, `src/markdown/image-search-root.ts:85 setImageSearchRoot`. 모두 `main.ts`가 한 번 주입한다. markdown 계층이 app-shell을 import하지 않게 하는 의도적 역전이다(현재 구조 유지).

### 키보드 (명령 분산 후보 점검)
- 전역 단축키: `src/shortcuts/registry.ts:186` `installDispatcher` — window capture 리스너 1개. 포커스가 `[role="dialog"]`/`[aria-modal]` 안이면 양보한다(L193).
- 오버레이별 Escape: `document` capture 리스너 6개(`settings/panel/modal.ts:245`, `settings/panel/controls.ts:639`, `document/recovery-modal.ts:125`, `document/conflict/conflict-modal.ts:158`, `chrome/context-menu.ts:198`, `chrome/viewer/shell.ts:316`). 이 중 `stopImmediatePropagation`은 conflict-modal(`:145`)만 한다.
- 판정: 같은 Escape를 여러 핸들러가 각자 해석하지만, dialog 양보 규약이 있고 Escape 관련 수정 이력이 없다(`git log --grep=esc`). **현재 구조 유지**. 오버레이가 겹치는 기능을 추가할 때는 다시 볼 것(LOW).

### 사용자 입력 → 문서 열기 진입점 (같은 명령, 다른 해석)
| 진입점 | 볼트 전달 방식 | 위치 |
|---|---|---|
| 탐색기 클릭 | 원격일 때만 `vault` 전달, 아니면 경로로 재유도 | `src/main.ts:818-830` |
| 검색 결과 | 항상 `searchScanVault ?? currentVault() ?? global` | `main.ts:1202` |
| 최근 문서 | 항목에 저장된 vault | `main.ts:1027` `openRecentEntry` |
| 히스토리 | 항목 vaultId → `resolveTargetVault` | `src/document/session.ts:773` |
| 탭 닫기 후 다음 탭 | 닫는 탭의 vault(`bcd4e5a`에서 추가) | `session.ts:677` |
| CLI·경로 프롬프트 | `openPathEntry`의 라우팅 | `main.ts:696` |
| 이미지 → 뷰어 | `docVault ?? currentVault() ?? global` | `main.ts:731` |

같은 "문서 열기"를 진입점마다 다르게 해석한다 → [D-001](known-debts.md#d-001)의 근거.
