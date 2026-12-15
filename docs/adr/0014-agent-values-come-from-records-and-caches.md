---
status: accepted
---

# 에이전트 값은 statusLine 래퍼 없이 기록과 내부 캐시에서 읽는다

Agent Section과 Agent popup은 Claude Code와 Codex가 스스로 디스크에 남기는 것만 읽는다. 모델, 컨텍스트, 캐시, 토큰, 버전은 세션 기록(Claude Code의 `projects/…/<세션 id>.jsonl`, Codex의 rollout)에서, Claude Code의 구독 한도와 플랜은 계정 폴더의 `.claude.json`에 Claude Code가 캐시해 둔 `cachedUsageUtilization`·`oauthAccount`에서, Codex의 한도는 rollout의 `rate_limits`에서 읽는다. 에이전트의 설정은 바꾸지 않고, 네트워크로 묻지 않으며, 에이전트를 따로 띄우지 않는다. 기록에 없는 값은 계산한다: 컨텍스트 창과 자동 압축 지점은 모델 id로, 캐시 남은 시간은 마지막 요청의 시작 시각과 그 요청이 고른 캐시 수명으로, 금액은 토큰 × API 정가표로(`claude-models.js`). Usage index의 색인 도우미도 같은 기록을 읽는다.

## Considered Options

- **statusLine 래퍼.** Claude Code가 statusLine 명령에 넘기는 JSON에는 창 크기, 캐시 만료 시각, 구독 한도, 세션 금액이 계산 없이 들어 있다. 그 명령을 감싸 JSON을 파일로 남기면 정확한 값을 얻는다. 하지만 설치기가 사람의 Claude Code 설정을 고쳐야 하고, 이미 쓰는 statusLine을 감싸다 실패하면 그 사람의 상태줄이 빈다. statusLine은 목록이 아니라 객체라, 저장소의 프로젝트 설정이 제 statusLine을 두면 사용자 설정의 래퍼는 조용히 돌지 않고, hooks를 끈 설정과 신뢰하지 않은 폴더에서도 돌지 않는다. 지울 때는 원래 값을 되돌려야 하고, 래퍼는 상태줄이 바뀔 때마다 한 번 더 돈다. Codex에는 같은 길이 없다. 설정을 건드리지 않는 쪽이 공개 mod에 맞아 택하지 않았다.
- **OAuth 사용량 API.** 구독 한도를 HTTP 한 번으로 새로 받는다. 하지만 공개 문서가 없는 beta 끝점이고, 부르려면 키체인이나 계정 폴더의 자격 증명을 읽어야 하며(키체인은 확인 창이 뜰 수 있다), 토큰이 만료되면 새로 받는 일까지 맡아야 한다. Claude Code가 같은 응답 모양을 `.claude.json`에 이미 캐시해 두므로, 자격 증명을 다룰 까닭이 약해 택하지 않았다.
- **`claude -p /usage`.** Claude Code 스스로 한도를 묻게 한다. 하지만 읽을 때마다 프로세스 하나가 7~8초 돌고, 계정마다 따로 띄워야 하며, Herdr의 `exec` 동시 실행 한도(16개)를 Git 화면과 나눠 쓴다. 5초·30초 주기의 Status bar에는 무거워 택하지 않았다.

## Consequences

- 구독 한도는 Claude Code가 캐시를 고친 때의 값이다. Claude Code는 이 값을 일정하지 않게, 30분에 한 번보다 드물게 고치기도 해서 항목이 받은 지 얼마 됐는지를 툴팁에 적고 30분이 넘으면 흐리게 그린다. Workbench는 새 값을 받아 오지 않는다.
- `cachedUsageUtilization`은 문서 없는 내부 캐시다. Claude Code가 키 이름이나 모양을 바꾸면 짐작하지 않고 그 항목을 failed로 두고 이유를 보인다. 세션 기록의 모양이 바뀌어도 같다.
- 캐시 남은 시간은 근사다. 기록에는 캐시가 언제 식었는지가 없어, 요청 시작 시각과 수명으로 셈한다. Codex 기록에는 캐시 수명이 없어 마지막 응답 뒤 지난 시간을 보인다.
- 컨텍스트 창은 모델 id로 정해, 환경 변수로 줄인 창은 보이지 않는다. 금액은 API 정가 환산이고 구독 청구액이 아니며, 정가가 없는 모델은 금액이 없다.
- 기록은 수백 MB까지 커서 mod는 꼬리와 늘어난 부분만 읽고, 기록 전체가 필요한 This session과 Usage index는 node 도우미가 읽어 요약만 돌려준다. 그래서 Agent popup에는 node가 필요하다.
- 다른 기계의 Claude Code도 같은 규칙으로 그 기계에서 읽지만, 마지막 답 한 줄로는 세션 전체 토큰도 계정도 알 수 없어 토큰과 한도를 보이지 않는다.
- Codex 계정은 rollout의 `creator_account_id`를 계정 폴더 `auth.json`의 `tokens.account_id`와 맞춰 가른다. 그 파일에서 쓰는 값은 그 id 하나다.
