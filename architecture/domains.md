---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# 도메인 정의

> 참고용 초안 — 모든 항목이 `[AI 추정 ⚠️]`이다. 게이트 1에서 사람이 확인하면 `[확인됨]`으로 바꾼다.
> 디렉터리가 아니라 코드가 하는 일로 나눴다. 그래서 한 디렉터리가 여러 도메인에 걸칠 수 있다(예: `src/settings/remote-share-*`는 remote 도메인이다).

## 도메인 지도

```mermaid
graph LR
  shell[app-shell<br/>main.ts] --> doc[document]
  shell --> ws[workspace-vault]
  shell --> nav[file-navigation]
  shell --> view[viewers]
  shell --> set[settings-theme]
  doc --> ws
  doc --> md[markdown-editor]
  md --> doc
  md --> ws
  md --> view
  nav --> ws
  nav --> doc
  view --> ws
  remote[remote] --> ws
  remote --> doc
  doc -. IPC .-> native[native-host / Rust]
  remote -. IPC+HTTP .-> native
```

---

## 1. document — 문서 생명주기  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 지금 열린 문서 하나를 안전하게 열고, 저장하고, 바꾸고, 복구한다.
- **책임**: 열기 트랜잭션(`runTransition` — 요청 토큰으로 낡은 응답 폐기), 자동 저장과 충돌 가드(baseline mtime), 외부 변경 처리, 복구 모달, 히스토리(뒤로/앞으로), 문서별 스크롤·커서 저장.
- **Entity**: DocumentSession, EditorController, FileContent `{text, mtime}`, NavHistory, ConflictIdentity.
- **Use Case**: 탐색기·검색·최근 문서·CLI에서 열기 / 자동 저장 / 외부 변경 시 다시 읽기 또는 충돌 모달 / 탭 닫기 / 히스토리 이동.
- **Entry Point**: `src/main.ts`(onFileChanged L1432, onFileUnavailable L1436, cli-open-request L956), `src/document/file-watch.ts:158,162`.
- **Canonical Owner**: `src/document/session.ts`(트랜잭션), `src/editor.ts`(저장), `src-tauri/src/fs/file_io.rs`(원자적 쓰기).
- **소유 데이터**: localStorage `mermark.session.*`, 디스크 아티팩트 `.mermark-tmp.N`/`.mermark-recovered`.
- **의존**: workspace-vault(어느 볼트로 읽고 쓸지), markdown-editor(마운트), settings-theme.

## 2. workspace-vault — 볼트·탭·라우팅  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 문서를 볼트 단위로 묶고 "지금 어느 볼트인가"를 정한다.
- **책임**: 볼트 3종(`permanent`/`global`/`remote`, `persistenceKind`) 등록·해제, 현재 볼트 선택(`routedVault` 셀 + 저장된 `currentVaultId`), 볼트별 탭, 경로→볼트 라우팅, 레거시 즐겨찾기·최근 문서 마이그레이션.
- **Entity**: Vault(PermanentVault/GlobalVault/RemoteVault), Workspace, VaultTab, WorkspaceState.
- **Entry Point**: `src/workspace/workspace-sidebar.ts`, `src/workspace/remote-vault-dialog.ts`, `src/workspace/cli-routing.ts`.
- **Canonical Owner**: `src/workspace/workspace-state.ts`(WorkspaceStore), `src/workspace/vault-routing.ts`(순수 정책), `src/workspace/vault-selection.ts`(routedVault).
- **소유 데이터**: `mermark.workspaceState`, `mermark.vaultTabs.*`, `mermark.vaultCollapsed.*`.
- **주의**: "문서가 속한 볼트" 판정 규칙이 두 개다 → [D-001](known-debts.md#d-001).

## 3. markdown-editor — 라이브 프리뷰 편집기  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 마크다운 원문을 편집하면서 렌더 결과를 같은 화면에 보인다.
- **책임**: CM6 상태·뷰 구성(`mountEditor`), 피처 레지스트리(first-claim-wins), 블록 StateField + `refreshBlocks` effect, 위젯(mermaid·math·table·code·frontmatter), 위키링크·표준 링크·각주·임베드·이미지 해석, 이미지 첨부, bundle(⌘⇧C).
- **Entry Point**: `src/editor.ts:337 mountEditor`, `src/markdown/live-preview/index.ts`.
- **Canonical Owner**: `src/markdown/live-preview/core.ts`, `src/markdown/live-preview/feature-registry.ts`.
- **CM6 표면이 작다**: StateEffect 1개(`core.ts:356 refreshBlocks`), Compartment 3개(`editor.ts:400-402`), Facet 2개(`modeFacet`, `documentVault`). 상태 흐름이 단순해 진단 대상이 아니다(현재 구조 유지).
- **소유 데이터**: 없음(문서 텍스트는 document 소유). 첨부 파일은 볼트의 `.attachments/`.

## 4. viewers — 비-마크다운 뷰어  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 마크다운이 아닌 파일을 앱 안에서 읽기 전용으로 본다.
- **책임**: 뷰어 레지스트리(`registerViewer`/`viewerFor`, 확장자 claim), 공용 셸(헤더·줌·Esc), 로컬/원격 바이트 읽기, 보안 격리(htmlview·epub 커스텀 스킴 + 토큰, HWP는 data URL 이미지).
- **두 등급**: 1st-party(`src/chrome/viewer/` — image/epub/hwp/sqlite, IPC 직접 호출)와 확장(`src/extensions/` — pdf/docx/excel/html/code, `src/api`만 import).
- **원격 지원**: `Viewer.openRemote?`가 있으면 지원(`registry.ts:94 viewerSupportsRemote`). SQLite만 미지원(의도).
- **Canonical Owner**: `src/chrome/viewer/registry.ts`, `src/chrome/viewer/shell.ts`, `src/chrome/viewer/file-bytes.ts`.

## 5. file-navigation — 탐색·검색·아웃라인  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 파일을 찾아서 연다.
- **책임**: 탐색기(레이지 1단계 리스팅, 내 컴퓨터, 열린 파일 보기, 우클릭 메뉴), 파일 찾기(재귀 스캔 + fuzzy, 요청 시만 — 상주 인덱스 금지 원칙), 아웃라인, 최근 문서, 사이드바 패널 레지스트리·sash.
- **Canonical Owner**: `src/sidebar/explorer/explorer-panel.ts`(26개 콜백을 주입받는 도메인-블라인드 패널), `src-tauri/src/fs/listing.rs`.
- **소유 데이터**: 설정(`explorerView`, `showHiddenFiles`), `recentDocsSetting`.

## 6. remote — 원격 볼트 클라이언트 + 공유 호스트  `[AI 추정 ⚠️]` · Confidence MEDIUM
- **목적**: 다른 기기의 볼트를 읽기 전용으로 열고(클라이언트), 내 볼트를 공유한다(호스트).
- **클라이언트**: 페어링(`remote_pair`), SSH 터널(`remote_ssh_connect`), 조회 9종(`remote_client.rs`), 프론트 `remoteFileHost`(`src/document/file-host.ts:198`), 오류 분류(`classifyRemoteError` :55).
- **호스트**: axum 라우트 표(`remote_host.rs` `get_routes()`), 요청 게이트 `authorize → armed_vault → safe_path`, 페어링 코드 상태기계, 공유 제어(`remote_share.rs`), CLI `mermark share`.
- **Confidence가 MEDIUM인 이유**: 소스가 `src/settings/remote-share-*`(4), `src/document/{file-host,remote-host-field,share-port-rules,remote-unsupported-message}`, `src/workspace/{add-remote-vault,remote-vault-dialog}`, `src/markdown/{remote-image,remote-video}`에 흩어져 있다. 도메인 경계가 디렉터리에 드러나지 않는다.
- **버그 밀도**: `fix(...)` 커밋 165건 중 remote 계열 스코프(remote 15, remote-vault 12, remote-share 4, remote-host 4, remote-token 2, remote-ssh 2) 39건(24%).

## 7. settings-theme — 설정 SSOT·테마  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 사용자 설정과 테마를 한 곳에서 정의하고 DOM에 한 방향으로 반영한다.
- **책임**: `defineSetting`(localStorage 영속 + 구독), `registerSetting`(패널 메타), sink(설정 → CSS 변수), 테마 프리셋 + 토큰 JSON + 비주얼 에디터, 키바인딩 편집, 버전·업데이트 패널.
- **Canonical Owner**: `src/settings/store.ts`, `src/settings/app.ts`, `src/settings/boot-sinks.ts`, `src/settings/theme-schema.ts`.
- **평가**: 설정 SSOT는 잘 지켜진다(설정 하나 = writer 하나 = sink 하나, `boot-sinks.ts` 주석·코드). 테마만 권위가 둘(프리셋 이름 + 전체 스냅샷)이다 → [D-006](known-debts.md#d-006).

## 8. app-shell — 조합 루트·크롬  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 위 도메인을 조립하고 화면 틀·단축키·업데이트를 제공한다.
- **Canonical Owner**: `src/main.ts`(boot 1,537줄, 그중 주석 554줄), `src/shortcuts/registry.ts`, `src/update/update-flow.ts`.
- **주의**: 조합 이상의 일(뷰어 디스패치, 복구 모달, 외부 변경 해석, 볼트 fallback)이 아직 `boot()` 클로저에 있다 → [D-004](known-debts.md#d-004).

## 9. native-host — Rust 호스트  `[AI 추정 ⚠️]` · Confidence HIGH
- **목적**: 프로세스 부팅, CLI, 단일 인스턴스, 창, IPC 커맨드 등록.
- **Canonical Owner**: `src-tauri/src/lib.rs`(`run()`: 커맨드 52개 L435–486, 스킴 L410·L425), `src-tauri/src/cli.rs`, `src-tauri/src/single_instance.rs`, `src-tauri/src/window.rs`.
- **평가**: 09-25 진단의 `commands.rs` 분할이 끝났다(`commands.rs` 222줄 어댑터 + `fs/{paths,file_io,listing,link_targets,image_resolve,drives}.rs`). 원격 호스트의 블로킹 IO만 남았다 → [D-008](known-debts.md#d-008).

---

## 인간 확인이 필요한 해석
1. remote를 독립 도메인으로 볼지, workspace-vault의 하위 기능으로 볼지.
2. "현재 볼트"의 정답이 저장된 선택(`currentVaultId`)인지, 창별 라우팅(`routedVault`)인지.
3. 1st-party 뷰어(IPC 직접 호출)와 확장 뷰어(`src/api` 경유)의 등급 차이가 의도된 영구 구조인지.
