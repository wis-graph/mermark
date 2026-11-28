---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# mermark 시스템 개요

## 목적
로컬 마크다운 문서를 Obsidian식 라이브 프리뷰로 편집·렌더링하는 데스크톱 에디터. CLI로 단일 파일을 바로 열 수 있고, 선택적으로 볼트(폴더)·탭·탐색기를 쓴다. 마크다운 외 파일(PDF·DOCX·XLSX·HTML·EPUB·HWP·SQLite·이미지·코드)은 뷰어로 연다. 다른 기기의 mermark가 공유한 볼트를 읽기 전용으로 여는 원격 볼트 기능이 있다.
근거: `CLAUDE.md`(1–3행), `docs/FEATURES.md`(L1–L5 계층, 기준 v0.25.3), `AGENTS.md` OVERVIEW.

## 주요 사용자
- 1차: 개발자 본인(macOS). 공개 가능한 품질을 목표로 한다(memory north-star-2026-09, "확인 필요"로 남김).
- 배포: macOS가 기본. Windows는 수동 `workflow_dispatch`(`.github/workflows/release-windows.yml`)로만.

## 주요 기능 (FEATURES.md 계층 요약)
| 계층 | 내용 |
|---|---|
| L1 백엔드 | 원자적 쓰기 + 충돌 가드, 단일 파일 감시, 디렉터리/재귀 리스팅, 이미지 해석, 커스텀 스킴(htmlview/epub), HWP·SQLite 네이티브 파싱, 원격 호스트·클라이언트 |
| L2 문서·워크스페이스 | DocumentSession 열기 트랜잭션, 볼트(영구/전역/원격), 탭, 히스토리, 복구 |
| L3 에디터 | CM6 라이브 프리뷰 피처 레지스트리, mermaid/math/table/code 위젯, 위키링크·각주·임베드 |
| L4 뷰어·확장 | 뷰어 레지스트리 + 셸, `src/api` 공개 표면을 통한 확장 5종 |
| L5 UI 크롬 | 타이틀바·상태바·사이드바 패널·설정 모달·테마 에디터·업데이트 |

## 스택
- 프론트엔드: TypeScript 5.6(strict), Vite 6, CodeMirror 6 + Lezer, mermaid 11, KaTeX, highlight.js, pdf.js, docx-preview, SheetJS(CDN tarball 고정). 프레임워크 없음(DOM 직접 구성).
- 백엔드: Rust, Tauri 2(+opener/updater/process/single-instance/dialog 플러그인), notify(파일 감시), axum 0.7 + tokio(원격 호스트), reqwest+rustls(원격 클라이언트), rusqlite, rhwp(git 고정), zip, arboard.
- 테스트: vitest + jsdom(`tests/` 177파일, `it()` 2,735건), cargo `#[test]` 489건, CDP 골든 스크립트(`scripts/*-golden.mjs`).

## 실행 단위
| 앱 | 진입점 | 비고 |
|---|---|---|
| 네이티브 백엔드 | `src-tauri/src/main.rs` → `src-tauri/src/lib.rs` `run()` | CLI 단락(`--version`, `bundle`, `share`) → 단일 인스턴스 → 웹뷰 |
| 프론트엔드 | `index.html` → `src/main.ts` `boot()` | 조합 루트 |
| 브라우저 모드 | `vite --mode browser`(포트 1430), `@tauri-apps/*` → `src/mocks/*` 별칭 | 골든·수동 확인용 |

## 외부 시스템
| 시스템 | 접근 경로 |
|---|---|
| GitHub Releases(`updater.json`) | `src/update/update-flow.ts` + tauri-plugin-updater (`src-tauri/tauri.conf.json` endpoints) |
| 원격 mermark 호스트(HTTP) | `src-tauri/src/remote_client.rs` ↔ `src-tauri/src/remote_host.rs` |
| SSH 터널 / Tailscale | `src-tauri/src/remote_ssh.rs`, `remote_share.rs`의 `remote_tailscale_available` |
| OS 기본 앱 | `src-tauri/src/external_open.rs`, tauri-plugin-opener |
| 클립보드 | `src-tauri/src/commands.rs` `copy_to_clipboard`(arboard) ← `src/clipboard.ts` |
| Google Fonts, YouTube 임베드 | `src-tauri/tauri.conf.json` CSP 허용 목록 |

## 빌드·배포
- `scripts/release.sh`가 빌드(`npm run release:build` = 서명키 고정 + `tauri build` → `beforeBuildCommand: npm run build` = `typecheck` + `vite build`)부터 업로드까지 소유.
- 자동 테스트 게이트 없음: release.sh·CI 어디에도 `npm test`/`cargo test`가 없다. 테스트는 에이전트 파이프라인(`.claude/skills/mermark-verify`)이 돌린다 → [D-014](known-debts.md#d-014).

## 규모 (HEAD 9db18ce)
- 커밋 641(2026-06-10~), 최근 8주 85커밋(10월 14, 11월 34).
- 프론트 LOC(테스트·생성물 제외): markdown 6.8k · settings 5.6k · chrome 4.4k · extensions 4.0k · sidebar 3.2k · document 2.9k · workspace 1.8k · main.ts 1.7k · mocks 1.7k. Rust 18.9k(내장 테스트 포함).
