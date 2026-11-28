---
generated_by: architecture-auditor
baseline_commit: 9db18ce
updated_at: 2026-11-20
status: draft
---

# 아키텍처 감사 보고서 — 2026-11-20 (Full)

범위: 저장소 전체(`src/`, `src-tauri/src/`, `tests/`, `scripts/`). 분석에서 뺀 것: `_workspace*/`, `dist/`, `node_modules/`, `final/`, `scratchpad/`, 생성물 `material-icons.generated.ts`. HEAD `9db18ce`(v0.25.3).
이전 진단과 견주었다: `docs/reviews/2026-09-25-architecture-diagnosis.md`, `docs/reviews/intent-review-2026-10-18.md`.

## 1. Executive Summary
- 09-25 진단의 큰 처방 두 가지는 실행됐다. `commands.rs`(2,675→222줄)가 `fs/` 모듈로 나뉘었고, `main.ts`(2,325→1,693줄)의 열기 트랜잭션 4벌은 `DocumentSession.runTransition` 하나로 접혔다. 10-18 확인 결함 4건(재시작 전 버퍼 확정, 충돌 정책 no-op, 컨트롤 구독 누수, 원격 동영상)도 해소됐다.
- 지금 가장 비싼 구조 문제는 **"문서가 어느 볼트에 속하나"를 정하는 규칙이 둘**이라는 점이다(D-001). 한 트랜잭션 안에서 읽기는 현재 볼트를, 마운트·탭은 경로를 따른다. 진입점마다 vault를 넘기는 정책도 다르다. 2026-11-14 회귀(`bcd4e5a`)가 이 구조에서 나왔고, 볼트 종류가 늘수록 같은 종류의 버그가 늘어난다.
- 두 번째 축은 **경계 계약을 손으로 맞추는 것**이다. 타입 있는 IPC 클라이언트가 없고(D-002), 테스트 mock이 45벌이며, 상수와 오류 코드를 Rust·TS·mock에 복사한다(D-003). 로컬/원격 자산 분기도 매체마다 따로 있다(D-010). fix 커밋의 24%가 remote 계열이다.
- 안전망 문제: 테스트 3,200여 건이 있지만 릴리스·CI가 강제하지 않는다(D-014). 8주에 14번 릴리스했다.
- 유지할 것: 설정 SSOT, CM6 live-preview 구조, 확장→`src/api` 경계, 원격 호스트 라우트 표와 요청 게이트, `styles.css`(churn 1위지만 구조 문제의 증거가 없음).

## 2. System Architecture Overview
Tauri 2 단일 프로세스 앱이다. Rust 백엔드(`src-tauri/src/lib.rs` `run()`: IPC 커맨드 52개, 커스텀 스킴 `htmlview`/`epub`, 단일 인스턴스, CLI 단락)와 TS 프런트(`src/main.ts` `boot()` 조합 루트)로 이뤄진다. 원격 볼트는 같은 앱 두 개가 HTTP(axum ↔ reqwest)로 통신하는 구조다. 상세: [overview.md](overview.md).

## 3. Domain Map
9개 도메인: document · workspace-vault · markdown-editor · viewers · file-navigation · remote · settings-theme · app-shell · native-host. remote만 Confidence MEDIUM이다(소스가 5개 디렉터리에 흩어짐). 상세: [domains.md](domains.md), 인덱스: [architecture-index.yaml](architecture-index.yaml).

## 4. Dependency Map
- 확장 → `src/api` 경계는 완전히 지켜진다(외부 간선 0).
- 런타임 양방향 모듈 쌍 11개. 가장 강한 것은 document ↔ workspace(4/10)다. 계층 규칙이 문서화돼 있지 않아 위반으로 판정하지 않았다.
- 런타임 파일 순환은 1개다: `markdown/image.ts` ↔ `markdown/remote-image.ts`.
- Rust: 원격 호스트 → `#[tauri::command]` 직접 호출은 해소됐다(지금은 `crate::fs::*` 호출).
상세: [dependency-map.md](dependency-map.md).

## 5. Data Flow
UC 7개(탐색기 열기, 자동 저장, 외부 변경, 원격 읽기, 뷰어, CLI 열기, 설정 반영), Tauri 이벤트 5종, DOM 이벤트 2종, 모듈 슬롯 3개, 키보드 진입점을 정리했다. 핵심 관찰은 "문서 열기" 진입점 7곳이 볼트를 서로 다르게 해석한다는 것이다. 상세: [data-flow.md](data-flow.md).

## 6. Architecture Drift
| # | 요지 | 부채 |
|---|---|---|
| DR-1 | `src/AGENTS.md` "Tauri calls isolated behind API/mocks"라고 하지만 실제로는 20파일이 `invoke`를 직접 쓴다 | D-002 |
| DR-2 | `src-tauri/src/AGENTS.md`·루트 `AGENTS.md`가 `commands.rs`에 로직이 있다고 기술 | D-012 |
| DR-3 | 명명 함수 `resolveTargetVault`가 있는데 같은 fallback이 7번 인라인으로 있고, 경쟁 규칙 `routeDocumentPath`도 있다 | D-001 |
| DR-4 | 파일 종류 도메인 규칙이 아이콘 UI 파일(`sidebar/explorer/file-icons.ts`)에 있다 | D-003 |
| DR-5 | 원격 호스트 `spawn_blocking` 선례를 형제 핸들러 5개가 따르지 않는다 | D-008 |
| DR-6 | "규칙은 스크립트 게이트로" 원칙과 달리 테스트 게이트가 없다 | D-014 |
| 관심사 누락 | `remote_host_authn`·`path_confinement`: `get_routes()` 7개 전부 `authorize`/`safe_path`를 적용 — **누락 없음**. `relaunch_durability`: 3경로 모두 RelaunchGuard 경유 — **누락 없음**(10-18 결함 해소) | — |

## 7. Fragmentation
| 개념 | 구현 위치 수 | 부채 |
|---|---|---|
| 문서 소속 볼트 결정 | 규칙 2개 + 인라인 7곳 + 진입점별 정책 7가지 | D-001 |
| 로컬/원격 자산 접근 | 이미지·동영상·뷰어 바이트·뷰어 무장 3쌍, 볼트 종류 분기가 22개 파일에 | D-010 |
| 경로 포함 판정 | Rust 4(함수 6) + TS 2 + 인라인 1 | D-009 |
| 이미지 확장자 집합 | 4곳(Rust 2, TS 2) | D-003 |
| 아티팩트 접미사 | Rust 3 + TS 2(editor, mock) | D-003 |
| IPC 오류 접두사 해석 | 18종, TS 8개 파일 `startsWith` | D-003 |
| IPC 테스트 mock | 45벌 + 공용 1 | D-002 |
| hljs 로더·줄 분할 | 2벌 | D-013 |
| 원격 읽기 전용 가드 | `src/editor.ts` 한 파일 안에 7곳(L124–297). 응집된 한 파일이라 부채로 올리지 않음 | — |
| 상태 권위 중복 | 현재 볼트(`routedVault` vs `currentVaultId`), 테마(이름 vs 스냅샷), 창 간 캐시 | D-001, D-006, D-007 |

## 8. Change Impact
| 대표 변경 | 정적 체인 | git 동시변경 | 도메인 |
|---|---|---|---|
| 새 "문서 열기" 진입점 추가 | 패널 → `main.ts` 배선 → `session.openFromPanel/openDocumentSafely` → vault 정책 판단 → `vault-routing.ts` | `src/main.ts`↔`tests/main-wiring.test.ts` 40회, `session.ts`↔`document-transactions.test.ts` 6/6 | 4 (sidebar·app-shell·document·workspace) |
| 새 IPC 커맨드 추가 | Rust 모듈 + `lib.rs` 등록 + TS 호출처 + `mocks/tauri-core.ts` + 테스트 mock + `docs/FEATURES.md` | `lib.rs`↔`mocks/tauri-core.ts` 19회, `commands.rs`↔`main.ts` 21회 | 2–3 |
| 타이포그래피 설정 추가 | `settings/app.ts` + `boot-sinks.ts` + `styles.css` + 테스트 | `settings/app.ts`↔`styles.css` 22회(12개월), 8주 6/6 | 1 (정상 — 응집된 변경) |
| 새 뷰어 추가(원격 포함) | `extensions/<x>/index.ts`(`open`+`openRemote`) + `extensions/index.ts` + (원격 바이트 경로) | — | 2 |

## 9. Git Hotspots
| 파일 | 12개월 커밋 | 8주 커밋 | 판정 |
|---|---|---|---|
| `src/styles.css` | 159 | 18 | 시각 반복 작업. 구조 문제의 증거 없음 → 유지 |
| `src/main.ts` | 135 | 10 | 식는 중. 남은 로직은 D-004 |
| `src/mocks/tauri-core.ts` | 57 | 7 | D-002·D-003 |
| `src-tauri/src/lib.rs` | 51 | 0 | 안정화됨 |
| `src/editor.ts` | 42 | 0 | 안정화됨 |
| `src/document/session.ts` | 17 | **12** | 지금의 활성 핫스팟 → D-001 |
| `src/settings/app.ts` | 31 | 6 | 설정 추가가 몰리는 곳(정상) |
| `src/sidebar/explorer/explorer-panel.ts` | 25 | 5 | 응집 → 유지 |
월별 전체 커밋: 6월 131, 7월 185, 8월 126, 9월 151, 10월 14, 11월 34(활동 감소).

## 10. AI Navigability
| 항목 | 점수 | 근거 |
|---|---|---|
| Domain Locality | 60 | 대부분 디렉터리와 맞지만 remote가 5개 디렉터리에, 볼트 개념이 document/·workspace/에 나뉨 |
| Naming Consistency | 80 | `Vault`·`persistenceKind`·`FileHost`·`Viewer` 일관. `routeDocumentPath` 조회 이름이 쓰기를 함 |
| Dependency Clarity | 65 | 확장 경계는 강제됨. 계층 규칙 문서가 없고 양방향 모듈 쌍이 11개 |
| Entry Point Discoverability | 75 | `lib.rs` 커맨드 표 1곳, Tauri 이벤트 5개. 프런트 IPC 호출은 20파일에 문자열로 흩어짐 |
| Documentation Coverage | 60 | `docs/FEATURES.md`를 기능마다 갱신(109커밋), 스코프 AGENTS.md 있음. 다만 낡음(D-012), 끊긴 참조 421곳(D-011) |
| Change Locality | 55 | main.ts·styles.css·FEATURES.md가 함께 움직임. 문서 열기 변경이 4개 도메인에 걸침 |
| Concept Uniqueness | 55 | 볼트 결정 2규칙, 경로 포함 7벌, 와이어 상수 3–4벌 |

## 11. Architecture Risks
1. **볼트 종류 추가 시 회귀**(D-001, D-010): 하위 폴더 볼트(`f64e057`, 11-02) 직후에 `bcd4e5a` 회귀가 났다. 다음 볼트 종류나 플러그인 `openPath`가 같은 경로를 밟을 수 있다.
2. **플러그인 API 개방**(memory north-star): 공개할 `openPath`가 D-001의 어느 규칙을 따를지 정해지지 않았다. 1st-party 뷰어는 IPC를 직접 쓴다(D-002).
3. **테스트 미강제 릴리스**(D-014): 작은 변경을 빠르게 내보내는 흐름과 결합돼 있다.
4. **다중 창 상태 유실**(D-007): 잠재. 사용 패턴에 달려 있다.

## 12. Technical Debt
14건: P1 2 · P2 8 · P3 4. 표와 진단 본문: [known-debts.md](known-debts.md).

## 13. Improvement Candidates
| 후보 | 부채 | 비용 |
|---|---|---|
| 열기 요청이 볼트를 한 번만 결정(진입점은 값을 채우기만) + `routeDocumentPath`의 조회와 선택 분리 | D-001 | M |
| release.sh에 `npm test`/`cargo test` 게이트 | D-014 | L |
| 타입 있는 IPC 모듈 + 테스트 mock 이관 | D-002 | H |
| truth-table 픽스처 패턴을 확장자·접미사·오류 코드로 확장 | D-003 | M |
| 소스 텍스트 단언 분류(금지 패턴 → 스크립트, 배선 → 동작 테스트) | D-005 | M |
| FileHost에 바이트·자산 읽기 추가, 뷰어 `open(source)` 단일화 | D-010 | H |
| `open-files-view.ts:45` → `isPathWithin` 재사용 | D-009 | L |
| 원격 호스트 핸들러 `spawn_blocking` 통일 | D-008 | L |
| AGENTS.md 갱신, 주석 근거를 추적되는 ADR로 | D-012, D-011 | L |

## 14. Priority Recommendation — 다음에 손댈 3곳 (ROI 순)
1. **D-014 테스트 게이트**(P1, ROI 18) — 비용이 가장 작고, 아래 두 리팩터링의 안전망이다.
2. **D-001 문서 소속 볼트 결정 단일화**(P1, ROI 13.5) — 활성 핫스팟(`session.ts` 8주 12커밋)이고 실제 회귀가 있으며, 플러그인 `openPath`의 전제다.
3. **D-002 타입 있는 IPC 경계**(P2, ROI 4) — 원격 계열 버그(24%)와 mock drift의 공통 뿌리다. D-003·D-010을 싸게 만든다. 비용이 크므로 커맨드 그룹 단위로 나눠 진행할 것을 검토한다.
