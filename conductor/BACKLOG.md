# Known gaps, carried deliberately

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/work-record-test.js && node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js && node --test scripts/conductor/support-matrix-test.js && node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: 28bab49
anchors:
  - skills/goal-to-pr-execution/scripts/lib/work-record.js
  - skills/goal-to-pr-execution/scripts/lib/doc-governance.js
  - skills/goal-to-pr-execution/scripts/work-record-test.js
  - skills/goal-to-pr-execution/scripts/doc-governance-test.js
  - scripts/conductor/lib/support-matrix.js
  - scripts/conductor/support-matrix-test.js
-->

Findings from the independent review that were **confirmed real** and deliberately not fixed in the P0 foundation. None is a BLOCKER or HIGH — those were all closed before merge. Recorded here because deferred work that lives only in a reviewer's head is indistinguishable from work nobody noticed.

Method: six independent read-only reviewers, each finding handed to a separate agent instructed to refute it. 79 raw → 62 serious → 30 confirmed, 32 refuted. What follows is the confirmed set that survives in the code today.

Later work adds to this list rather than starting its own. B11 and B12 came from [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md) and not from that review; anything a change knowingly leaves open belongs here, or it is a limitation only its author knows about.

---

# Part 1 — 요구사항 (R1~R7)

**이 부분이 요구사항의 단일 출처다.** 아래 Part 2의 항목들은 요구사항이 아니라, 요청 없이 만들어진 코드에 대해 확인된 결함이다. R5가 그 코드의 처분을 정한다.

기록 규칙 (R3): 작업 도중 새 요청이 들어오면 진행 중인 항목을 중단하지 않고 여기에 먼저 적재한다.

---

## R1 — 설치 한 번에 upstream + Conductor + uzys-agent-skills 가 함께 들어온다

**목표.** 사용자가 이 저장소를 설치하면 upstream(`addyosmani/agent-skills`) 자산, Conductor 고유 자산, `uzysjung/uzys-agent-skills`의 skill·rule·hook이 **한 번의 설치**로 함께 들어온다. 세 저장소를 따로 설치하지 않는다.

**해결해야 하는 실측된 문제.** Source의 `README.md`가 명시한다 — `npx skills add uzysjung/uzys-agent-skills`는 **skill 패키지만** 설치하고 rule·hook·테스트·설계문서는 설치하지 않는다. 그것들을 쓰려면 clone 후 `uv sync --dev`가 필요하다. 즉 지금은 한 번의 설치로 완결되지 않는다.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 빈 임시 프로젝트에 설치 1회 → upstream skill 24개가 대상 에이전트에서 발견 가능 | 설치 후 skill 이름 집합 대조 |
| AC2 | 같은 설치로 Source skill 9개가 함께 들어온다 | 9개 이름 존재 확인 |
| AC3 | 같은 설치로 rule 2개와 hook이 대상 에이전트 규격 위치에 배치된다 | 규격 경로 존재 + 훅 설정 유효성 |
| AC4 | 기존 사용자 파일이 보존된다 — 기존 `CLAUDE.md`/`AGENTS.md`/`.claude/settings.json`의 내용이 유실되지 않는다 | 설치 전후 대조 |
| AC5 | 재설치 멱등 — 2회 실행해도 중복·손상이 없다 | 1회차와 2회차 트리 비교 |
| AC6 | 설치 전 preview가 실제 변경과 일치한다 | preview 출력과 실제 diff 대조 |
| AC7 | Python이 없는 환경에서 훅이 **조용히 죽지 않는다** | Python 없는 임시 프로젝트에서 설치 후 훅 동작 확인 |

**DoD.** AC1~AC7이 임시 프로젝트에서 실제 실행되어 통과. 4개 에이전트 각각에 대해 검증됨/부분/미검증이 실측과 일치하게 공개. 검증하지 않은 에이전트를 지원한다고 적지 않는다.

**Scope** — 설치 진입점, 자산 배치, 기존 파일 보존·병합, 멱등성, preview, 갱신·제거.
**Non-scope** — 각 에이전트 내부의 스킬 선택 로직, 스킬 내용 자체의 품질.
**Guardrail** — 기존 설정을 조용히 덮어쓰지 않는다(병합하거나 멈추고 알린다). 검증하지 않은 런타임 호환성을 지원한다고 주장하지 않는다. upstream 소유 파일을 수정·삭제하지 않는다. 심볼릭 링크에 의존하지 않는다(Source의 `.claude/skills -> ../.agents/skills`는 Windows·zip 체크아웃에서 깨진다).

---

## R2 — 목표를 주면 알아서 끝까지 가되, 스펙 없이는 진행하지 않는다

**목표.** 사용자가 목표를 말하면 goal 기반 템플릿으로 스펙을 세우고, 불확실한 부분은 **인터뷰로 확인하고**, 승인 후에는 단계마다 묻지 않고 끝까지 진행한다. 진행하며 문서를 쓴다. 사람이 정해야 하는 지점에서만 멈춘다.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 목표 문장 하나에서 스펙이 생성된다 — 목표, 승인기준(실행 가능한 명령), 범위, 비범위 | 4개 항목 존재 확인 |
| AC2 | 불확실한 항목이 **인터뷰 질문으로 노출**된다. 추측으로 채우지 않는다 | 의도적으로 모호한 목표를 넣고 질문이 나오는지 |
| AC3 | 스펙 승인 없이는 빌드 단계로 넘어가지 않는다 | 승인 없이 진행 시도 → 차단 |
| AC4 | 승인 후에는 사전에 명시된 지점 외에는 멈추지 않는다 | 정지 지점 목록과 실제 정지 지점 일치 |
| AC5 | 진행 중 언제든 위치를 물으면 답한다 — 단계, 기준별 통과/미통과, 다음 | 진행 중 상태 조회 실행 |
| AC6 | 완료 선언에 각 승인기준의 **실제 실행 증거**가 붙는다 | 증거 없는 완료 입력 → 차단 |

**DoD.** AC1~AC6 실제 실행 통과. **AC6은 자기 신고 검사여서는 안 된다** — 텍스트에 `exit: 0`을 적어 통과하면 미달이다. 현재 Conductor의 `validate-work-records.js`와 Source의 `verification_evidence_gate.py`가 **둘 다 이 조건에 미달**한다(둘 다 프로세스를 실행하지 않고 모델이 쓴 텍스트를 채점한다). 인터뷰와 스펙은 upstream `interview-me`·`spec-driven-development`, Source `verification-loop`를 재구현하지 않고 사용한다.

**Scope** — 스펙 생성, 인터뷰, 승인 게이트, 자율 실행, 상태 조회, 완료 증거.
**Non-scope** — 코드 작성 방식, 테스트 프레임워크 선택(R7 소관).
**Guardrail** — 기존 스킬의 책임을 다시 구현하지 않는다. 같은 요청에서 두 스킬이 경쟁하지 않게 한다. 자기 신고를 증거로 취급하지 않는다. 비가역 작업·권한 상승·외부 변경은 자율 구간에서 제외하고 승인 경계를 유지한다.

---

## R3 — 작업 중 들어온 요청은 백로그에 적재한다

**목표.** 진행 중 새 요청이 오면 현재 작업을 중단하거나 범위를 늘리지 않고 이 문서에 적재한다.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 요청 원문·시점·당시 진행 중이던 작업이 기록된다 | 세 필드 존재 확인 |
| AC2 | 적재가 진행 중 작업의 스펙을 바꾸지 않는다 | 적재 전후 스펙 대조 |
| AC3 | 적재 항목이 다음 작업 선택 시 후보로 보인다 | 백로그 조회 |

**DoD.** AC1~AC3 통과. 즉시 처리와 적재를 가르는 기준이 문서에 있다.
**Scope** — 적재 형식·시점·조회. **Non-scope** — 우선순위 자동 결정, 자동 착수.
**Guardrail** — 적재를 이유로 요청을 조용히 지연시키지 않는다. 적재했다는 사실을 그 자리에서 말한다.

---

## R4 — 여러 작업을 동시에 해도 문서는 계속 현행화된다

**목표.** 동시에 여러 갈래가 진행돼도 문서가 코드보다 뒤처진 채 남지 않는다. 뒤처지면 드러난다.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 코드가 바뀌었는데 그 코드를 설명하는 문서가 안 바뀌면 검출된다 | 코드만 수정 → 실패 |
| AC2 | 코드와 문서를 같이 고치면 통과한다 | 둘 다 수정 → 통과 |
| AC3 | 서로 다른 작업이 같은 문서를 건드려도 한쪽이 다른 쪽을 덮어쓰지 않는다 | 동시 수정 재현 |

**DoD.** AC1~AC3 통과. 검사기는 **하나**여야 한다 — 현재 Conductor의 `check-docs.js`(커밋 최신성 drift)와 Source의 `validate_project_documents.py`(리비전 포인터 정합성)가 같은 책임을 나눠 갖고 있고, 낡음의 정의가 상보적이다. 병합한다.

**Scope** — 문서-코드 연결, 뒤처짐 검출, 동시 편집. **Non-scope** — 문서 내용 품질, 문체, 분량 정책.
**Guardrail** — 사용자 프로젝트의 기존 문서를 실패시키지 않는다(사용자가 켜기 전에는 작동하지 않는다). 검사 대상 없이 통과하는 상태를 초록으로 보고하지 않는다.

---

## R5 — R1~R4에 기여하지 않으면서 임의로 만든 것은 삭제한다

**목표.** upstream 위에 추가된 64개 파일 중 R1~R4 어디에도 기여하지 않고 요청 없이 만들어진 것을 삭제한다.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 추가된 64개 파일이 각각 유지/삭제/대체로 분류되고, 유지는 어느 요구(R1~R4)에 기여하는지가 적혀 있다 | 분류표가 64개 경로를 빠짐없이 덮는다 |
| AC2 | 삭제 후 upstream 소유 파일이 하나도 변경·삭제되지 않았다 | upstream 기준 diff에 upstream 경로의 `M`/`D` 없음 |
| AC3 | 되돌릴 수 있다 | 삭제 직전 커밋 SHA 기록 + 복원 확인 |

**DoD.** 분류표가 **먼저 승인되고** 그 다음에 삭제가 실행된다.
**Scope** — Conductor가 추가한 파일만. **Non-scope** — upstream 파일, 사용자의 미커밋 변경.
**Guardrail** — 삭제 전 정확한 목록을 제시하고 승인받는다. "과감하게"는 목록 없이 지우라는 뜻이 아니다. 사용자의 미커밋 변경을 건드리지 않는다. main에 직접 삭제하지 않고 브랜치와 PR로 올린다.

---

## R6 — uzys-agent-skills 통합

**목표.** Source(`uzysjung/uzys-agent-skills` @ `08ac25ec`, MIT)의 skill 9 · rule 2 · hook 2가 주는 고유 가치를 Conductor에 흡수하고, Source의 향후 변경을 추적·검토·반영·롤백할 수 있게 한다. 일회성 파일 복사가 아니다.

**실측된 통합 제약** (2026-07-28, Source `08ac25ec` 실제 읽음)

| 사실 | 통합에 요구하는 것 |
|---|---|
| `npx skills add`는 skill 패키지만 설치. rule·hook·테스트·설계문서는 clone + `uv sync --dev` 필요 | R1의 한 번 설치와 정면 충돌. 배포 경로를 새로 정해야 한다 |
| Python 3.13 + uv + msgspec 필요. 훅 명령이 `./.venv/bin/python -m hooks.`로 하드코딩되고 `portfolio_checks.py`가 그 문자열을 강제 | Node 단일 툴체인을 유지하려면 훅 2개를 재작성해야 한다. 아니면 설치자에게 Python을 요구한다 |
| Source에 CI가 없다 — `.github/` 디렉터리 자체가 없고 모든 검증이 로컬 수동 | 흡수한 검증기를 Conductor CI에 붙이면 강화된다 |
| `.claude/skills`, `.claude/rules`가 `../.agents/…`로 가는 심볼릭 링크 | Windows·zip 체크아웃에서 깨진다. 이식 시 버린다 |
| `verification_evidence_gate.py`는 Stop 이벤트를 하네스에서 실제 차단(exit 2 / JSON decision)하지만, 검사는 `.agent-evidence/result.json` 텍스트 채점이고 **저장소 안 어떤 것도 그 파일을 생성하지 않는다** | 차단 메커니즘은 Conductor에 없는 가치. 채점 방식은 R2 AC6에 미달 |
| Source 자체 불일치: `EXPECTED_SKILLS`는 9개인데 오류 메시지와 설계 문서는 "eight" | 이관 전에 정리하고 Source에 보고 |

**중복 판정 10건** (근거: 두 저장소 실물 대조)

| Source | Conductor / upstream | 처분 |
|---|---|---|
| `verification-loop` + `completion-evidence` rule + `verification_evidence_gate.py` | `work-record.js` + `validate-work-records.js` + `WORK.md`/`LOG.md` | **병합** — 둘 다 자기 신고. Source는 관측 표면 매핑·판정 어휘·freshness·하네스 차단, Conductor는 봉인 명령·exit code. 강점이 상보적 |
| `validate_project_documents.py` | `doc-governance.js` + `check-docs.js` | **병합** — 낡음의 정의가 상보적(리비전 포인터 vs 커밋 drift). 검사기가 둘일 이유 없음 |
| `multi-persona-review` | `.claude/commands/ship.md` | **병합** — 메커니즘 동일. Source에만 독립성 테스트·소수 의견 귀속·심각도 기준 있음 |
| `validate_portfolio.py` + `triggers.json` | upstream `run-evals.js` + `evals/` | **병합** — Source의 프론트매터 계약(긍정·부정 트리거 필수, side effect·stop 섹션 필수, 상대 링크 resolve)을 upstream 검사기에 흡수 |
| 설계문서 호환성 매트릭스 + `agents/openai.yaml` | `support-matrix.json` + `check-support-claims.js` | **병합** — 주장 레지스트리는 Conductor, 검증 대상 아티팩트는 Source |
| `multi-persona-review` | upstream `code-reviewer`/`code-review-and-quality` | **둘 다 유지** — 대상이 다름(코드 고정 vs 계획·명세·설계·문서·카피). 경계 명시 |
| `north-star` | `conductor/` 문서 세트 | **둘 다 유지** — 전자는 설치형 생산자 스킬, 후자는 설치 안 되는 산출물 인스턴스 |
| `gh-issue-workflow` | `goal-to-pr-execution` | **둘 다 유지** — 이슈 측 원격 쓰기는 Source, 실행 아크와 PR은 Conductor |
| `model-orchestration` + `delegation-safety` | 리스크 벡터 사이징 | **둘 다 유지** — 축이 다름(위임 라우팅 vs 의식 규모) |
| `agent_loop_guard.py` | 재시도 예산·정지조건(산문) | **둘 다 유지** — 기계적 차단 vs 산문. 서로의 구멍을 메움 |

**Source 고유 가치 (대응물 없음)** — `clear-korean-communication`(한국어 실패 패턴 14종 + eval 14), `external-model-consult`(외부 호출을 신뢰 경계로: 비밀정보 사전 차단, 저장소 밖 격리, 반환값 untrusted 표기), `north-star`(active 리비전 1개 불변식과 전파), `audit-service-gaps`의 CHANGE-IMPACT 모드와 3단계 증거 등급, `recurrence-prevention`(대책 남발 억제), `verification-loop`의 소비자 표면 트랙 매핑과 FAIL 승급 금지, 다중 런타임 배선(3종 hooks.json 방언 + 환경변수 한 개로 플랫폼 분기), OpenCode에 가짜 Stop 훅을 만들지 않은 결정.

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | Source의 skill 9 · rule 2 · hook 2 각각이 통합/병합/전환/제외 중 하나로 처리되고 근거가 기록 | 처분표 13행, 미분류 0 |
| AC2 | 같은 요청에서 두 스킬이 같은 책임으로 경쟁하지 않는다 | 위 10건 각각에 병합 결과 또는 경계 문서 존재 |
| AC3 | 통합 기준 Source commit을 추적할 수 있다 | 저장소에서 `08ac25ec` 이상의 SHA를 읽을 수 있음 |
| AC4 | Source 최신 변경을 반복 가능하게 fetch하고 차이를 볼 수 있다 | fetch·diff 명령 실행 |
| AC5 | 업데이트 중 충돌·검증 실패가 자동으로 은폐되지 않는다 | 충돌 상황 재현 → 표면화 확인 |
| AC6 | 롤백 가능 | 통합 전 SHA 기록 + 복원 |
| AC7 | 기존 upstream 동기화 체계가 회귀하지 않는다 | 기존 CI 게이트 통과 |
| AC8 | 런타임별 지원 상태가 실제 검증 결과와 일치하고, 미검증·부분·불가가 공개된다 | 매트릭스와 실측 대조 |

**DoD.** AC1~AC8 실제 실행 통과. 파일 존재나 문서상 주장만으로 완료 선언하지 않는다. 제외·부분 반영 항목에 근거가 기록돼 있다.

**Scope** — Source의 skill·rule·hook과 부속 자산, 중복 해소, Conductor 구조로의 통합, 런타임별 어댑터, Source 버전 추적, fetch·검토·반영·롤백, 검증, 문서·지원 상태 갱신.
**Non-scope** — Source를 목적 없이 복제하는 것, 원본 파일 구조 보존을 목적으로 삼는 것, 중복 기능을 이름만 바꿔 병존시키는 것, 모든 훅을 CI로 일괄 전환하는 것, 모든 정책을 런타임 훅에만 의존시키는 것, 검증되지 않은 런타임 호환성을 지원한다고 주장하는 것, upstream 소유 영역의 불필요한 변경, 통합과 무관한 기존 기능·백로그 수정.
**Guardrail** — 파일 구조보다 사용자 목표를 기준으로 통합한다. Source 관리 방식(submodule/subtree/remote/vendoring/selective sync)을 사전에 고정하지 않고 판단한다. Source 원본과 Conductor 전용 수정이 뒤섞여 향후 업데이트가 불가능해지지 않게 한다. 약한 정책이 강한 안전·권한 정책을 덮어쓰지 못하게 한다. 특정 런타임에서만 검증된 결과를 다른 런타임에 추정 적용하지 않는다. 자동화는 제안·검증만 하고 충돌을 임의로 해결하거나 승인 없이 통합을 완료하지 않는다. MIT 라이선스와 attribution을 보존한다.

---

## R7 — 기술 스택별 도구·스킬 선별 설치

**목표.** 사용자가 coding agent와 개발 트랙을 고르면, 그 조합에서 생산성·품질에 **효과가 확실한** 도구와 신뢰할 수 있는 skill만 설치된다. 개수를 늘리는 것이 목적이 아니다.

지원 agent: Claude Code · OpenCode · Antigravity · Codex
지원 트랙: `csr-supabase`(Vite+React+Supabase) · `csr-fastify` · `csr-fastapi` · `ssr-nextjs`(App Router) · `ssr-htmx` · `data`(DuckDB+Polars+PySide6)

| # | Acceptance Criteria | 검증 |
|---|---|---|
| AC1 | 트랙 6 × agent 4 조합을 선택할 수 있다 | 각 조합 선택 성립 확인 |
| AC2 | 선택한 트랙에 필요한 항목만 설치된다 — React 없는 트랙에 React skill, shadcn 안 쓰는 프로젝트에 shadcn skill이 들어가지 않는다 | 트랙별 설치 결과에 금지 항목 부재 확인 |
| AC3 | 모든 도구·skill이 Required/Conditional/Rejected로 분류되고 근거가 기록 | 미분류 0개 |
| AC4 | 외부 skill의 출처·maintainer·라이선스·유지보수 상태가 **실제 확인**되어 기록. 확인 못 한 것은 그렇게 기록 | 후보 각 행에 검증 결과 존재 |
| AC5 | 생성된 프로젝트 instruction의 lint·typecheck·test·build 명령이 실제로 실행된다 | 임시 프로젝트에서 실행 |
| AC6 | 기존 `CLAUDE.md`/`AGENTS.md`가 보존되고, 이 저장소의 root instruction이 사용자 프로젝트로 복사되지 않는다 | 설치 후 두 조건 확인 |
| AC7 | 성공 경로뿐 아니라 의도한 실패를 탐지·차단하는지 확인된다 | 잘못된 선택·불완전 설정 입력 → 안전 처리 |

**DoD.** 리서치와 구현이 분리되고, 각 도구의 선정 근거와 **주요 제외 항목의 제외 근거**가 기록. 가능한 조합에 실제 설치 검증이 실행되고 미검증 조합은 공개. 새 skill을 추가했다면 저장소의 기존 eval 방식에 맞는 eval을 추가하고 실행.

**Scope** — 트랙별 도구 리서치, skill 신뢰도 검증, 후보 자산(frontend·backend·devtool·security 4군) 재평가, 선택형 설치, 트랙 instruction 생성, 검증.
**Non-scope** — 도구를 새로 만드는 것, 모든 트랙에 동일 도구를 적용하는 것, 유명하거나 공식이라는 이유의 기본 설치, 특정 배포 플랫폼·UI 프레임워크 종속 항목의 무조건 설치.
**Guardrail** — deterministic 검사·테스트를 LLM 기반 검토보다 우선한다. 출처를 확인할 수 없거나 과도한 권한을 요구하는 자산은 기본 설치하지 않는다. OAuth·로그인·production credential 연결을 명시적 선택 없이 실행하지 않는다. 신뢰할 수 있는 skill이 없으면 억지로 추가하지 않고 공식 문서 참조나 instruction으로 처리한다. 외부 skill 포함 시 라이선스와 attribution을 보존한다. 기존 기본값을 유지하는 방향으로 결론을 유도하지 않는다.

---

# Part 2 — 기존 코드에 대해 확인된 결함

아래는 요구사항이 아니다. 요청 없이 만들어진 코드의 결함이며, **R5가 그 코드의 처분을 정할 때까지만 유효하다.** 삭제되는 코드의 결함은 함께 사라진다.

## Enforcement can still be walked around

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B1 | `parseTable` splits on every `|`, so a criterion or verify command containing a pipe is corrupted — and it is corrupted *inside the sealed block* | A perfectly ordinary command (`npm test \| tee log`) silently changes what the baseline sealed | Honour `\|` escaping, or move commands to a fenced block outside the table |
| B2 | Copying or renaming a `works/<id>/` directory resets every history-dependent check | The append-only and re-seal rules both compare against the previous commit *of that path*. A fresh path has no history, so both pass vacuously | Bind the record to its identity — carry the first-commit SHA in the frontmatter and verify the directory has continuous history |
| B3 | A whitespace-only commit to a governed document clears its drift | Drift is commit recency, so touching a document "refreshes" it without re-verifying anything | Compare content hashes rather than commit times, or require `last_verified` to advance |
| B4 | Sections outside `FROZEN_SECTIONS` — Affected documentation, Rollback, Migration strategy — can be edited after the seal without breaking it | The required-section check still catches deletion, but silent rewriting of a rollback plan is invisible | Extend the seal, or add a second seal over the obligations |
| B5 | Log ordering is a lexicographic compare over a timestamp regex that accepts impossible times (`2026-13-45T99:99:99Z`) | Ordering can be gamed with a malformed but accepted timestamp | Parse and validate as a real date, then compare numerically |

## Claims are less pinned than they look

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B6 | "Exactly four official agents" is pinned nowhere, and `evidence` is validated only by string length | A fifth agent could be added as `VERIFIED` with twelve characters of plausible-looking text and CI would pass | Pin the expected official set in the linter; require evidence to name a command or a `path:line` |
| B7 | The prose scanner does not read `SUPPORT-MATRIX.md`, and the free text inside `support-matrix.json` is never scanned | A false claim written into an `evidence` or `note` field renders into the published table with CI green | Scan the rendered output too, exempting only the section that lists inherited agents by design |

## Duplication and test coverage

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B8 | The classification rules are restated in five places — `work-record.js`, `ARCHITECTURE.md`, ADR-0002, `SKILL.md`, `templates/WORK.md` — and had **already drifted** (the skill said four HIGH-RISK dimensions; the code says five) | Restatement is how documentation lies. The drift was found by review, not by a check | Generate the prose table from the constants, or add a check that the numbers agree |
| B11 | `portability-test.js` reproduces what the skills CLI does; it does not run the skills CLI, and it copies from the working tree rather than from what git ships | If the CLI changes how it copies a skill, the test keeps passing and installs keep breaking. Separately, an untracked or ignored file under the skill makes the test green locally while a real install lacks it — CI's clean checkout catches that one. The reproduction was checked against a real install of *this* skill (F5b), so it is faithful today, not permanently | A scheduled job that installs this fork with the real CLI and runs the gates from the result |
| B16 | The support-claim prose scanner is **per-language by enumeration**, and window-bounded. English and Korean verbs and negations are listed; a document published in a third language is inside the scan and invisible to it. Negations further from the agent name than 16 characters before or 12 after are missed — `never claimed to support Windsurf` is not caught | Found the expensive way: `README.ko.md` shipped inside the scanned set with a fixture asserting it was scanned, and the fixture passed because it appended an *English* sentence to a Korean file. Membership in a list read as protection | Two candidates, neither obviously right. Add verbs per language as translations land, and fail loudly when a scanned file's language has no verb list. Or drop the heuristic and rely on the JSON schema check alone, which ADR-0004 already calls the authoritative one — the prose scanner then stops being a second thing to maintain |
| B14 | **`check-docs.js`'s own logic has no unit tests** — only the library it calls does. Its drift mechanism and its config handling are reachable solely through a real git repository, and both survive mutation: deleting the `anchorSha === docSha` exemption (the "changed together is not drift" rule the architecture calls the behaviour worth rewarding), the `docEntry === ''` early return for an uncommitted document, the `indexPath` containment check, and the `governedExempt` / `maxLinesExempt` / `linkCheckExclude` config filters | Every one of those is a rule this fork states in prose and enforces nowhere a test can see. The two shell fixtures cover two paths through the CLI; they were written to prove two specific behaviours, not to cover it | Make `makeDrift` take an injected `lastCommit` and dirty set so it is testable in-process, and give the config filters a fixture each. Found by the mutation audit in the review of B9 |
| B15 | Branch coverage in the two newly tested libraries is not complete: a second HTML comment in a document, blank and colon-less lines inside a governance block, a whitespace-only `source` satisfying the citation rule, a matrix with no `inheritedAgents` key, the legend's row order, and the truncation suffixes on drift messages all survive mutation | None is load-bearing on its own; together they are the difference between "every export is touched" and "every rule is pinned" | Work through the branch list in the review's coverage table. Lower priority than B14, which covers rules nothing tests at all |
| B13 | `LOG.md` cannot record a run that was *expected* to fail: `result: PASS` with a non-zero exit is rejected, so an expected-failure check has to be demoted to `build` / INFO and stops counting as evidence for a criterion | Found immediately — the harness self-check that proves `mutation-proof.sh` can say no exits 1 by design, and there was no honest way to log it as a verification. Harmless here; wrong for any work whose acceptance criterion *is* a non-zero exit, which is most negative testing | Add an `expect:` field, or a `result: PASS-ON-FAIL`, so the log can state the expected exit rather than assuming zero |
| B10 | Policy constants survive mutation — `MICRO_MAX_TOTAL`, `LARGE_MIN_TOTAL`, `MAX_RETRIES_PER_CRITERION` are not pinned, and classification rule 2 (any dimension at 2 and total ≥ 12) has no test | Changing a threshold breaks no test, so the boundary can move unnoticed | Assert each constant's value and add a case per rule. `doc-governance.js`'s `REQUIRED_META_FIELDS` and `support-matrix.js`'s `STATUSES`, `EVIDENCE_REQUIRED`, `STATUS_MEANING` and agent labels are pinned by value in B9; `work-record.js` is the one still open, and its constants are also the only ones `mutation-proof.sh` does not cover |

## Deletion cases from the necessity audit

Four adversarial auditors were asked whether everything this fork adds on top of upstream is strictly necessary, and were given the measurements up front so they could spend their effort judging rather than counting. **Of 9,203 added lines across 55 files, roughly 7,250 (79%) survived; the sustained deletion cases total about 1,950 lines.** None of them removes a guarantee that has ever fired.

These are cases, not decisions. Each is recorded with what would be lost, so that acting on one is a judgement made against a stated cost rather than a tidy-up.

| # | Lines | Remove | What is lost |
|---|---|---|---|
| D1 | ~400 | The `notes:` prose on **passing** log entries. Keep it on the 16 `FAIL` entries — they are this fork's only corpus of real defects | Nothing the gate reads: it parses `command`, `exit`, `result` and the criterion id |
| D2 | 302 | The four fixtures that have never fired — `verify-vacuous-index.sh`, `verify-readme-is-scanned.sh`, `verify-root-readme-untouched.sh`, `verify-provenance.sh` | Nothing automatic. **No CI job runs any fixture under `works/`** — the two that *have* caught defects (`mutation-proof.sh`, `verify-dirty-anchor-warning.sh`) are also unwired, which is the more useful half of this finding |
| D3 | ~210 | The ten-dimension risk vector and the state diagram in `SKILL.md` | The pre-declared approval gate for LARGE work. It has never fired: across five records no escalating dimension has ever scored **2**. ADR-0002 records the decision, so this is revertible |
| D4 | 218 | ADR-0005 outright; fold ADR-0001 and ADR-0004 into ARCHITECTURE's ownership table | ADR-0005 weighed nothing — force-pushing is prohibited outright, so the alternative it rejects was never available. The operative hazard is the merge-policy section of UPSTREAM-SYNC.md |
| D5 | ~150 | `doc-governance.js`'s anchor-is-a-governed-document rule and `checkIndex`; `check-docs.js`'s size cap and index rule | Rules that govern only fork-authored prose. Compounds with generating `INDEX.md` instead of writing it |
| D6 | ~110 | Have `conductor-upstream-sync.yml` call `conductor-checks.yml` via `workflow_call`; drop the duplication-detector regex | A second hand-maintained eleven-gate list, which was itself the drift risk |
| D7 | ~140 | Dated facts in GAP-ANALYSIS, restatements in ARCHITECTURE, a generated INDEX, re-narration in BACKLOG | Each is a third statement of a decision already recorded twice |

**Costed afterwards, and four of the seven cannot be carried out.** The audit proposed them without running anything; [`verify-blocked-deletions.sh`](../works/2026-07-28-audit-executability/verify-blocked-deletions.sh) demonstrates the first two rather than asserting them.

| Case | Verdict | Why |
|---|---|---|
| D1 (~400) | **blocked** | `LOG.md` is append-only and the rule is enforced. Trimming a `notes:` line on a committed entry fails `validate-work-records.js`. The largest case is the one that cannot be done at all |
| D2 (302) | **blocked** | Every fixture under `works/` is the verify command of exactly one acceptance criterion. Deleting one leaves a criterion marked `pass` naming a command nobody can run — and the gate does **not** notice, so the damage is silent. That silence is its own gap |
| D3 (210) | **premature** | "The approval gate has never fired" rests on five records, all MICRO or STANDARD. Settle it before removing the gate, not by removing it |
| D5 (150) | **premature** | Removes rules built and tested days earlier, on the same never-fired argument |
| D4 (218) · D6 (110) · D7 (140) | **executable** | ~468 lines total |

So the real headline is **~468 lines removable, not ~1,950**. A deletion list nobody has costed is how the next reader starts the same four dead ends.

**Rejected: deleting `README.ko.md`.** The auditor was right that no gate read it — and that is an argument for the ten lines of Korean verbs now in the scanner, not for dropping an audience. Necessity does not decide reach. See B16.

**One factual correction, recorded because the audit's own reasoning rests on it.** The synthesis states that "every escalating dimension is 0 in every record". It is not: `external_contract` is 1 in four of five records, `deployment` in two, `cross_capability` in two. What has never happened is a **2**, which is what forces LARGE. D3's premise — that the approval gate has never fired — holds; its stated evidence does not.

What the audit could not settle, and what would settle it:

- **Does escalation ever trigger?** Five records, one repository, all MICRO or STANDARD. Settle with ten more records, or one deliberately LARGE-shaped goal. If nothing escalates, D3 stops being a case and becomes a conclusion.
- **35 of 56 matrix cells have no execution behind them.** Settle by running the fixtures under the other three agents.
- **The drift gate has never seen upstream move** — every anchor is fork-owned. Settle by pointing one governed anchor at an upstream file before the next sync.
- **Transferability.** Nobody but the author has completed a work record.

## Accepted, not scheduled

These are properties of the design rather than defects, stated so nobody mistakes them for guarantees.

- **Risk scores are self-assessed.** The validator checks internal consistency, not honesty. A deliberately dishonest vector passes; it is visible in review because the record is committed. Owned by [ADR-0002](decisions/ADR-0002-risk-vector-classification.md).
- **The prose support-claim scanner is a heuristic.** It requires a support verb before an agent name within a short window and can be evaded by rephrasing. The authoritative gate is the JSON schema check. Owned by [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md).
- **The documentation gate is inert until a project configures it.** `check-docs.js` exits 0 with "no gate configured" when `conductor/doc-governance.json` is absent, and a pass that checked nothing is the most expensive kind of green. Mitigated rather than closed: the script now prints the command that turns it on and a starter config ships with the skill. Making an unconfigured run *fail* would break every repository that installs the skill for the work-record gate alone.

## Fixed before merge, listed so the record is not read as clean

Every BLOCKER and HIGH, plus several MEDIUM: the CI-vacuous history checks, the self-resealable baseline, `__dirname`-bound validation targets, third-party code executed under `contents:write`, shell injection from upstream filenames, unconsumed `continue-on-error` gate outcomes, `SIGPIPE` on large sync batches, evidence untied to the sealed command, retry counts untied to the log, the four-versus-five dimension contradiction, duplicate-key parser disagreement, empty-value frontmatter truthiness, basename-substring index matching, and the size policy applying to files this fork may not edit.

The narrative, including the three consecutive CI failures the drift gate raised against its own author, is in [`works/2026-07-28-conductor-p0-foundation/LOG.md`](../works/2026-07-28-conductor-p0-foundation/LOG.md).

Fixed during the relocation ([ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md)), found by three independent reviewers who returned no BLOCKER and no HIGH between them: quadratic backtracking in the fenced-code stripper, which mattered only once the scripts began running over markdown nobody here reviews — 113 seconds against 1 millisecond on a 500 KB unterminated fence, byte-identical output across all 107 tracked documents; two portability assertions that checked the *shape* of a remediation path instead of whether it existed, so a wrong path would have passed forever, and a presence check that never executed what it found — both now proven to bite by mutating the code they guard; a temp-directory leak on early throw; unscrubbed `GIT_*` inheritance in the only distributed code that writes git state; a `readFileSync` that followed symlinks out of the install; a missing `if: always()` that let a gate failure silently suppress the duplication scan whose absence reads as "none found"; an unguarded `JSON.parse` of an adopter's config; an `indexPath` with no containment check; remediation text anchored at the shell's cwd while the gate is anchored at the repository root; a support-matrix row marked `VERIFIED` on a reproduction rather than on the real installer, since re-run for real; and an unevidenced "23 of 24" that measurement put at 11 of 24. The narrative is in [`works/2026-07-28-portable-enforcement-scripts/LOG.md`](../works/2026-07-28-portable-enforcement-scripts/LOG.md).

**B9 and B12 closed together**, because B12's fix lived in a CLI with no test harness and fixing it first would have replaced one unverified behaviour with another. `doc-governance.js` now has 48 tests and `support-matrix.js` has 29, in the shape `work-record-test.js` established. The index rule moved out of `check-docs.js` into the library so it could be tested at all, and then gained a precondition per reason it might have no subject: silence where nothing was claimed, a warning where the configured governed paths match nothing — that case is indistinguishable from a config whose paths were renamed away, and passing it quietly is how a gate ends up checking zero documents forever. [`verify-vacuous-index.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh) walks a scratch project through *nothing governed → passes*, *one governed document → the missing index fails again*, *index added → passes cleanly*, and [`mutation-proof.sh`](../works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh) breaks 23 rules one at a time.

Writing those tests turned up a defect the end-to-end runs could never have shown: `check-docs.js` trimmed the whole `git status --porcelain` output before reading paths out of it, which strips the leading space of **entry one only** — so that file's path parsed at the wrong offset, matched no anchor, and lost its warning. It fired whenever the leading entry was an *unstaged* change, which is most local runs and no CI run, since CI checks out a clean tree. The dropped warning is the one that says *committing these anchors without re-stamping turns this into a failure*, so the file it was dropped for is the file whose next commit fails CI with no prior notice. Found by asking why ADR-0001 stayed quiet about an anchor it names that was plainly modified; fixed by parsing untrimmed `-z` output through `parseStatusPaths`, which is now a rule with its own tests rather than four lines inside a CLI. `-z` rather than `--porcelain` alone because git C-quotes any path with a space or a non-ASCII byte, and a quoted literal never equals an anchor — the same warning was being lost for every such file regardless of position. [`verify-dirty-anchor-warning.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh) reproduces the positional case in a scratch repository whose single dirty file *is* entry one, and fails before the fix. The narrative is in [`works/2026-07-28-library-tests-and-vacuous-index/LOG.md`](../works/2026-07-28-library-tests-and-vacuous-index/LOG.md).

Four independent reviewers then went over the result and returned no BLOCKER and no HIGH in the shipped rules, but three HIGH in the *tests* — including a legend assertion that computed its expected value from the module it was testing, and a mutation harness that scored a `SyntaxError` as a caught mutation. Both are fixed, and the harness now refuses to score a mutation whose file no longer parses; the first thing that guard did was reject one of the eleven mutations already in the file. What the reviewers found and this change did **not** close is B14 and B15 below.
