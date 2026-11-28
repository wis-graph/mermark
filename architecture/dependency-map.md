---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# 의존성 지도

측정 방법: `src/**/*.ts`(테스트·`material-icons.generated.ts` 제외)의 상대 import를 모듈(`src/<dir>` 또는 루트 단일 파일) 단위로 집계했다. `import type`은 런타임 의존이 아니므로 뺐다. 스크립트는 세션 scratchpad에 두었고 저장소에는 없다.

## 1. 프론트엔드 모듈 그래프 (런타임 import, 간선 = 파일 수)

```mermaid
graph TD
  main["main.ts (조합 루트)"]
  main -->|19| chrome
  main -->|12| document
  main -->|10| workspace
  main -->|9| sidebar
  main -->|9| markdown
  main -->|5| settings
  editor["editor.ts"] -->|10| markdown
  editor -->|2| document
  markdown -->|11| document
  markdown -->|5| settings
  markdown -->|3| chrome
  markdown -->|2| sidebar
  markdown -->|1| workspace
  document -->|4| workspace
  document -->|2| sidebar
  document -->|1| editor
  workspace -->|10| document
  workspace -->|2| sidebar
  sidebar -->|6| chrome
  sidebar -->|3| document
  sidebar -->|2| workspace
  chrome -->|7| document
  chrome -->|3| settings
  chrome -->|2| markdown
  chrome -->|1| sidebar
  settings -->|1| chrome
  settings -->|1| markdown
  extensions -->|6| api
  api --> chrome
  api --> markdown
  api --> settings
  api --> sidebar
```

### 양방향 모듈 쌍 (런타임 기준)
| 쌍 | A→B | B→A | 해석 |
|---|---|---|---|
| document ↔ workspace | 4 | 10 | 볼트 개념이 document/document-vault.ts·file-host.ts에, 볼트 상태가 workspace/에 있다. 두 디렉터리가 한 도메인처럼 움직인다 |
| chrome ↔ sidebar | 1 | 6 | chrome/file-actions/builtin.ts:2가 `sidebar/explorer/file-icons`의 `IMAGE_EXTENSIONS`를 가져온다 |
| document ↔ sidebar | 2 | 3 | `document/session.ts:32 pushRecent`, `document/remote-unsupported-message.ts:19 extensionOf` |
| markdown ↔ sidebar | 2 | 2 | `markdown/wikilink.ts:8`, `markdown/local-doc-link.ts:18`이 `isEditableTextFile`을 sidebar에서 가져온다 |
| chrome ↔ markdown, chrome ↔ settings, markdown ↔ settings, document ↔ editor, document ↔ settings, markdown ↔ workspace, sidebar ↔ workspace | 1–5 | 1–3 | 기능 폴더 구조에서 흔한 상호 참조. 계층 규칙이 문서화돼 있지 않아 위반으로 판정하지 않는다 |

### 파일 단위 순환 (런타임)
- `src/markdown/image.ts:9` → `src/markdown/remote-image.ts`(`loadRemoteEmbed`) → `src/markdown/remote-image.ts:15` → `image.ts`(`resolveImageSrc`). 함수 호출 시점에만 쓰여 동작은 하지만, 로컬/원격 이미지 해석이 서로를 참조한다는 신호다([D-010](known-debts.md#d-010)).
- 그 밖의 파일 순환은 없다. 처음 집계에서 나온 10파일 SCC(`settings/app.ts` 경유)는 전부 `import type`이어서 런타임 순환이 아니다(`src/settings/app.ts:10-13`).

### 경계가 지켜지는 곳 (현재 구조 유지)
- **확장 → 공개 API만**: `src/extensions/**`의 내부 import 대상은 `src/api` 하나뿐이다(간선 6, 다른 모듈로 가는 간선 0). `src/AGENTS.md`의 "Do not import frontend internals from an extension" 규칙이 지켜진다.
- **CM6 표면**: effect·compartment·facet이 `editor.ts`·`live-preview/core.ts`에 모여 있다.

## 2. Rust 모듈 의존

```mermaid
graph TD
  lib["lib.rs run()"] --> commands
  lib --> cli & cli_control & single_instance & window
  lib --> htmlview & epubview & hwp & sqlite
  lib --> remote_client & remote_ssh & remote_share
  commands --> fs["fs/{paths,file_io,listing,link_targets,image_resolve,drives}"]
  commands --> watcher
  remote_share --> remote_host
  remote_host --> fs
  remote_host --> crypto_token
  htmlview --> crypto_token
  epubview --> crypto_token
  remote_token --> crypto_token
  attachment_import --> attachments
  attachment_import --> fs
```

- 09-25 진단이 지적한 "원격 호스트 → `#[tauri::command]` 함수 직접 호출"은 해소됐다. 지금은 `remote_host.rs:917,942,961,974`가 `crate::fs::*`를 호출한다. 다만 `fs::*` 시그니처가 아직 IPC 모양(`String` 인자, `Result<_, String>`)이다(`fs/listing.rs:125`).
- `mint_view_token`은 `crypto_token.rs`로 승격됐다(`htmlview.rs:50`, `epubview.rs:51`, `remote_host.rs:202,614`).

## 3. Drift — 의도된 구조 vs 실제

의도의 근거는 저장소 안 문서다: `src/AGENTS.md`, `src-tauri/src/AGENTS.md`, `AGENTS.md`, `CLAUDE.md`.

| # | 의도(근거) | 실제 | 판정 |
|---|---|---|---|
| DR-1 | "Tauri calls are isolated behind the existing API/mocks and should retain exact command names"(`src/AGENTS.md` CONVENTIONS) | 프론트 20개 파일이 `@tauri-apps/api/core`를 직접 import한다. 커맨드명은 문자열 리터럴이고 타입 있는 클라이언트가 없다. 테스트 45개 파일이 각자 `vi.mock("@tauri-apps/api/core")`를 쓴다 | Drift → [D-002](known-debts.md#d-002) |
| DR-2 | "commands.rs: filesystem, paths, watchers, clipboard, bundles, and recursive scans"(`src-tauri/src/AGENTS.md`), CODE MAP `read_file`/`write_file` → `commands.rs`(`AGENTS.md`) | 로직은 `src-tauri/src/fs/*.rs`에 있고 `commands.rs`는 222줄짜리 어댑터다 | 문서가 낡음 → [D-012](known-debts.md#d-012) |
| DR-3 | 도메인 규칙은 명명 함수 하나에(`~/.claude` 원칙, `vault-routing.ts:95` 주석 "the entire fix … collapses to this one three-way ??") | 같은 fallback이 `main.ts`에 7번 인라인으로 있고, 열기 트랜잭션 안에서 읽기와 마운트가 서로 다른 규칙을 쓴다 | Drift → [D-001](known-debts.md#d-001) |
| DR-4 | 파일 종류 규칙(편집 가능 텍스트, 이미지 확장자)은 도메인 규칙 | `src/sidebar/explorer/file-icons.ts`(아이콘 UI 파일)에 있고 9개 파일(document·markdown·chrome 포함)이 가져다 쓴다 | 위치 Drift(경미) → [D-003](known-debts.md#d-003)에 포함 |
| DR-5 | 원격 호스트 핸들러는 블로킹 IO를 `spawn_blocking`으로 감싼다(`remote_host.rs:765` 선례와 주석) | 형제 핸들러 5개는 async 본문에서 동기 IO를 직접 호출한다 | Drift → [D-008](known-debts.md#d-008) |
| DR-6 | "반복되는 규칙은 스크립트 게이트로"(memory: rules-in-pipeline) | release.sh·CI에 테스트 단계가 없다 | Drift → [D-014](known-debts.md#d-014) |

## 4. 상태 지도 (쓰기 지점 · 권위)

| 상태(정체) | 권위 있는 쓰기 지점 | 파생 뷰(제외) | 판정 |
|---|---|---|---|
| 현재 문서(editor·file·baseDir·isRemote) | `src/document/session.ts` 내부 셀(`openInWindow` L436–437) | 모드 표시기(`main.ts:286`), 아웃라인·탐색기 하이라이트 | 단일 권위 ✓ (09-25 이후 개선) |
| **현재 볼트** | ① `vault-selection.ts` `routedVault`(창 메모리, `setRoutedVault` L46, `routeDocumentPath` L43) ② `WorkspaceStore` `currentVaultId`(영속, `cli-routing.ts:40,43`의 `store.selectVault`) | `currentVault() = routedVault ?? selected`(`vault-selection.ts:36-38`) | **권위 2개**. `routeDocumentPath`는 조회 이름인데 ①과 ②를 둘 다 쓴다(⭐ CQS) → D-001 |
| 문서의 소속 볼트(열기 시) | `session.ts:572` `resolveTargetVault(explicit, currentVault(), global)`(읽기·감시용)와 `session.ts:422` `targetVault ?? routeDocumentPath(file)`(마운트·탭용) | — | **같은 트랜잭션 안에서 규칙 2개** → D-001 |
| 볼트별 탭 | `vault-tabs.ts:85-86`(localStorage), `session.ts:438 vaultTabs.open` | 열린 파일 보기 | 단일 ✓ |
| 설정 값 | `defineSetting().set`(`settings/store.ts`) → listeners | CSS 변수 sink(`boot-sinks.ts`) | 단일 ✓ |
| **테마** | `mermark.theme`(프리셋 이름)와 `mermark.themeJson`(전체 토큰 스냅샷). 동기화는 `loadPreset`(`app.ts:72-75`)와 `syncJsonToPreset`(`app.ts:85-87`) | `themeToVars` → CSS 변수 | **권위 2개 + 스냅샷 고착**(`e9eabc8`) → D-006 |
| 창 간 공유 상태(설정·워크스페이스·탭) | 창마다 부팅 때 localStorage를 한 번 읽는다(`store.ts` `defineSetting`, `workspace-state.ts:207`). 쓸 때는 전체를 덮어쓴다(`workspace-state.ts:288 commit`) | — | `storage` 이벤트 리스너가 없다. 창 여러 개가 동시에 쓰면 마지막에 쓴 창이 이긴다. 코드도 인정한다(`workspace-state.ts:199-201`) → D-007 |
| 디스크 문서 mtime baseline | `editor.ts` `baseline`(save/overwrite 후 갱신) ↔ Rust `watcher.rs` self-write 기록 | — | 경계 양쪽에 짝으로 있다. 의도된 이중화(충돌 가드)여서 부채가 아니다 |
| 원격 공유 상태 | Rust `remote_share.rs`(SSOT) → `remote-share-changed` 이벤트(`:522`) → `remote-share-panel.ts:635` | 패널 표시 | 단일 ✓ |
