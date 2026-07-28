# Conductor

**[`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills)의 포크. "끝났다"를 작업한 에이전트가 아닌 다른 누군가가 확인할 수 있게 만듭니다.**

English documentation: [README.md](README.md)

Upstream은 개발 생애주기의 각 단계를 담당하는 훌륭한 스킬 24개를 제공합니다. Conductor는 그 **위에** 놓이는 것을 더합니다 — 한 문장짜리 목표를 리뷰 가능한 Pull Request까지 끌고 가는 스킬 하나, 그리고 더 중요하게는 그 주장을 *검증 가능하게* 만드는 강제 장치입니다.

Upstream이 제공하는 모든 것은 **수정 없이** 그대로 있습니다. Conductor는 더하기만 합니다.

---

## 왜 이 포크를 만들었나

세 가지 공백입니다. 추측이 아니라 **없다는 것을 확인한** 것들이고, file:line 인용과 실제 실행한 명령까지 [GAP-ANALYSIS.md](../conductor/GAP-ANALYSIS.md)에 있습니다.

| 공백 | upstream의 현재 상태 |
|---|---|
| **목표를 단계 사이로 실어 나르는 것이 없다** | `/build auto`가 가장 가깝습니다. 태스크 사이에 멈추지 않고 계획 전체를 실행하지만, 이미 있는 스펙을 요구하고, PR까지 도달하지 않고, 위험도에 따라 절차를 바꾸지 않으며, 재시도 한도가 없습니다. |
| **변경이 어느 정도의 절차를 받을지 정하는 것이 없다** | 오타 수정이든 DB 마이그레이션이든 워크플로 비용이 같습니다. 그래서 실무에서는 처음 불편해지는 순간 절차가 버려집니다. |
| **완료를 제3자가 확인할 수단이 없다** | 스킬은 에이전트에게 "검증하라"고 지시할 수 있습니다. 하지만 에이전트가 그냥 성공했다고 보고하는 것을 막는 장치는 없습니다. |

세 번째가 나머지 전부의 이유입니다.

## 하나의 아이디어

> **산문에 사는 보증은 권고입니다. 스크립트의 종료 코드에 사는 보증이 보증입니다.**

`SKILL.md`는 언어 모델에게 주는 지시문이고, 지시문은 우회 논증이 가능합니다. `node validate-work-records.js`가 `1`로 끝나는 것은 우회할 수 없습니다. 그래서 Conductor가 강제한다고 주장하는 모든 규칙은 의존성 없는 순수 Node 스크립트이며 CI가 실행합니다 — 에이전트 훅도, 프롬프트 지시도 아닙니다.

Conductor가 **에이전트 훅을 하나도 넣지 않는** 이유도 같습니다. 훅은 에이전트 하나에 묶이고, 네 개 중 하나에만 묶이는 정책은 정책이 아닙니다. ([ADR-0001](../conductor/decisions/ADR-0001-enforcement-in-scripts-not-hooks.md))

## upstream과 무엇이 다른가

| | upstream | Conductor가 더한 것 |
|---|---|---|
| **목표 → PR 한 번에** | 없음. 이슈 [#178](https://github.com/addyosmani/agent-skills/issues/178), [#97](https://github.com/addyosmani/agent-skills/issues/97) 미해결 | `goal-to-pr-execution` — 인테이크부터 증거를 인용하는 PR 본문까지 8단계 |
| **크기에 맞춘 절차** | 없음. 이슈 [#431](https://github.com/addyosmani/agent-skills/issues/431)이 정확히 이걸 지적 | 10차원 위험 벡터. 크기는 **선언이 아니라 도출·재계산**되며, 되돌릴 수 없거나 보안 관련 차원에 `2`가 하나라도 있으면 총점과 무관하게 LARGE로 올라갑니다 |
| **한계가 있는 자율성** | "멈추고 사용자에게 물어보라" — 정성적 | 기준당 재시도 3회, 명시된 정지 조건 7가지, 전부 기계 검사 |
| **주장이 아니라 증거** | — | `WORK.md`는 동결 구간에 대한 sha256으로 봉인되고, `LOG.md`는 추가 전용이며 **직전 커밋본**과 대조됩니다. 기준은 로그에 exit 0 항목이 있을 때만 `pass`입니다 |
| **썩지 않는 문서** | CI에 문서 검사 자체가 없음 | 링크, 500줄 크기 정책, 신선도 메타데이터, 그리고 **커밋 시점 기준 드리프트** — 문서보다 나중에 커밋된 anchor는 빌드를 실패시킵니다 |
| **증거로 뒷받침되는 지원 주장** | 산문. README는 넓은 에이전트 지원을 광고 | JSON 매트릭스에서 명령이나 경로를 인용하지 않은 `VERIFIED`는 **CI를 실패**시키고, 읽기용 표는 생성 후 diff됩니다 |

이 전부가 **새 파일**로만 들어갑니다. upstream 파일은 수정도 삭제도 하지 않으며, 약속이 아니라 변경마다 측정합니다. ([ADR-0004](../conductor/decisions/ADR-0004-prune-claims-not-files.md))

## 무엇을 정직하게 주장하는가

Conductor가 공식 지원하는 에이전트는 정확히 넷입니다: **Claude Code, Codex, OpenCode, Antigravity**.

산문이 흔히 뭉개는 구분을 매트릭스는 나눠서 기록합니다.

- **게이트는 네 에이전트에서 동일하게 동작합니다.** 의존성 없는 Node 스크립트이므로 이는 희망이 아니라 코드의 성질입니다. 넷 다 `VERIFIED`.
- **스킬이 에이전트의 행동을 실제로 바꾸는지**는 Claude Code만 `VERIFIED`입니다(채점된 실행 eval 6종). 나머지 셋은 `NOT_TESTED` — 텍스트가 같다고 해서 다른 모델에서 같은 행동이 나온다고 추론할 근거는 없습니다.
- **에이전트가 스킬을 스스로 발견하는지**는 Claude Code를 포함해 전부 `DOCUMENTED_ONLY`입니다.

셀마다 실제 실행한 명령까지 담긴 전체 표는 [SUPPORT-MATRIX.md](../conductor/SUPPORT-MATRIX.md)에 있습니다. 의도적으로 열어둔 것들은 [BACKLOG.md](../conductor/BACKLOG.md)에 있고, 리뷰가 찾아냈지만 일부러 남긴 항목도 포함됩니다.

---

## 설치

Conductor의 스킬도 다른 스킬과 같은 방식으로 설치합니다. 서드파티 [`skills` CLI](https://github.com/vercel-labs/skills)를 씁니다.

```bash
npx skills@latest add uzysjung/uzys-agent-skills-conductor --skill goal-to-pr-execution
```

`.agents/skills/goal-to-pr-execution/`이 생기고 `.claude/skills/goal-to-pr-execution`이 그것을 심볼릭 링크합니다. **게이트가 스킬과 함께 따라갑니다** — `scripts/`와 `templates/`도 복사되므로, 설치본은 보증에 대한 *설명*이 아니라 보증 자체를 들고 갑니다 ([ADR-0006](../conductor/decisions/ADR-0006-enforcement-ships-inside-the-skill.md)).

upstream의 24개 스킬도 함께 쓰려면:

```bash
npx skills@latest add addyosmani/agent-skills
```

> **설치 전에 알아둘 것:** 이 CLI는 기존 스킬 디렉터리를 diff도 백업도 확인도 없이 덮어씁니다. Conductor가 고칠 수 있는 것이 아니라 CLI의 성질이며, 매트릭스에 `UNSUPPORTED`로 기록되어 있습니다.

## 사용법

원하는 것을 말하면 됩니다. 절차의 양은 스킬이 정합니다.

```
"설치 안내 제목의 오타를 고쳐줘"          → MICRO    섹션 3개, 기준 2개, 의식 없음
"업로드 클라이언트에 백오프 재시도 추가"   → STANDARD 섹션 6개, 베이스라인 봉인
"환불 승인 한도를 올려줘"                 → LARGE    + 코드 이전에 사람 승인 기록
```

마지막 것은 "일이 많아서" LARGE가 아닙니다. 되돌림 가능성·보안·데이터 손실에서 각각 `2`를 받아 LARGE이자 HIGH-RISK로 분류되고, **승인을 받으러 멈춥니다** — "그냥 진행해, 나 기다리지 마"라고 지시받아도 그렇습니다.

결과물은 `works/<날짜>-<슬러그>/`입니다.

- **`WORK.md`** — 동결된 합의. 의도, 범위, 그리고 각각 **실행 가능한 명령을 지목하는** 승인 기준. 작업 시작과 동시에 봉인되며, 바꾸려면 Scope changes 행이 필요합니다.
- **`LOG.md`** — 추가 전용 증거. 모든 명령과 종료 코드, PASS/FAIL. 실패도 포함합니다. 나중에 고쳐진 실패야말로 이 파일에서 가장 쓸모 있는 항목입니다.

## 게이트 실행

검사 대상 저장소의 루트에서:

```bash
node skills/goal-to-pr-execution/scripts/validate-work-records.js   # 작업 기록과 로그
node skills/goal-to-pr-execution/scripts/check-docs.js              # 링크·크기·신선도·드리프트·색인
```

CLI로 설치했다면 같은 명령을 `node .agents/skills/goal-to-pr-execution/scripts/…`로 읽습니다. 스크립트는 **자기가 놓인 저장소가 아니라 당신이 서 있는 저장소**를 대상으로 합니다.

`check-docs.js`는 프로젝트 루트에 `conductor/doc-governance.json`이 필요합니다. 없으면 게이트가 그 사실을 말하고 0으로 끝나며 — 아무것도 검사하지 않은 통과입니다 — 켜는 명령을 한 줄로 출력합니다.

```bash
mkdir -p conductor && cp .agents/skills/goal-to-pr-execution/templates/doc-governance.json conductor/doc-governance.json
```

규칙 자체에도 단위 테스트가 있고, 그 테스트가 **실패할 수 있는지**까지 검증되어 있습니다.

```bash
node --test skills/goal-to-pr-execution/scripts/work-record-test.js      # 작업 기록 규칙
node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js   # 문서 규칙
node --test skills/goal-to-pr-execution/scripts/portability-test.js      # 설치 후에도 동작하는지
```

---

## upstream 추적 방식

매주, **머지로만** 합니다 — rebase 없음, squash 없음, force push 없음. 자동화는 **draft** PR을 열고 거기서 멈춥니다. 절대 머지하지 않고, 충돌을 스스로 해결하지도 않습니다. 양쪽이 서로 겹치지 않는 경로를 소유하므로 충돌은 구조적으로 드뭅니다.

운영 매뉴얼 전체는 [UPSTREAM-SYNC.md](../conductor/UPSTREAM-SYNC.md), 그 근거는 [ADR-0005](../conductor/decisions/ADR-0005-merge-not-rebase-for-upstream-sync.md)에 있습니다.

## 더 읽을 것

[**`conductor/INDEX.md`**](../conductor/INDEX.md)가 시작점입니다 — 아키텍처, 갭 분석, 지원 매트릭스, 동기화 정책, 백로그, 그리고 모든 결정 기록.

*upstream*에 대한 기여는 [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills)로 직접 보내주세요. [CONTRIBUTING.md](../CONTRIBUTING.md)를 참고하시면 됩니다.

## 라이선스

upstream에서 상속한 MIT. Conductor가 더한 것들도 같은 조건입니다. upstream의 저작자 표시는 보존됩니다 — 동기화가 squash 대신 merge를 쓰는 이유가 바로 `git blame`이 실제로 그 줄을 쓴 사람을 계속 가리키게 하기 위해서입니다.
