# Workbench 설계

용어는 [GLOSSARY.md](../GLOSSARY.md) 파일을 따른다. 화면의 문구·치수·줄 하나하나와 명령 목록은
[RECIPE.md](../RECIPE.md) 파일에 있고, 이 문서는 구조, 규칙과 그 이유, 경계, 한계를 말한다.

## 1. 무엇인가

Workbench는 Herdr 데스크톱 앱의 mod 하나(`workbench`)에 두 화면 가족을 담는다. **Git 화면**은 변경을
골라 커밋하고, 푸시하고, 브랜치와 커밋 기록을 살펴본다. Stash, Merge, Rebase, Pull, Cherry-Pick, Revert
Commit, Reset과 지난 커밋 고치기, 충돌 해결, 비교 화면도 이 가족이다. **뷰어**는 에이전트 대화에서
cmd-클릭하거나 Path picker(`cmd-o`)로 고른 파일을 대화 옆이나 새 탭의 편집기 pane, 또는 파일 팝업에
보여 주고, 편집기 pane의 파일 탭에서 마크다운·svg 원문과 코드를 고쳐 저장한다. 의존성과 빌드 단계가 없는 JS 파일 묶음이다. Git
화면은 `workbench` 레이아웃 안에서 돌고, 뷰어는 `link_handlers`가 이 mod를 부르는 레이아웃이면 어디서든
돈다. space가 다른 기계에 있으면 git 명령과 파일 읽기·쓰기를 그 기계에서 한다. `workbench` 레이아웃 맨 아래의 Status bar는 함께 일하는 에이전트(Claude Code, Codex, Pi, omp, OpenCode)의 모델·컨텍스트·캐시·토큰·한도·버전, 포커스된 저장소의 브랜치·보낼·받을 커밋·진행 중인 작업·풀 리퀘스트, 이 Mac의 CPU, 메모리, 메모리 압력, 디스크를 보인다. `cmd-k`가 여는 작은 두
번째 mod `workbench-commit`(Launcher)이 함께 깔린다.

## 2. 화면 구성

모든 화면은 mod 하나의 사본이다. 사본을 연 쪽이 넘긴 `props.view`가 어느 Git 화면인지 정하고,
`main.js` 파일은 그 값으로 길만 나눈다. `view`가 없는 사본은 뷰어다(3절 "두 화면 가족과 입구").
아래는 Git 화면이고, 뷰어의 화면은 [RECIPE.md](../RECIPE.md) 파일의 "Editor pane", "Path picker",
"File popup"에 있다.

- **Commit panel** (`view-commit.js`, 아래쪽 커밋 양식은 `commit-form.js`): Changes와
  Unversioned Files를 체크박스 트리로 보여 주고, 체크한 파일만 커밋한다. 레이아웃 블록
  `changes` 자리에 들어간다. Amend가 켜진 동안에는 맨 아래에 Last commit group이 붙는다.
  Operation in progress가 있으면 변경 트리 위에 진행 중 줄(이어가기·중단·건너뛰기)과 "충돌 병합"
  노드가 붙는다. stash가 있으면 머리에 Stash tab(`commit-stash-tab.js`)이 생긴다. 픽스업·다음으로
  스쿼시를 고르면 그 커밋을 대상으로 하는 상태(버튼 하나 "커밋 및 리베이스…")가 된다.
- **Files panel** (`view-files.js`): 포커스된 pane의 폴더를 폴더마다 펼쳐 읽는 트리로 보여 준다.
  파일을 누르면 포커스된 pane의 탭에 있는 편집기 pane의 미리보기 탭에(없으면 파일 팝업에), 두 번
  누르거나 Cmd 클릭(Windows·Linux는 Ctrl 클릭)하면 남는 파일 탭으로 열리고 트리는 그대로다.
  레이아웃 블록 `files` 자리에 들어간다. 이름의 git 표시, 바뀐 파일이 든 폴더의 점, 이름의 일부로
  찾는 찾기 칸, 화살표·Enter·Esc 키, 줄과 줄 아래 빈 곳의 우클릭 메뉴(새 파일·새 디렉터리, 복사·붙여넣기(Finder와 같은
  파일 클립보드), 경로 복사, 이름 변경·복제, 휴지통으로 이동, 오른쪽 분할에서 열기, Finder에서 표시, 연결된 애플리케이션에서 열기,
  동일한 저장소 버전과 비교, 기록 표시)가 있다. 읽기는 `files-data.js`, 판단(누름, 키)은 `files-tree.js`,
  메뉴의 항목은 `file-menus.js` 표, 고른 항목의 처리는 `file-actions.js`가 한다. 이름 창(`view-file-name.js`)과
  휴지통 창(`view-trash.js`)이 메뉴에서 열린다.
- **파일 팝업** (`file-popup.js` `ViewerPopup`): Files panel의 누름과 cmd-클릭, 고르기가 함께 쓰는
  팝업 하나다. 파일을 창 위에 읽기 전용으로 보이고, 코드와 원문은 Diff 화면과 같은 줄 부품(`code-rows.js`)으로
  그리며 편집기를 쓰지 않는다. Files panel에서 연 git 표시 있는 파일이면 머리줄에 Show Diff가 붙는다.
- **Revision file tab** (`view-file.js`, view `compare-file`): 파일 하나를 읽기 전용으로 보이는 탭.
  저장소 버전 열기가 커밋의 파일을 연다. Herdr가 예전부터 간직한 디스크 파일의 탭도 이 화면에 읽기 전용으로
  열리고, 머리줄의 편집기에서 열기가 그 파일을 새 탭의 편집기 pane에 연다(`editor-start.js` `opensInEditor`).
- **Git panel**: 시트(작업 영역과 사이드 패널을 담은 Herdr의 카드) 아래의 별도 카드인 stack `git-log`. Log panel과 Git console을 탭 두 개로 두고, stack 머리의
  탭 줄(`view-panel-tabs.js`)이 둘 가운데 하나를 앞에 낸다. 어디로 열지, 어느 탭이 앞인지는
  `git-panel.js`가 Herdr의 `layout()`으로 판단한다.
- **Log panel** (`view-log.js`): Git panel의 첫 탭, 블록 `git-log-panel`. 세 열은 각자의 파일이 그린다.
  - **Branch tree** (`log-branches.js`): HEAD, Local, Remote, Tags. 각 단계마다 현재 → Favorite
    branch → 폴더 → 나머지 이름순으로 놓고, 세로 툴바와 우클릭 메뉴가 브랜치 동작을 연다.
  - **Commit list** (`log-list.js`, 위의 검색과 필터는 `log-filters.js`, 그래프·표시 옵션은
    `log-options.js`): 그래프, 제목, Ref label, 작성자, 시각. Shift·Cmd 클릭으로 여러 커밋을 고른다.
  - **Commit details** (`log-details.js`): 고른 커밋(여럿이면 합친 변경)의 파일 트리, 전체 메시지,
    그 커밋을 담은 브랜치, 커밋 줄과 파일 줄의 우클릭 메뉴.
  - 세 열의 메뉴와 툴바 항목은 모두 `log-menus.js`의 표에서 나온다.
- **Git 버튼** (`view-log-button.js`): 탭 바의 Changes 버튼 오른쪽 블록 `git-log-button`. Git
  panel을 통째로 보이고 숨긴다(앞에 있던 탭은 그대로). macOS에서만 놓인다.
- **VCS widget** (`view-vcs-widget.js`, 팝업은 `view-vcs-popup.js`): 현재 브랜치와 받을·보낼 커밋 수,
  분리된 HEAD의 해시, Operation in progress를 보인다. macOS에서는 Git 버튼 왼쪽 블록
  `git-vcs-widget`, 다른 OS에서는 Commit list 툴바 왼쪽 끝에 그린다. 누르면 위젯 바로 아래에
  팝업(검색, 맨 위 동작, 최근·로컬·원격·태그 트리와 브랜치별 메뉴)이 열리고, 열린 채 다시 누르면
  닫히기만 한다(`popup-press.js`). 위젯이 마지막으로 읽은 목록을 바로 보이고 팝업이 뒤에서 다시 읽어
  바꾼다(`hand-over.js`). 위젯은 태그를 읽지 않으므로(`readHeads`의 `{ tags: false }`) Tags 묶음은
  팝업의 읽기가 답한 뒤에 맨 아래 접힌 채로 붙고, 그 전의 찾기에는 태그가 나오지 않는다. 브랜치 줄의 메뉴는
  팝업이 자기 안에 그 줄 옆으로 그린다.
- **PR button** (`view-pr-button.js`)과 **PR popup** (`view-pr-popup.js`, 620×470): 모든 저장소와 gh에 로그인한
  모든 계정의 열린 풀 리퀘스트 가운데 내 차례인 것을 세고, 누르면 묶음으로 나눈 목록을 바로 아래에 연다. macOS에서는
  VCS widget과 Git 버튼 사이의 블록 `git-pr-button`, 다른 OS에서는 Commit list 툴바의 VCS widget 오른쪽에 그린다.
  읽기는 `pr-read.js`, 묶음과 이유는 `pr-list.js`, 터미널과 에이전트가 있는 저장소와 워크트리 읽기는 `worktree-places.js`, 그 가운데
  풀 리퀘스트의 것 고르기와 거기 있는 에이전트는 `pr-worktree.js`, 버튼의 얼굴과 팝업의 줄은 `pr-rows.js`, 사본들이 함께 쓰는 상태는
  `pr-state.js`가 맡는다. 줄 메뉴의 **Blockers view** (`pr-blockers.js`)는 같은 팝업 안에서 목록 자리에 뜬다. 읽기는 `blockers-read.js`,
  펼친 검사의 주석과 로그 읽기는 `check-read.js`, 로그에서 보일 부분은 `check-log.js`, 복사할 글은 `blockers.js`, 줄은 `blocker-rows.js`, 두 목록이 함께 쓰는 스크롤은 `pr-lines.js`가 맡는다(4절 "PR button과 PR popup").
- **VCS Operations popup** (`view-vcs-ops.js`, 판단은 `vcs-ops.js`): `cmd-shift-v`가 여는, git 동작에
  1~0 번호를 단 팝업.
- **Status bar** (`view-status-bar.js`): `workbench` 레이아웃 맨 아래 블록 `status-bar`(26px)에 창 폭 전체로 그리는 줄.
  항목 표(`status-items.js`)의 Status item을 Section별로 놓는다: 왼쪽에 Agent와 Git, 오른쪽에 System, 오른쪽 끝에 설정
  단추. Agent(Active session의 모델, 컨텍스트, 캐시, 토큰, 사용 한도, 버전), Git(포커스된 저장소의 브랜치, 보낼·받을 커밋,
  진행 중인 작업, 풀 리퀘스트), System(CPU, 메모리, 메모리 압력과 스왑, 디스크) 세 Section을 다 그린다. Git 항목을 누르면
  VCS widget의 팝업이, 풀 리퀘스트 항목을 누르면 브라우저가 열린다. 항목은 아이콘, 값, 몇 항목에는 6칸 미터다. 읽기와 항목
  상태는 `status-read.js`, 그리는 모양은 `status-face.js`가 정한다(4절 "Status bar").
- **System popup** (`view-system-popup.js`, 줄의 값은 `system-rows.js`): System 항목을 누르면 그 위에 뜨는 폭 620
  팝업. 항목마다 한 줄로, 왼쪽에 지금 값, 오른쪽에 CPU·메모리는 최근 읽기의 막대그래프, 메모리 압력은 스왑, 디스크는
  남은 용량을 그린다. 열린 채 다시 누르면 닫히기만
  한다(`popup-press.js`).
- **Settings popup** (`view-status-settings.js`, 줄은 `status-settings-rows.js`): Status bar의 설정 단추나 우클릭이 여는
  620×430 팝업. Status bar가 그리는 Section의 항목마다 체크박스를 두고, Section마다 한 단이다. 켜 두었는데 숨은 풀
  리퀘스트 항목은 그 줄 아래에 이유를 보인다. 그 아래 전체 폭에 추가 단추와 계정 폴더 목록이 있고, 목록만 스크롤된다.
- **Agent popup** (`view-agent-popup.js`, 내용은 `agent-popup-model.js`): Agent 항목을 누르면 그 위에 뜨는 560×470 팝업.
  머리줄 아래 This session, Today, Accounts 세 탭이고, 탭의 값은 node 도우미(`session-helper.js`와 Codex의 `codex-summary.js`, Pi·omp의 `pi-summary.js`, OpenCode의 `opencode-summary.js`, `usage-index.js`)가
  돌려준 요약이다. node가 없으면 세 탭이 모두 꺼진다. 사용 한도 항목은 Accounts 탭으로, 다른 Agent 항목은 This session 탭으로
  연다(`props.tab`, `openingTab`). Accounts 탭은 한도, 에이전트·모델별 토큰 표, 발 줄을 스크롤 막대를 겹친
  스크롤 영역 하나에 두고, 한도를 표 위에 둔다(구독에서 먼저 닿는 제약이 한도라서). 한도 창의 예측은 기록한 값이 아니라
  계산한 값이라(ADR 0014) 문구에 `약`을 붙이고 제목 옆 `i`의 툴팁에 추정 방법을 적는다. 예측을 내기 시작하는 문턱은
  `agent-popup-model.js`의 `PACE` 한 곳이고, 지난 시간은 쓴 비율을 받은 시각(`fetchedAt`)으로 재어 같은 순간의 두 값을
  견준다(그리는 시각으로 재면 새 값 없이도 예측이 늦춰진다). 한도 줄의 비율과 막대도, Status bar 항목도 남은 양이다.
  남은 %(반올림한 쓴 %를 100에서 뺀 값)와 경고색(25%·10% 남음)은 두 화면이 `status-face.js`의 `leftPercent`와 `limitTone` 한 곳에서 얻어, 창마다 두 화면의 남은 %와 경고 문턱이 같다. 다만 Status bar 항목 전체의 색은 가장 적게 남은 창을 따라, 계정 탭에서 다른 창의 막대 색과 다를 수 있다(7d 40%·5h 82% 사용이면 Status bar는 노랑, 계정 탭의 주간 막대는 accent). 초기화가 지난 창은 그 비율이 끝난 창의 값이라 `—`,
  `초기화됨`을 보이고 막대 홈을 그리지 않는다: 빈 홈은 다 쓴 창(0% 남음)의 모습이라, 그리면 지난 창이 다 쓴 창으로 읽힌다. 이전에 남은 비율과
  `초기화 이후 사용량 미확인`은 툴팁에 둔다. 다른 계정(어느 계정 폴더의 `auth.json`과도 맞지 않는 Codex 계정) 카드는
  기록에 실린 한도라 따로 다시 읽을 길이 없어, 그 값을 실은 마지막 기록의 시각(`fetchedAt`, 색인이 계정마다 가장 늦은
  token_count의 `rate_limits`를 둔다)이 가장 긴 한도 창(`OTHER_CARD_MS`, `claude-limits.js`의 `WINDOW_IDS` 중 가장
  긴 것)보다 오래되면 그리지 않는다: 그 뒤엔 모든 창이 초기화돼 카드의 값이 하나도 맞지 않는다. 토큰은 표와 Today에
  그대로 센다. 숨기는 판단은 팝업이 mod의 시계로 해서, 도우미의 다음 실행을 기다리지 않는다. 시계만으로 카드가 바뀌는 때(예측 소진·초기화,
  초기화 시각의 날 표기가 바뀌는 mod의 현지 자정, 값이 `LIMITS_STALE_MS`를 처음 넘는 때, 다른 계정 카드가 `OTHER_CARD_MS`를 넘는 때)마다 1초 틱이 한 번 다시 그린다:
  색인 도우미의 하루 끝(`ends`)은 다른 시간대일 수 있어 날 표기의 경계가 되지 못한다. 모델별 주간 한도(`limits[]`의 `weekly_scoped`)는 `windows`와 따로 두어 Status bar의
  사용 한도 항목은 그대로다. overlay가 처음 높이를 지키므로, 그러지 않으면 몸통보다 긴 계정 목록의 뒤가 잘려 닿을 수 없다.
  팝업은 열 때마다 새 인스턴스라, 세션 요약은 모듈 상태(`agent-popup-model.js`의 `rememberSession`)에 남겨 같은 세션으로
  다시 연 팝업이 첫 그림부터 보이게 한다. 요약이 있는 답만 남긴다. Today·Accounts도 마지막 좋은 답(`rememberUsage`)을 남겨 먼저 그리고, 열 때마다 새로 읽는다. 그릴 합계가 없는 동안의 색인 실행은 빌려 읽기를 다음 실행으로 미뤄 새 기록만 읽고 곧바로 답한다(사용량 색인 절). Accounts는 색인 답을 받으면 한도를 읽기 전에 먼저 그린다: 한도 읽기는 계정마다 셸을 하나씩 돌려 늦을 수 있다. 한도는 색인 답과 따로 남겨, 한도 읽기가 성공할 때마다 그 값만 바뀐다. 합계는 고른
  폴더·찾은 계정 폴더·현지 날짜에 매여 있어, 셋이 같을 때만 남긴 답을 그린다(`usageShown`). 아무것도 없는
  탭은 답이 올 때까지 그 자리를 글 없이 흐린 블록으로 그린다(첫 줄도 막대). 블록은 부품마다 그 부품과 같은 높이라, 답이 와도
  아무것도 움직이지 않는다. This session의 블록은 두 목록이 3줄씩 찬 요약의 높이다. 줄이 적은 Today 목록은 답이 올 때 아래가
  비고, 없는 줄의 자리를 비워 두지 않는다: 가장 많은 줄의 자리를 늘 잡아 두면 흔한 답에서 블록 사이에 빈칸이 생겨 블록 간격이
  제각각으로 보인다. 세 탭은 같은 간격 두 개를 쓴다(`view-agent-popup.js` `BLOCK_GAP` 10px, 제목 아래 `TITLE_GAP`
  4px). 10px는 This session이 가장 찼을 때(이유 줄, 목록마다 3줄)와 Today가 가장 찼을 때 이유 줄까지 en·ko 모두 몸통에 드는
  가장 넓은 값이다.
  Accounts 표의 칸 글은 줄을 바꾸지 않고 잘린다(`truncate`). 토큰 수는 `status-face.js` `compact`가 정수 부분이 세 자리를 넘지 않게
  M, B, T로 올려 써서 가장 긴 값도 칸에 든다. Status bar의 토큰 글도 같은 함수라 10억부터 `1B`처럼 보인다.
- **충돌 창**: Conflicts dialog (`view-conflicts.js`)와 Merge Revisions dialog
  (`view-merge-revisions.js`). 동작이 충돌로 멈추면 그 동작을 연 사본이 Conflicts dialog를 연다.
- **동작 창**: Smart dialog (`view-smart.js`), Stash와 Unstash (`view-stash.js`, `view-unstash.js`),
  병합·리베이스·풀 (`view-merge.js`, `view-rebase.js`, `view-pull.js`), 프로젝트 업데이트
  (`view-update-project.js`), Git 재설정과 HEAD 재설정 (`view-reset.js`, `view-reset-head.js`),
  커밋 메시지 편집·커밋 삭제·커밋 스쿼시·추출 (`view-reword.js`, `view-drop-commits.js`,
  `view-squash.js`, `view-extract.js`), 커밋 리베이스 (`view-interactive-rebase.js`), 새 태그·이름
  변경·원격 정의 (`view-tag.js`, `view-rename-branch.js`, `view-remote.js`), Git Remotes dialog
  (`view-remotes.js`), 패치 파일 설정 (`view-patch.js`), Create Patch dialog와 Apply Patch dialog
  (`view-create-patch.js`, `view-apply-patch.js`), 새 워크트리 (`view-worktree.js`). 작은 팝업:
  해시로 이동 (`view-go-to-hash.js`), 태그 또는 리비전 체크아웃 (`view-checkout-ref.js`).
- **Progress bar**: 그 저장소에서 git 쓰기가 도는 동안 Commit panel(Stash tab 포함)과 Log panel 아래 띠에
  동작 이름과 좌우로 오가는 막대를 그린다(`ui.js`의 `progressBar`). 얼마나 걸릴지 모르는 fetch·pull이
  많아서 남은 양을 보이지 않는다.
- **로딩은 데이터 자리만 스켈레톤**: 읽는 동안에도 도구 줄, 검색 칸, 필터 줄, 칸 틀과 머리, 단추,
  커밋 양식, 팝업의 늘 있는 동작 줄은 진짜로 그리고, 읽어 올 데이터가 들어갈 자리에만 흐린 행을
  그린다. 그리는 도구는 `ui.js`의 `skeleton` 하나이고, 화면은 자기 진짜 행이 쓰는 수치(행 높이,
  깊이당 들여쓰기, 체크박스·아이콘 자리, 고정 폭 칸)로 행 모양만 설명한다(`skeleton.js`). 설명이
  없으면 이름 막대 하나의 기본 모양이다. 다 읽어도 칸이 움직이지 않게 하려는 것이라, 행의 칸을
  바꾸면 그 화면의 설명도 같이 고친다. 칸이 나뉜 화면(Log panel, Push dialog, 비교·History·Update
  Info 탭, Restore dialog, Merge Revisions dialog)은 칸 틀과 필터를 먼저 세우고, 로딩·오류·빈 결과를
  칸마다 그 안에서만 가른다. 목록은 칸 높이를 재어(`on_size_change`) 보이는 행 수에 한 줄을 더한
  만큼만 그린다. 재기 전 첫 그림은 720px만큼이고, 다시 그리기는 잰 높이가 행 수를 바꿀 때만
  부른다. 정해진 고정 높이 칸 하나를 채우던 방식은 큰 칸 아래를 비우고 작은 칸에도 요소를 수백 개
  만들었다. 잰 높이는 화면이 목록마다 하나씩 `skeletonSize(id)`로 만들어 자기 필드에 둔다.
  `main.js`가 init 전에 화면에 넣는 필드(`bus`, `locks`, `wait`, `t`, `lang`)에는 두지 않는다.
  `this.wait ??= …`는 이미 있는 시계 함수를 그대로 두어 화면 전체가 그려지지 않는다. 그래서
  `skeleton`은 `skeletonSize`로 만든 것이 아니면 오류를 내고, `screen-fields.test.mjs`가 그 필드에
  쓰는 줄과 겹치는 id를 잡는다. 긴 막대는 칸의 안쪽 폭에서 잘려(`max_w_full`) 끝의 24px를 비운다. 크기 감시를 단 요소는 누름 대상이 되므로, 행 수가 정해진 스켈레톤(VCS widget 블록의
  막대, 양식 칸의 값 막대)은 재지 않는다. 위젯 블록에서 재면 창 끌기를 막는다. 내용 높이로 그리는
  양식(Pull, Edit Remote)은 진짜 칸을 그리고 값 자리에만 한 줄 막대를 넣어, 다 읽어도 창 높이가
  그대로다. 막대 색은 테마의 `muted`(글자색)를 22~45% 투명도로 깜빡여, 어두운·밝은 테마 모두에서
  바탕과 대비가 같은 비율로 남는다. 깜빡임은 목록 전체에 건 Herdr의 `.loop("opacity", …)` 하나라
  다시 그리기가 없다.
  곧 답하는 읽기는 스켈레톤을 깜빡이지 않는다. Commit details는 커밋을 고른 뒤 300 ms(`later.js`
  `grace`) 동안 앞 커밋의 파일·`N files`·메시지를 누름·키·메뉴 없이 그대로 두고, 앞 내용이 없으면
  목록이 아는 메시지 아래 트리 자리를 비워 둔다. 답이 오면 한 번에 바꾸고, 300 ms가 지나야 스켈레톤이다.
  300 ms는 그사이 이어 고른 커밋으로 다시 세지 않는다: 다시 세면 빠르게 지나가는 동안 몇 커밋 전 내용이
  계속 남는다. 붙든 트리가 받은 누름은 새 커밋에 옛 줄로 작동하므로 받지 않는다. 실패 답은 곧바로 보인다.
  읽기 전에 그리는 동작이 저장소 없이 돌 수 있으면 흐리게 두고 누름을 받지 않는다(Commit panel의
  양식, `ui.js` `faded`). 그 양식은 툴팁과 오류 띠도 그리지 않는다. 아직 읽지 않은 폴더를 두고 "저장소가 아님",
  "수정할 커밋이 없음"이라 하거나 지난 저장소의 커밋 오류를 보일 수 있기 때문이다. 써 둔 메시지는
  남는다. VCS widget 팝업의 동작 줄은 위젯이 자기 저장소로 돌리므로 바로 누를 수 있다.
  Log panel은 저장소를 찾는 동안에도 세 칸을 세운다(`log-frame.js`). Branch tree와 Commit list는
  스켈레톤, Commit details는 커밋을 고르라는 안내다. 두 필터 줄은 `faded`로 흐리게, 누름과 툴팁
  없이 둔다: 그사이 바꾼 값은 아직 모르는 저장소에 걸리고, 필터 팝업은 읽을 저장소가 없다. 필터
  줄은 값도 그리지 않는다(칩은 이름, 검색칸은 placeholder): 값은 떠난 저장소의 것이고 다른
  저장소를 찾으면 비워진다. Branch tree 필터칸은 자기 글자를 둔다. 키도 받지 않게 두 입력칸은
  Input 대신 글자로 그린다(`ui.js` `heldText`). 덮개는 마우스만 막아, 이미 키보드를 쥔 입력칸이나
  Tab으로 간 입력칸은 Enter로 검색을 걸 수 있기 때문이다. 덮개는 hover도 막지 않아, 그 안의 칩과
  단추는 손 모양과 hover 색 없이 그린다(`iconButton`의 `inert`). 저장소가 있어야 하는 Fetch와 Go
  to Hash는 끄고, 저장소와 상관없는 단추(Refresh, Hide, 그래프·표시 옵션, Branch tree의
  숨기기·설정과 펼치기·접기)는 그대로 누른다. 그사이 접은 것은 처음 읽은 트리에 남고, Collapse All은
  그 트리의 브랜치 폴더까지 접는다(`foldFolders`). 접힘은 폴더를 옮길 때만 지우므로, 그사이 설정을
  바꿔 트리를 다시 읽어도 남는다. 처음 찾기가 git에 닿지 못하면 칸을 빈 채로 두고 오류 띠가 이유를
  말한다. 칸 대신 도구 줄과 안내를 그리는 것은 저장소가 아닌 폴더뿐이다. 저장소는 거의 늘
  찾아지므로, 찾은 뒤에 칸이 움직이지 않는 쪽을 고른 것이다.
  폴더를 옮기면 `render`가 건 0 ms 타이머의 `refresh`가 저장소를 비우고(`setRepo(null)`) 머문 뒤 다시
  찾는다. 저장소가 없는 동안 Log panel의 쓰기 길은 모두 저장소가 없을 때처럼 멈추므로, 찾기가 답하기
  전에는 Log panel이 어느 저장소에도 쓰지 않는다. 기억한 화면을 꺼내거나 같은 저장소라 그대로 둔 동안도
  같다(아래 "기억한 화면은 그 폴더의 저장소를 다시 찾기 전까지 쓰지 않는다"). 도구 줄의 VCS widget은 자기
  저장소를 따로 찾고 기억하며(`view-vcs-widget.js`), 그 쓰기는 위젯이 찾은 저장소로만 간다. 다른 저장소나 저장소 밖, 다른 machine으로 옮기면 그 자리에서 다시 그리기를 요청해 떠난
  저장소의 커밋을 지운다. 옮겨 간 폴더를 기억하고 그 기억의 저장소가 보이는 저장소와 같으면(같은
  저장소의 다른 폴더: 다른 탭의 터미널, Console 탭이 따르는 space 폴더) 같은 Log이므로 아무것도 비우지
  않고 행·고른 커밋·Commit details·브랜치 제한을 그대로 둔다. 찾기는 머문 뒤 그대로 돌아 확인만 하고,
  같은 저장소면 refs가 바뀌었는지만 물어(`poll`) 바뀌었을 때만 다시 읽는다. 펼쳐 읽어 둔 목록이 수만
  개일 수 있어서다. Refresh 단추(`asked`)는 전부 다시 읽는다.
  기억하지 않은 폴더는 submodule일 수 있어 같은 저장소 안이라도 비운다. 보이는 저장소 안의 그런
  `cd`(그 root나 아래 폴더, 같은 machine: `log-frame.js` `inRepo`)는 다시 그리기를 따로 요청하지 않는다.
  고른 커밋이 없으면 창은 찾기가 답할 때까지 마지막 그림을 두고, 그사이 다른 일로 그려지는 다음
  그림부터는 칸별 스켈레톤일 수 있다. 커밋을 골라 두었으면 저장소를 비우며 고른 커밋을 풀고 Commit
  details가 다시 그리기를 요청해(`setRepo`) 곧바로 칸별 스켈레톤이 된다. 찾기가 답한 저장소를 다른
  폴더의 기억으로 갖고 있으면(`foundRepo`, `recent.js` `newestKept`) 그 기억을 고른 커밋까지 곧바로
  꺼낸다. 기다리는 동안 누른 Expand All·Collapse All은 기억한 접힘보다 앞서고, 그때까지 보이던 Branch
  tree의 커서와 제한 행은 지운다(submodule 자리에서 바깥 저장소를 찾으면 같은 이름 브랜치가 있을 수
  있다). 찾은 root가 다르면(submodule) 그 저장소를 보인다. `inRepo`는 경로를 그대로 견주므로 링크로 닿은 폴더(/tmp와
  /private/tmp)는 다른 폴더다. Windows 경로만은 git이 `/`, 터미널이 `\`로 적으므로 `\`를 `/`로 바꾸고
  대소문자 없이 견준다. 도구 줄은 단추 폭과 검색칸의 최소 폭(96px)을 먼저 두고, VCS widget이 그
  나머지에서 260px까지, 필터 줄이 남은 폭에서 420px까지 가진다. 필터 줄에 들지 않는 필터 단추는
  끝에서부터 ⋯ 뒤로 접는다: 검색칸 160px 옆에 넷이 다 들면 다 두고, 아니면 ⋯와 함께 드는 앞쪽만
  둔다(`ui-size.js` `foldFilters`). 위젯 몫은 접기 계산에서는 위젯 글자로 추정한 폭(`widgetWidth`)이고,
  필터 줄의 최소 폭 계산에서는 위젯의 최대 폭이다. 그래서 추정이 조금 모자라면 검색칸이 160px에서 줄어
  받고, 줄 끝이 잘리지 않는다. 다 접은 뒤에는 검색칸의 입력 칸이 40px(라틴 글자 여섯, 한글 세 자쯤)을
  지킨다. 모자라면 검색칸의 두 토글이, 그래도 모자라면 모두 지우기가 ⋯ 뒤로 간다. 그보다 좁으면 입력
  칸이 줄고, 검색칸은 넘치는 부분을 잘라 ⋯ 위에 그리지 않는다. 접힌 것은 ⋯ 팝업에 줄에서와 같은
  모양으로, 창 폭 안에서 줄을 바꿔 놓인다. Herdr는 팝업을 창 안으로 옮길 뿐 좁히지 않기 때문이다.
  접힌 단추는 각자 자기 팝업을 연다. 그 팝업 안의 누름도 앱에는 ⋯ 팝업 밖의 누름이고, 앱은 JS에 알리기
  전에 팝업을 닫는다. 그래서 접힌 단추의 팝업이 열린 동안 ⋯ 팝업은 바깥 누름으로 닫히지 않게
  둔다(`overlay_closable(false)`). 대신 두 팝업이 각자 자기 밖의 누름을 캡처 단계에서 알리고, 같은
  누름을 둘 다 알리면 둘 다 닫는다(`log-filters.js` `pressOut`). 접힌 단추의 팝업만 알린 누름(⋯
  팝업 안의 다른 단추나 `x`)은 그 팝업만 닫는다. 패널 폭(`log-root`)은 창 픽셀로 오므로 zoom으로
  나눠 레이아웃 단위로 센다.
- **space 탭**: 비교 탭 (`view-compare-files.js`의 작업 트리·로컬·버전 세 모드,
  `view-compare-branches.js`), 비교 탭이 여는 파일 diff와 읽기 전용 파일 (`compare-diff`,
  `compare-file`), 리비전의 저장소 (`view-revision-tree.js`), 여기까지의 기록 (`view-history-tab.js`),
  Update Info tab (`view-update-info.js`), Git panel이 없는 레이아웃의 Git console (`view-console.js`).
  같은 종류의 탭이 있으면 새로 열지 않고 바꾼다(`space-tabs.js`).
- **Diff tab** (`view-diff.js`): 파일 하나의 통합 diff를 줄마다 그리는 space의 탭. 작업 파일의
  탭은 파일을 따라간다.
- **창**: Rollback dialog (`view-rollback.js`), Restore dialog (`view-restore.js`), Push dialog
  (`view-push.js`), New Branch와 Delete Branch (`view-branch-new.js`, 지울 때는 `mode: "delete"`),
  Deleted Branches dialog (`view-deleted-branches.js`, Branch tree 툴바에서 연다). 우클릭 팝업 메뉴는 `view-menu.js` 파일이 그린다.
- **점검 화면** (`view-icon-sheet.js`): Icon theme이 돌려줄 수 있는 아이콘 전부를 격자로 그리고
  앱 안에서 조회 속도를 잰다. 어느 화면에서도 열리지 않고 `tab.new` 명령으로만 연다. 글자는 영어다.

## 3. 구조

### 파일 지도

mod 폴더는 포트와 어댑터(헥사고날) 구조다. git 세계의 판단은 `core/`에, Herdr와 닿는 코드는
`adapters/`에 있다. 파일 이름은 폴더가 달라도 mod 안에서 하나뿐이라, 이 문서는 파일을 이름으로만 가리킨다.

```text
mods/workbench/
  main.js, link.js    view의 입구와 링크 핸들러의 입구. Herdr가 mod 폴더 루트에서 찾는다
  mod.json            mod 설정(focusable, 경로 고르기 창 overlay, 링크 규칙)
  extensions.json     뷰어가 보여 줄 확장자 목록
  icons/              아이콘 파일. 코드가 이 경로를 그대로 쓴다
  jsconfig.json, gpui-kit.d.ts   편집기의 타입 확인용
  core/               herdr도 화면도 모르는 안쪽
    domain/           git 규칙과 보이는 파일의 규칙, 순수 계산
    app/              git을 부르고 결과를 해석하는 모듈, 뷰어·경로 고르기 창·링크 핸들러의 판단
    ports/            core가 바깥에 바라는 꼴(git 실행기, 설치 이름, 원격 결과, 쓰기 거절)
    i18n/             언어 판정, 문장, 문구 표
  adapters/
    in/               들어오는 쪽: Herdr 화면
      panels/         레이아웃 블록의 패널과 위젯
      tabs/           탭으로 여는 화면
      dialogs/        대화상자와 팝업
      viewer/         뷰어 사본과 그 부품
      picker/         경로 고르기 창
      shared/         화면들이 함께 쓰는 부품과 표
      logic/          화면 쪽 순수 계산과 데이터
    out/              나가는 쪽: git 실행기, 파일 접근, 그 밖의 입출력
```

| 폴더 | 파일 | 책임 |
|---|---|---|
| 루트 | `main.js` | 사본마다 `entry-screen.js`의 `isViewer`로 뷰어(`EditorPane`, `ViewerPopup`, `PickerOverlay`)와 Git 화면(`GitTools`)을 가른다. Git 화면에는 버스·잠금·언어·시계를 넘긴 뒤 `props.view`로 화면을 고른다(`VIEWS` 표) |
| 루트 | `link.js` | 링크 핸들러 `handleLink`: Herdr에 묻고(`panes`, 파일 접근, 확장자 목록) 판단은 `link-target.js`, 열기는 `open-beside.js`에 맡긴다 |
| 루트 | `mod.json`, `extensions.json`, `icons/theme/`, `icons/ui/`, `icons/phosphor/`(그 밖의 `icons/` 파일 포함) | mod 설정, 뷰어의 확장자 목록(`markdown`, `image`, `code` 세 묶음), 아이콘 파일 |
| `core/domain` | `tree.js`, `merge-chunks.js`, `rebase-plan.js`, `branch-order.js` | 경로 트리와 3상태 체크, 병합 덩어리, 리베이스 계획과 편집 판정, 브랜치 순서와 즐겨찾기 |
| `core/domain` | `status-items.js`, `active-session.js`, `agent-readers.js`, `claude-models.js` | Status bar의 항목 표: 항목마다 id, Section, 처음 보임, 그리는 순서. Active session 고르기와 에이전트 종류. 기록을 읽는 에이전트마다 규칙을 두는 기록 읽기 표. Claude 모델의 짧은 이름, 컨텍스트 창과 자동 압축 지점, API 정가표 |
| `core/domain` | `pr-worktree.js` | 풀 리퀘스트의 브랜치가 있는 워크트리와 워크트리를 만들 저장소 고르기, 워크트리에 있는 에이전트와 급한 순서, 작업으로 이동이 갈 곳 |
| `core/domain` | `blockers.js`, `check-log.js` | 막힌 이유가 있는 풀 리퀘스트 가르기와 에이전트에게 줄 글, 실패한 검사의 로그에서 보일 줄과 보일 주석 고르기 |
| `core/domain` | `props-order.js` | mod가 여는 pane·탭 props의 키 순서(Herdr가 재시작 뒤 주는 정렬 순서) |
| `core/domain` | `views.js`, `document.js`, `history.js`, `links.js`, `edit-state.js`, `markdown-blocks.js`, `checkbox.js`, `editor-tabs.js`, `edit-handoff.js`, `find-query.js` | 뷰어의 규칙: 편집기 pane의 파일 탭(미리보기 탭, 남기기, 닫기 계획, 되살릴 글), 확장자에서 보기와 언어, 크기 한도, 알림과 머리줄, 뷰어 자신의 기록, 링크 누름과 감시 판단, 편집·저장 상태, 마크다운 블록, 할 일 상자 뒤집기, 찾기 막대의 규칙(선택지가 붙은 찾을 글, 맞춤, 바꿀 글, 모두 바꾸기의 토막) |
| `core/domain` | `read-marks.js` | 읽음 표시: 파일의 상태 판정, 커밋된 표시 가리기, 표시 파일의 글을 읽고 바꾸기 |
| `core/domain` | `line-changes.js` | 줄 변경: HEAD 글과 지금 글의 바뀐 줄 범위와 그 종류, 다음·이전 변경, 줄 롤백의 편집, 줄 diff(`sameRuns`) |
| `core/ports` | `git-port.js` | git 실행기의 꼴: `READ`, `ASK_IN_C`, `outsideRepo`, `missingFolder`, `chunks`, 결과 `{ ok, code, out, err }` |
| `core/ports` | `status-port.js` | Status bar 읽기의 포트: 창 상태(`window()`), `exec`, 파일 읽기, 시계, 고른 설정과 계정 폴더, Herdr의 포커스·에이전트·터미널(`workspace`), 홈 폴더, 사본의 시계(`wait`) |
| `core/ports` | `mod-name.js`, `remote-results.js`, `write-refusal.js` | 설치 이름과 남기는 이름(`MOD`, `KEPT`, `sharedKey`, `commonKey`, `appFolder`), 다른 기계의 결과 읽기(`cksum` 표식, 거절 종류, 저장 실패), 이 컴퓨터의 `writeTextFile` 거절 읽기 |
| `core/app` | `drafts.js`, `editor-start.js`, `file-probe.js`, `request.js`, `link-target.js`, `open-file.js`, `machine.js`, `path-picker.js`, `viewer-popup.js`, `viewer-tab.js`, `sent-conversation.js`, `terminal-insert.js`, `image-copies.js`, `markdown-images.js`, `svg-preview.js`, `system-open.js` | 뷰어·경로 고르기 창·링크 핸들러의 판단: 초안의 이름·내용·쓸 때·정리, 편집기 pane이 props와 되살린 탭에서 시작하는 법(옛 props 포함), 읽기 전 파일 살피기, 여는 요청과 답, 누른 링크의 갈 곳, 열기 순서, 뷰어의 기계, 경로 후보, 파일 팝업과 탭에 혼자인 편집기 pane, 보낸 대화, 셸 pane, 그림 사본, svg 미리보기, 플랫폼마다의 열기 |
| `core/app` | `git-root.js`, `git-status.js`, `git-commit.js`, `git-rollback.js`, `git-snapshot.js`, `git-diff.js`, `file-versions.js`, `git-push.js`, `git-log.js`, `git-log-filter.js`, `git-branch.js`, `git-worktree-detach.js`, `git-show.js`(`readLastCommit` 포함) | git 명령을 부르고 결과를 해석한다: 저장소 찾기, 상태, 커밋, Rollback과 그 기록, diff, push, log와 필터, 브랜치(그 브랜치를 체크아웃한 worktree 분리 포함), 커밋 보기 |
| `core/app` | `git-operation.js`, `git-conflict.js`, `git-blocked.js`, `git-smart-stash.js`, `git-smart.js`, `git-stash.js`, `git-reset.js`, `git-rewrite.js`, `git-changes.js`, `git-remote.js`, `git-refs.js`, `git-compare.js`, `git-revision.js`, `git-worktree.js`, `worktree-setup.js`, `git-heads.js`, `git-patch.js` | Operation in progress 읽기와 merge·rebase·cherry-pick·revert의 실행·판정, 충돌 파일 쓰기, Smart operation(길을 막는 파일과 막힘을 알리는 checkout, 변경을 넣어 두는 stash와 멈춘 요청의 표식, 강제 checkout과 종류별 요청), stash, reset과 하드 전 기록, 히스토리 다시 쓰기, 파일 단위 되돌리기·체리픽, pull·업데이트, 태그·이름 변경·원격, 비교·패치·가져오기, 리비전의 파일과 하위 커밋, 새 워크트리와 그 뒤의 setup 단계, VCS widget이 보일 브랜치, 로컬 변경의 패치와 패치 적용 |
| `core/app` | `status-read.js`, `status-system.js`, `status-git.js`, `github.js`, `status-pr.js`, `pr-read.js`, `blockers-read.js`, `check-read.js`, `worktree-places.js`, `status-settings.js`, `status-agent.js`, `agent-accounts.js`, `claude-session.js`, `claude-limits.js`, `codex-session.js`, `pi-session.js`, `pi-guess.js`, `session-guess.js`, `opencode-session.js`, `claude-remote.js`, `node-helper.js`, `session-helper.js`, `codex-summary.js`, `pi-summary.js`, `opencode-summary.js`, `summary-shape.js`, `usage-index.js` | Status bar의 판단: 항목 상태와 다음 읽기 때, System 네 명령의 실행과 해석, VCS widget의 읽기에서 Git 항목 상태 정하기, gh로 풀 리퀘스트와 검사 읽기와 숨은 이유 가르기, 터미널이 있는 폴더들의 저장소·원격·워크트리를 기계마다 한 번에 읽기, 설정 파일 읽기의 해석과 고르기(계정 폴더 포함). Agent Section의 읽기: 계정 폴더 찾기, Claude Code 세션 기록과 한도, Codex rollout, Pi·omp 세션 기록, OpenCode 데이터베이스, 다른 기계의 Claude Code. node 도우미 실행과 Agent popup의 두 도우미(세션 요약과 네 요약 도우미가 함께 쓰는 막대·목록·최근 1시간, 사용량 색인) |
| `core/app` | `head-file.js` | HEAD의 파일 글과 HEAD 커밋 읽기(`readHeadFile`, `readHead`, `headMoved`) |
| `core/i18n` | `i18n.js`, `messages-*.js` | 언어 판정과 문장(`systemLang`, `translator`, `wordsOf`, `sentence`, `formatTime`, `formatDay`), 영역마다 하나인 문구 표(Git 화면의 `GIT_TABLES`, 뷰어의 `VIEWER_TABLES`) |
| `adapters/out` | `git.js`, `git-console.js`, `clock.js`, `folder-watch.js`, `app-files.js`, `bus.js`, `lock.js`, `files-data.js`, `host-failure.js` | git 실행기(`makeGit`, `PARALLEL`, `recordWith`, `inConsole`), 콘솔 기록의 꼴과 자격 증명 가림, 사본의 git 시계, 폴더 감시와 그 취소, 앱 홈 `workbench` 폴더의 기록·설정 파일, 버스와 잠금 값, Files panel의 폴더 읽기(`sh`, Windows는 PowerShell)와 git 표시, Herdr·hc의 호스트 실패 글 읽기(`hostFailure`)와 실행기가 짓는 답 없음 글(`unanswered`) |
| `adapters/out` | `system-lang.js`, `file-access.js`, `local-write.js`, `open-beside.js`, `markdown-image-loader.js`, `listed-extensions.js`, `shell-pane.js` | 창의 플랫폼에 맞춘 시스템 언어 읽기(Git 화면과 뷰어가 함께 쓴다), 기계마다 하나인 뷰어의 파일 접근, `openFile`에 Herdr 함수를 건네는 열기, 마크다운 그림 사본, `extensions.json` 읽기, 셸 pane 실행 |
| `adapters/out` | `worktree-host.js` | New Worktree가 git 밖에서 쓰는 것: Herdr의 `settings.json` 읽기, space 기계의 홈 폴더, 이 컴퓨터의 Herdr 폴더 읽기와 setup 단계 실행 |
| `adapters/out` | `head-watch.js` | 저장소마다 하나인 HEAD 감시: 열 때·bus "changed"·보이고 pane이 그려지는 동안 10초마다 HEAD를 읽어 듣는 쪽에 알림 |
| `adapters/in/viewer` | `editor-pane.js`, `file-view.js`, `file-popup.js`, `editors.js`, `tab-strip.js`, `header.js`, `find-bar.js`, `markdown-view.js`, `markdown-document.js`, `code-card.js`, `code-view.js`, `image-view.js` | 편집기 pane 사본(`EditorPane`: 파일 탭, 탭 줄과 메뉴, 닫기와 묻는 띠, 초안과 되살리기, 요청), 파일 하나의 보기(`FileView`: 읽기, 감시, 편집과 저장, 찾기, 탭·셸 명령의 배선), 파일 팝업과 경로 고르기 창의 사본, 편집기를 만드는 곳(`editors.js`), 머리줄, 찾기 막대, 세 보기 |
| `adapters/in/picker` | `picker-view.js` | 경로 고르기 창 |
| `adapters/in/panels` | `view-commit.js`, `commit-form.js`, `commit-stash-tab.js`, `view-log.js`, `log-branches.js`, `log-list.js`, `log-details.js`, `log-filters.js`, `log-pick.js`, `log-rewrite.js`, `view-files.js`, `view-vcs-widget.js`, `view-pr-button.js`, `view-log-button.js`, `view-panel-tabs.js`, `view-status-bar.js` | 레이아웃 블록의 화면: Commit panel(양식, Stash 탭), Log panel(Branch tree, Commit list, Commit details, 필터, Cherry-Pick·Revert와 히스토리 편집 처리), Files panel, VCS widget, PR button, Git button, Git panel의 탭 줄, Status bar |
| `adapters/in/tabs` | `view-diff.js`, `view-console.js`, `view-compare-files.js`, `view-compare-branches.js`, `view-file.js`, `view-revision-tree.js`, `view-history-tab.js`, `view-update-info.js`, `view-icon-sheet.js` | 탭 화면: Diff tab, Git console(Git panel의 탭 블록이기도 하다), 비교 탭, Revision file tab, 리비전의 저장소 보기, 기록, Update Info tab, Icon sheet |
| `adapters/in/dialogs` | 나머지 `view-*.js` | 대화상자와 팝업. 팝업은 `view-menu.js`, `view-vcs-popup.js`, `view-vcs-ops.js`, `view-go-to-hash.js`, `view-checkout-ref.js`, `view-system-popup.js`, `view-status-settings.js`, `view-agent-popup.js`, `view-pr-popup.js`(Blockers view는 `pr-blockers.js`, 두 목록의 스크롤은 `pr-lines.js`) |
| `adapters/in/shared` | `ui.js`, `serve-actions.js`, `space-tabs.js`, `code-rows.js`, `notice-view.js`, `pr-state.js`, `read-state.js` | `read-state.js`: Diff 화면과 Commit panel이 읽음 표시를 읽고 저장하고 알리는 길. `pr-state.js`: PR button과 PR popup의 사본이 함께 쓰는 읽은 값(풀 리퀘스트, 워크트리)과 고른 것. `notice-view.js`: 뷰어와 경로 고르기 창의 알림 칸과 도는 표시. `code-rows.js`: 파일 팝업과 큰 미리보기의 줄(번호와 구문 색, 보이는 줄만, 찾기 결과의 칠과 눈금)과 Diff 화면이 함께 쓰는 줄 부품. `ui.js`: 저장소 찾기, 행·버튼·체크박스, 보이는 행만 그리는 `WindowedList`, 창과 메뉴 열기, 툴팁(`tip`), Progress bar, 로딩 스켈레톤(`skeleton`), `uiGlyph`·`iconButton`, 쓰기 잠금과 창 요청의 화면 쪽, Workbench 탭의 저장소 기록, 실패 띠의 "콘솔에서 보기". 창이 패널에 요청하는 쓰기의 표(`SERVE_ACTIONS`), 종류마다 하나인 space 탭 |
| `adapters/in/logic` | `graph.js`, `read-turns.js`, `later.js`, `one-at-a-time.js`, `icon-theme.js`, `icon-theme-data.js`, `files-tree.js`, `file-edit.js`, `editor-keys.js`, `editor-language.js`, `conflicts-model.js`, `merge-revisions-model.js`, `log-menus.js`, `log-frame.js`, `log-select.js`, `log-options.js`, `vcs-ops.js`, `ui-icons.js`, `pick-notes.js`, `ui-size.js`, `focus-repo.js`, `let-go.js`, `skeleton.js`, `recent.js`, `reread.js`, `popup-press.js`, `hand-over.js`, `diff-colors.js`, `diff-syntax.js`, `facts-cache.js`, `diff-popup.js`, `diff-nav.js`, `shared-text.js`, `git-panel.js`, `console-wrap.js`, `commit-shown.js`, `files-shown.js`, `commit-included.js`, `entry-screen.js`, `find.js`, `find-turns.js`, `rendered-find.js`, `rendered-text.js`, `html-entities.js`, `markdown-chunks.js`, `code-blocks.js`, `image-box.js`, `picker-size.js`, `status-face.js`, `status-held.js`, `system-rows.js`, `status-settings-rows.js`, `agent-popup-model.js`, `pr-rows.js`, `asked-deletes.js` | 화면 쪽 순수 계산과 데이터: PR button의 얼굴과 PR popup의 줄·스크롤·메뉴 자리·고른 것, Status bar 항목의 모양(글자, 미터, 경고색, 흐림, 툴팁)과 포커스를 옮긴 뒤 그릴 기억한 얼굴, System popup의 칸, Settings popup의 줄과 계정 폴더 목록, Agent popup의 탭과 탭마다 보일 것, 사본이 뷰어인지(`isViewer`)와 Commit panel을 여는 view 이름, 뷰어의 찾기(결과 사이 걸음·눈금·개수 문구, 렌더링의 결과와 칠, 타이머 차례로 나눠 찾기와 끊긴 차례의 감시), 렌더링 글과 HTML 개체, 마크다운 조각과 그 기억, 코드 블록 카드의 줄, 그림 크기, 경로 고르기 창의 크기, 그리고 Git 화면의 그래프 배치, 되풀이하는 읽기의 차례, 타이머·작업으로 미룬 일과 머문 폴더 판정, 짧은 기다림, 한 번에 하나만 도는 느린 읽기, 아이콘 고르기와 생성한 아이콘 규칙, Files panel의 줄·표시·찾기 순위·키·누름·메뉴, 파일 보기가 글을 보는 법과 저장 판단(자르기, 읽기 전용, 줄 끝, 충돌), 편집기 pane의 키 바인딩, 편집기의 구문 색, 두 충돌 창이 보일 것과 켜질 것, Log panel의 메뉴·툴바 표, Log panel이 저장소를 찾는 동안 그릴 칸과 옮김이 보이는 저장소 안인지, 여러 커밋 고르기, 그래프·표시 옵션 값, VCS Operations popup의 항목과 Branches…가 쓸 위젯, UI icon 대응, Cherry-Pick·Revert 결과의 알림, 메뉴 너비·팝업 자리·창이 자리를 채우는지·위젯 블록 폭, 패널이 따를 저장소와 탭 기록, 닫히는 화면이 쥔 데이터 비우기, 로딩 스켈레톤의 행과 조각 자리, 떠난 폴더의 기억(최근 N개)과 Commit list의 첫 묶음, Commit list를 다시 읽을 개수, 팝업을 닫은 누름과 여는 누름 가르기, 여는 쪽이 읽은 것을 팝업에 넘기기, Diff tab의 행 색과 구문 색, 커밋 메뉴가 읽은 편집 사실의 기억, Diff popup과 파일 팝업의 여는 값과 나가는 길, Diff의 변경 사이와 Diff popup의 파일 사이 이동(변경 찾기, 다음과 이전, 끝에서 한 번 더 누르기, 넘길 목록, 키), 공유 값에 싣는 실패 글(자격 증명 가림과 4,000자 자르기)과 화면에 보이는 git 글의 자격 증명 가림, Git panel의 꼴과 앞에 있는 탭·여는 길, 콘솔 소프트 랩의 줄 자르기, Commit panel과 Files panel의 읽기가 그린 것을 바꿨는지와 포함한 파일·잠긴 행(그것이 기대는 필드가 바뀔 때만 다시 셈), Delete Branch 대화상자가 물은 worktree 삭제를 물은 사본에 두고 번호로 꺼내기 |
| `adapters/in/logic` | `change-marks.js`, `change-colors.js` | 변경 눈금의 자리(구간 묶기, 종류 우선, 그리는 줄로 범위 자르기)와 종류마다의 테마 색 |

저장소 루트에는 레이아웃 변환 `layout.mjs`, 설치 `install.mjs`, 키 `keys.json`, 린트 설정
`.oxlintrc.json`이 있고, `tools/`에 아이콘 생성기 `gen-icon-theme.mjs`와 검사 스크립트가 있다. 각 모듈의 책임과 함정은 그 파일의 머리 주석에 있다.

### 두 화면 가족과 입구

- **한 mod, 두 가족.** Herdr는 사본마다 `main.js`의 view를 하나 만든다. `main.js`의 `Workbench`는 `init`에서
  props로 한 번 고르고 `init`·`render`·`close`를 고른 쪽에 넘긴다(`entry-screen.js`의 `isViewer`). `props.view`가
  있으면 Git 화면(`GitTools`)이고, 없으면 뷰어다: 파일 팝업(`ViewerPopup`)과 경로 고르기 창(`PickerOverlay`)은 `file-popup.js`, 나머지는 편집기 pane(`EditorPane`, `editor-pane.js`)이다. 파일 팝업
  (`popup: true`), 편집기 pane(`file`), `mod.open`이 연 overlay(경로 고르기 창), props가 아예 없는
  레이아웃 블록(빈 편집기 pane). Git 화면은 모두 `view`를 넘기므로 둘이 겹치지 않는다. 레이아웃의 Git 화면 블록이 모두
  `props.view`를 갖는지는 `tools/docs.test.mjs`가 배포 레이아웃과 `layout.mjs`가 만드는 레이아웃에서 본다.
- **pane이 어느 가족인지는 `core/app/pane-family.js` 한 곳이 정한다.** `panes()`의 mod pane에는 props가 없어서,
  같은 설치 이름의 두 가족을 pane만 보고는 가를 수 없다. 그래서 Git 화면의 기록 하나로 가른다: Git 화면은
  `git-tools.tabs`(`commonKey("tabs")`)에 자기 설치 이름(`mod`)으로 적힌다. `familyOf`는 이 mod의 pane이
  이 사본의 항목으로 거기 있으면 `"git"`을, 아니면 `"viewer"`를 준다. 뷰어는 자기 pane id를 몰라 짐작해야
  하므로 아무것도 기록하지 않는다. `mod`를 빼고 쓰는 것은 옛 Git
  mod(`git-tools`)와 기본 이름(`workbench`)의 옛 사본뿐이고 항목은 자기 pane의 사본이 쓰므로, `mod`가 없는
  항목은 그 pane의 mod가 둘 중 하나면 그 mod의 것, 아니면 `git-tools`의 것으로 읽는다(`ownerOf`). 닫기와 덮어쓰기(`space-tabs.js`,
  Show Console)는 `"git"`에만 하고, 뷰어 쪽 고르기(cmd-o, 파일 열기, `>_`, 혼자인 편집기 pane의 탭 이름)는 `"viewer"`를 쓴다.
  Git 화면은 연 쪽이 `panes()` 전후 차이로 곧바로 적거나, 화면이 `init`과 `render`가 거는 0 ms 타이머에서
  적는다(`claimTab`). 그 전의 짧은 사이에는 뷰어로 보여 뷰어 쪽 고르기가 그 pane을 고를 수 있지만 닫히거나
  덮어써지지는 않는다. Git 화면의 짐작은 열기 전에 그 탭(Keep Beside)이나 같은 이름의 탭(새 탭)에 있던
  pane(`props.existing`)을 고르지 않고, 포커스로 고르지도 않는다. 링크 핸들러 `link.js`는 view와 따로 Herdr가 부른다.
  두 가족은 언어 값(`workbench.lang`), 시스템 언어 읽기(`system-lang.js`), 아이콘, 플랫폼마다의 열기
  (`system-open.js`)를 함께 쓰고, 버스·잠금·시계는 Git 화면만 받는다.
- **mod의 overlay는 경로 고르기 창이다.** `mod.json`의 `overlay`는 mod마다 하나이고, `mod.open:workbench`(`cmd-o`)가
  그것을 연다: 창 전체를 덮고 카드는 mod가 그린다(팝업의 px `width`는 창과 함께 줄지 않는다). 그래서 Commit
  panel을 여는 `cmd-k`는 두 번째 mod `workbench-commit`(Launcher)의 `mod.open`이다. Launcher는 자기 1×1 팝업에서
  앱 홈 `mods/`의 폴더 가운데 Workbench의 표식(`pick-main.js`의 `MAIN_MARK`: `entry-screen.js`의
  `OPEN_COMMIT_PANEL` 줄)을 가진 것을 골라(`pickMain`: 지금 레이아웃에서 Commit panel 블록(`props.view: "commit"`)을 가진
  것, 그다음 다른 블록을 가진 것, 그다음 같은 꼬리 이름, 그다음 이름 순. 두 사본이 한 레이아웃에 블록을 나눠
  가지면 Commit panel을 가진 쪽만 포커스 사건을 받기 때문이다) `openOverlay {mod, kind: "popup", width: 1, height: 1, props: {view: "open-commit-panel"}}`를 부르고
  닫힌다. 갤러리는 폴더 이름을 바꿔도 파일 안은 바꾸지 않으므로 이름이 아니라 표식으로 찾는다. 표식을 가진
  mod가 없으면 알림만 띄우고 아무것도 열지 않는다: 같은 이름의 다른 mod를 열면 안 된다. Launcher는 `init`에서
  바로 `exec`하지 않고 `cx.timer.after(0)` 안의 `cx.spawn`에서 읽는다. 다른 mod의 키로 열린 사본의 `init`에서
  시작한 일이 답을 받지 못한 적이 있다.
- **mod는 `focusable`이다.** 그래서 Herdr가 `pane.go`로 보이는 사본에 키보드를 넘기고, 그 사본에 `"focus"`
  명령을 보내며, 사본 위의 팝업이 닫힐 때도 `"focus"`를 다시 보낸다. 뷰어는 cmd+S로 저장하려면 키보드가
  있어야 한다. Git 화면은 `"focus"`를 받으면 자기 손잡이(목록, 트리나 찾기 칸, 편집기)에 포커스를 준다.
  레이아웃 블록을 보이기만 하는 것(`layout.show`)은 키보드를 넘기지 않으므로, Commit panel을 여는 길은
  여전히 `commit-focus` 사건으로 패널이 스스로 포커스를 잡게 한다(아래 "설치와 레이아웃"의 `cmd-k`).
- **여는 길은 플랫폼마다 다르다**(`system-open.js`). 기본 앱으로 열기(연결된 애플리케이션에서 열기)는 macOS `open`, Linux `xdg-open`,
  폴더에서 보기(Finder에서 표시)는 macOS `open -R`뿐이고, 웹 주소는 macOS `open`, Linux `xdg-open`, Windows는
  `cx.open_url`(http와 https만)이다. 플랫폼은 창의 `platform`(`window()`)으로 정한다. 길이 없는 플랫폼에서는
  머리줄 단추와 메뉴 항목을 빼고(`canOpen`, `machine.js`의 `headerActions`), 그런 링크 누름은 보이지 못한다는
  알림으로 끝낸다(`linkOpening`의 `unshown`). 없는 명령을 돌려 실패를 보이는 대신 처음부터 내놓지 않는다.
  길이 있어도 실패할 수 있어서(프로그램 없음, 0이 아닌 종료, `cx.open_url`의 거절) `runOpening`이 결과를
  `unstarted`·`exit`·`refused`로 돌려주고, 뷰어는 알림(`openFailedNotice`)으로, Files panel은 오류 띠로
  명령이 한 말을 먼저 보인다. Linux 컴퓨터에서는 `>_`의 zsh도 다른 기계처럼 찾는다(`findsZsh`): zsh가 `/bin`
  밖에만 있을 수 있다.
- **설치 이름과 남기는 이름**은 아래 "설치와 레이아웃"의 "설치 이름"에 있다.

### 화면 코드와 git 코드의 경계

의존은 한쪽으로만 간다: `adapters/in` → `core` ← `adapters/out`.

- **core는 바깥을 모른다.** `core/` 아래 모듈은 `herdr`, `gpui-*`, `adapters/`의 어느 것도 import하지
  않는다. `.oxlintrc.json`의 core 규칙(`mods/workbench/core/**`의 `no-restricted-imports`)이 이것을
  오류로 막는다. 그래서 bun(과 node)이 core 모듈을 그대로 불러 테스트할 수 있다. `core/`와
  `adapters/in/logic/`은 맨 이름(`herdr`, `gpui-*`, `node:*`, `fs/promises`)을 하나도 import하지 않는다(린트가
  막는다): 스스로 파일·명령·Herdr에 닿지 않고, 테스트가 Herdr 없이 불러온다. `adapters/out`에서 herdr를
  import하는 것은 `app-files.js`와 뷰어의 out 어댑터(`file-access.js`, `open-beside.js`, `markdown-image-loader.js`,
  `listed-extensions.js`, `shell-pane.js`, `system-lang.js`)다. Herdr 호출의 순서를 정하는 `core/app` 함수 셋
  (`open-file.js`의 `openFile`, `viewer-popup.js`의 `popupExits`, `viewer-tab.js`의 `placeTab`)은 그 호출을 인자
  `host`로 받아, 파일 접근과 명령은 부르는 쪽의 것이고 테스트는 대역을 준다.
- **화면은 out 어댑터를 직접 import해도 된다.** `adapters/in`의 화면은 `makeGit`(`git.js`), `lock.js`,
  `bus.js` 같은 out 어댑터를 `main.js`를 거치지 않고 가져다 쓴다. 경계가 지키는 것은 core가 Herdr 없이
  테스트된다는 것이고, 화면과 out 어댑터는 어차피 사본 안에서 함께 돈다. 그래서 규칙은 core에만 건다.
  반대 방향은 막는다: out 어댑터는 화면을 import하지 않는다. `app-files.js`는 Git console 알림에 쓸
  `broadcast`를 `recordGit(call, broadcast)`의 인자로 받는다(`main.js`가 `ui.js`의 것을 넘긴다).
- **문구 표는 core에 있다**(`core/i18n`). core의 git 모듈이 사람에게 보일 글을 만들기 때문이다:
  `git-rewrite.js`의 `english()`(거절 이유의 영어 `err`, 화면은 `msg` 키로 제 언어를 쓴다),
  `git-log.js`의 `formatTime(…, "en")`, `git-remote.js`·`git-rollback.js`·`git-snapshot.js`의
  `sentence(t, …)`. 문구 표와 `i18n.js`는 herdr를 모르는 순수 코드라 core에 있어도 의존 방향이 깨지지 않는다.
- **테스트는 모듈 옆에 있다.** `x.test.mjs`는 `x.js`와 같은 폴더다. 여러 파일을 보는 테스트는 그것이 보는
  쪽에 둔다: 패널 소스를 읽거나 돌리는 `commit-move.test.mjs`·`commit-press.test.mjs`·`vcs-widget-start.test.mjs`와
  Log panel을 그려 보는 `log-wait.test.mjs`, 늘 열려 있는 네 화면이 저절로 다시 읽는 때를 보는 `idle-reads.test.mjs`는 `adapters/in/panels`, Git console을 돌려 보는 `console-view.test.mjs`는
  `adapters/in/tabs`, Push dialog와 Git Remotes를 그려 보는 `push-shown.test.mjs`·`remotes-shown.test.mjs`와 New Worktree dialog를 그려 보는 `worktree-pr-scene.test.mjs`는 `adapters/in/dialogs`,
  `ui.js`의 실패 준비를 가짜 Herdr 모듈로 돌려 보는 `failure-words.test.mjs`와
  화면 전체를 훑는 `failure-fields.test.mjs`·`first-reads.test.mjs`·`screen-fields.test.mjs`·`tab-storage.test.mjs`·`ui-ids.test.mjs`는
  `adapters/in/shared`, `git-operation-*.test.mjs`·`git-rewrite-fixup.test.mjs`는 `core/app`. 설치는
  테스트를 복사하지 않는다(아래 "설치와 레이아웃").

- `git.js`의 `makeGit(exec, on)`이 실행기를 만든다. `exec`는 인자로 받고, `on`은 git을 돌릴
  기계다. 다른 git 모듈은 모두 이 `git`과 저장소 루트를 받는다.
- **git 모듈은 실행기의 꼴만 안다.** 그 꼴(`READ`, `ASK_IN_C`, `outsideRepo`, `missingFolder`, `chunks`, 결과
  `{ ok, code, out, err }`)은 포트 `core/ports/git-port.js`에 있고, 실행기 자체(`makeGit`, `PARALLEL`,
  `recordWith`)는 out 어댑터 `adapters/out/git.js`에 있다. git 모듈은 `git-port.js`만 import하고
  `git.js`는 import하지 않는다(core 규칙이 막는다). 저장소 찾기 `repoRoot`는 git을 부르는 유스케이스라
  `core/app/git-root.js`다.
- **모듈 사이 import는 한쪽으로만 간다.** 린트가 순환을 오류로 막는다(`import/no-cycle`). Smart
  operation은 그래서 세 모듈이다: 길을 막는 파일과 막힘을 알리는 checkout(`git-blocked.js`), 변경을
  넣어 두는 stash와 멈춘 요청의 표식(`git-smart-stash.js`), 강제 checkout과 종류별 요청(`git-smart.js`,
  앞 둘을 다시 내보낸다). `git-operation.js`와 `git-remote.js`는 앞 둘만 import하고, `git-smart.js`가
  그 둘의 요청을 돌리므로 import는 한쪽으로만 간다.
- **QuickJS에 없는 것은 린트가 미리 잡는다.** 린트는 oxlint(`.oxlintrc.json`, `bun run lint`)이고 경고도
  실패로 친다. `mods/workbench/**/*.js`와 `mods/workbench-commit/**/*.js`에서 `setTimeout`·`setInterval`·`Intl`·`navigator`·`process` 전역과
  `Promise.race`를 막는다(core의 import 규칙은 위). 테스트(`*.test.mjs`)는 bun이나 node에서 돌므로 이
  제한 밖이다. `ui.js` 밖에서 Herdr의 `notify`를 import하는 것도 막는다(알림도 git 글의 자격 증명을
  가리도록 `ui.js` `notify`를 거친다, 4절 Git console의 자격 증명). 예외는 git 글을 알리지 않는 뷰어의
  `editor-pane.js`, `file-view.js`, `file-popup.js`, `link.js`, `shell-pane.js`와 Launcher다.
- 실행기 하나는 git을 동시에 `PARALLEL`(4)개까지만 돌리고 나머지는 줄 세운다. Herdr가 동시에 도는
  `exec`를 묶어 넘는 것을 곧바로 거절하는데([플랫폼](herdr-mod-platform.md)), 화면은 여러 읽기를 함께
  열고 앱이 켜질 때는 모든 화면이 한꺼번에 읽기 때문이다. 그래도 그 한도로 거절되면(거절인지는 그 글로
  가른다: `host-failure.js`) 아무것도 돌지 않은 것이므로, 같은 실행기의 다른 실행이 끝난 뒤 다시 시도한다(모두 다섯 번까지). 기다릴 자기 실행이 없으면
  거절이 결과다. 거절 뒤의 재시도는 시간으로 기다리지 않는다.
  줄과 대기는 실행기 안에만 있다. 모듈 수준에 두면 한 사본이 다른 사본의 약속을 풀어, 그 일이 다른 사본 안에서
  돌다가 그 사본이 닫힐 때 버려진다.
- **답하지 않는 git 호출은 실패로 끝난다.** Herdr의 `exec`는 timeout(주지 않으면 30초)에 거절하지만, 답이
  아예 사라진 것으로 보이는 때가 있다: 도는 프로세스는 없는데 화면이 그 답을 몇 분씩 기다렸다
  ([플랫폼](herdr-mod-platform.md)). 그러면 그 답을 기다리는 화면이 "로드 중"에 멈추고 실행기 자리
  하나를 영원히 쥔다. 그래서 `main.js`가 사본마다 시계 `wait(ms, ring) → stop`(`clock.js`)을 화면에
  넘기고, 화면은 그것을 `makeGit(exec, on, { wait })`에 준다. 시계를 받은 실행기는 명령의 timeout보다 5초 더
  기다려도 답이 없으면 자리를 비우고 `git did not answer in N s.` 실패로 답한다(글은 `host-failure.js`
  `unanswered`가 짓고, 화면은 같은 모듈로 읽어 제 언어로 보인다: 아래 "호스트 실패"). 읽기는 아무것도 바꾸지 않으므로
  그 전에 한 번 더 묻는다. 쓸 수 있는 명령은 이미 일을 했을 수 있어 다시 돌리지 않는다. 사본이 닫혀 시계가 던지면
  시계가 없는 것처럼 답을 기다린다. 시계는 사본의 것이라 한 사본의 기다림이 다른 사본 안에서 풀리지 않는다.
- **시계는 사본마다 타이머 하나다**(`clock.js`). 기다리는 타이머는 Herdr가 세는 호스트 작업이고, 모든 mod를
  합쳐 1,024개를 넘으면 Herdr가 거절한다([플랫폼](herdr-mod-platform.md)). 대부분의 git 호출은 몇 ms 만에
  답하는데 읽기의 마감은 35초 뒤라, 호출마다 시계를 걸면 지난 35초의 git 호출 수만큼 작업을 쥔다(space를 빠르게
  옮기면 한도에 닿는다). 그래서 한 사본의 호출들은 가장 이른 마감에 맞춘 `cx.timer.after` 하나를 함께 쓰고,
  답이 오면 호출이 자기 마감을 거둬 가며, 기다리는 호출이 없으면 타이머를 취소한다. 더 이른 마감이 오면 새 타이머를
  건 뒤 옛것을 취소한다. `cx.sleep`이 아닌 것은 취소할 수 없어 끝날 때까지 작업을 쥐기 때문이다(취소한
  `cx.timer.after`는 그 자리를 곧바로 돌려준다). Herdr가 타이머를 거절하면, 이미 걸린 타이머가 있으면 그 호출은
  그 타이머를 기다리고(늦게라도 울린다) 없으면 시계 없이 답을 기다린다.
  시계는 답을 쥐지 않는다: 시계가 호출에 닿는 길은 호출이 넘긴 `ring` 하나뿐이고, 답이 오면 호출이 그것을
  거둬 간다(`stop`). 답과 시계를 `Promise.race`로 묶으면 QuickJS에서는 시계가 끝날 때까지(읽기는 35초) 답이
  풀리지 않고, 큰 저장소의 ref 목록은 한 번에 2 MB다.
- **"읽는 중"은 다음 읽기를 영원히 막지 않는다**(`read-turns.js`). 화면이 되풀이하는 읽기(패널의 저장소 찾기,
  창의 계획, 탭의 커밋)는 차례 번호로 센다. 새로고침과 다른 저장소·폴더로 옮기기는 앞 읽기가 끝나기를 기다리지
  않고 새로 읽는다. 주기 읽기와 "바뀜"이 앞 읽기를 기다릴 때도, 시작한 지 `STUCK`(80초, 시계를 받은 실행기가
  읽기 하나에 쓰는 가장 긴 시간보다 길다)이 지난 읽기는 더 기다리지 않는다. 답은 더 새 답이 이미 보였을 때만
  버린다. 답을 잃은 읽기는 시계가 포기할 때까지 실행기 자리를 쥐고, 그 뒤에 줄 선 읽기는 git이 다시 답해도
  제 차례를 기다린다. 그래서 짧은 기준으로 자주 다시 읽는 화면(Conflicts dialog: 2초마다, 6초)은 동시에 도는
  읽기를 `most`(2)개로 묶고, 그사이의 주기 읽기와 "바뀜"은 기다리는 읽기 하나로 합쳐 하나가 끝나면 돌린다.
- 한 칸 옮길 때마다 묻는 느린 읽기는 한 번에 하나만 돌린다(`one-at-a-time.js`). Commit details의 포함 브랜치
  조회(모든 ref를 훑는다)가 그렇다. 커밋 목록을 화살표로 내려가며 지나간 커밋의 조회가 실행기 자리를 다 차지하면,
  지금 커밋의 파일 읽기가 그 뒤에서 기다린다. 밀린 조회는 가장 새것만 돈다.
- 함수는 예외를 던지지 않고 `{ ok, code, out, err, … }` 꼴의 결과를 돌려준다. 실패하면 화면은
  그 글을 패널이나 창의 오류 띠에 보인다.
- 읽기 명령에는 `READ`(`--no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false
  -c log.showSignature=false`)를 붙인다. Commit panel이 저장소 폴더를 감시하므로, 읽기가 `.git` 아래를
  고치면 그 변경이 다음 읽기를 부르고 새로고침이 끝없이 돈다. 마지막 설정은 서명 표시를 끈다:
  사용자의 `log.showSignature`가 켜져 있으면 git이 서명된 커밋의 검증 줄을 `log`·`show`가 낼 글
  앞에 붙여, 정해진 꼴로 읽는 출력이 깨진다.
- 판단은 git 모듈과 순수 모듈(`core/`, `adapters/in/logic`)에 둔다. 되살릴지, 누구를 걸지, 어떤 아이콘인지, 어느 언어인지를
  화면이 정하지 않는다. 화면의 모양과 동작에는 자동 테스트가 없기 때문이다(화면 모듈을 돌리는 테스트는
  정해진 몇 장면만 본다: `diff-nav-scene.test.mjs`는 Diff 화면의 변경 이동과 띠, 끝에서 뜨는 줄, 파일을 옮긴 뒤 늦게 온 답·도는 읽기 수·빈 본문과 스켈레톤·감시와 타이머, 옮긴 pane과 탭의 props, 키와 툴팁을, `read-marks-scene.test.mjs`는 Diff 화면과 Commit panel의 읽음 표시(토글·키·명령, 마지막 변경 뒤의 누름, 줄 끝의 표시와 묶음의 수, 메뉴, 사본끼리 따라오기, 커밋·스태시·HEAD 이동 뒤의 상태, 저장 실패와 늦은 답)를, `diff-list-scene.test.mjs`는 목록이 있는 화면마다 Diff popup에 넘기는 파일과 그 순서, 연 목록의 선택이 따라오는지와 따라오지 않아야 할 때를, `log-wait.test.mjs`는 Log panel이 그린 요소와 옮김의 다시 그리기, 뒤에 있을 때의 읽기, peek 밑에서 포커스를 따르는 네 화면의 읽기, Branches…가 연 팝업의 진행 중 항목, 쓰기가 가는 저장소를,
  `vcs-widget-start.test.mjs`는 앱을 켤 때 VCS widget이 다시 그리기를 청하는지와 위젯의 읽기가 태그를 묻지 않는지를, `console-view.test.mjs`는
  Git console의 모두 지우기와 `console-end`를 받는 콘솔을, `push-shown.test.mjs`는 Push dialog가 계획의 URL
  자격 증명을 가려 그리는지와 실패한 Push의 답·이벤트·띠가 가린 글을 한 번씩만 읽어 만드는지를, `remotes-shown.test.mjs`는 Git Remotes가 원격의 URL 자격 증명을 가려 그리는지를, `closed-dialogs.test.mjs`는 VCS popup·Merge Revisions·Create Patch·Apply Patch가 닫힌 뒤와 닫힌 뒤 답한 읽기에서 읽은 큰 값을 쥐지 않고 그리는지를, `status-bar-scene.test.mjs`는 Status bar가 기록한 명령 출력의 읽기 한 번으로 System Section을 그리는지, 창이 보이는 macOS에서만 읽는지, 타이머를 하나 두는지, 실패한 읽기를 이유와 함께 흐리게 그리는지, 시간으로 바뀌는 값이 없으면 다시 그리지 않는지, 읽기 작업이 거절되면 다음 틱에 읽는지(풀 리퀘스트 읽기도), 켠 칸이 없는 압력 경고를 값의 색으로 보이는지, System·Agent·Git 항목과 설정 단추, 우클릭으로 연 팝업의 아래 끝이 zoom 1과 0.9에서 막대 2px 위인지와 PR 항목도 막대 높이를 채우는지(막대를 GPUI처럼 배치해 누른 요소의 상자를 건넨다), Active session의 Agent 항목을 이 컴퓨터의 Claude Code 기록, Codex rollout, 다른 기계의 Claude Code 답에서 그리는지, Git Section이 임시 저장소를 진짜 git으로 타이머에서 창이 보일 때만 읽고 Git 항목을 누르면 VCS widget의 팝업을 그 위에 여는지, 풀 리퀘스트 항목이 대역 gh로 타이머에서, 다른 브랜치로 가면 곧바로 읽고 누르면 풀 리퀘스트를 열며 풀 리퀘스트가 없으면 숨고 Settings popup의 그 줄에 이유를 보이는지, 끈 항목은 읽지 않는지(풀 리퀘스트 항목을 끄면 gh, Git 항목 넷을 끄면 git), 고른 것을 읽기 전에는 git·gh를 돌리지 않고 두 읽기가 다 답하지 않으면 `LAST_LOOK`에 읽는지, 포커스를 옮기면 처음 보는 에이전트·폴더에 직전 프레임의 얼굴을, 본 적 있는 대상에 마지막 얼굴을 누를 수 없게 그리고 `—`는 그리지 않으며, 이번 방문의 Agent·Git·풀 리퀘스트 읽기가 모두 답한 프레임에 함께 바꾸는지, `SWAP_MS`가 지나면 답한 것부터 바꾸는지와 그때 Git만 답했으면 처음 보는 폴더에는 직전 프레임의 풀 리퀘스트를 그리지 않고 본 적 있는 폴더에는 기억한 것을 그리는지, 에이전트가 없는 곳에서는 Git 답만 기다리는지, 막 시작한 사본은 다 답할 때까지 왼쪽에 아무것도 그리지 않는지(빠른 왕복과 앞 방문의 늦은 답 포함), Active session이 없는 space에서는 Agent Section이 숨는지, 그린 뒤 대상이 바뀌면 누름이 아무것도 열지 않는지, 두 사본이 기억을 함께 쓰는지, 새 사본이 첫 그림에 System 값을 그리고 Agent만 읽은 사본이 더 새 System 값을 되돌리지 않는지, System 읽기가 늦어도 Agent 읽기를 곧바로 보이는지, 폴더가 없거나 저장소가 없어진 방문은 Git Section을 비우는지, 빨리 돌아온 폴더에서 폴링이 먼저 읽어도, 앞 방문의 읽기가 80초 넘게 늦게 답해도 옛 저장소를 쓰지 않는지, 기계에 닿지 못한 루트 찾기를 이유와 함께 흐리게 그리는지, 안쪽 저장소의 브랜치 읽기가 실패해도 바깥 저장소의 브랜치를 빌려 쓰지 않는지, 브랜치가 바뀐 폴더에 기억한 풀 리퀘스트를 그리지 않는지를, `status-held.test.mjs`는 기억한 얼굴과 직전 프레임의 얼굴을 진하게·누름 없이 돌려주고, 기억이 없으면 null을 주며, 종류마다 8개를 넘으면 오래 안 쓴 것부터 버리고 풀 리퀘스트 키도 얼굴과 함께 버리는지를, `system-popup-scene.test.mjs`는 System 항목만 System popup을 그 위에 열고 열린 채 누르면 닫기만 하는지, 팝업이 Status bar의 다음 읽기를 따르는지, 보이는 것이 바뀔 때만 다시 그리고 창이 숨으면 그리지 않는지를, `status-settings-scene.test.mjs`는 설정 단추와 우클릭이 Settings popup을 열고 끈 항목이 곧바로 빠지며 앱 전체로 저장되어 다른 레이아웃의 사본과 System popup이 따르는지, 설정 파일의 없음·깨짐·읽기 실패를 가르는지, Settings popup이 그리는 Section의 줄만 보이고 다른 Section의 저장된 고름을 지키는지와 계정 폴더를 빼고 되돌리고 더하는지, 계정 폴더 줄만 스크롤 막대를 겹친 하나의 스크롤 영역 안에 있고 더한 폴더의 줄이 보이게 스크롤되는지, 팝업이 곧바로 닫혀도 연 막대가 항목과 계정 폴더를 저장하는지, 폴더 고르기 창을 팝업이 아니라 연 막대가 여는지, 잇단 누름의 마지막이 이기는지, 저장과 다시 읽기가 모두 실패하면 마지막 확인값으로 돌아가는지, 모두 꺼 둔 System 항목을 첫 읽기가 돌리지 않는지, 설정 읽기가 두 번 다 답하지 않으면 `LAST_LOOK`에 가진 선택으로 한 번 읽고 늦은 답을 받는지, 다시 한 읽기가 답하지 않아도 첫 읽기의 답을 받는지, `STUCK_MS`를 넘겨 늦게 답한 저장이 새 저장을 덮지 않는지, 팝업을 닫은 뒤 실패한 저장을 다음 팝업이 한 번 알리는지, 계정 폴더 저장도 `STUCK_MS`를 넘겨 늦게 답하면 새 저장을 덮지 않는지, 팝업이 그리기 전에 닫혀도 폴더 저장 실패를 다음 팝업이 알리는지, Memory를 꺼도 System popup 머리줄이 메모리 크기를 보이는지, 객체가 아닌 `statusItems`·`accountFolders`에 쓰지 않는지, macOS가 아니면 System 줄을 세지 않는지를, `agent-popup-scene.test.mjs`는 Agent 항목이 Agent popup을 그 위에 열고, 세션 도우미를 타이머에서 This session 탭이 보일 때만 돌려 요약을 그리며(압축 표시와 그 범례, 요청 번호 없는 목록 줄), Today·Accounts 탭이 계정 폴더로 색인 도우미를 돌려 합계와 남은 양을 그리고, 한도와 모델이 탭보다 많아도 스크롤 영역 하나에 한도, 표 머리 줄, 모든 모델 줄과 발 줄이 이 순서로 있는지, 한도 창 줄이 경고색·속도·툴팁을 그리고 en·ko에서 가장 긴 줄이 팝업 폭 안인지, 스켈레톤이 같은 꼴·높이인지, node가 없으면 모든 탭이 이유와 함께 꺼지며, 닫힌 뒤의 답을 버리는지, 같은 세션으로 다시 연 팝업이 첫 그림에 앞 팝업의 요약을 보이고 첫 읽기는 stamp 없이, 다음 읽기는 받은 stamp로 돌리며 Today는 앞 팝업의 합계를 곧바로 진하게 그리고 새 답으로 바꾸는지, 다른 세션에는 기억 대신 흐린 블록을 그리는지, 모든 탭이 같은 상자이고 밑줄 없이 고른 탭만 선택 바탕인지, This session의 컨텍스트·캐시·새 토큰·캐시 읽기와 본문에 금액이 없고 툴팁에만 있는지, 기록에 없는 종류를 0 대신 `not recorded`로 그리는지, 머리줄 금액의 정가 환산 툴팁, 막대에 마우스를 올리면 축 줄 자리에서 그 막대를 읽고 막대가 바뀔 때만 다시 그리는지, Today가 토큰 단위로 오늘·평균 줄과 날별 막대(쓰지 않은 날은 막대 없음), 프로젝트·세션 카드와 줄 툴팁을 그리는지, This session이 가장 찼을 때(이유 줄, 목록마다 3줄), Today가 가장 찼을 때 이유 줄이 있어도 en·ko 모두 몸통 높이를 넘지 않고 스켈레톤이 부품마다 목록이 3줄씩 찬 요약과 같은 높이인지, 세 탭의 블록 사이가 같은 간격이고 없는 줄이 자리를 남기지 않는지, Accounts 표의 칸이 줄을 바꾸지 않고 가장 긴 토큰 값이 칸에 들며 한도 줄의 열이 계정끼리 같은지, Today의 기억이 실패한 읽기 뒤에도 이유와 함께 남고 고른 폴더가 다르거나(연 때와 실행 중 모두) 찾은 계정 폴더 목록이 다르거나 날짜가 바뀌면 그려지지 않는지, 찾은 계정 폴더가 다르면 공유 기억을 지우고 색인 답 전에 다시 그리는지, 첫 한도 읽기가 실패해도 기억한 한도를 지키고 그 아래 이유를 보이는지, Today 머리 줄이 가장 큰 토큰 값에서도 en·ko 모두 팝업 폭 안이고 툴팁이 센 범위와 정가 환산 금액을 말하는지, render가 단 키 처리기로 ←/→가 탭을 옮기고 양 끝에서 멈추며 수식 키가 붙으면 아무것도 하지 않는지, ↓가 가장 최근 막대를 켜 축 자리에서 읽고 걷는 줄에 테두리를 두며 ←/→·Home/End·↓가 막대를 옮기고 포인터가 이기며(키로 켠 같은 막대도) 첫 줄의 ↑·탭 바꾸기가 걷기를 끝내는지, 포인터가 떠나도, 막대가 준 새 요약에도 걷던 줄과 자리를 지키고, 막대 없는 요약이 걷기와 키로 켠 막대를 함께 끝내는지를).

### 사본과 상태

패널, 창, 팝업, 탭은 모두 따로 도는 사본이다. 사본 사이에는 모듈 변수로 아무것도 건네지
않는다. 모듈 코드를 사본들이 함께 쓰는지가 Herdr 빌드마다 다르므로, 모듈 수준에는 상수와 순수
함수만 두고 사본의 상태는 인스턴스에 둔다.

- **`localStorage`**: 사본마다 따로이고 재시작해도 남으며, 같은 props의 사본들은 함께 쓴다. Herdr는 props JSON
  문자열로 저장소를 고르고 재시작 뒤에는 키를 정렬한 props를 주므로, mod가 `tab.new`·`pane.split`에 넘기는 props는
  모두 `props-order.js`의 `withSortedProps`로 처음부터 키 정렬 순서로 만든다. 그러지 않으면 편집기 pane이 재시작 뒤
  다른 저장소를 열어 탭 목록을 잃는다. `props-order.test.mjs`가 두 명령을 부르는 모든 곳을 보고, 거치지 않는 곳이
  있으면 실패한다. 오버레이는 재시작 뒤 남지 않아 거치지 않는다. 키는
  `commit.grouped`(보기), `commit.copy`(기록에 쓰는 사본 식별자),
  `log.branches`·`log.details`(열 폭), 편집기 pane의 탭 목록(`editor-start.js`의 `RESTORE_KEY`)이다.
- **공유 값**: Herdr의 공유 상태에 키 열두 개를 둔다. 값을 쓰면 창 전체가 다시 그려지고 값은
  저장된 상태에 남으므로 작게 두고, 바뀔 때만 쓴다. 아홉은 설치 이름을 따르고(`sharedKey`, 다른 이름이면
  `workbench-2.…`), 셋은 어느 설치본이든 같은 `git-tools.` 키다(`commonKey`: `git-tools.lock`, `git-tools.tabs`와
  `git-tools.bus`의 저장소 변경 알림, 아래 "설치 이름").
  - `workbench.bus`와 `git-tools.bus`: 사본 사이의 알림. `changed`(저장소가 바뀌었다)는 모든 설치본이 듣는
    `git-tools.bus`에, 나머지는 설치본 자신의 `workbench.bus`에 낸다(`ui.js`의 `broadcast`). 최근 사건 8개와 번호만 둔다(`bus.js`). 사건은 이름과 짧은
    인자뿐이다: `changed`, 창의 요청과 답, `console`(콘솔 기록이 늘었다), `log-options`(그래프·표시
    옵션을 바꿨다), `console-wrap`(콘솔의 소프트 랩을 바꿨다), `rewrite-target`(픽스업·스쿼시 대상 커밋, 메시지는 받는 쪽이 읽는다),
    `commit-focus`(Commit panel을 열었다, 그 space를 보이는 창의 패널이 목록에 포커스를 준다),
    `diff-moved`(Diff popup이 연 목록의 다른 파일로 갔다. 연 사본 `to`만 그 줄을 고른다),
    `read-marks`(한 사본 `by`가 읽음 표시를 바꿨다. 같은 저장소를 보이는 Commit panel과 Diff가 표시를 다시 읽는다),
    `console-end`(Git Console이나 실패 띠의 "콘솔에서 보기"가 콘솔을 앞에 냈다. `panel`과 창의 활성 `space`, 또는 `tab`으로 그 콘솔을 가리키고, 그 콘솔만 모두 지우기를 풀고 기록을 다시 읽어 끝을 보인다). 큰 글은
    싣지 않는다. Merge Revisions dialog가 저장할 결과 글은 그 기계의 임시 파일
    `git-tools-result.XXXXXXXX`(이 컴퓨터는 앱 홈의 `workbench` 폴더, 원격은 `$TMPDIR`나 `/tmp`,
    권한 0600)에 쓰고 요청에는 경로만 담는다. 패널은 저장한 뒤 그 파일을 지운다.
  - `workbench.copy`: 앱 하나에 하나인 사본 식별자(`appCopyId`). 비교 탭의 Get과 Commit details의 Get
    from Revision이 Rollback 기록의 임시 인덱스 이름에 쓴다(아래 "임시 인덱스는 사본마다 따로다").
  - `workbench.file-popup-closed`: 마지막으로 닫힌 파일 팝업(overlay id, Esc로 닫혔는지, 시각). 그 팝업을 연
    Files panel이 읽는다(4절 "Files panel").
  - `git-tools.lock`: 저장소별 쓰기 잠금(`lock.js`).
  - `workbench.lang`: 마지막으로 읽은 시스템 언어, `"en"` 또는 `"ko"`. Git 화면과 뷰어가 함께 쓴다.
  - `workbench.menus`: 지금 열린 팝업 메뉴의 수. 메뉴가 열려 있는 동안 어느 화면도 툴팁을 달지
    않는다(5절의 "툴팁"). 값을 쓰면 모든 사본이 다시 그려져 메뉴를 연 요소의 툴팁이 빠진다.
  - `workbench.menu-rows`: 열린 메뉴에서 연 뒤에 정해진 행의 상태, `{key, states}`. 이벤트가 아니라 공유 값인
    것은 메뉴 사본이 시작하기 전에 답이 올 수 있어서다. 메뉴가 닫히면 비운다.
  - `git-tools.tabs`: Workbench가 연 탭과 옆에 둔 Diff의 창과 그 저장소, `{<pane>: {root, on, claim}}`. 그 창에
    포커스가 있으면 Log panel, Commit panel, VCS widget이 그 저장소를 따른다(아래 "패널이 따르는 저장소").
    닫힌 창의 항목은 다음 기록 때 빠진다.
  - `workbench.popup`: 지금 떠 있는 파일 팝업의 overlay id. 새 팝업이 옛것을 닫는다(`viewer-popup.js`).
  - `workbench.conversations`: 탭마다, 뷰어에 마지막으로 파일을 보낸 대화(Sent conversation).
  - `workbench.openings`: 대화 옆 편집기 pane의 열기 기록(최근 50개, 뒤가 최신). 열기마다 한 번만 센다(`sent-conversation.js`).
  - `workbench.editors`: 이번 Herdr 실행에서 열린 편집기 pane의 열쇠. 닫힌 pane의 초안만 다른 pane이 내놓게 한다(`editor-start.js` `liveKeys`).
- **모듈 변수(예외)**: `git.js`의 `failures`는 위 규칙을 벗어난다. 기록기가 받은 최근 실패 20개마다
  stderr와 stdout의 첫 줄을 두고, 실패를 받는 자리에서 오류 띠가 "콘솔에서 보기"를 달지 정할 때 읽는다
  (`inConsole`, 4절 "Git console"). 한 사본이 실행기를 여럿 만들고(폴더마다, 읽기마다) 띠는 그중 어느
  것의 글이든 보이므로, 실행기나 화면 인스턴스 하나에 둘 수 없다. 다른 사본의 띠에 가는 실패는 글로 맞추지
  않는다: 대화상자(Push, Rollback, Restore 등)의 쓰기는 패널 사본이 실행하고(`ui.js` `serveRequest`) 띠는
  대화상자에 뜨며, 실패한 push는 다른 Commit panel의 띠에도 뜬다. git을 실행한 사본이 git의 글 전체로
  판정해 이미 가는 답과 `push-failed`에 `inConsole`(참·거짓)을 싣고, 받는 화면은 그 값을 띠에 그대로
  둔다. 그래서 모듈 코드를 사본들이 함께 쓰지 않는 빌드에서도 그 띠의 링크가 맞다. 그 판정을 위해 공유
  값(저장된 상태에 남고, 쓸 때마다 창 전체를 다시 그린다)이나 버스 사건을 새로 두지 않는다.
- **패널이 따르는 저장소**: 패널은 포커스된 창의 폴더를 따른다. 포커스가 Workbench가 연 탭(Diff tab,
  비교 탭, 기록, 저장소 보기, Update Info tab, `props.folder`로 연 Commit panel·Log 탭)이나 Diff popup이
  옆에 둔 Diff 창에 있으면 그 저장소를 따르고, 터미널로
  돌아가면 다시 터미널의 폴더를 따른다(`focus-repo.js`의 `whereFocused`). 탭은 space 폴더와 다른
  저장소에서 열렸을 수 있고, space 폴더로 옮겨 가면 이어 누른 메뉴가 엉뚱한 저장소에 쓰기
  때문이다.
  - 기록은 여는 쪽과 화면이 함께 한다. 여는 쪽(`ui.js` `newTab`·`splitPane`)은 화면의 props에 다른
    화면과 겹치지 않는 열쇠(`claim`)를 넣고, `tab.new`·`pane.split` 앞뒤의 `panes()`를 견주어 새 창이
    하나면 그 창을 열쇠와 함께 기록한다(`noteOpened`). 여럿이면 어느 것이 제 창인지 몰라 기록하지 않는다.
    화면은 열 때(`init`)와, 기록에 제 창이 없는 동안 다시 그릴 때마다 제 창을 찾아 기록한다(`main.js`가
    모든 화면에서 `claimTab`을 부른다). 제 창은 Herdr의 `props().pane`이 있으면 그것, 없으면 기록에서 제
    열쇠가 붙은 창이다. 닫을 때는 지우지 않는다. Herdr는 앱을 끌 때도 사본의 `close`를 부르므로, 거기서
    지우면 다시 켠 사본이 열쇠로 찾을 항목이 없고, 한 탭에 옆에 둔 Diff가 둘이면 둘 다 짐작으로도 찾지
    못한다. 닫힌 창의 항목은 다음 기록 때 빠진다(`rememberTab`은 `panes()`에 있는 창만 남긴다). 열쇠는
    탭과 함께 저장되고 항목도 남아, 앱을 다시 켜거나 레이아웃을 바꿔 다시 시작한 사본도 창 id가 그대로면
    같은 창을 찾는다. 창 id가 바뀌면 옛 항목은 없는 창의 것이라 무시되고, 화면은 짐작으로 돌아간다.
    열쇠 때문에 그런 화면의 props는 열 때마다 달라, props로 나뉘는 `localStorage`도 열 때마다 새것이다. 그래서 그런 화면은 `localStorage`에 아무것도 두지 않는다
    (`tab-storage.test.mjs`). 열쇠가 필요한 것은 아래의 짐작이 기록된 창을 잡지 않아서다. 열쇠가
    없으면 여는 쪽이 기록한 창의 화면은 제 창을 끝내 찾지 못해, 다시 그릴 때마다 짐작하다 같은 탭의 기록
    없는 다른 Workbench 창을 제 것으로 기록하고 이름까지 붙일 수 있다.
  - 기록에 제 창이 없으면(여는 쪽이 바로 뒤의 `panes()`에서 새 창을 못 봤거나 열쇠 없이 연 탭) 짐작한
    창을 열쇠와 함께 기록한다. 짐작은 포커스를 보지 않는다: 뷰어도 탭에 혼자인 기록 없는 Workbench 창이고,
    기록되면 Git 화면으로 읽혀 같은 이름의 비교 탭이 그것을 닫을 수 있다.
    `newTab`으로 연 탭은 props에 자기 탭 이름(`tabName`)을 갖고, 그 이름의 탭에 하나뿐인 기록 없는 창을
    찾는다(여럿이면 잡지 않는다: 같은 이름의 편집기 pane 탭이 같은 순간 열렸을 수 있다). 이름도 `beside`도 없는
    화면(`tab.new { mod, props }`로 손으로 연 탭)은 짐작하지 않는다. 탭을 연달아 열면 포커스가 마지막 탭에 있어, 포커스만 보면 앞 탭
    화면이 뒤 탭의 창을 제 것으로 기록하고 제 창은 끝내 기록되지 않기 때문이다. 같은 이름의 탭이 함께
    열리지 않게 병합 커밋의 "상위 항목 변경"은 탭 이름에 부모 해시를 붙인다. 열쇠 없는 기록 항목도
    그대로 읽히고, 어느 화면의 열쇠로도 잡히지 않는다.
  - Keep Beside가 나눈 Diff 창은 탭에 혼자가 아니어서 위의 짐작에 들지 않는다. 그래서 props에 옆에 둔
    창의 id(`beside`)를 갖고, 그 창이 있는 탭에 기록 없는 Workbench 창이 하나뿐이면 그것을 잡는다. 여럿이면
    잡지 않는다: 포커스는 어느 창이 새것인지 알려 줄 뿐 어느 화면이 묻는지는 알려 주지 않아, 두 화면이
    모두 포커스된 창을 고르면 먼저 물은 쪽이 남의 창을 제 것으로 기록하고 이름 붙인다. 다른 탭의 창은
    포커스가 있어도 잡지 않는다. `beside` 창이 그사이 닫혔으면 Diff 창이 탭에 혼자일 수 있는데, 그 모양은
    편집기 pane 탭과 같아 잡지 않는다. 닫힐 때 지우는 것은 탭과 같다.
  - **짐작을 줄인 대가**: 같은 이름의 편집기 pane 탭과 함께 열린 Git 탭, 손으로 연 탭, `beside`가 먼저 닫힌 Diff
    창은 자기를 기록하지 못한다. 기록 없는 Git 창은 뷰어로 읽혀, 닫히지는 않지만 뷰어 쪽 고르기가 그 창을
    고를 수 있고 패널은 space의 폴더를 따른다.
  - **남은 한계**: Keep Beside의 "나뉜 뒤 새 창이 하나뿐이면 그것"은 그대로다. 같은 탭에서 뷰어와 Git 화면이
    거의 같은 순간(Herdr 목록에 둘 다 뜨기 전) 열리면 Git 화면이 뷰어 창을 자기 것으로 기록할 수 있고, 그러면
    그 탭 이름이 비교 제목과 맞을 때 Compare Versions가 그 탭을 닫는다. 저장하지 않은 글은 그 파일을 다시 열면 초안에서
    돌아온다(사람이 두 동작을 잇달아 할 때는 생기지 않을 것으로 보이나 실제 창에서는 미확인).
  - **창의 이름**: Workbench가 연 탭과 옆에 둔 Diff 창에는 이름을 붙인다. 이름 없는 mod 창은 머리에 mod
    id를 보이기 때문이다. 탭의 창은 탭 이름, 옆에 둔 Diff 창은 파일 이름이다. 기록과 같은 두 길이고
    먼저 되는 쪽이 붙인다:
    - 여는 쪽(`newTab`, `splitPane`)이 `tab.new`·`pane.split` 앞뒤의 `panes()`로 찾은 새 창이 하나일 때
      `pane.rename`한다(`paneRename`). 여럿이면 어느 것이 제 창인지 몰라 붙이지 않는다.
    - 그 창의 화면은 `claimTab`으로 제 창을 찾은 뒤 그 창이 `panes()`에 이름 없이 있으면 붙인다
      (`ownPaneRename`): 바로 뒤의 `panes()`에 새 창이 아직 없었거나 Herdr가 여는 쪽의 이름을 거절했을
      때다. 탭 이름은 `spaces()`의 탭이 `named`일 때만 쓴다: 이름 없는 탭의 `name`은 순번이다.
    - 창에 이미 이름이 있으면(여는 쪽이 붙인 이름, 누가 바꾼 이름 포함) 건드리지 않아, 두 길이 같은 창에
      두 번 붙이지 않는다. Herdr가 이름을 거절해도 조용히 넘어간다: 창은 이미 열렸고, 옆에 두기가
      실패로 끝나면 팝업이 새 창 위에 남는다. 이름은 탭과 함께 저장된다. 열쇠 없이 기록된 창은 화면이
      잡지 않으므로, 그때 이름이 없으면 없는 채로 남는다.
  - 대화상자·메뉴·Diff popup(overlay)과 root가 없는 화면(Git console, 레이아웃 블록)은 기록하지 않는다.
    Git panel의 콘솔 블록은 props의 `panel`로 탭이 아님을 알린다(`focus-repo.js` `isTabScreen`). 콘솔은 원래
    탭 화면이라, 표시가 없으면 블록이 그릴 때마다 자기 pane을 찾고, 포커스가 기록 없는 혼자인 Workbench
    pane에 있으면 그것을 자기 것으로 기록할 수 있다.
    Diff popup이 떠 있는 동안 패널은 그 밑에서 포커스가 있던 창을 그대로 따른다. 콘솔
    탭에 포커스가 있으면 패널은 space 폴더를 따른다. 닫힌 창의 기록은 다음 기록 때 함께 지운다.
  - **peek 밑에서는 따라가지도, 새로 읽지도 않는다.** 사이드바에서 하위 에이전트를 누르면(터미널 주소를
    Cmd-클릭해도) Herdr가 창의 0.8×0.8을 덮고 나머지를 어둡게 하는 dialog로 그 터미널을 보이고(peek),
    키보드를 그 터미널에 준다([플랫폼](herdr-mod-platform.md)). `focused()`가 그 터미널을 pane 없이
    알리므로, 그대로 두면 포커스를 따르는 네 화면(Log panel과 그 도구 줄 VCS widget, Commit panel,
    Files panel, 탭 줄 VCS widget)이 가려진 채 그 터미널의 폴더로 옮겨 읽고, 닫히면 돌아오며 또 읽는다.
    그래서 peek이 열린 동안 `location()`은 같은 space에서 열기 전의 자리를 돌려준다(`focus-repo.js`
    `peekOpen`. 그 자리는 창의 것이라 모듈 값 하나에 둔다). 기억한 자리가 없으면(peek 밑에서 다시
    불러온 사본, 다른 space) Herdr가 레이아웃을 읽는 동안처럼 폴더 없이 기다리고, peek의 폴더를 쓰지 않는다.
    네 화면은 읽기가 시작되는 자리마다 묻고 미룬다(`later.js` `peekHold`): 10초 주기 읽기, 폴더 감시의
    깨움, 다른 화면의 `changed`, 앞의 읽기가 끝나기를 기다리던 다음 읽기, Commit list의 다음 묶음(닫힌 뒤
    첫 그리기가 다시 청한다). 폴더를 묻기 전에 묻는다: peek 밑에서 시작해 폴더가 없는 화면도 닫히면 읽는다.
    Log panel은 저장소 찾기, 첫
    살핌, 확인, 위젯 읽기 가운데 무엇을 미뤘는지 적어 두고, 닫히면 찾기를 미뤘으면 찾기(뒤의 목록 읽기까지)와
    확인이 했을 위젯 읽기를, 아니면 첫 살핌(제 검사를 다시 거쳐)과 확인 한 번(위젯까지)을 한다. 읽은 첫
    살핌은 저장소를 잃지 않았으면 확인의 목록 읽기를 맡는다(잃었으면 확인이 저장소를 다시 찾는다). 보던
    저장소를 확인만 하는 찾기는 제가 확인해 위젯을 한 번 더 읽을 수 있다: 찾기가 새 저장소를 찾거나 실패하면
    확인하지 않아, 위젯 읽기를 그 몫으로 미루면 빠진다. 다른 화면이 바꾼 그래프 옵션은 곧바로 받아 메뉴와
    누름이 같은 값을 보고, 그에 따른 목록 읽기와 고르지 않은 커밋 읽기(`git cherry`)만 닫힌 뒤 한다. 함께
    미룬 찾기가 있으면 목록을 읽는 옵션은 그 찾기를 확인만 하지 않는 찾기로 만들어 목록을 그 뒤 한 번
    읽고, 함께 미룬 첫 살핌은 옵션이 읽은 목록을 다시 읽지 않는다. 그 가운데 하나를 host가 거절해도
    나머지는 한다. 제 확인이 읽을 것이 없는 Log panel(저장소를 아직 못 찾은 고정 탭)도 미룬 것이 있으면
    확인에서 묻는다: 타이머가 모두 거절됐을 때 미룬 찾기가 남지 않게. Commit panel은 `refresh` 한 번(Stash tab까지),
    Files panel은 `refresh` 한 번, 위젯 블록은 위젯 읽기 한 번이다. Log panel의 위젯과 Stash tab은 제
    읽기를 주인 패널의 그 한 번에 맡긴다(`holdRead`). 따로 미루면 닫힌 뒤 같은 읽기가 두 번 돈다. 위젯이
    읽는 중에 온 `changed`도 주인이 미룬 것이 있으면 주인에게 맡겨, 위젯의 읽기 뒤에 한 번 더 읽지 않는다.
    `props.folder`로 연 Log 탭과 Commit panel도 같다. 이미 시작한 읽기는 끝까지 가고, 그 답이 부르는
    읽기(확인 뒤의 목록 읽기, Commit panel 읽기의 마지막 단계인 Stash 목록)도 한다. Branches… 팝업 하나를 위해
    만든 VCS widget은 묻지 않고 읽는다: 주인이 닫힌 뒤 하는 읽기는 제 위젯을 읽지 그 위젯을 읽지 않는다. peek 전에 누른 것이 부른 읽기(커밋을 고른 뒤 Commit details의 파일과
    그 커밋을 담은 브랜치, 그 앞읽기)도 간다: 되풀이하지 않는 한 번이라 미루지 않는다. peek 뒤로 미룬 첫
    읽기에는 6초(`FIRST_LOOK`) 안전망이 다시 걸리지 않는다. 그 안전망은 사본이 막 뜬 틈에 답을 잃는
    읽기를 위한 것이고(아래 "답하지 않는 git 호출"), 미룬 읽기는 사본이 그려진 뒤에 한다. 그래서 peek이
    사본이 뜬 지 6초 안에 닫히면, 그때 시작한 읽기를 안전망이 한 번 더 할 수 있다. peek 밑에서 울린 안전망은
    가는 읽기를 버리지 않고(아직 답할 수 있다) 닫힌 뒤 다시 본다: 그때도 답이 없으면 버리고 한 번 다시
    읽으며, 그 읽기가 미룬 읽기를 맡는다(Commit panel, VCS widget 블록. Log panel의 첫 살핌은 원래 미루고,
    Log panel 도구 줄의 위젯에는 첫 살핌이 없다). 처음 폴더를 맡는
    화면(peek 밑에서 시작한 사본)은 닫힌 것을 본 뒤 그 폴더를 맡아 읽고, 맡을 때 곧바로 다시 그린다.
    미룬 것이 있는 화면만 1초마다 `focused()`를 보는 타이머 하나를 걸어, 닫히면 곧바로 한 번 읽는다.
    읽을 것이 없는 확인(저장소 밖에 고정된 Log 탭)은 미루지도 타이머를 걸지도 않는다. 닫힌 뒤 타이머가
    울기 전에 다른 읽기가 먼저 오면 그 읽기도 미룬 것에 더해 0 ms 타이머에서 함께 한 번 하고 따로 읽지
    않는다: Stash tab이 목록만 읽으려 해도 Commit panel의 `refresh`가 돌고, 한 `changed`가 Log panel과 그
    위젯에 함께 가도 확인은 한 번이다. 닫힘을 알리는 `render`만 믿지 않는 것은 Git console
    뒤의 Log panel(아래 "Log의 읽기와 필터")과 같은 까닭이다. 미룬 것 없이 닫힌 peek은 아무것도 읽지 않는다.
    가르는 신호는 `focused()`뿐이다. Herdr는 열린 overlay 목록을 mod에 주지 않아, 다른 mod의 dialog나
    Workbench 자신의 dialog 밑에서는 그대로 읽는다(`herdr-app status`의 `overlays`는 peek과 다른
    레이아웃 overlay를 모두 `"layout"`으로 보여 가르지 못하고, 볼 때마다 프로세스를 띄우면 아끼려던 git
    읽기만큼 든다). Workbench의 dialog는 밑 패널의 저장소와 상태로 쓰므로 멈추면 쓰기가 옛 상태를 볼 수도
    있다. 레이아웃 터미널 블록도 `focused()`에 pane 없이 오므로, 레이아웃의 블록이 든 터미널이면 peek이
    아니다. 숨긴 블록과 보이지 않는 stack 자식도 친다: `layout()`은 레이아웃 옵션을 적용하기 전의 트리라,
    옵션이 보이게 한 블록이 거기서는 숨겨져 있을 수 있다. 떠 있는 블록은 치지 않는다: Herdr는 키보드를
    잡은 떠 있는 터미널을 그 pane으로 알린다. 그래서 숨긴 블록이 든 터미널을 peek으로 보면 그 폴더를
    따른다. 한계: 다른 mod가
    레이아웃으로 연 window의 터미널이 키보드를 잡아도 Herdr는 peek과 똑같이 알려, 그동안도 네 화면이
    멈춘다. Herdr가 함께 주는 mod 가운데 그런 window를 여는 것은 없다. 거꾸로 peek 안에서 터미널 찾기
    (Cmd-F)가 키보드를 가져가면 Herdr는 밑의 pane을 알려, dialog가 떠 있어도 그동안은 읽는다(자리는 peek
    전의 그 pane이라 옮기지 않는다).
    Diff tab과 비교 탭은 그대로 둔다: 그려진 뒤에만 다시 읽어(아래 "가려진 탭은 읽지 않는다") peek
    밑에서는 열린 직후의 한 번 남짓만 읽는다. 그 한 번까지 막으려면 그 탭들이 그릴 때마다 `focused()`를
    읽어야 하고, 그러면 포커스가 바뀔 때마다 다시 그려진다(Herdr는 바뀐 값을 읽은 사본만 다시 그린다).
  - **창이 보이지 않으면 저절로 도는 읽기를 쉰다.** 최소화하거나 숨긴 창, 다른 창에 다 덮인 창, 다른 Space의 창,
    잠든 화면의 창은 볼 사람이 없다(`ui.js` `unseen`: `window()`의 `visible`이 거짓일 때만. 값이 없으면 보이는
    것으로 친다). 그동안 Commit panel, Files panel, Log panel과 그 도구 줄 위젯, 탭 줄 VCS widget의 10초
    타이머와 폴더 감시는 읽지 않고, 다시 보이면 1초 안에 한 번 읽는다(`later.js` `awayHold`, 각 화면의
    `idleRefresh`·`idlePoll`). 미루는 것은 그 둘이 부르는 읽기뿐이다: 첫 읽기, 옮긴 폴더의 첫 읽기, 명령, 쓰기
    뒤의 `changed`, 대화상자와 단추가 부르는 읽기는 창이 보이지 않아도 그대로 한다. 스크립트는 보이지 않는
    창에도 명령을 보내고 그 답을 기다린다. 아직 끝나지 않은 첫 읽기와 쓰기가 끝나기를 기다리던 읽기는
    타이머가 불러도 미루지 않는다. peek과 겹치면 두 미룸이 따로 돌고, 먼저 시작한 읽기가 다른 쪽이 미룬 것을
    지워(`read`) 한 번만 읽는다. Status bar의 Git Section은 제 `quiet`가, PR button은 제 틱이 창을 보므로 여기에
    들지 않는다: 확인을 미뤄도 Log panel은 PR button에 틱을 준다.
- **떠난 폴더의 화면 기억**: Commit panel, Log panel, VCS widget, Files panel은 다른 폴더로 옮길 때
  떠나는 폴더에서 보이던 것을 기억하고, 다시 오면 그것을 스켈레톤 없이 바로 보인 뒤 이어지는 읽기로
  바로잡는다. 스켈레톤은 처음 가는 폴더(또는 기억에서 밀려난 폴더)에서만 보인다. 규칙:
  - **사본 필드의 Map에 둔다**(`seen`, 키는 그 화면의 `contextKey()`). 모듈 상태로 두면 닫히는 사본의
    `letGo`가 비우지 못한다(5절 "닫히는 화면은 쥔 것을 놓는다"). 옮길 때는 `recent.js` `moveRecent`
    하나로 **돌아온 폴더를 먼저 꺼내고, 그다음 떠난 폴더를 넣는다**(떠나는 화면의 재료는 화면을 비우기
    전에 `remember()`로 잡아 둔다). 넣기를 먼저 하면 Map이 찬 채 가장 오래된 폴더로 돌아올 때 그
    폴더가 막 밀려난 뒤 찾게 되어, 상한보다 하나 많은 폴더를 차례로 돌면 한 번도 꺼내지 못한다.
  - **꺼낼 때 Map에서 지운다.** 화면이 쥔 것과 Map이 같은 데이터를 둘 다 붙잡지 않는다. 꺼내는 키는 옮겨
    간 곳의 `contextKey()`뿐이라, 보이는 것은 늘 그 폴더에서 마지막으로 본 그 폴더의 저장소다. 예외는
    Log panel이 찾기가 답한 저장소의 기억을 그 저장소의 다른 폴더에서 꺼낼 때(`foundRepo`)다: 저장소가
    확인된 뒤라 같은 Log이고, 기억은 그 폴더 몫으로 남겨 두고 복사해 쓴다. 떠난
    폴더의 늦은 읽기도 그 위에 내려앉지 못한다: Log panel은 꺼내기 전에 `setRepo(null)`이 Commit
    list와 Branch tree를 둘 다 새 순번으로 비우므로 앞 폴더의 읽기는 순번 검사에서 버려지고, 기억에
    없는 쪽은 스켈레톤으로 시작한다. VCS widget은 `reads.drop()`, Files panel은 방문마다 새
    `context` 객체로 같은 일을 한다. 루트가 달라졌으면 이어지는 저장소 찾기가 모두 비운다(Log panel의
    `setRepo`, VCS widget은 꺼낸 뒤 첫 읽기에서 저장소를 다시 묻는다). Status bar가 실패한 읽기에 잇는 마지막 Git
    값(`gitItems`)도 폴더·기계와 함께 위젯이 찾은 루트로 가린다: 같은 폴더에서 다른 저장소를 찾으면 앞 저장소의
    브랜치를 빌려 쓰지 않는다.
  - **꺼낸 저장소 기록(`repo`)은 새 객체다**(`{ ...was.repo }`). Log panel과 VCS widget의 감시는 그것을
    시작한 기록(`this.watching`)의 것이고 같은 기록에는 새 감시를 걸지 않으므로, 앞 방문의 기록을 그대로
    되돌리면 감시가 0이 될 수 있다. 꺼내기는 아무것도 읽지 않는다: 감시도 그 폴더를 읽는 첫 `refresh`가
    건다(Log panel은 루트가 같아 `setRepo`를 거치지 않을 때도 `watch`를 부른다). 지나가기만 하는 폴더에는
    감시를 걸지 않기 위해서다(아래 "머문 폴더만 읽는다").
  - **떠난 폴더의 감시는 떠날 때 멈춘다.** `watchSettled`(`folder-watch.js`)가 돌려준 손잡이를 쥐고, 폴더나
    저장소를 떠나면(`unwatch`, Status bar가 위젯에게 폴더를 놓게 할 때(`leave`)와 저장소를 다시 찾다 저장소가 없거나 찾기가 실패했다는 답을 받아들일 때도) `stop()`이 기다리던 `watchFolder` 호출을 그 자리에서 취소한다. 감시는 그 폴더가
    다음에 바뀔 때에야 끝나므로, 취소하지 않으면 조용한 저장소에서는 그 감시와 그것을 기다리는 작업이 앱을 다시
    켤 때까지 남는다(방문할 때마다 하나씩, 5절 "호스트 작업 한도"). Diff tab은 폴더를 떠나지 않는 대신 보이지 않는
    동안 감시하지 않는다: 숨은 탭에 처음 온 깨움이 감시를 멈추고, 다시 그려져 읽을 때 다시 건다. 사본이 닫힐
    때는 Herdr가 기다리던 호출을 취소한다.
  - **머문 폴더만 읽는다**(`later.js` `dwell`, `DWELL` 500 ms). 포커스된 폴더를 따르는 Log panel, Commit
    panel, VCS widget, Files panel은 폴더가 바뀌면 그 폴더의 기억(없으면 스켈레톤)을 곧바로 보인다. 앞
    옮김에서 500 ms가 지난 옮김은 곧바로 읽고(저장소 찾기, 상태, 감시, Files의 찾기 목록까지), 그 안에
    이어진 옮김은 폴더가 500 ms 그대로였을 때 읽는다. 옮김은 거의 한 번으로 끝나므로 그때는 기다릴 까닭이
    없고, space와 탭을 빠르게 지나가면 처음 옮긴 폴더와 멈춘 폴더만 읽는다. 처음 옮긴 폴더를 곧바로 떠나면
    그 읽기는 헛돌고 답은 버린다(7절). 커밋 메뉴에 필요한 사실의 앞읽기(`log-details.js` `warmStay`)는
    `eachWaits`로 옮길 때마다 기다린다: 아무도 부탁하지 않은 읽기라, 첫 커밋을 곧바로 읽으면 화살표로 목록을
    훑을 때마다 git 호출이 더 든다. 기다리는 동안의 새로고침·주기 읽기·`changed`도
    모두 그 끝으로 미뤄지고, 끝을 알리는 타이머는 하나다(더 머물러야 하면 남은 시간으로 다시 건다). 처음
    여는 화면과 `props.folder`로 연 탭은 기다리지 않는다. 기다리는 동안에도 `settled()`는 참이고
    `host.repo`는 옮긴 폴더의 기억한 저장소(없으면 null)라, Commit panel의 단추는 떠난 저장소에 쓰지
    않는다(아래 "옮긴 직후 누른 쓰기"). 그 타이머를 Herdr가 거절하면 `late()`가 참이 되어 다음
    `render`나 주기 읽기가 그 읽기를 한다. 옮기면 앞 폴더의 대기는 사라지고, 울린 타이머도 자기 대기를
    가져간다. 바로 읽는 옮김은 아직 울리지 않은 앞 옮김의 타이머를 무효로 한다(두 번 읽지 않게).
    폴더가 없는 곳은 읽을 것이 없어 `hold`를 부르지 않으므로, 대기가 남으면 `late()`가 영영
    참이 되어 `render`마다 아무것도 안 하는 읽기를 건다(Files panel은 그 읽기가 다시 그리기를 불러 끝없이
    돈다). Log panel의 주기 읽기도 읽을 저장소가 없으면 기다리지 않는다.
  - **재료만 기억하고, 그린 행은 꺼낼 때 다시 만든다**(타이머 안: `refresh`는 `render`에서 돌지 않는다).
    Log panel은 Branch tree의 읽은 것과 Commit list의 앞 1,000개(`BATCH`), 그 안에서 고른 커밋의 해시만
    둔다. `refs`, 행, Commit details는 두지 않는다. Commit details는 같은 해시라도 답이 바뀔 수 있고(얕은
    clone을 다 받은 뒤, `.mailmap`), 큰 커밋의 파일 목록은 기억을 크게 만든다. 돌아오면 목록이 아는
    제목·작성자를 곧바로 보이고(`showLater`) 나머지는 머문 뒤의 `retry`가 읽는다. 기억한 목록을 보일
    수 없으면(떠난 저장소의 필터가 아직 걸려 있으면) 고른 해시는 첫 목록 읽기(`keepPicks`)까지 기다리고,
    그동안 도구 줄의 Cherry-Pick은 꺼 둔다. 같은 저장소로 기억한 폴더로 옮기면 목록을 계속
    보이며 읽어 넣고 한 기억을 두 폴더가 꺼낼 수 있으므로, 기억하는 배열과 접힘 Set은 둘 때와 꺼낼 때
    복사한다. VCS widget은 얼굴의
    재료(`git-heads.js` `faceOf`)만 두고 브랜치·태그 목록은 두지 않는다. Commit panel만 예외다(아래).
  - **Commit panel은 그린 행까지 두고, 옮김을 `render`에서 받는다.** 옮김을 타이머로 넘기면 돌아온
    폴더의 첫 그림이 떠난 폴더의 목록과 접힘이라, 거기서 접어 둔 Changes가 한 그림 동안 펼쳐졌다
    접힌다. 그래서 `render`가 그리기 전에 `move`가 떠난 폴더를 기억하고 돌아온 폴더를 꺼낸다. `move`는
    행을 만들지 않고(`remember`가 둔 행을 그대로 쓴다) 아무것도 시작하거나 멈추지 않는다. 떠난 폴더의
    감시 멈춤과 머묾 대기(`stay.moved`), 읽기는 `render`가 건 타이머의 `refresh`가 한다(`parted`).
    Last commit group의 행은 두지 않는다: 다른 저장소로 따라가면 양식이 Amend를 끄고, 같은 저장소면 그
    커밋을 다시 읽어 붙인다. 행은 펼친 묶음 것뿐이라 접은 묶음은 한 행이다. Group by Directory를 바꾸면
    기억한 폴더들의 행도 그 자리(클릭 처리)에서 다시 만든다. `commit-move.test.mjs`가 소스에서 `render`가 그리기 전에
    `move`를 부르는지, `move`·`recall`이 행을 만들거나 무엇을 시작하지 않는지 본다.
  - **꺼낸 그 자리에서 다시 그리기를 요청한다**(`cx.notify()`, Log panel은 `redraw`). 상태만 바꾸고
    읽기가 끝날 때 그리면, 창은 그때까지 떠난 폴더의 그림을 둔다. 폴더를 옮기는 `refresh`는 `render`가 건
    타이머에서 돌므로 그 안에서 요청해도 된다. Commit panel이 `render`에서 꺼낼 때는 그 그림이 곧
    꺼낸 것이라 요청하지 않는다. Log panel은 보이는 저장소 밖으로 옮기면 꺼낸 것이 없어도 요청한다:
    비운 칸을 그리지 않으면 처음 가는 저장소에서 창은 머묾 대기와 저장소 찾기가 끝날 때까지 떠난
    저장소의 커밋을 둔다(`log-wait.test.mjs`가 센다). 보이는 저장소 안의 `cd`는 요청하지 않는다(Log
    panel의 기다림 문단).
  - **옮긴 직후 누른 쓰기는 쓰지 않고 다시 읽는다**(Commit panel). 그래도 포커스가 옮긴 뒤 다음
    그림까지는 떠난 폴더의 양식이 화면에 있다: `render`나 `refresh`가 옮김을 받기 전에는 `host.repo`가
    아직 떠난 저장소이고, `render` 밖의 `refresh`(주기 읽기, 감시)가 받으면 다음 그림 전까지
    `host.repo`는 새 저장소인데 단추는 옛 그림이다. 그래서
    한 번 눌러 바로 쓰는 입구(`commit-form.js` `run`·`rebase`·`operate`(Skip, 그리고 묻기 전의 Abort), `commit-stash-tab.js`
    `unstash`)는 패널이 위치를 따라왔는지(`settled()`)와, 양식이 마지막으로 그려진 저장소(`render`의
    `follow()`가 맞추는 `where`. Stash 탭은 자기 `repo`)가 `host.repo`인지 보고, 아니면 쓰지 않고
    `refresh`만 한다. 그 밖에 대화상자를 거치는 쓰기(Rollback, Restore, Stash…, Push)는 대화상자가 저장소를 보이고 그 root로 쓰므로 그대로다.
    `commit-press.test.mjs`가 소스에서 그 확인이 잠금(`setBusy`)과 git 쓰기보다 먼저인지 본다.
  - **기억한 화면은 그 폴더의 저장소를 다시 찾기 전까지 쓰지 않는다**(Log panel, VCS widget). 기억은 그
    폴더가 그때 속한 저장소인데, 그사이 그 폴더가 독립 저장소(git init, submodule)가 됐을 수 있다. 그래서
    두 화면은 쓰기가 갈 저장소를 `writeRepo()`로 따로 둔다. Log panel은 폴더를 옮긴 뒤 찾기가 답할
    때까지(기억을 꺼냈든 같은 저장소라 그대로 뒀든), 위젯은 기억을 꺼낸 뒤 그 폴더의 읽기 전체(저장소
    찾기와 `git status`가 든 진행 중 작업 읽기)가 답할 때까지 null이다. 위젯은 저장소 찾기가 같은 저장소를
    답해도 기다린다: 그때 보이는 진행 중 작업은 아직 기억한 것이라, 기억한 리베이스의 ≫가 그사이 시작된
    병합을 커밋할 수 있다. Log panel은 포커스가 잠깐 옮겨진 사이 온 찾기의 답을 버리는데, 화면이 옮김을
    받기 전에 포커스가 돌아오면 보이는 저장소가 확인되지 않은 채 남는다. 그래서 주기 읽기(`poll`)는
    확인되지 않은 저장소를 보이고 찾기가 없으면 저장소를 다시 찾는다(확인만). 둘 다 포커스가 옮겨졌는데 화면이 아직 받지 않은 동안(`catchUp`이 타이머에서
    받는다)에도 null이다: `writeRepo()`는 쓰는 때의 `contextKey()`(폴더와 machine)가 마지막으로 받은
    것과 같을 때만 저장소를 준다. 이 `location()` 읽기는 쓰기를 청할 때 한 번이고 그림마다가 아니다.
    쓰기는 `lock.js` `writeTarget(screen, shown)`을 거친다: 쓰기를 청한 때 화면이 보인
    저장소(`shown`: 메뉴·팝업은 연 때의 것, 도구 줄 단추, Branch tree 줄의 별과 우클릭 메뉴, 위젯의 ≫·■은
    그린 때의 것, 명령은 받은 때의 것, ■은 묻기 전의 것)가 `writeRepo()`와 `sameRepo`일 때만 쓰고, 아니면 아무것도 하지 않는다.
    위젯 팝업이 고른 것을 버리는 것과 같은 꼴이다. 메뉴를 연 뒤 포커스가 클릭 없이 다른 저장소로 옮겨진
    고르기도 이렇게 버린다. Branch tree 메뉴는 고른 때 패널이 연 때의 저장소를 보이지 않으면 쓰기가
    아닌 항목도 버린다: Tracked Branch ▸는 메뉴를 다시 열고, 그 메뉴는 그때 보이는 저장소를 잡는다. Branch
    tree 줄은 그린 저장소를 패널이 보이지 않으면 메뉴를 열지 않는다.
    Log panel은 `log-menus.js`의 `write` 항목(`writes`)만 막는다: 읽기, 보기 바꾸기, 저장소를 보이고
    묻는 대화상자(Push…)는 그대로다. 즐겨찾기(`toggleFavorite`)는 `write` 항목이 아니지만 저장소 설정을
    쓰므로 같은 확인을 거친다. 스크립트와 키로 오는 명령(`view-log.js` `command`, `route`)도 그
    명령이 맡는 메뉴 항목(`COMMAND_ITEMS`)이 `write`면 같은 확인을 받은 때와 도는 때(스크립트 허용
    설정을 읽은 뒤) 두 번 거친다. Restore 명령은 지운 기록의 저장소로 가므로 거치지 않는다. VCS
    Operations popup은 연 때 패널의 저장소를 그룹(Patch ▸ 등)까지 넘기고(`how.shown`), 항목은 그
    저장소가 패널의 `writeRepo()`와 같을 때만 쓴다(`view-vcs-ops.js` `repoOf`, Log panel의 Fetch와
    New Branch…는 `run`을 거침). Commit panel이 연 팝업의 Rollback…도 같다. 위젯은 팝업과 브랜치 메뉴의
    고르기, ≫·Skip, Conflicts·New Branch·Push 대화상자 열기를 막고, ■은 묻지도 않는다. ≫·Skip과 ■의 예는
    보인 작업만 다룬다: 보인 작업의 `kind`를 `continueOperation`·`skipOperation`·`abortOperation`에
    넘기고, 그사이 터미널에서 다른 작업이 시작됐으면 조용히 거절된다. 막는 동안은 Log panel이 저장소
    찾기(git 한 번, 수십 ms), 위젯이 읽기 전체(`git status`가 들어 3천 파일 저장소에서 약 0.3초, 큰
    저장소에선 초 단위)이고, 이어진 옮김이면 머무는 500 ms가 앞에 더 붙는다. 위젯의 ≫·■은 진행 중 작업이 있을 때만
    보인다. 단추와 메뉴는 켜진 그대로 그린다: 끄면 기억한 폴더로 옮길
    때마다 쓰기 단추가 그만큼 꺼졌다 켜진다. 기억하지 않은 폴더로 옮길 때는 저장소가 없어 같은 동안 이미
    쓰지 않았다.
  - **상한**: 지금 보이는 폴더 말고 최근에 떠난 폴더를 Log panel은 4개, 나머지는 8개 둔다. 큰 저장소
    폴더 하나의 Log 기억이 약 2.1 MB라(행까지 두면 4.1 MB) 모든 mod가 함께 쓰는 힙(256 MB)을
    아낀다. 지금 보이는 폴더는 Map이 아니라 화면이 쥔다. 다시 불러오기 뒤 옛 사본의 기억도 함께 남으므로
    최악은 상한만큼 더 묶인다. Files panel은 펼친 폴더(`saved`)는 지금처럼 모든 폴더에 남기고,
    트리의 데이터만 8개로 자른다.
  - Commit list는 기억한 보기(브랜치 제한·필터·그래프 옵션)가 지금 보기와 다르면 꺼내지 않는다. No
    Merges로 첫 묶음보다 더 읽었고 병합이 실제로 빠진 목록도 꺼내지 않는다: 빠진 병합 커밋의 자리를 모르므로 앞 1,000개가
    git 순서의 어디서 끝나는지 알 수 없고, 다음 묶음을 틀린 자리부터 읽게 된다(`firstBatch`).
- **앱 홈의 파일**: Git 화면의 앱 전체 값은 앱 홈의 `workbench` 폴더(다른 이름으로 깔리면
  `workbench/installed-as/<이름>/`)에 둔다(`app-files.js`). 뷰어의 파일(요청과 답, 초안, 넘김 파일, 그림 사본,
  svg 미리보기, 다른 기계 저장의 사본)은 `data/<이름>/` 아래에 둔다.
  `console.jsonl`은 Git console의 기록이고, `settings.json`은 JSON 객체 하나다(키
  `updateProject.method`, `pull.branches`, `rewrite.dropDontAsk`,
  `log.options`, `log.detailsOptions`, `branchTree`, `console.softWrap`). 두 파일 모두 `writeTextFile`의 기대값 비교로 쓰고, 그사이 다른
  사본이 썼으면 다시 읽어 합친 뒤 다시 쓴다(세 번까지). JSON 객체 하나가 아닌 `settings.json`(손으로
  고치다 깨진 파일)은 덮어쓰지 않고 저장을 실패로 돌려준다(`ui.settingsUnreadable`): 덮어쓰면 그
  파일의 모든 키를 잃는다. 읽음 표시의 `read-marks.json`도 같은 길로 쓴다(4절 "읽음 표시").
- **저장소의 설정**: 저장소에 매인 값은 읽음 표시를 빼고 그 저장소의 로컬 git 설정에 `gittools.` 키로 둔다:
  `gittools.favorite`(여러 값, 전체 ref 이름), `gittools.unfavorite`(즐겨찾기를 푼 main·master),
  `gittools.smart-stash`(멈춘 Smart operation이 남긴 stash), 그리고 기존의 `gittools.scripted`.
  저장소 설정은 worktree끼리 함께 쓰므로 Smart의 표식 값은 "stash 해시 + 절대 git 폴더"이고 여러
  개일 수 있다. 사용자의 다른 git 설정은 바꾸지 않는다.
- **쓰기 잠금**: 한 저장소에서는 Workbench의 쓰기가 한 번에 하나다. 키는 기계와 루트의 쌍이다.
  잡은 사본은 쓰기가 5초보다 길면 5초마다 살아 있다고 적고, 15초 동안 적지 않은 기록은 죽은
  것으로 본다. 그래서 사본이 `close` 없이 사라져도 15초 뒤에는 다른 화면이 쓸 수 있다. 이
  잠금은 Workbench끼리만 줄을 세운다. 터미널의 `git`이나 git 자신의 `index.lock`은 따로다.
- **사본 사이의 알림**: 한 사본이 다른 사본에 약속(promise)이나 콜백을 넘기지 않는다. 받는
  쪽이 시작한 일은 그 호출을 돌린 사본의 것이어서, 그 사본이 닫히면 끝나지도 실패하지도 않고
  버려진다. 그래서 사건은 공유 값에 쓰고, 각 사본이 자기 `render`에서 새 번호를 보고 자기
  타이머에서 받는다. 8개보다 많이 놓친 사본은 모두 다시 읽으라는 사건을 받는다.
- **창의 쓰기**: 창은 git 쓰기를 직접 하지 않는다. 창을 연 패널 사본(`props.owner`)에 요청하고,
  그 패널이 잠금을 잡고 실행한다. 창은 쓰는 중에도 Esc로 닫히고(창 자체에서는 Herdr의 Esc를 받지
  않는다, 5절 "Esc는 Herdr의 동작이다"), 닫힌 사본의 다음 `await` 뒤는 실행되지 않는다. 닫히는 사본이
  기다리던 답(메뉴의 고른 것, 패널에 한 요청의 답)은 그 사본의 `close`에서 null로 끝난다(`bus.js`
  `stop`): 기다림이 남으면 기다리던 작업과 그 지역값이 남고, 메뉴가 열렸다는 표시가 남아 모든 사본이
  툴팁을 달지 않는다. 요청이 그렇게 끝나면 창의 `done`은 불리지 않는다(`ui.js` `askOwner`: 닫힌
  화면에 실패를 띄우거나 다시 읽지 않는다). 다른 사본의 기다림은 그대로다. 패널이 실행하면 창이 닫혀도 쓰기, 다시 읽기, 실패 표시가
  끝까지 간다. 3초 남짓 안에 패널이 요청을 받았다고 답하지 않으면 창은 요청을 버리고 아무것도
  시작하지 않았다고 알린다. Push, Rollback, Restore, New Branch, Delete Branch, Deleted Branches는
  각 패널의 `serve`가, 그 밖의 요청(충돌 수락·저장·되돌리기, stash, reset, 3-way Restore, Smart,
  히스토리 편집, 태그·이름 변경·원격 추가·편집·제거, pull·업데이트, 병합·리베이스 시작, 패치 파일,
  로컬 변경의 패치(`patch-local`), 패치 적용(`patch-apply`), 새 워크트리)은
  `serve-actions.js`의 `SERVE_ACTIONS` 표가 받는다. 표의 한 줄은 이름, 쓰기 잠금 문구 키, 실행
  함수다. 이 표를 Commit panel, Log panel, VCS widget 블록이 모두 받는다.
- **창 없이 하는 쓰기**는 그 동작을 연 사본의 것이다: 메뉴의 바로 실행(병합, 리베이스, Cherry-Pick,
  커밋 되돌리기 등)은 메뉴를 연 패널, VCS widget의 중단·이어가기·체크아웃·삭제·태그 푸시·리비전
  체크아웃은 위젯을 그린 사본이 잠금을 잡고 한다. 예외 둘: 리비전·브랜치에서 가져오기는 Log
  panel이나 비교 탭이 스스로 잠금을 잡고 실행한다(재시작 뒤 props로 되살아난 탭에는 요청을 받을
  패널 id가 없다). 즐겨찾기 표시는 저장소 설정 한 줄이라 잠금을 잡지 않고 쓴 뒤 `changed`를 알린다.
  쓰기 대상 확인(`writeTarget`)은 거친다.
- **동작이 멈추면** 그 동작을 실행한 사본이 Conflicts dialog를 연다(`openConflictsIfStopped`). 로컬
  변경 때문에 거절되면 같은 사본이 Smart dialog를 연다(`offerSmart`).

### 설치와 레이아웃

Herdr의 내장 `main` 레이아웃은 구조 변경을 받지 않는다. 그래서 `install.mjs`가 `main`을 복제한
`workbench` 레이아웃을 만들고 네 곳만 바꾼다([ADR 0001](adr/0001-clone-main-layout.md)). 설치는 mod 둘
(`workbench`와 Launcher `workbench-commit`)을 함께 깐다. 뷰어는 레이아웃의 블록이 아니라 링크 핸들러와
`cmd-o`로 들어오므로, 다른 레이아웃에서도 `link_handlers`가 이 mod를 부르면 돈다.

레이아웃을 얻는 길은 둘이다.

- **Herdr 갤러리:** 저장소의 `layouts/workbench.json`과 `mods/workbench/`가 앱 홈에 그대로
  복사된다. 이 파일은 공용판이다(`layout.mjs`의 `toPortable`). `toMainGit(main, { button: false })`에서
  `link_handlers`를 빼고 `cloned_from: {name: "main", version}`을 단다. 모든 OS에 같은 파일이 가므로
  Git 버튼과 VCS widget·PR button 블록이 없고, 둘은 Log panel의 Commit list 툴바에 그려진다
  (`view-log.js`의 `drawsWidget`). 그 파일을 만든 Herdr 버전(`cloned_from.version`)의 `main`
  기준이다. `link_handlers`는 Herdr가 사람마다 가진 mod로 채우는 목록이라 싣지 않는다.
  `cloned_from`은 Herdr의 `layout.clone`이 남기는 것과 같은 꼴로, 어느 버전의 `main`인지 보이려고
  단다. Herdr는 복제본을 업데이트하지 않으므로 이 값으로 파일을 바꾸지 않는다.
- **`node install.mjs`:** 지금 쓰는 Herdr(0.1.19 이상)의 `main`에서 만들고, macOS에서는 탭 바 옆에 Git 버튼과
  VCS widget을 더한다. 갤러리로 받은 파일이 있으면 그 자리에 다시 만든다. 그 자리의 파일을 읽을 수 없거나
  JSON이 아니면 아무것도 쓰지 않고 멈춘다: `link_handlers`를 옮길 수 없고, 덮어쓰면 다시 생기지 않는다.
  옛 파일에서 옮기는 것은 `cloned_from`과 `link_handlers`(`carryOver`), 그리고 다른 mod의 블록과 루트의
  `toast`다(`keepOthers`). 옮기지 않으면 설치할 때마다 그 mod가 레이아웃에서 빠지는데, mod 폴더는 남아
  있어 멀쩡해 보인다. 다른 mod의 블록과 Herdr가 업데이트에서 `main`에서 뺀 블록은 레이아웃만 봐서는
  생김새가 같고, 뒤의 것을 옮기면 Herdr가 뺀 것이 되살아난다. 그래서 앱 홈에서 가른다(`install.mjs`의
  `othersMod`): `mods/`에 `main.js`가 든 폴더가 있고 Herdr가 주는 mod의 기록(`installed.json`)에 없는 이름만 다른 mod다.
  Herdr는 더 주지 않는 mod를 기록에서 빼면서 고치지 않은 폴더도 지운다. 기록이 없거나 JSON 객체가 아니면 아무것도
  옮기지 않는다. 기록이나 mod 폴더를 확인하다 다른 오류가 나면 레이아웃을 쓰지 않고 멈춘다: 있는 mod를 없다고 보고 빼면 안 된다.
  블록은 옛 부모 아래, 남아 있는 앞 이웃의 뒤에 둔다. 부모가 없어진 블록과 사람이 넣은 행·열은 둘 자리를
  정할 수 없어 옮기지 않는다.
  옛 파일에 있고 새 파일에 없는 노드 id(블록의
  `content.mod`와 함께)와 최상위 키는 쓴 뒤 stderr로 이름을 알린다(`layout.mjs`의 `dropped`·`droppedReport`.
  `node layout.mjs <main.json> <out.json>`은 앱 홈을 보지 않으므로 다른 mod의 것도 옮기지 않고 알린다). `toMainGit`이 스스로 빼는 것(`preview`, 버튼 없이 만들 때의 Git 버튼 줄)과 남는
  노드의 속성 차이는 알리지 않는다.
- 공용판은 `node layout.mjs --portable <앱 홈>/layouts/main.json layouts/workbench.json`으로 다시
  만든다(버전은 `herdr-app --version`에서 읽는다). Herdr는 시작할 때마다 `main`을 그 버전의
  원본으로 다시 쓰므로, `layout.test.mjs`는 앱 홈에 `layouts/main.json`이 있으면 거기서 다시 만든
  공용판이 저장소 파일과 다를 때 실패한다. 없으면(CI) 그 비교만 `skip`으로 넘어간다.
- **설치 이름.** Herdr는 mod를 앱 홈 `mods/` 아래 폴더 이름으로 부른다. 갤러리는 `workbench`가 이미
  있으면 새 mod를 `workbench-2`처럼 다른 이름으로 넣고 레이아웃의 `content.mod`도 그 이름으로 바꾼다.
  mod에 그 이름을 알려 주는 API는 없어서([플랫폼](herdr-mod-platform.md)) `mod-name.js`가 불러올 때 한 번
  `Error`의 `stack`에 실린 자기 파일 경로(`core/ports/mod-name.js`)에서 폴더 이름을 읽고, 못 읽으면 `SHIPPED`,
  `workbench`로 둔다. 이 이름을 따르는 것: Herdr에 mod를 대는 곳 전부(`openOverlay`·`tab.new`·`pane.split`의
  `mod`, `panes()`·`layout()`에서 자기 사본·자식을 고르는 견주기, 뷰어가 부르는 `<이름>.show`·`<이름>.click`,
  `image()`·`svg()` 경로와 `extensions.json` 경로, `ASSETS`)와 mod가 제 것으로 두는 것(대화상자 요청·메뉴 답이
  오가는 버스, 언어, 메뉴 상태, 앱 사본 id, 뷰어의 팝업·대화·열기 기록, 앱 홈의 `workbench/installed-as/<이름>/`
  폴더와 `data/<이름>/`, 다른 기계의 `~/.cache/<이름>/shell`). 이름을 글자로 박아 두면 다른 이름의 사본은 먼저 깔린
  `workbench`의 대화상자와 메뉴를 열고(그 사본을 지운 뒤에는 아무것도 못 연다), Git panel의 탭 줄은 자기 자식을
  찾지 못해 비고, Git Console은 탭 대신 space 탭으로 열렸다. 제 것을 이름별로 가르는 것은 Herdr가 `localStorage`를
  mod 이름별(`data/<mod>/`)로 가르는 것과 같게, 판이 다를 수 있는 두 설치본이 요청·콘솔 기록·설정을 섞지 않게
  하려는 것이다. 폴더를 `workbench` 아래에 두는 것은 이름이 앱 홈의 폴더(`layouts` 등)와 겹쳐도 그 폴더에
  쓰지 않게 하려는 것이다. 이름을 따르지 않는 것은 저장소를 보는 것이고, `KEPT`(`git-tools`)를 쓴다: 저장소에
  남는 것(`refs/git-tools/*`, 임시 인덱스, `gittools.*` 설정)과 공유 값 셋(`commonKey`). 쓰기 잠금
  `git-tools.lock`은 어느 설치본이든 한 저장소에 하나씩 쓰게 하고, 탭 기록 `git-tools.tabs`는 레이아웃을 바꿔도
  남는 다른 설치본의 탭에 포커스가 있을 때 패널이 그 탭의 저장소를 따르게 하고(따로 두면 space 폴더의 다른
  저장소에 쓴다), 저장소가 바뀌었다는 알림은 `git-tools.bus`로 내고 들어 다른 설치본의 비교 탭도 새 커밋을 읽게
  한다. 이 셋과 저장소의 이름은 예전에 깔린 Git 화면과도 같아, 이미 남은 Rollback snapshot, 지운 브랜치 기록,
  잠금이 이어진다. `install.mjs`는 이름을 표식으로 고른다(아래 `install.mjs`). `keys.json`의 절 이름은 레이아웃
  파일에서, 동작의 이름은 그 레이아웃의 `content.mod`에서 사람이 가져온다(갤러리로 받을 때, README). 스택의
  경로는 링크를 푼 실제 경로라, mod 폴더가 다른 이름의 폴더로 가는 링크면 그 폴더 이름을 읽는다. 그래서
  README는 링크가 가리키는 폴더도 링크와 같은 이름으로 두라고 안내한다(`mod-name.test.mjs`가 두 이름의 사본을
  나란히 불러 본다).

- `main`은 Herdr 0.1.19 이상의 것만 받는다. 작업 영역과 사이드 패널이 둥근 카드 `sheet`(row) 하나에 들고,
  `work-body` = `[sheet-left-margin, sheet, sheet-right-margin]`, 그 아래 `work-bottom`이 시트 둘레의 8px
  여백을 맡는다. 자리를 고른 이유는 [ADR 0001](adr/0001-clone-main-layout.md)에 있다.
- `panel-body`의 `changes` 블록은 id를 그대로 두고 내용만 Commit panel로 바꾼다. 탭 바의
  Changes 버튼이 이 id를 열기 때문이다.
- 같은 이유로 `panel-body`의 `files` 블록도 id를 두고 내용만 Files panel로 바꾼다. Git 버튼과
  달리 모든 OS에서 바꾼다.
- **패널은 레이아웃이 `bare`를 줄 때만 테두리 없이 그린다.** `files`·`changes`는 Herdr의 원래 블록이
  `props.bare: true`일 때만 `bare`를 받고(`main`에서 읽는다), Git panel의 두 자식은 늘 받는다. `bare`인 화면은
  `panelFrame`의 둥근 모서리와 테두리를 빼고 바탕만 칠해, 레이아웃의 카드(시트나 Git panel)가 모서리를
  자른다. 탭(Diff tab 등)은 레이아웃 블록이 아니라 늘 카드로 그린다.
- `work-body`는 크기를 조절할 수 없는 row이므로, `sheet` 자리를 새 column `git-work` = `[sheet, git-log]`
  (gap 8)로 바꾸고 그 아래에 Git panel stack `git-log`(기본 320px, 숨김, 120~900px)를 넣는다. 여백 노드와
  `work-bottom`은 그대로라 Git panel은 시트와 같은 선에 서고, `git-log`는 시트의 `background`와
  `corners`를 옮겨 달아 같은 꼴의 카드가 된다. 패딩은 없다. 루트 `options`(Pane gaps)가 id로 패치하는
  `sheet`, `main`, `panel`은 id와 구조를 그대로 두고, 루트 `preview`는 Git panel이 없는 `main`의 그림이라 뺀다. 자식은 Log panel 블록
  `git-log-panel`과 Git console 블록 `git-console`(props `panel: true`), header는 탭 줄을 그리는 workbench
  사본(`panel-tabs`, 28px)이다. Herdr의 내장 header(`"content": "tabs"`)는 자식을 "1" "2" 번호로만
  그려 이름을 붙일 수 없다. 두 화면이 각자 같은 줄을 그리는 길보다 사본 하나가 짧다: 화면은 자기가
  stack 안인지 몰라도 되고, 콘솔 탭과 옛 레이아웃에서 줄을 빼는 분기도 없다.
- **stack은 옛 Log panel 블록의 id `git-log`를 그대로 쓴다.** `cmd-shift-g`(`layout.toggle:git-log`), Git
  버튼, Commit panel의 Git Log 버튼이 이 id를 부르고, Herdr가 이 id로 저장한 높이·보임 상태는 노드가
  블록에서 stack으로 바뀌어도 이어진다([플랫폼](herdr-mod-platform.md)). 갤러리로 받은 옛 파일은 Herdr가
  다시 받을 때 덮지 않으므로 블록 그대로 남을 수 있다. 그래서 화면은 두 꼴을 다 읽는다(`git-panel.js`):
  블록이면 탭 줄이 없고, Log panel이 자기 숨기기를 그리고, Git console은 space 탭으로 연다.
- 탭 바 블록 `tabs`를 새 row `git-tabs`로 감싸고 오른쪽에 블록 `git-vcs-widget`(VCS widget,
  레이아웃의 처음 너비 240px), 블록 `git-pr-button`(PR button, 처음 너비 76px), 68px 블록 `git-log-button`(Git 버튼)을
  차례로 둔다. 탭 바의 mod는
  Files와 Changes 버튼을 직접 그리고 다른 버튼을 받지 않기 때문이다. row가 탭 바의 높이를 받고 블록
  사이에는 끌 수 있는 경계가 없다.
- **Status bar는 루트를 감싼 column의 맨 아래 블록이다**([ADR 0013](adr/0013-status-bar-lives-in-the-workbench-mod-and-layout.md)). `main`의 루트(row `root`)를 새 루트
  column `status-root`(크기 조절 없음)의 첫 자식으로 넣고 그 아래에 26px 블록 `status-bar`를 둔다. 그래서 줄이 사이드바
  아래까지 창 폭 전체를 차지한다. Herdr가 루트에서만 읽는 키(`titlebar`, `traffic_lights`, `options`, `link_handlers`,
  `cloned_from`, `theme`·`terminal_padding` 같은 모습, 뒤의 Herdr가 더할 키까지)는 새 루트로 옮기고, 옛 루트는 id와 어느
  노드나 가질 수 있는 키(`layout.mjs`의 `NODE_KEYS`)와 stack이 보일 자식과 탭 줄(`active`, `header`)을 지킨다. 칠(`border`, `radius`, `shadow`, `focus`)도 그 키라 옛 루트에
  남는다: 새 루트로 가면 테두리가 막대까지 감싸고, 그 노드를 고치는 옵션이 칠을 찾지 못한다. 새 루트에도 `background`를 복사한다.
  입력에 이미 `status-root`나 `status-bar` id의 노드가 있으면 거절한다: Herdr의 노드 id는 하나여야 명령과 저장한 상태가 노드를
  가른다(제 출력의 두 노드는 그 전에 벗겨 낸다. 막대와 다른 노드 하나만 든 column일 때만 제 출력으로 본다: id만 같은 루트를 벗기면 나머지 자식을 잃는다). 노드 id가 모두
  그대로라 Herdr가 id로 저장한 크기와 보임(`layouts/.state/`)이 이어진다. 창 버튼과 겹치지 않으므로 모든 OS와 공용판에
  넣는다. 제 출력에서는 `status-root` 안의 루트를 꺼내(옮긴 키를 되돌려) 같은 것을 다시 만들고, 옛 파일과 견줄 때도 옮기기만
  한 키는 빠진 것으로 세지 않는다.
- **위젯 블록은 위젯 너비에 맞춘다.** 위젯이 자기 내용의 너비를 재어, 값이 바뀔 때만
  `layout.resize {id: "git-vcs-widget", px}`로 블록을 그 너비(양쪽 여백 2px씩 포함)로 바꾼다
  (`ui-size.js`의 `widgetBlockWidth`). 위젯은 블록 왼쪽, Changes 버튼 바로 옆에 붙고 Git 버튼과의
  사이에 빈칸이 없다. 긴 브랜치 이름은 위젯 360px에서 줄인다. 처음 읽기가 답하기 전에는 재지
  않고(재면 빈 위젯이라 4px로 줄었다가 다시 넓어진다) 레이아웃에 남은 지난 너비를 막대 하나로 채운다. 지난 너비가 4px(지난 폴더가 저장소 아님)이면
  읽는 동안 막대가 보이지 않는다. 막대를 보이려고 넓혔다가 답에 맞춰 다시 바꾸는 대신 블록 폭을 답이
  올 때 한 번만 바꾼다. PR button의 블록도 같은 계산으로 버튼 너비에 맞춘다. 세 블록은 창의 오른쪽 위 모서리라서 탭 바의 `window_drag`를 따른다(둘레를 끌면 창이
  움직인다). macOS에서만 넣는다. 다른 OS에서는 탭 바의 오른쪽 끝에 창 버튼(최소화, 최대화,
  닫기)이 있어서 블록이 그 바깥에 놓이기 때문이다. 그런 OS에서는 Log panel이 Commit list 툴바
  왼쪽 끝에 같은 위젯과 PR button을 그린다.
- **세 블록의 내용은 탭 바의 아래쪽 35px 띠 가운데에 둔다**(`ui-size.js`의 `TAB_BAND`). Herdr의 탭 바
  (`sheet-tabs`)가 탭과 Files·Changes 버튼을 그 띠에 그리기 때문이다. 띠 바탕은 `chrome`이고 아래 줄이 없다.
  Git 버튼과 PR button은 탭 바의 두 버튼과 같은 치수(`GIT_BUTTON`)이고, Git 버튼의 블록 너비 68px는 그 버튼과 탭 바의 오른쪽
  여백 12px를 담는다(`layout.test.mjs`가 `gitButtonWidth`와 견준다).
- 변환은 `layout.mjs`의 순수 함수 `toMainGit`이다. 기대하는 노드(`work`, `tabs`,
  `work-body`, `sheet`, `panel-body`, `changes`, `files`)가 없으면 아무것도 쓰지 않고 없는 노드를 알린다.
  `sheet`가 없으면(0.1.18 이하의 `main`) Herdr를 0.1.19 이상으로 업데이트하라는 말로 끝난다.
  짐작해서 고치지 않는 것은, Herdr 업데이트로 `main`의 구조가 바뀐 것을 알아채야 하기
  때문이다.
- **설치는 node로 돈다**(`node install.mjs`). 쓰는 사람에게 bun을 요구하지 않으려는 것이다. 그래서
  `install.mjs`와 `layout.mjs`는 node 내장 모듈만 쓰고, 그 테스트(`install.test.mjs`, `layout.test.mjs`)는
  bun과 node 둘 다에서 돈다(CI가 node로 한 번 더 돌린다).
- `install.mjs`는 앞의 일곱 검사(`herdr-app --version`이 0.1.19 이상, `main.json`이 있는지, 두 mod의
  설치 이름, 변환 가능, Herdr 실행 중, 설치 자리, 저장소의 두 mod 폴더에 `herdr-app check`) 가운데 하나라도
  실패하면 `Nothing was changed.`로 멈춘다. 설치 이름은 `installName`이 고른다: `mods/` 아래 그 이름이나
  `<이름>-N` 폴더 가운데 그 mod의 표식(`pick-main.js`의 `MAIN_MARK`, `LAUNCHER_MARK`)을 가진 것이 있으면 그것을
  다시 쓰고(번호가 낮은 것부터), 없으면 아무도 쓰지 않은 첫 이름이다. 표식 없는 같은 이름의 폴더는 다른 mod라
  고르지 않는다: 복사가 그 폴더를 비운다. 다만 폴더와 이 설치가 제자리 옆에 쓰는 숨은 임시 파일만 든 폴더는
  빈 자리로 본다. 임시 파일은 이름 꼴(`besideOf`가 `.<이름>.<pid>[-n].tmp`에서 `<이름>`을 읽는다)과 자리가
  함께 맞아야 한다: 폴더 안 상대 경로가 복사할 mod 파일 목록(테스트 뺀 저장소의 mod)에 있어야 하고, 그 밖의
  자리면 같은 꼴이라도 사람의 파일로 보고 다음 이름을 쓴다. 첫 복사가 표식의 이름을 바꾸기 전에 끊기면 그런 폴더가 남는데, 그것을 남의 것으로
  보면 다음 실행이 `workbench-2`에 깔기 때문이다. 이름은 소문자로 견준다. 대소문자를 가리지 않는 볼륨은
  `mods/Workbench`를 `mods/workbench`로 찾기 때문이다. 설치 자리는 앱 홈의 `mods/<이름>`이 링크가
  아니고, 폴더 정체(장치와 inode)로 견줘 저장소의 mod와 같지도, 그것을 품지도, 그 안에 있지도
  않아야 한다. 경로 글자로 견주면 대소문자만 다른 이름이나 같은 곳의 다른 경로(macOS의
  `/System/Volumes/Data/…`)를 놓친다. 복사는 원본에 없는 것을 테스트까지 지우므로, 저장소의 mod 위에 복사하면
  테스트가 사라진다. `herdr-app check`는 복사 전에 저장소의 폴더에서 돌리므로 다른 이름으로 깔린 사본은
  그 이름으로 검사되지 않는다. `workbench.json`과 `keys.json`은 임시 파일에 다 쓴 뒤 이름을 바꿔 덮는다
  (`replaceFile`). `keys.json`에는 비어 있는 키만 더하고, 예전 설치가 더한
  `"cmd-o": "mod.open:side-viewer"`(`OLD_KEYS`)가 그대로 남아 있을 때만 새 키로 바꾼다. 사람이 바꾼 키는 둔다.
- **mod 폴더는 내용이 다른 파일만 쓴다**(`install.mjs`의 `copyMod`). Herdr는 mod 폴더의
  파일이 하나 저장될 때마다 모든 사본을 다시 불러오고, 이 mod는 파일이 2,500개가 넘는다.
  테스트(`*.test.mjs`)와 테스트만 든 폴더는 복사하지 않는다. 쓸 파일은 제자리 옆에 숨은 이름으로 다 쓴 뒤
  차례로 이름을 바꿔 넣는다. Herdr는 숨은 파일에는 다시 불러오지 않으므로 반쯤 쓰인 파일을 읽지 않는다.
  그 뒤 원본에 없는 것을 하위 폴더까지 지운다. 옮기거나 지운 모듈이 남으면 옛 import가 여전히 그것을
  불러오기 때문이다. 지우기는 모든 이름 바꾸기 뒤에 몰아서 해, 쓰기와 지우기가 Herdr가 다시 불러오기 한
  번으로 묶는 짧은 틈 안에 들게 한다. 쓰기가 실패하면 아무것도 지우지 않는다. 대소문자를 가리지 않는
  볼륨에서 이름의 대소문자(나 유니코드 조합)만 바뀐 것은 지우지 않고 이름을 바꾼다. 파일이 폴더로(또는
  거꾸로) 바뀐 것은 쓰기 전에 지우고, 그 자리에서 실패한 설치는 다시 돌리면 끝난다. 대상 폴더 안의 링크는
  따라가지 않는다.
- **예전 설치에서 옮기는 것.** 예전 Git 화면이 앱 홈 `git-tools/`에 둔 `settings.json`과 `console.jsonl`은 새
  폴더에 없을 때만 복사한다(`carryAppFiles`, 링크로 넣어 그사이 생긴 파일을 덮지 않는다). 처음 설치에서
  예전 `layouts/git-tools.json`이 있으면 그것을, 없으면 `main`을 `workbench`로 복제한다(`layout.clone`): 사람이
  누른 크기·보임·테마가 따라온다. 개인 레이아웃의 `link_handlers`에 있는 `side-viewer`는 같은 자리에서 새 설치
  이름으로 바꾼다(`renameInLayouts`, Herdr가 주는 레이아웃은 건드리지 않는다). 예전 mod `mods/git-tools`와
  `mods/side-viewer`는 `--remove-old`를 줄 때만 앱 홈의 `workbench/old-mods/<UTC 시각>/`로 옮기고(지우지 않는다),
  아니면 남은 것을 알린다: 둘 다 Herdr가 계속 돌리고, `side-viewer`는 자기를 부르는 레이아웃에서 cmd-클릭을
  함께 받는다. `--remove-old`도 키나 개인 레이아웃이 아직 가리키는 옛 mod는 옮기지 않고 무엇이 가리키는지
  알린다(`namedBy`). 옮긴 mod를 가리키는 키·핸들러는 갈 곳이 없어지기 때문이다. 키는 `actionMod`로 읽어
  객체형 `{"command": "mod.open", "args": {"name": …}}`도 센다.
- **설치가 쓴 판만 설치의 것이다.** 블록이 이 mod나 `git-tools`를 보인다고 설치가 만든 레이아웃은 아니다:
  사람이 같은 블록을 넣은 `workbench.json`도 그렇다. 그래서 설치는 `workbench.json`을 쓴 뒤 그 지문
  (`layoutPrint`: `link_handlers`를 뺀 JSON의 sha256)을 앱 폴더의 `built-layout.sha256`에 남기고, 다음 실행에서
  지문이 다르거나 기록이 없으면 먼저 `old-layouts/<UTC 시각>/`에 복사한다(복사 실패면 덮지 않고 exit 1).
  객체가 아닌 JSON(블록 목록 같은 것)은 지문이 없어 같은 길로 사본을 뜬다. 읽을 수 없거나 JSON이 아니면
  사본 없이 `writeLayout`이 아무것도 쓰지 않고 멈춘다. 사본을 뜬 뒤 `link_handlers`에 mod를 더하는 것은
  기록이 없을 때뿐이다: 기록이 있는데 지문이 다르면 설치가 쓴 것을 사람이 고친 것이라, 비워 둔 목록도
  사람의 선택으로 보고 그대로 옮긴다.
  `link_handlers`는 다시 만들 때 그대로 옮기므로 지문에서 뺀다: Herdr가 목록에 mod를 더해도 사본을 뜨지
  않는다. 기록이 없는 첫 실행은 한 번 사본을 뜬다. 기록을 쓰지 못하면 문제로 세어 끝에 exit 1이고, 다음
  실행이 사본을 뜬다.
- **Herdr가 거절한 레이아웃은 설치의 실패다.** 거절된 파일은 적용되지 않는데 `layout.switch`는 성공으로
  답하므로, `install.mjs`는 전환 뒤 `herdr-app status`의 `errors`와 앱 홈의
  `layout.error`에서 `layouts/workbench.json was not applied: …`를 찾는다(`layoutRefusal`). 다른
  레이아웃의 줄은 전부터 있던 것이라 보지 않는다. 그 꼴과 자리는 Herdr 0.1.4부터 같다([플랫폼](herdr-mod-platform.md)).
  같은 꼴로 적히는 look 문제(사람의 설정이나 테마가 잘못됨)는 레이아웃이 적용된 뒤의 일이라 경고로 보이고
  설치는 키 추가까지 이어 간다(`lookProblem`). 줄의 모든 부분이 Herdr의 look 문제 여섯 꼴 중 하나일 때만 look으로
  보고, 모르는 꼴은 거절로 본다. 반대로 틀리면 적용되지 않은 레이아웃을 됐다고 말하기 때문이다. serde의
  `at line N column M` 꼬리로는 가를 수 없다: 깨진 테마 파일의 줄에도 붙는다. 값은 Rust의 `{:?}`로 인용되어,
  따옴표 안의 `; `는 값의 것이다(`lookParts`, 따옴표가 닫히지 않으면 거절로 본다). look 줄은 같은 전환의 거절을
  덮어쓰므로, 경고는 Git panel이 안 보이면 고친 뒤 다시 돌리라고 말한다. 레이아웃 자신의 look(theme, colors,
  font_size 등)이 사람의 설정보다 앞서고 `workbench.json`은 설치마다 main에서 다시 만들므로, 경고는
  `layouts/main.json`의 look 설정도 보라고 말한다.
- `workbench` 레이아웃은 복제본이라 Herdr의 `main` 변경을 따라가지 않는다. Herdr를 업데이트한 뒤에는
  `node install.mjs`를 다시 돌린다.
- `cmd-k`는 mod 명령이 아니다. 숨은 사본은 명령을 받지 못하고, 숨은 부모를 보이며 stack의 자식을
  고르는 앱 명령이 없다. 그래서 키가 Launcher(`mod.open:workbench-commit`)를 열고, Launcher가 Workbench의
  1×1 팝업(`view: "open-commit-panel"`)을 연다. 그 사본이 `layout.select`와 `layout.show`를 부르고
  `commit-focus` 사건을 보낸 뒤 스스로 닫는다. mod는 `focusable`이지만 Herdr는 `pane.go`에만 키를 넘기고
  블록을 보이는 것으로는 넘기지 않으므로, 패널이 그 사건을 자기 타이머에서 받아 목록에 스스로 포커스를
  준다. 팝업은 `init`에서 바로 닫히므로 포커스는 그 뒤 패널의 타이머에서 간다. 사건의 space로 받는 패널을
  그 창의 것으로 좁힌다. 다른 창의 패널이 받으면 그 창 터미널의 키를 가져간다.
- `cmd-shift-v`는 mod 명령 `workbench.vcs-ops`다. 명령은 보이는 사본 모두에 가므로, 받을 사본은
  `vcs-ops.js`의 `takesVcsOps`가 고른다: Commit panel이 보이면 Commit panel, 아니면 Log panel.
  그 사본이 VCS Operations popup의 주인이 되어 고른 항목을 자기 일로 실행한다. 둘 다 숨어
  있으면(Files panel만 보일 때) 받을 사본이 없어 아무 일도 없다. 콘솔 뒤의 Log panel도 숨은 것이라
  받지 않는다: 콘솔이 앞이고 Commit panel이 없으면 로그 탭을 고르거나 Commit panel을 연 뒤 쓴다.
  `ctrl-v`는 터미널의 붙여넣기와 겹쳐 쓰지 않는다.
- `cmd-shift-n`은 mod 명령 `workbench.new-worktree`이고 `cmd-shift-v`와 같은 길로 간다: 받을 사본은
  `takesVcsOps`가 고르고, 그 사본이 팝업 없이 VCS Operations popup의 New Worktree…를 바로 실행한다
  (`vcs-ops.js` `VCS_COMMANDS`가 명령과 항목을 잇고, `vcs-ops.test.mjs`가 `keys.json`의 `workbench.*` 명령이
  모두 거기 있는지 본다). 쓰기를 맡을 주인(owner)과 저장소 쓰기 잠금이 그대로 있기 때문이다. 대상 저장소는
  팝업 항목과 같이 `vcs-ops.js` `actingRepo`가 정한다: Commit panel은 포커스 옮김을 받아들인 뒤(`settled()`)에만
  자기 저장소를 내준다. 그 전에 누르면 떠난 저장소 대신 아무것도 열지 않는다. 대가로
  `workbench` 레이아웃에서만 동작한다: 다른 레이아웃에는 받을 사본이 없다. 사람이 이미 묶은
  `cmd-shift-n`(예: `global`의 다른 동작)은 다른 키와 같이 설치가 덮지 않는다.

## 4. 동작 규칙과 이유

### 커밋

- **체크한 파일만 커밋한다.** git의 스테이징 상태는 보지 않는다. 체크한 파일 가운데 추적하지
  않는 것은 먼저 `add --intent-to-add`로 알리고, `commit --only -m <메시지> -- <경로들>`로
  커밋한다. 체크하지 않은 파일의 스테이징은 커밋 뒤에도 그대로다.
- 메시지는 인자로 넘긴다. `exec`에는 stdin이 없고, 원격 기계에 파일을 쓸 수 없다.
- 메시지를 넣는 커밋은 모두 `--cleanup=whitespace`다(커밋, 메시지 편집, 스쿼시, 진행 중 동작의
  Continue). 사람이 쓴 `#` 줄(이슈 번호 등)이 사용자의 `commit.cleanup` 설정과 상관없이 그대로 남는다.
- 커밋 훅은 그대로 돈다. 훅이 몇 분 걸릴 수 있으므로 커밋의 시간 한도는 플랫폼 최대인
  10분이다. git이 커밋을 거부하면 이번 커밋이 더한 `--intent-to-add`만 되돌린다.
- **Amend**는 마지막 커밋만 고친다. 켜면 빈 입력란에 마지막 메시지를 채우고, 마지막 커밋이
  이미 원격에 있으면 다음 푸시가 강제 푸시가 된다고 알린다. 체크한 파일이 없으면 메시지만
  고친다. 커밋이 없는 저장소에서는 꺼져 있다. 켜진 동안 버튼은 `Amend Commit`과
  `Amend Commit and Push…`이고, 목록 맨 아래에 HEAD 커밋의 파일 묶음(Last commit group)이 붙는다.
  묶음은 `git-show.js`의 `readLastCommit`으로 읽는다. 읽기마다 HEAD의 해시만 묻고, HEAD가
  움직였을 때만 파일을 다시 읽는다. 묶음의 파일에는 체크박스가 없어서 커밋과 Rollback의 대상이
  아니고, Diff는 그 커밋과 첫 부모의 차이다. Amend가 꺼지면(끄기, 커밋 성공, 패널이 다른
  저장소로 옮겨 감) 묶음도 사라진다.
- **충돌 파일이 있는 동안에는 아무것도 커밋하지 않는다.** `commit()`이 커밋 직전에 상태를 다시
  읽고, 충돌 경로가 하나라도 있으면 이유와 함께 돌려준다(Amend 포함). 화면이 버튼을 끄는 것만으로는
  다른 사본이나 스크립트의 길을 막지 못하고, 충돌 표시(`<<<<<<<`)가 든 파일이 그대로 커밋되면
  revert는 그 커밋으로 끝나 버리기 때문이다.
- **진행 중의 커밋은 그 동작을 잇는다.** Operation in progress가 있으면 커밋 버튼은 체크한 다른
  변경을 `add`한 뒤 Continue를 부른다. 동작이 스테이징한 파일(merge가 들여온 파일, 해결한 파일)은
  체크된 채 잠긴다. Amend는 진행 중에 꺼진다. 메시지 칸은 그 동작의 기본 메시지(`MERGE_MSG`의
  주석 줄을 뺀 것)로 채우되 이미 쓴 글은 덮지 않는다.
- **Commit and Push…**는 커밋이 성공했을 때만 Push dialog를 연다.
- **푸시**는 창이 보여 준 계획대로만 나간다. 패널이 `git push` 직전에 계획을 다시 읽고,
  브랜치·원격·대상·맨 위 커밋 중 하나라도 다르면 푸시하지 않고 새 계획을 보여 준다.
- **Force Push**는 언제나 `--force-with-lease=refs/heads/<대상>:<마지막으로 본 해시>`다. 옵션
  없는 `--force`, `-f`, `+refspec`은 `git-push.js` 어디에서도 만들지 않는다. 현재 브랜치나
  대상 브랜치의 이름이 `main`·`master`(Protected branch)면 Force Push는 꺼진다.
- push와 fetch는 `GIT_TERMINAL_PROMPT=0`으로 돈다. 자격 증명을 물을 곳이 없으므로, 묻는
  원격에서는 기다리지 않고 git의 오류로 실패한다.
- 브랜치와 원격의 이름은 `--end-of-options` 뒤나 `refs/heads/…` 전체 이름으로 넘긴다. 이름이
  `-f`인 브랜치가 옵션으로 읽히지 않게 하기 위해서다. 경로는 `--literal-pathspecs`나
  `:(literal)`로 넘겨 `*.ts` 같은 이름이 다른 파일에 맞지 않게 한다.

### 읽음 표시

- **화면에 보인 내용에 붙는다.** 표시는 경로가 아니라 파일의 판이다: HEAD 쪽 해시와 모드, 작업 파일의 해시와
  모드. Diff는 줄을 읽은 그 git 명령에서 판을 함께 얻는다(`git-diff.js` `version`, `--raw`와 `--full-index`의
  `index` 줄). 누를 때 파일을 다시 읽으면, 그린 뒤 바뀐 내용이 읽은 것이 된다. Commit panel의 메뉴는 보인 줄이
  없으므로 누른 순간의 판을 읽는다.
- **지금 판도 diff로 읽는다**(`file-versions.js`). 추적하는 파일은 `diff HEAD`에 `core.bigFileThreshold=1`을 주어 줄
  없이 해시만 받는다. `git hash-object`는 인덱스를 보지 않아, 인덱스에 CRLF가 든 파일을 줄바꿈 변환 설정에서 Diff와
  다른 해시로 낸다. 그러면 읽은 파일이 곧바로 바뀐 것으로 보인다. 추적하지 않는 파일은 인덱스가 없으므로
  `hash-object`로 충분하고, 종류와 모드까지 git 별칭 하나로 한 번에 묻는다. 심볼릭 링크와 줄바꿈이 든 이름은
  Diff가 읽는 명령으로 하나씩 읽는다. 어느 것도 `.git`에 쓰지 않는다.
- **상태는 셋이다**(`read-marks.js` `readState`). 표시가 없으면 안 읽음, 두 쪽 해시와 모드가 같으면 읽음, 하나라도
  다르면 읽은 뒤 바뀜이다. 읽은 내용이 HEAD의 내용이 되었으면 표시는 할 일을 마친 것이라 지우고, 그 뒤의 변경은 안
  읽은 것이다. 읽은 내용으로 돌아온 파일은 다시 읽음이다. 목록에 없는 파일의 표시는 30일(`MARK_MS`) 동안 남는다:
  스태시했다 되돌리거나 브랜치를 오가도 읽은 것을 다시 읽지 않게 하려는 것이다.
- **앱 홈의 `read-marks.json`에 둔다.** 저장소에 매인 값이지만 저장소의 git 설정에 두지 않는다. 파일마다 하나씩이라
  많고, `.git`에 쓰면 그 저장소의 모든 폴더 감시가 깨며, 다른 기계에서는 쓸 때마다 ssh가 든다. 키는 기계와 루트의
  쌍이라 워크트리와 기계마다 따로다. 쓰는 순간의 파일에 바꿀 것만 바꾸므로(`updateText`) 두 사본이 거의 동시에
  표시해도 둘 다 남는다. Herdr가 1 MiB까지만 읽으므로 `MARKS_BYTES`를 넘으면 오래된 표시부터 버린다. 읽을 수 없는
  글이면 덮어쓰지 않고 표시가 저장되지 않았다고 알린다.
- **표시가 있고 목록에도 있는 파일만 git에 묻는다.** 표시가 없으면 git 호출이 늘지 않는다. 읽기 하나가 300 ms를
  넘으면 그 아홉 배를 쉬고 다음 것을 읽는다(`read-state.js` `SLOW`, `REST`): 표시한 큰 파일을 감시와 10초 타이머가
  부를 때마다 다시 해시하지 않게 하려는 것이다. 방금 한 표시는 쉬지 않고 읽는다. 로컬 git 2.54, 파일 20,000개
  저장소에서 추적하지 않는 파일 200개가 약 28 ms, 2,000개가 약 143 ms였고, 바뀐 파일 200개가 약 35 ms, 2,000개가 약 244 ms,
  100 MB 파일 하나가 약 0.3초, 1 GB 파일 하나가 약 2.8초였다.
- **모르는 것을 읽음으로 그리지 않는다.** 판을 읽지 못한 파일은 앞서 보인 상태를 지키고, 오류 띠를 띄우지 않는다.
  서브모듈, 안에 저장소가 든 추적하지 않는 폴더, 읽을 권한이 없는 파일은 판을 말할 수 없어 표시할 수 없다.
- **마지막 변경 뒤의 누름은 말한 대로 간다.** 갈 파일을 첫 누름에서 정해 둔다(`view-diff.js` `end`). 두 누름
  사이에 다른 표시가 바뀌어도 줄에 적힌 파일로 간다. 보인 판이 바뀌면 줄도 사라진다. 잘린 diff는 끝을 보인 것이
  아니므로 이 길로 표시하지 않는다.

### Rollback snapshot과 Restore

Rollback은 Rollback dialog의 버튼으로만 실행되고, 쓰기 전에 버릴 파일들을 Rollback snapshot으로
남긴다([ADR 0002](adr/0002-rollback-snapshots-in-a-private-ref.md)).

- **숨은 ref.** 기록은 커밋 객체다. 첫 부모는 그때의 HEAD이고, 트리는 HEAD에 되돌릴 경로들의
  작업 트리 상태를 얹은 것이다. 그래서 기록과 첫 부모의 차이가 곧 버린 변경이다. 기록은
  `refs/git-tools/rollback`의 reflog에 쌓인다. 브랜치나 태그가 아니어서 Commit list, Branch
  tree, push에 나오지 않는다. 목록은 최근 50개를 첫 부모와의 차이로 읽는다
  (`--diff-merges=first-parent`, git 2.31 이상).
- **두 번째 부모는 스테이징이다.** 같은 HEAD 위의 커밋이고, 트리는 HEAD에 되돌릴 경로들의 인덱스
  항목(stage 0)을 얹은 것이다. 스테이징된 삭제는 그 트리에도 없다. 충돌 중이던 경로(stage 1~3)는
  트리에 담을 수 없어 HEAD의 것으로 두고, 기록 메시지 끝에 `Conflict: <경로의 JSON 문자열>` 줄로
  싣는다. 커밋이 없는 저장소의 기록에는 부모가 없고 인덱스도 담지 않는다.
- **`git add -N`으로 알리기만 한 경로(intent-to-add)는 따로 싣는다.** 그 항목은 `ls-files -s`에서
  빈 파일을 스테이징한 것처럼 보인다. 그대로 담으면 Restore가 빈 내용을 실제로 스테이징하고,
  그 뒤 경로 없는 `git commit`이 빈 파일을 커밋한다. 그래서 실제 인덱스의 `diff-files --raw`에서
  상태가 `A`인 경로(git이 실제로 담은 항목은 이 상태가 될 수 없다)를 두 번째 부모 트리에서 빼고,
  충돌 줄 다음에 `Intent: <경로의 JSON 문자열>` 줄로 싣는다. 이 줄을 모르는 읽기는 그 경로를
  스테이징 없이 되살리므로 빈 내용이 스테이징되지 않는다.
- **기록을 만들지 못하면 Rollback하지 않는다.** 되돌릴 것이 없으면 기록도 만들지 않는다.
- **임시 인덱스는 사본마다 따로다.** 기록은 `GIT_INDEX_FILE`을 `<git 폴더>/git-tools-rollback-index-<id>`로
  두고 만들어서 실제 인덱스와 작업 트리를 건드리지 않는다. `<id>`는 Commit panel 사본이
  `localStorage`에 한 번 만들어 두는 16진 20자리다. 비교 탭의 Get과 Commit details의 Get from
  Revision은 앱 하나에 하나인 id(`appCopyId`, 공유 값 `workbench.copy`)를 쓴다. 탭 화면은 props가 열
  때마다 달라(위 "패널이 따르는 저장소"의 열쇠) `localStorage`의 id도 열 때마다 새로 생기고, id마다 파일이 하나씩
  남기 때문이다. 같은 앱의 사본은 같은 파일을 쓰기 잠금 아래서 번갈아 쓴다. 쓰기 잠금은 한 Herdr 앱 안에서만 줄을
  세우므로, 파일 이름이 하나면 다른 앱의 사본이 단계 사이에 같은 파일을 써서 틀린 트리가
  기록될 수 있다. 식별자가 없거나 16진이 아니면 기록도 Restore도 하지 않는다.
- 임시 인덱스는 끝나면 비운다. git만으로는 파일을 지울 수 없으므로, 그 저장소에서 Rollback이나
  Restore를 한 식별자마다 작은 파일 하나가 남는다.
- 만든 트리는 되돌릴 경로 밖이 HEAD와 같아야 한다. 다르면 기록도 Rollback도 하지 않는다.
- **Restore는 파일과 스테이징을 되살린다.** 수정됐던 파일은 그 내용으로, 삭제됐던 파일은 다시
  없는 상태로, 추가됐던 파일은 다시 있는 상태로 돌아온다. 그다음 되살린 경로의 인덱스 항목을 두
  번째 부모의 것으로 돌린다. 스테이징을 되살리는 것은 Rollback이 파일과 함께 스테이징도 HEAD로
  돌리기 때문이고, 되살린 뒤 `git status`가 Rollback 직전과 같아야 다음 커밋이 사람이 고른 그대로
  나가기 때문이다. 인덱스는 지금 HEAD의 항목(HEAD에 없는 경로는 항목 없음)일 때만, 그리고 기록의
  스테이징이 그때의 HEAD와 다를 때만 쓴다. 그사이 다른 내용을 스테이징했거나 충돌 중이던
  경로는 파일만 되살리고 인덱스를 그대로 둔 채 "스테이징만 못 되살린 경로"로 이유와 함께 알린다.
  `Intent:` 줄의 경로는 `add -N -f`로 다시 알린다(`.gitignore`에 걸린 파일도 `-f`로 알렸을 수
  있다). 인덱스 쓰기는 묶음마다 한 호출이고 한 호출은 전부 쓰거나 아무것도 쓰지 않는다. 인덱스
  읽기나 쓰기가 실패하면 그 묶음과 뒤 묶음의 경로를 "스테이징하기 전에 git이 실패했다"는 이유로
  같은 단락에 적고, 결과는 실패로 git의 글을 마지막 줄에 붙인다(git이 아무 글 없이 실패하면, 예를
  들어 시간 한도로 끊기면, 그 자리에 모듈의 대체 문구를 두고, 다른 모듈 문장처럼 화면의 언어로
  짓는다). 파일은 되살린 그대로다. 결과를
  오류 띠가 아니라 결과 줄로 보이는 것은 무엇이 되살아났는지가 그 결과의 요점이기 때문이다.
  두 번째 부모가 없는 기록(스테이징을 담기 전의 꼴, 커밋 없는 저장소의 기록)은 인덱스를 바꾸지
  않아서, 추가됐던 파일은 추적하지 않는 파일로 돌아온다. 기록은 Restore 뒤에도 남고, Restore는
  새 기록을 만들지 않는다.
- **스테이징만 바뀌었던 파일도 기록의 파일이다.** 작업 파일은 HEAD와 같고 스테이징한 내용만 다른
  파일(스테이징한 뒤 작업 파일을 되돌린 것, 스테이징한 새 파일을 디스크에서 지운 것)은 기록의
  트리가 첫 부모와 같아 첫 부모 대비 목록에 나오지 않는다. 그래서 목록은 두 번째 부모의 변경도
  읽어(두 번째 부모는 같은 HEAD 위의 커밋이라 `git log --no-walk` 한 번이면 된다) 빠진 경로를
  더한다. 그런 파일의 Diff는 기록이 아니라 두 번째 부모의 변경을 보인다. Restore는 그런 경로에
  파일을 쓰지 않고 스테이징만 되살리며, 다른 경로처럼 작업 파일이 그사이 바뀌었으면 건너뛴다.
  HEAD에 없는 경로(지운 새 파일)는 HEAD와의 diff가 추적하지 않는 파일을 보지 못해서, 그 자리에
  무엇이든 생겼으면 추가됐던 파일처럼 자리가 차 있다는 이유로 건너뛴다.
- **그사이 바뀐 것은 덮지 않는다.** 경로마다 처음 맞는 이유로 건너뛰고 그 이유를 알린다: 이
  기록에 없는 경로, `assume-unchanged`나 `skip-worktree` 표시, 지금 HEAD의 내용이 기록의 부모와
  다름, 추가됐던 파일을 git이 지금 추적함, 수정·삭제됐던 파일의 작업 트리가 HEAD와 다름, 추가됐던
  파일 자리에 무언가 있음, git이 쓰다 실패해 파일이 HEAD와도 기록과도 다름. 건너뛴 경로는
  인덱스도 그대로다. 이와 따로, 파일은 되살렸지만 스테이징만 못 되살린 경로(지금 다른 내용이
  스테이징됨, 충돌 중이던 경로)를 결과의 다른 단락에 적는다.
- **되살린 것으로 세는 경우.** 추가됐던 파일 자리에 git이 기록과 같게 기록할 파일이 이미 있으면
  쓰지 않고 되살린 것으로 센다. "Delete local copies of added files"를 끄고 롤백하면 새 파일이
  디스크에 그대로 남기 때문이다.
- 무엇이 같은 자리인지는 디스크가 정한다. 대소문자나 유니코드 형태만 다른 이름을 맞혀 보지
  않고, 있는 것을 덮지 않는 방식(`--force` 없는 `checkout-index`)으로 써서 git이 거부하게 한다.
- 보관은 git의 reflog 정리를 따른다. ref가 더 가리키지 않는 기록은 기본 30일 뒤 gc 때 사라지고,
  가장 최근 기록은 ref가 가리키는 동안 남는다. mod는 기록을 지우지 않는다.

### 지운 브랜치의 Restore

- Delete는 로컬 브랜치만 한다. 다른 로컬 브랜치, 원격 브랜치, 태그, HEAD 어디에도 없는 커밋이
  있으면 그 수를 알리고 확인을 받은 뒤에 지운다.
- **지우기 전에 저장소에 기록한다**([ADR 0003](adr/0003-deleted-branches-in-a-reflog.md)). 숨은 ref
  `refs/git-tools/deleted-branches`를 그 브랜치의 커밋으로 옮겨 reflog에 이름과 추적 정보를 남기고,
  곧바로 HEAD 역사의 뿌리 커밋으로 되돌려 세운다. 지운 커밋은 그 reflog에만 남아서
  `git log --all`, 브랜치 목록, 태그 목록에 나오지 않는다. 기록하지 못하면 지우지 않는다. 기록은
  저장소 안에 있으므로 다른 worktree와 그 저장소를 연 다른 Herdr에서도 같은 목록이 보인다.
- **지우기의 실패 답은 결과가 아니다**(`deleteBranch`). git은 지웠는데 답만 사라질 수 있어, 실패면 그
  브랜치 ref를 다시 읽는다. 없으면 여느 삭제처럼 `deleted`를 돌려줘 Restore 알림이 이 브랜치를 가리킨다.
  있으면 git의 실패 그대로다. 다시 읽기도 실패하면 git의 실패에 `changed`와 기록한 것(`deleted`)을 붙여
  화면들이 저장소를 다시 읽는다.
- **다른 worktree가 체크아웃한 브랜치는 기록하기 전에 거부한다**(`for-each-ref`의
  `%(worktreepath)`, git 2.23 이상). git이 `branch -D`를 거부할 브랜치를 기록해 두면, 그 브랜치가
  움직였을 때 지운 적 없는 브랜치가 목록에 나오기 때문이다. 화면은 이 거부를 띠 대신 Delete Branch
  대화상자의 worktree 질문으로 바꾼다.
- **그 worktree는 지우지 않고 분리된 HEAD로 바꾼 뒤 브랜치만 지운다**(`git-worktree-detach.js`).
  그 worktree의 HEAD만 지금 커밋으로 떼어(`git -C <path> update-ref`), 바뀐 파일·staged 변경·추적 안 한 파일과
  준비된 커밋 메시지(`merge --squash` 뒤의 `SQUASH_MSG`)가 그대로 남는다. worktree 폴더를 치우는 일은 Herdr의 worktree 제거가 맡는다. 폴더를 지우면
  status에 안 보이는 것(색인 표시, 무시 폴더 안의 다른 저장소, 진행 중 작업의 autostash)까지 되돌릴 수
  없게 사라지는데, 그것을 다 찾아 거부하는 검사는 끝이 없기 때문이다.
- **묻기 전에 쓰기 없이 다 읽고, 질문은 하나다.** `worktree list --porcelain -z`로
  `refs/heads/<name>`을 가진 worktree(줄바꿈 든 경로도 그대로), 그 폴더에서 `git -C <path> rev-parse
  --path-format=absolute --git-common-dir --absolute-git-dir --symbolic-full-name HEAD`(공통 git 폴더가 요청한 저장소와
  같고 HEAD가 그 브랜치인지: 링크 연결이 끊긴 폴더에서 바깥 저장소를 분리하지 않게), 병합 안 된 커밋 수.
  쓰기도 그 폴더에서 한다(`inFolder`): git 폴더를 `--git-dir`로 주면 git은 자기를 시작한 폴더를 worktree로 보고,
  상대 경로인 `core.hooksPath`의 훅을 건너뛴다.
  질문은 본문과, 병합 안 된 커밋이 있으면 그 한 줄(복원 기록이 남는다), 버튼은 Detach and Delete 하나다.
- **거부는 띠로만, 이유와 함께**: 같은 브랜치를 둔 worktree가 둘 이상(하나를 떼어도 브랜치를 못
  지운다), 폴더가 없음(`branches.worktreeMissing`)과 들어갈 수 없음(`branches.worktreeUnreachable`,
  git의 말 그대로)을 갈라서(`ASK_IN_C`로 읽은 git의 `cannot change to` 문구, `missingFolder`), 그
  폴더의 git이 그 worktree의 그 브랜치가 아님(`branches.worktreeNotThere`), 그 기계의 Herdr 터미널(자기
  폴더나 포그라운드 프로세스의 폴더)이 들어가 있는 worktree. 터미널은 space에 있으면 그 space 이름을,
  아니면 터미널을 끝내거나 나가라고 말한다. 분리한 뒤 그 안의 에이전트가 커밋하면 어느 브랜치에도 없는
  커밋이 쌓이기 때문이다. 터미널 위치는 git 읽기가 다 끝난 뒤에 읽고, 버튼을 누른 뒤에는 쓰기 바로 앞에
  한 번 더 읽는다(마지막 git 읽기 동안 들어간 터미널도 보게). space는 mod가 대신 닫지 않는다.
  주 worktree와 잠긴 worktree는 거부하지 않는다. 분리는 폴더를 옮기거나 지우지 않아서다.
- **읽은 대상은 물은 사본이 갖고, 대화상자는 그 번호만 돌려보낸다**(`asked-deletes.js`). 요청과
  답은 공유 값이라 잘릴 수 있어(`shareAnswer`) 경로를 실어 보내면 다른 곳을 바꿀 수 있다. 번호가
  없거나 모르는 요청은 다른 삭제로 떨어지지 않고 거절한다. 버튼을 누르면 그 사본이 저장소와 그
  worktree(기계·경로 키) 두 쓰기 잠금을 잡고 다 다시 읽는다. 브랜치가 옮겨 갔거나, 병합 안 된 커밋
  수가 보인 것과 다르거나, 거부 조건이 생겼으면 아무것도 바꾸지 않고 띠로 이유를 알린다. 그다음
  분리, 그다음 브랜치를 기록하고 지운다. 병합 안 된 커밋은 이미 물었으니 다시 묻지 않는다.
- **분리는 HEAD가 아직 `refs/heads/<name>`을 가리킬 때만 쓴다.** 마지막 읽기와 쓰기 사이에 다른 git
  클라이언트가 그 worktree를 다른 브랜치로 바꾸면, 조건 없는 `switch --detach`는 그 브랜치를 떼고
  물은 브랜치를 지운다. git은 symbolic ref를 확인하면서 같은 트랜잭션에서 바꾸지 못하므로(같은 ref를 두
  번 쓰는 트랜잭션은 거절) `update-ref --stdin` 한 번에 트랜잭션 셋을 둔다: HEAD를 그 브랜치에서
  mod의 ref(`refs/git-tools/detaching/<name>`, 그 커밋)로 옮기며 옛 대상을 확인하고, HEAD를 그 커밋에
  떼고, 그 ref를 지운다. 두 번째 트랜잭션은 브랜치 끝이 아직 마지막으로 읽은 커밋인지도 확인한다
  (`verify`, 첫 트랜잭션에 두면 git이 HEAD의 대상을 두 번 쓴다고 거절한다). 그 사이에 다른 클라이언트가
  그 브랜치에 커밋했으면 HEAD를 브랜치로 되돌리고 아무것도 지우지 않고 `branches.worktreeNewCommits`로
  멈춘다: 옛 커밋에서 떼고 새 끝을 가진 브랜치를 지우지 않게. 확인하는 커밋은 브랜치 끝을 병합 안 된 커밋을
  세기 전에 한 번 읽은 것이고(`inspect`의 `oid`), 그 커밋으로 세고 같은 커밋으로 떼고 지운다. 따로
  읽으면 세기와 분리 사이의 커밋이 확인할 끝이 되어, 물은 수보다 많은 커밋을 가진 브랜치를 지운다.
  `symref-delete`로 HEAD를 지웠다 만드는 길은 HEAD의 reflog까지 지워서 쓰지
  않는다. exec에 stdin이 없어 트랜잭션은 변수에 담아 셸 별칭(`alias.gittools-detach`)으로 넘긴다.
  `symref-update`는 git 2.46부터라 더 낮은 git은 그 줄에서 멈추고 아무것도 바꾸지 않는다
  (`branches.detachNeedsGit`). 답이 어떻든 HEAD를 다시 읽는다: 분리돼 있으면 그대로 가고, mod의 ref에
  있으면 브랜치로 되돌리고, 다른 브랜치면 `branches.worktreeMoved`다.
- **git의 확실한 거절과 사라진 답을 가른다**(`detachHead`의 `done`). `update-ref --stdin`은 끝낸 트랜잭션마다
  `commit: ok`를 적고, 거절하면 128로 끝난다. 떼는 트랜잭션 전에 거절됐는데 HEAD가 분리돼 있으면 다른
  클라이언트가 뗀 것이라 브랜치를 지우지 않고 `branches.worktreeMoved`로 멈춘다. 128이 아닌 실패는 git이 무엇을
  했는지 말해 주지 않으므로 다시 읽은 HEAD를 믿는다.
- **분리가 어디서 끝났는지 모르거나 되돌리지 못하면 그렇게 알린다.** 되돌린 뒤에도 HEAD가 mod의 ref에 있으면
  되돌리는 법과 함께 `branches.detachStuck`, 쓴 뒤 HEAD를 읽지 못하면 `branches.detachUnread`이고, 둘 다
  "changed"를 붙이고 브랜치는 지우지 않는다. git이 첫 트랜잭션부터 거절했으면 HEAD를 읽지 못해도 바뀐 것이
  없으므로 `branches.detachFailed`다.
- **진행 중인 merge·cherry-pick·revert는 분리 전에 거부한다**(`branches.worktreeOperation`,
  `readOperation`). ref만 쓰는 분리는 git이 거부하지 않아 `MERGE_HEAD` 등이 남고, 그 Continue가 브랜치가
  아니라 분리된 HEAD에 커밋하기 때문이다. rebase는 이미 HEAD가 분리돼 있어 여기 닿지 않는다.
  그 worktree의 git 폴더 경로에 줄바꿈이 있으면 진행 중 작업을 확실히 읽지 못해(`readOperation`은 git이
  준 경로를 줄로 나눈다) 거부한다(`branches.worktreeOperationUnread`).
- **git이 분리를 거부하면 그 이유를 그대로 띠로 보이고 아무것도 바꾸지 않는다**
  (`branches.detachFailed`). 분리 뒤 삭제의 실패 답은 결과가 아니다(git은 지웠는데 답만 사라질 수
  있다). 그 worktree의 HEAD와 브랜치 ref를 다시 읽어, 브랜치가 없으면 성공, 분리됐고 브랜치가 남았으면
  "changed"와 함께 그 브랜치를 다시 체크아웃하면 되돌린다고 알리고(`branches.detachedNotDeleted`), 어느
  쪽이든 읽지 못하면 결과를 모른다고 알린다(`branches.detachUnknown`). 되돌리는 법은 명령이 아니라
  브랜치 이름으로 말한다: `topic/$v` 같은 이름을 셸 명령에 넣으면 셸이 풀어 버린다.
- **분리 뒤 삭제는 브랜치가 아직 그 커밋일 때만 지운다**(`deleteBranch`의 `at`). `verify`의 잠금은
  분리 트랜잭션이 끝나면 풀려, 이름으로 지우는 `git branch -D`는 그 뒤에 들어온 새 끝을 지우고 분리된
  worktree와 Restore 기록은 옛 커밋을 가리키게 된다. 그래서 기록 전에 브랜치가 그 커밋인지 보고(아니면
  기록하지 않고 거절), `update-ref -d refs/heads/<name> <oid>` 한 트랜잭션으로 지운 뒤
  `branch.<name>` 설정 절을 지운다(`branch -D`처럼 절이 남아도 경고만). 브랜치가 움직였으면 지우지
  않고 `branches.detachedNotDeleted`로 알린다. 보통의 Delete는 그대로 `branch -D`다.
- **바뀐 것은 그 worktree의 HEAD라, 그 잠금을 푼 뒤 그 루트에도 "changed"를 알린다**(분리만 되고 삭제가
  실패한 경우도). `serveRequest`는 요청한 저장소에만 알려, 그 worktree를 보는 Push 대화상자가 옛
  브랜치를 보인다. 실패 답을 받은 대화상자는 Close만 남긴다: 주인이 질문을 먼저 꺼내 쓰므로 다시 눌러도
  `askAgain`뿐이다.
- **결과는 그 사본이 알린다.** 실패는 띠나 알림으로, 성공은 Log panel이 그 저장소를 보고 있으면
  Restore 알림으로(`noteDeleted`가 true), 아니면 알림으로 알린다. Restore 알림이 없는 주인(VCS widget
  블록, Status bar, Commit panel)과, Esc로 대화상자가 먼저 닫힌 뒤 Log panel이 다른 저장소로 옮긴
  경우에도 결과가 보인다. 이 길의 git 호출은 모두 패널 시계(`wait`)를 받은 git 러너로 가서, 답이 오지
  않는 exec도 잠금을 쥔 채 멈추지 않는다.
- **기록이 중간에 실패하면 ref를 세워 둘 커밋으로 되돌린다.** ref가 비켜 선 커밋(부모 없는
  `git-tools: deleted-branches`)에 남으면 `git log --all`에 보이기 때문이다. 그다음 실패를 알리고
  지우지 않는다.
- 되살리는 길은 둘이다. 지운 직후 Log panel 아래 알림 줄의 Restore는 그 Log panel 사본이
  마지막으로 지운 하나를 되살린다. Branch tree 툴바의 Deleted Branches dialog는 reflog를 최신순으로
  50개까지 읽어 여러 개를 골라 되살린다. 같은 이름·같은 해시는 한 줄이고, 같은 이름의 브랜치가
  지금 같은 커밋에 있으면 목록에서 빠지며, 다른 커밋에 있으면 고를 수 없게 이유와 함께 보인다.
  창에서 되살린 브랜치가 알림 줄의 브랜치면 알림 줄도 지운다.
- 되살리기는 `update-ref refs/heads/<이름> <해시> ""`를 쓴다. 빈 옛 값은 "없을 때만"을 뜻하므로
  같은 이름이 생겼으면 덮지 않는다. `git branch`는 `-f` 같은 이름을 거부하므로 쓰지 않는다. 여러
  개를 되살릴 때 하나가 실패해도 나머지는 계속한다.
- 추적 브랜치는 `branch -D` 전에 읽어 두었다가 `branch.<이름>.remote`와 `.merge`로 되돌린다.
  체크아웃은 하지 않는다. 여러 개를 되살릴 때 되살렸는지는 `update-ref`의 결과로 가른다.
  브랜치는 만들었는데 추적 설정만 실패하면 되살린 수에 넣고 "추적 브랜치 없이 복원한 브랜치"
  단락에 git의 글과 함께 적는다. 브랜치가 있는지로 가르면 "같은 이름이 지금 있다"로 잘못
  알리고, 목록에서도 빠져 추적이 빠진 것을 알 길이 없기 때문이다. Deleted Branches dialog는 이
  결과도 오류 띠가 아니라 결과 줄로 보인다.
- 보관은 git의 reflog 정리를 따른다. ref가 더 닿지 않는 커밋이라 `gc.reflogExpireUnreachable`(기본
  30일) 뒤 gc가 돌 때 사라진다. mod는 기록을 지우지 않고 저장소 설정을 바꾸지 않는다.

### git 동작의 공통 바탕

- **동작 모듈 하나**(`git-operation.js`)가 Operation in progress를 읽고, merge·rebase·체크아웃하고
  리베이스·cherry-pick·revert와 Continue·Abort·Skip을 실행한다. 결과는 한 꼴이다(`outcome`):
  `done`(끝남), `stopped`(충돌이나 편집 중단으로 멈춤, 뒤의 진행 중 상태 포함), `empty`(빈
  cherry-pick·revert), `refused`(로컬 변경이 막음, 막는 파일 `blocked`와 다시 돌릴 `request`),
  `failed`(그 밖, git의 글). pull·업데이트(`git-remote.js`)와 다시 쓰기(`git-rewrite.js`)도 같은 꼴로
  돌려준다. 동작별 git의 차이(종료 코드, 상태 파일, 편집기, sequencer)는 모두 이 뒤에 숨는다.
- **git의 문구로 판단하지 않는다.** git의 출력은 사용자의 로캘로 나온다. 끝났는지, 멈췄는지,
  무엇이 막았는지는 종료 코드, 상태 파일, `status --porcelain=v2`, 실행 전후의 HEAD로 가른다(`settle`).
  종료 코드만으로는 알 수 없다: 빈 cherry-pick은 충돌 없는 exit 1이고, `rebase -i`의 edit은 exit 0으로
  멈춘다. git의 글은 보여 주기만 한다.
  예외는 저장소 밖인지와 폴더가 없는지 둘이다. 둘 다 종료 코드로 갈리지 않아(다른 실패도 128) git의 글로만 알 수
  있으므로, 그 읽기(`git-root.js` `repoRoot`, 저장소 밖인지는 Files panel의 `repoOf`도)는 `LC_ALL=C`(`ASK_IN_C`)로
  물어 글이 늘 영어로 오게 한다.
  번역이 있는 git(Homebrew 등)은 한국어 로캘에서 "깃 저장소가 아닙니다"라고 답해, 영어 글만 보면 오류 띠가 뜬다.
- **없는 폴더는 오류가 아니라 안내다.** 지운 worktree처럼 따라가는 폴더가 없으면 Log panel과 Commit panel은
  저장소 밖과 같은 자리에 "<폴더> 폴더가 더 이상 없습니다"를 보인다(Files panel과 같은 말). 없는 폴더에서 띄운
  프로그램은 시작하지도 못하고, 그때 herdr의 `exec`는 "cannot run env"처럼 프로그램 이름만 대서 프로그램이
  없다는 말로 읽힌다([플랫폼](herdr-mod-platform.md)). 그래서 `repoRoot`는 git을 그 폴더에서 띄우지 않고 `-C`로
  폴더를 넘겨, git이 "cannot change to '<폴더>': No such file or directory"로 답하게 한다(`missingFolder`).
  보이던 저장소의 읽기가 실패하면 Commit panel의 읽기와 Log panel의 주기 읽기는 띠를 띄우기 전에 저장소를 한 번
  더 찾는다. 보는 사이 지운 worktree도 띠가 아니라 안내로 바뀐다.
- **상태 파일**은 `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `rebase-merge`, `rebase-apply`,
  `sequencer`를 `rev-parse --absolute-git-dir --git-path …`로 찾고, git 폴더 안에서
  `git grep --no-index`로 읽는다. 그래서 연결된 worktree에서도 맞고 읽기가 `.git` 아래를 고치지
  않는다. `ORIG_HEAD`와 `AUTO_MERGE`는 지난 동작이 남긴 것일 수 있어 보지 않는다. stash 적용이
  충돌한 상태는 git이 진행 중 표시를 남기지 않으므로 "진행 중 없음 + 충돌 파일"로 읽는다.
- **편집기를 띄우지 않는다.** 이어가기와 다시 쌓기는 모두 `GIT_EDITOR=true`로 돈다.
  `merge --continue`와 `rebase --continue`는 비대화식에서도 편집기를 띄우기 때문이다. 메시지는
  mod가 인자나 변수로 넘긴다. merge의 Continue는 경로 없는 `commit -m`, cherry-pick·revert는 커밋 뒤
  sequencer가 있으면 `--continue`, rebase는 `--continue`다. 해결 결과가 비면 `--skip`으로 정리한다.
- **rebase의 Continue에서 메시지를 바꿨으면** 멈춘 자리에 따라 넘긴다. 충돌로 멈춘 pick은 그
  메시지로 커밋한 뒤 `--continue`하고, 원래 작성자와 작성 시각을 남긴다(`git commit`은
  `author-script`를 읽지 않아 `GIT_AUTHOR_*`로 넘긴다). edit으로 멈춘 커밋은 그 커밋을 amend한다
  (스테이징한 것도 함께). 멈춘 뒤 그 위에 커밋을 더 만들었으면 git의 기본 Continue로 가고 메시지는
  쓰이지 않는다. squash·fixup 멈춤과 `--apply` 방식의 멈춤은 git이 여는 편집기에 메시지를 넣는다.
- **빈 cherry-pick은 진행 중 상태를 남기지 않는다.** `--skip`으로 정리하고 알림으로 알린다.
- **원격과 주고받는 동작**(fetch, pull, 업데이트, 여기까지 푸시, 태그 푸시, 원격 편집 뒤 fetch)은 모두
  `GIT_TERMINAL_PROMPT=0`으로 돈다. 비밀번호를 칠 곳이 없으므로 묻는 원격은 기다리지 않고
  "credential helper나 SSH agent를 설정한다"는 안내, 그다음 git의 글로 실패한다. 안내가 앞에 있어야
  오류 칸·띠·알림에서 스크롤 없이 보이고, 창의 답이 글 앞부분만 남겨도 살아남는다. 선택 항목
  업데이트는 원격마다 한 번만 가져온다. 가져오기에 실패한 원격을 추적하는 다음 브랜치는 다시 fetch하지
  않고 같은 실패로 돌리며, 알림은 안내를 맨 앞에 한 번만 둔다. 시간 한도는 fetch가 5분,
  merge·rebase 단계와 푸시처럼 훅을 돌릴 수 있는 단계가 10분이다.
- **사용자의 git 설정은 그대로 둔다.** `pull.rebase`, `rebase.updateRefs`, `commit.gpgSign`, 훅은 git이
  따르는 대로 따른다. 옵션 없는 pull의 방식은 아래처럼 정해 넘긴다. 그 밖의 예외 둘: merge, rebase, pull, 프로젝트 업데이트는 `--no-autostash`로 돌아서
  사용자의 `merge.autoStash`·`rebase.autoStash`가 따로 stash하지 않는다(로컬 변경은 거절로 드러나
  Smart operation이 맡는다). 커밋 메시지의 정리는 위 "커밋"의 `--cleanup=whitespace`다.
- **옵션 없는 pull의 방식**은 `branch.<브랜치>.rebase`, 없으면 `pull.rebase`로 정한다(false가 아닌
  값은 리베이스). 둘 다 없으면 `--no-rebase`로 병합한다. 설정을 읽지 못하면(`config --get`이 "설정
  없음"인 exit 1 밖으로 실패) 병합으로 가지 않고 fetch 전에 git의 실패로 끝난다. git은 방식을 듣지 못하면 갈라진 브랜치를
  "어떻게 합칠지 지정하라"며 거절하는데, Pull 창에서 고르는 다른 원격 브랜치는 거의 늘 갈라져 있다.
  `pull.ff`는 그대로 따른다. 로컬 변경 거절의 판정과 Smart 제안이 이 방식을 따른다. 병합에만 뜻이
  있는 옵션(`--no-ff`, `--squash`, `--no-commit`)을 고른 pull은 설정과 관계없이 병합한다: git은
  설정대로 리베이스하고 그 옵션을 조용히 버리기 때문이다.
- **보이는 자리.** 진행 중 상태는 VCS widget("⚠ main 병합 중", 초록 ≫, 빨간 ■), Commit panel의 진행
  중 줄과 "충돌 병합" 노드, Log panel HEAD 줄의 "⚠ 분리된 HEAD"(rebase 중)에 같은 이름으로 보인다.
  이름은 현재 브랜치이고, 병합 대상은 `MERGE_MSG` 첫 줄의 이름(로컬 브랜치 우선)이다. ■은 확인
  창을 거친다. 터미널에서 시작한 동작도 같은 읽기로 보이고 화면의 Continue·Abort·Skip이 그대로
  쓰인다.

### 충돌 해결

- **판단과 쓰기를 나눈다.** 병합 덩어리 계산은 순수 모듈 `merge-chunks.js`, 두 창이 보일 것과 켜질
  것은 `conflicts-model.js`와 `merge-revisions-model.js`, 파일 쓰기는 `git-conflict.js`다. 창에는
  자동 테스트가 없기 때문이다.
- **"내 변경 내용"은 git의 ours(stage 2)다.** 단 rebase에서는 git의 theirs, 곧 다시 쌓는 커밋이다.
  rebase에서 ours는 다시 쌓을 바탕이라, 사람이 "내 것"이라고 여기는 쪽과 반대이기 때문이다.
- **한쪽 수락**은 그 판을 작업 파일과 인덱스에 쓴다(삭제된 쪽이면 지운다). 사람이 git이 남긴 뒤
  파일을 고쳤으면 덮어쓰기 확인을 거친다. "이미 고친 파일"은 충돌 블록마다 한쪽을 취한 글이 그
  쪽으로 취한 병합 결과와 양쪽 다 같지 않은 파일이다. 판정이 git이 아니라 `merge-chunks.js`와
  견주므로, 둘이 덩어리를 다르게 자르는 파일에서는 고치지 않았어도 한 번 더 물을 수 있다.
- **해결 되돌리기**는 git이 남긴 해결 기록을 쓴다(`update-index --unresolve` 뒤 `checkout -m`).
  충돌한 적 없는 경로에서는 git이 조용히 성공하므로 다시 읽어 거절한다.
- **모든 간단한 충돌 해결**은 간단한 덩어리(양쪽이 서로 다른 줄만 바꿈)만 있는 파일만 저장한다.
  한쪽 삭제, 이진, 진짜 충돌이 남은 파일은 그대로 둔다. 손으로 고친 파일(위 "이미 고친 파일")도
  건너뛰고, 창 아래에 "직접 수정한 파일 N개는 그대로 두었습니다"를 보인다. 한 번에 여러 파일을
  쓰는 동작이라 파일마다 묻지 않고 사람의 글을 지키는 쪽을 고른다.
- **Merge Revisions dialog의 덮어쓰기 확인.** 왼쪽·오른쪽 수락은 git이 남긴 뒤 고친 파일이면 확인을
  거친다. 변경 내용 적용, 저장 후 닫기, 그리고 ×·Esc로 닫으며 결과를 남기기는 창이 읽은 뒤 디스크의
  작업 파일이 바뀌었으면(줄 끝만 바뀐 것 포함) 확인을 거친다. 창은 열린 동안 다시 읽지 않으므로,
  그사이 터미널이나 편집기에서 고친 내용을 말없이 덮지 않으려는 것이다. 1 MiB보다 큰 파일은 읽은
  1 MiB만 견준다.
- **Merge Revisions dialog를 ×·Esc로 닫으면 결과를 작업 파일에 남긴다.** 남은 결정은 묻지 않는다. 결과가
  열 때와 다르면 패널이 그 글을 작업 파일에 쓰되 충돌은 미해결로, staging은 그대로 둔다(`conflicts-keep`).
  창이 읽은 뒤 디스크의 작업 파일이 바뀌었으면 저장과 같은 "덮어쓰기" 확인을 먼저 보이고, 덮어쓰기를
  고르면 남기고 닫으며, 취소하면 창을 그대로 둔다.
  다시 열 때 작업 파일에 충돌 표시(`<<<<<<<`·`>>>>>>>` 줄)가 없으면 그것을 결과로 삼아 이어 가고,
  있으면 세 버전에서 처음처럼 계산한다. 결과 편집이 곧 작업 파일 편집인 흐름과 같게, 닫아도 한 일이
  사라지지 않게 하려는 것이다. 바꾸지 않았으면 아무것도 쓰지 않는다.
- **확인은 창 위의 작은 카드다.** 두 충돌 창의 확인(덮어쓰기, 처리되지 않은 변경 사항)은 뒤의 창을
  그대로 그린 채 어두운 막 위에 460px 너비, 내용 높이의 카드로 그린다. 두 번째 창으로 열면 큰 창과
  같은 크기로 열리기 때문이다.
- **"승인하고 끝내기"는 창만 닫는다.** 동작을 잇는 것은 Commit panel의 커밋 버튼과 VCS widget의 ≫다.
  동작마다 이어가기 전에 할 일(메시지, 남은 커밋)이 달라서 한 길로 모은다.
- **Merge Revisions dialog의 가운데 칸은 그림이다.** Herdr 편집기는 줄 색을 칠하지 못하므로 덩어리
  색과 버튼을 직접 그린다. "결과 직접 편집"이 가운데를 색 없는 편집기로 바꾸고, 다시 누르면 고친
  글에서 그대로 남은 "같음" 덩어리를 닻으로 덩어리를 다시 나눈다. 글이 바뀐 덩어리는 해결된
  것으로 센다. 적용하면 경로순으로 다음 충돌 파일을 열고, 남은 파일이 없으면 닫는다.
- **이진으로 다루는 파일**: NUL 바이트, UTF-8이 아닌 글(`exec` 출력에 U+FFFD가 생기면 되쓸 때 바이트가
  바뀐다), `.gitattributes`에서 diff가 꺼진 파일, 링크, 서브모듈. 세 칸을 그리지 않고 수락 버튼 둘만
  보인다. 줄 끝(LF·CRLF)과 마지막 줄의 개행 유무는 결과에 보존한다.
- **결과 글을 쓰는 길.** 이 컴퓨터는 `writeTextFile`에 지금 내용을 기대값으로 넘긴다. 다른 기계는
  `exec`에 stdin이 없고 원격에 파일을 쓰는 API가 없으므로, 첫 조각은 `cp -p`로 만든 사본 위에 쓰고
  나머지를 96 KiB 조각으로 이어 쓴 뒤 `mv`로 바꾼다(Linux의 한 인자 한도는 128 KiB). 실패하면 임시
  파일을 지운다.
- 창은 2초마다 다시 읽고(터미널·편집기에서 고친 것), Workbench의 쓰기는 `changed`를 받는 즉시 다시
  읽는다. Merge Revisions dialog는 열린 동안 다시 읽지 않는다. 고른 결정을 잃기 때문이다.

### Smart operation

- **거절 판정은 mod가 한다.** 동작이 실패했고, 진행 중 상태가 생기지 않았고, HEAD가 그대로이고,
  그 동작이 건드릴 파일에 로컬 변경이 있으면 "거절"이다. git의 글을 읽지 않으려고 막는 파일을 직접
  계산한다(`git-blocked.js`).
  - merge, pull(merge 방식), cherry-pick, revert: 로컬 변경 ∩ 그 동작이 바꿀 파일. 스테이징된
    변경이 하나라도 있으면 그 파일들도 더한다(git은 무관한 스테이징에도 거절한다).
  - rebase, pull(rebase 방식), 체크아웃하고 리베이스, 다시 쌓는 히스토리 편집 6종(옛 커밋의 메시지
    편집, 커밋 삭제, 커밋 스쿼시, 대화식 리베이스, 파일 단위 추출·삭제): 추적 파일의 로컬 변경 전부.
    히스토리 편집의 stash 메시지는 `Uncommitted changes before Rebase at …`이다.
  - 픽스업·다음으로 스쿼시는 Smart 대상이 아니다. 체크한 로컬 변경을 커밋하는 동작이라 Smart가 그
    변경까지 치워 버리기 때문이다.
  - 체크아웃: 로컬 변경 ∩ 두 커밋 사이에서 다른 파일.
  - 추적하지 않는 파일은 세지 않는다. stash가 그 파일을 치우지 않기 때문이다.
  - 바꿀 파일을 읽지 못하면 판정하지 않고 git의 실패를 돌려준다. git이 비교할 것이 없다고 답한 경우(없는
    리비전, 공통 커밋 없음, upstream 없음)만 "바꿀 파일 없음"이고 스테이징된 변경만 센다. `diff`와 `log`는 이것과
    저장소를 읽지 못한 실패를 모두 exit 128로 끝내므로, 실패한 뒤에만 리비전마다 `rev-parse --verify --quiet`,
    공통 커밋은 `merge-base`로 다시 묻는다(둘 다 "없음"은 exit 1).
- **Smart 실행**은 추적 파일의 작업 트리와 스테이징을 stash에 넣고(메시지
  `Uncommitted changes before <동작> at <YYYY-MM-DD HH:MM>`), 동작하고, `stash apply --index` 뒤 drop으로
  되돌린다. `--index`가 거절되면 `--index` 없이 다시 적용한다(스테이징은 잃고 변경은 남는다). 그때는
  결과에 `unstaged`가 붙고, 화면(Smart 실행, 멈춘 Smart의 정리, 프로젝트 업데이트)이 "로컬 변경을 스테이징 없이 다시 적용했습니다" 경고 알림을 띄운다. 말없이 스테이징이
  빠지면 다음 커밋이 달라지기 때문이다.
  `--autostash`는 쓰지 않는다. 적용이 충돌하면 git이 exit 0으로 끝나고 stash를 남기기 때문이다.
  stash에 넣기가 실패하면 동작하지 않는다. 넣은 뒤 git이 stash 목록을 읽지 못해 변경이 stash에 들어갔는지
  모를 때도 동작하지 않고 실패로 끝낸다. 결과의 `kept`가 null이고(저장소가 바뀌었을 수 있음), 실패 문장
  (`smart.maybeKept`)이 "작업을 실행하지 않았다, 로컬 변경이 스태시 목록에 있을 수 있다"와 git의 원문을 함께
  말한다. 문장이 결과의 `msg`에 실려 있어 Smart 대화창, 프로젝트 업데이트, 패널의 실패 띠가 같은 말을 보인다.
  넣지 못한 것으로 읽고 동작하면 변경이 stash에 남은 채 아무도 되돌리지 않는다.
- **동작이 멈추면** stash를 그대로 두고 표식(`gittools.smart-stash`)을 남긴다. 그 동작이 어디서든
  끝나거나 중단되면 Commit panel의 다음 새로고침이 "진행 중 없음 + 표식"을 보고 되돌린다. 표식은
  `config --fixed-value --unset`으로 먼저 지운 사본만 되돌려서 같은 stash를 두 번 적용하지 않는다.
  표식이 이 worktree의 것인지는 git 폴더(`rev-parse --absolute-git-dir`)로 가리므로, 그 폴더를 읽지
  못하면 "표식 없음"이 아니라 git의 실패로 끝나고 표식과 stash는 다음 읽기까지 그대로 남는다.
  되돌리기가 충돌하면 stash는 목록에 남고 충돌은 Unstash 충돌로 Conflicts dialog에 보인다.
- **강제 체크아웃은 먼저 추적 변경 전부를 기록한다**(동작 이름 `Checkout`). `checkout --force`는 막지
  않는 파일과 스테이징한 새 파일까지 지우므로, 막는 파일만 기록하면 그 변경을 잃는다. 기록하지
  못하면 체크아웃하지 않는다.
- **목표 트리와 겹치는 추적하지 않는 파일이 있으면 강제 체크아웃을 거절한다.** 목표에 파일이 있고
  인덱스에는 없는 경로(그 경로의 폴더 자리, 그 경로 아래 포함)에 추적하지 않는 파일이 있으면
  `checkout --force`가 말없이 덮는데, 기록은 추적 파일만 담아 되살릴 수 없다. 그래서 그 경로들을
  보이고 아무것도 기록하거나 옮기지 않는다. 무시된 파일은 세지 않는다. git이 보통 체크아웃에서도 덮는
  파일이기 때문이다.

### Stash

- **실패한 파일 읽기는 다시 읽는다.** Stash 탭은 stash마다 파일 목록을 한 번 읽어 두고 쓴다. 읽기가
  실패한 stash는 다시 고르거나 목록을 새로 읽을 때 다시 읽고, 그 답이 올 때까지 앞의 오류를 보인다.
- **삭제와 팝은 번호로만 된다**(`drop <해시>`는 git이 거절한다). 그사이 번호가 바뀌었을 수 있으므로
  실행 직전에 목록을 다시 읽어 그 해시의 지금 `stash@{n}`을 찾고, 없으면 아무것도 하지 않고 이유를
  돌려준다. 적용은 해시로 바로 한다.
- **넣을 변경이 없으면** git이 exit 0으로 아무것도 만들지 않으므로, 목록이 늘었는지로 판단해
  "저장할 변경 사항이 없습니다"를 보인다. 목록이 비었다는 답은 `rev-parse -q --verify refs/stash`의
  exit 1뿐이다. 넣기 전에 목록을 읽지 못하면 아무것도 하지 않고, 넣은 뒤에 읽지 못하면 `unknown`을 붙여
  실패를 돌려준다. 그 문장(`stash.maybeMade`)은 "로컬 변경이 스태시 목록에 있을 수 있다"와 git의 원문을 함께
  말한다. 어느 쪽도 "변경 없음"이나 예전 stash의 해시가 되지 않는다.
- **줄의 브랜치는 stash 줄 글에서 읽는다.** `git stash list`의 `%gs`(`On <브랜치>: …`,
  `WIP on <브랜치>: …`)는 한국어 로캘에서도 영어다.
- `-u` stash의 추적 안 함 파일은 부모 없는 세 번째 부모 커밋에 있어, 그 커밋으로 Diff tab을 연다.
  새 브랜치로 적용은 `git stash branch`라 색인 복구와 팝이 따라온다.
- 적용·팝이 충돌하면 stash는 남고 Conflicts dialog(Unstash)가 뜬다. stash 목록은 worktree끼리
  공유되므로 Stash tab은 다른 루트의 `changed`와 10초 새로고침에서도 다시 읽는다.

### Merge, Rebase, Pull, 업데이트

- **브랜치 메뉴의 바로 실행**(병합, 리베이스, 체크아웃하고 리베이스, 체크아웃 후 업데이트, 업데이트,
  원격 브랜치의 풀 처리)은 창 없이 돈다. 병합…·리베이스…·풀… 창은 옵션을 고를 때 쓴다. 대상은
  `--end-of-options` 뒤에, 새 베이스는 `--onto=<값>`으로 넘긴다.
- 리베이스… 창에는 `--interactive`와 `--autosquash`가 없다. 편집기 없이 돌면 그냥 일반 리베이스가
  되기 때문이다. 대화식 리베이스는 커밋 리베이스 창이 한다. `--update-refs`는 git 2.38부터 있어 그보다
  오래된 git에서는 git의 오류로 실패한다(하한은 그대로 2.37).
- 원격 브랜치에서 체크아웃하고 리베이스는 로컬이 없으면 추적 브랜치를 만든 뒤 돈다. 추적 파일에
  변경이 있으면 브랜치를 만들지 않고 거절한다. 로컬이 있는지 git이 답하지 못하면(`git-branch.js`
  `hasRef`: `rev-parse --verify --quiet`의 exit 1만 "없음") 만들지 않고 git의 실패로 끝난다.
- **pull은 fetch를 먼저 따로 한다**(`fetch <원격>` 5분 뒤 `pull [옵션] --end-of-options <원격>
  refs/heads/<브랜치>` 10분). fetch 실패(자격 증명 안내 대상)를 merge 단계 실패와 git의 글 없이
  가르기 위해서다. 대가로 네트워크 왕복이 한 번 는다. 실패해도 fetch가 원격 브랜치를 옮겼을 수
  있으므로 `changed`를 알린다. 풀 창은 고른 원격 브랜치를 기계·루트·브랜치마다 기억한다.
- **현재 아닌 브랜치 업데이트**는 `fetch . <추적 ref>:refs/heads/<브랜치>`다. git이 빨리 감기가 아닌
  갱신과 어느 worktree에든 체크아웃된 브랜치를 거절한다. 체크아웃 후 업데이트는 갈라졌으면
  체크아웃도 하지 않는다. 여러 브랜치를 한 번에 업데이트할 때 현재 브랜치는 프로젝트 업데이트와
  같은 길로 가고, 충돌로 멈추면 그때처럼 Conflicts dialog를 연다. 현재 브랜치인지 git이 답하지 못하면
  현재 아닌 브랜치로 다루지 않고 fetch 전에 git의 실패로 끝난다: 현재 브랜치는 위 fetch가 거절하기
  전에 "갈라짐"·"받을 것 없음"으로 끝날 수 있다.
- **프로젝트 업데이트**는 추적 브랜치의 원격 하나만 `fetch --prune`한 뒤 현재 브랜치에 추적
  브랜치를 고른 방법(병합·리베이스)으로 반영하고, 로컬 변경은 Smart operation으로 치워 둔다. 추적하지
  않는 원격은 가져오지 않는다. 꺼진 컴퓨터를 가리키는 원격처럼 닿지 않는 원격이 하나 있어도 업데이트가
  접속 시간 제한만큼 기다리다 실패하지 않게 하기 위해서다. 로컬 브랜치를 추적하면 fetch하지 않는다.
  창은 매번 열리고 고른 방법만 기억한다. 병합 방식은 추적 브랜치의 짧은 이름(`origin/main`)을 넘겨
  git이 짓는 메시지(`Merge remote-tracking branch 'origin/main'`, 현재 브랜치가 main·master가 아니면
  ` into <브랜치>`)를 쓴다. 같은 이름의 로컬 브랜치나 태그가 그 이름을 가리면 전체 ref를 넘기고,
  그때는 메시지도 전체 ref다. 풀의 병합 메시지는 git 기본 그대로다.
  "원격 브랜치로 재설정"은 확인 뒤 같은 원격만 가져오고, 하드 전 기록을 남긴 다음 추적 브랜치로 하드
  reset한다. 추적 브랜치가 없거나 HEAD가 분리됐으면 반영하지 않고 이유를 알린다.
- 업데이트·재설정·현재 아닌 브랜치 업데이트는 브랜치가 가리키는 커밋(`rev-parse --verify --quiet`)과
  이미 들어와 있는지·빨리 감기인지(`merge-base --is-ancestor`)를 묻는다. 둘 다 "없음"·"아님"은 exit 1이고,
  그 밖의 실패(실행기 실패, 저장소를 읽지 못함)는 "추적 브랜치가 없음"이나 "갈라짐"이 아니라 git의 실패로
  끝난다. 아무것도 옮기지 않는다. 병합 메시지에 쓸 짧은 이름만은 예외로, 모르면 전체 ref를 넘긴다(같은
  커밋이고 메시지만 다르다). 조상인지 묻는 읽기는 모두 `git-branch.js` `isAncestor` 하나를 거친다(편집 판정,
  Push All up to Here, 지운 브랜치 기록도).
- **Update Info tab**은 업데이트 전후 사이의 커밋을 `log --cherry-pick --right-only <전>...<후>`로
  보이고 파일 수는 `diff --name-only`로 센다. 파일 수를 세지 못하면 0개라고 하지 않고 읽기 전체가
  실패한다(오류 띠, Refresh로 다시 읽음). Smart로 다시 돈 pull은 이 탭을 열지 않는다.

### Cherry-Pick과 Revert Commit

- 고른 커밋은 Commit list 순서(새 것부터)로 받는다. cherry-pick은 순서를 뒤집어 오래된 것부터, revert는
  그대로 새 것부터 넘긴다. git은 날짜로 정렬하지 않고 넘긴 순서대로 적용한다. `-x`는 붙이지 않고
  커밋마다 바로 커밋한다. 이미 적용된 커밋은 건너뛰고 알린다. 무엇을 알릴지는 순수 모듈
  `pick-notes.js`가 정해서, 바로 실행과 Smart dialog를 거친 실행이 같은 알림을 보인다.
- merge 커밋과 현재 브랜치에 이미 있는 커밋에서는 꺼진다. 진행 중 동작이 있으면 거절한다.
- **파일 단위**(`git-changes.js`)는 고른 파일만 바꾸는 커밋을 임시 인덱스
  `<git 폴더>/git-tools-changes-index`(쓴 뒤 비운다)로 만들고 `cherry-pick --no-commit`으로 3-way
  적용한다. 되돌리기도 "거꾸로 만든 커밋"을 cherry-pick한다. `revert -n`은 충돌하면 `REVERT_HEAD`를
  남겨 진행 중으로 보이기 때문이다. 되돌리기는 바뀐 파일만 `commit --only`로 커밋하고, 체리픽은
  커밋하지 않고 스테이징된 채 둔다(변경 목록이 없으므로 창 없이 로컬 변경으로).
- 선택한 변경 내용 되돌리기는 고른 파일에 스테이징된 변경이 있으면 시작하지 않고 그 파일 이름과 함께
  거절한다. git이 인덱스 위에 적용해서 그 스테이징이 되돌리기 커밋에 섞이기 때문이다. Smart dialog로
  이어지지 않는다.

### Reset과 하드 전 기록

- reset은 `git-reset.js`가 한다: 소프트, 혼합, 하드, 유지. 유지가 거절되면 아무것도 바뀌지 않고 git의
  글을 보인다.
- **로컬 변경을 지우는 쓰기 앞에는 기록을 남긴다**: 하드 reset(`Reset: N files`), 강제 체크아웃
  (`Checkout: N files`), 원격 브랜치로 재설정. 경로는 로컬 변경 전부(`diff HEAD`와 `diff --cached HEAD`의
  합)다. 하드 reset과 원격 브랜치로 재설정은 대상 커밋이 가진 경로와 겹치는 추적 안 함 파일(무시된
  파일 제외)도 넣는다. 하드 reset이 그 파일을 덮어쓰기 때문이다. 다른 추적 안 함 파일은 그 쓰기들이
  건드리지 않아 넣지 않는다. 기록하지 못하면 그 쓰기를 하지 않는다. 그 파일은 HEAD를 원래 자리로
  되돌린 뒤 Restore로 돌아온다.
- 기록의 첫 부모가 지금 HEAD와 다르면 Restore는 기록 전체를 `stash apply --index <기록>`으로 한 번에
  3-way 적용한다. 그런 기록은 Restore dialog에서 경로를 고를 수 없다. 꼴과 이유는
  [ADR 0002](adr/0002-rollback-snapshots-in-a-private-ref.md)에 있다.
- 그때의 HEAD에 있었고 지금 HEAD에는 없는 파일을 기록이 바꿨으면, 3-way로는 "삭제/수정" 충돌이 된다.
  그런 파일은 사본의 임시 인덱스로 그 변경을 뺀 기록을 만들어 적용하고, 기록의 작업 트리 내용을
  따로 쓴다(그때 staged였으면 그때의 인덱스대로 stage, 아니면 추적하지 않는 파일). git은
  `stash apply --index`가 충돌하면 인덱스를 되돌리지 않으므로, 충돌을 남긴 뒤 고치지 않고 처음부터
  빼고 적용한다. 그 자리에 이미 무언가 있으면 아무것도 적용하지 않는다.

### 히스토리 다시 쓰기

- 메시지 편집, 커밋 삭제, 커밋 스쿼시, 픽스업·다음으로 스쿼시, 파일 단위 추출·삭제, 대화식 리베이스는
  모두 한 길로 다시 쌓는다: `rebase-plan.js`가 동작 목록을 할 일 목록으로 바꾸고 `git-rewrite.js`가
  `git rebase -i`에 넣는다. 메시지와 경로는 `exec` 줄이 변수로 받는다. 이유와 대안은
  [ADR 0004](adr/0004-rewrite-through-one-rebase-plan.md)에 있다. HEAD 하나의 메시지 편집은
  `commit --amend --only -m`, 커밋 실행 취소는 `reset --soft`라 다시 쌓지 않는다.
- **변수는 rebase의 상태 폴더에 둔다.** 할 일 목록을 쓰는 순서 편집기가 변수들을 셸 대입문으로
  `rebase-merge/gittools-vars`에도 쓰고, 변수를 읽는 `exec` 줄은 그 파일을 먼저 불러온다. rebase를
  시작한 git의 환경에만 두면, 편집 중단이나 충돌로 멈춘 뒤의 Continue는 그 환경 없이 뜬 다른
  git이라 변수가 비어 메시지 없는 커밋으로 실패한다. 파일은 rebase가 끝나거나 중단되면 git이 폴더와
  함께 지운다.
- **삭제는 합치기 묶음을 끊지 않는다.** 남긴 커밋과 그 뒤 스쿼시·픽스업 사이에 삭제한 커밋이 있어도
  뒤의 것은 앞의 남긴 커밋에 합쳐진다. 대화식 리베이스 창에서 행을 선택·편집 중단·삭제로 바꾸면 그
  행에 써 둔 새 메시지는 버린다(새 메시지는 수정 동작에만 실린다).
- **메시지 칸은 그려진 뒤에 키보드를 받는다.** 커밋 메시지 편집, 커밋 스쿼시, 변경 추출 창과 대화식
  리베이스의 수정 칸은 창이 열린 뒤(300 ms), 이미 열린 창에서는 칸이 생긴 뒤(150 ms)에 포커스를
  받는다. 바로 주면 아직 그려지지 않은 칸이라 잃고, 창을 연 패널이 메뉴가 닫히며 키보드를 되가져간다.
  대화식 리베이스 창도 같은 이유로 열린 뒤 한 번 더 키보드를 가져와, 클릭 없이 키가 듣는다.
- **편집 판정은 순수 모듈이다**(`rebase-plan.js`의 `editCheck`, 사실은 `git-rewrite.js`의
  `readEditFacts`가 읽는다). 커밋과 파일의 우클릭 메뉴는 항목이 정해진 채로 열려야 한다. 열 때마다
  꺼졌다 켜지는 항목은 매번 눈에 걸린다. 그래서 Log panel이 읽은 사실을 고른 커밋별로, 지금 ref 상태의 것만
  기억하고(`facts-cache.js`: ref·HEAD가 움직이면 옛 상태에서 읽은 것을 모두 버리고, 움직이기 전에 시작한 읽기가
  뒤에 끝나도 넣지 않는다. 큰 저장소의 ref 상태 문자열은 수백 KB다), 선택이 500 ms(`DWELL`, 옮길 때마다 다시 잼) 머물면 한 번에 하나씩 미리 읽는다. 기억이 있으면
  메뉴를 바로 그 사실로 열고, 없으면 250 ms(`QUICK_WAIT`)까지 사실을 기다렸다 연다. 그래도 답이 없으면
  사실이 필요한 항목을 꺼 둔 채 열고, 답이 오면 켜거나 사유와 함께 꺼 둔다(`openMenu`의 `live`). 가장
  느린 `git status`가 정하는 픽스업·다음으로 스쿼시만 마지막까지 기다린다. 3초(`FACTS_WAIT`) 안에 답이
  없으면 켜고 고를 때 판정한다. 열 때마다 뒤에서 다시 읽어 달라진 항목만 바꾼다. ref 상태가 보이지 않는
  변화(진행 중 동작, 로컬 변경)는 Workbench의 쓰기가 알리는 `changed`에 기억을 비워 맞춘다. 꺼지는 경우:
  merge 커밋, 현재 브랜치 밖, 진행 중 동작, 보호 브랜치에 푸시됨(현재 브랜치의 추적 원격 브랜치가 Protected
  branch이고 그 커밋이 거기서 닿음, HEAD 커밋 포함), 다시 쌓는 범위에 merge 커밋, 실행 취소는 마지막
  커밋에서만(첫 커밋은 막음), 픽스업·다음으로 스쿼시는 로컬 변경이 없을 때(추적 안 함 파일도
  변경으로 센다, Commit panel이 그 파일도 커밋하므로), 커밋 스쿼시는 둘 이상 고를 때만, 파일 단위
  추출·삭제는 커밋의 파일을 모두 고르면. 첫 커밋 편집은 막지 않고 확인을 거친다.
  사실의 읽기는 git의 "아니다"(분리된 HEAD는 `symbolic-ref -q`의 exit 1, 조상 아님은 `merge-base
  --is-ancestor`의 exit 1, 공통 커밋 없음은 `merge-base --octopus`의 exit 1, 추적 브랜치 없음은 빈
  `for-each-ref`)만 "해당 없음"으로 읽는다. 그 밖에 하나라도 답하지 못하면 사실 전체가 git의 실패이고, 메뉴는
  그 사실을 기억하지 않으며 항목은 고를 때 다시 판정한다. 모르는 커밋도 `rev-parse --verify --quiet`의
  exit 1로만 가린다(`cat-file -e`는 없는 객체와 읽지 못한 저장소를 모두 128로 끝낸다).
- **픽스업·다음으로 스쿼시**는 Commit panel을 그 커밋을 대상으로 하는 상태로 바꾼다. 버튼이 체크한
  파일을 `fixup! <제목>`(`squash!`) 커밋으로 만든 뒤 mod의 할 일 목록으로 대상 바로 뒤에 합친다.
  멈춘 뒤 Abort하면 그 커밋이 남고, git의 `--autosquash`가 알아보는 꼴이다.
- **파일 단위 추출**은 추출한 커밋을 원래 커밋 뒤에 두고 원래 작성자를 쓴다. 경로는 `GITTOOLS_PATHS_n`
  변수에 한 줄에 하나씩 넣고 `GIT_LITERAL_PATHSPECS=1 git restore --pathspec-from-file=-`로 쓴다.
- 스쿼시 결과는 가장 오래된 커밋 자리에 두고 그 작성자를 쓴다. 이미 원격에 있는 커밋을 고치면 다음
  푸시가 강제 푸시가 된다고 창에 알린다.
- 대화식 리베이스의 시작은 넘긴 목록이 고른 커밋부터 HEAD까지와 같은지 확인하고, 그사이 바뀌었으면
  거절한다. 모두 삭제하면 할 일 없음 확인 뒤 고른 커밋의 부모로 간다. 편집 중단(edit)에서 멈추면 rebase
  진행 중이 되고, VCS widget과 Commit panel에서 잇거나 중단한다.
- 다시 쌓기는 추적 파일에 로컬 변경이 있으면 시작하지 않고 막는 파일과 함께 거절한다(ADR 0004).
  그러면 그 동작을 연 사본이 Smart dialog를 연다. 요청한 창은 닫히고 Smart dialog가 이어받아, 변경을
  stash로 치워 두고 다시 쌓은 뒤 되돌린다. 픽스업·다음으로 스쿼시는 체크한 변경을 커밋하는 동작이라
  여기서 빠진다.

### 태그, 브랜치 이름 변경, 여기까지 푸시, 원격

- 새 태그는 가벼운 태그(`tag --end-of-options <이름> <해시>`), 이름 변경은 `branch -m`이다. 같은 이름이나
  틀린 이름은 git의 거절을 보인다. 추적 설정은 git이 함께 옮긴다.
- **여기까지 푸시**는 Push dialog를 그 커밋까지로 연다(`push … <해시>:refs/heads/<대상>`). 해시를
  소스로 푸시하면 `--set-upstream`이 추적을 설정하지 않으므로, 추적이 없던 브랜치는 성공 뒤
  `branch --set-upstream-to`를 따로 부른다. 푸시 직전 다시 읽기와 Force Push 규칙은 보통 푸시와 같다.
- 원격 편집은 `remote rename`·`set-url` 뒤 "원격으로 가져오기"가 켜져 있으면 그 원격만
  `fetch --prune`한다. 원격 추가는 `remote add --end-of-options <이름> <URL>` 뒤 같은 체크로 그 원격을
  가져온다. 원격 정의는 됐는데 가져오기만 실패하면 원격 정의 창은 닫히고 원격은 남으며, "{name} 원격을 등록했지만 페치에 실패했습니다" 알림에 git의 글을
  싣는다(`defineRemote`의
  `fetchFailed`). 다시 물어도 이름이 이미 있어 실패할 뿐이기 때문이다.
  빈 이름·URL은 git을 부르기 전에 거절하고, 이미 있는 이름은 git의 글로 실패한다. 원격
  제거는 그 원격 추적 브랜치도 git이 지운다. 태그 푸시는 `push <원격> refs/tags/T:refs/tags/T`다.
- **Git Remotes dialog**(VCS Operations popup의 원격 관리…)는 원격을 이름 │ URL 표로 읽는다. 툴바의 추가는
  빈 원격 정의 창(추가 모드), 편집과 더블클릭은 그 원격의 원격 정의 창, 제거는 제거 확인을 연다. 쓰기는
  모두 창을 연 패널이 하고(`remote-add` 등), 끝나면 표를 다시 읽는다. 표의 URL은 읽을 때 한 번 콘솔처럼
  자격 증명을 가려 두고(`shown`) 그것을 그린다. 원격 정의 창은 URL을 따로 읽어 칸에 원문으로 둔다: 칸의 값이
  그대로 다시 쓰이기 때문이다.
- Branch tree의 추적된 브랜치와 태그 푸시의 하위 메뉴는 두 번째 메뉴로 연다. mod가 그리는 팝업
  메뉴(`view-menu.js`)에 하위 메뉴가 없기 때문이다.
- **VCS widget 팝업의 브랜치 메뉴는 팝업이 그린다.** 브랜치 줄(›)을 누르거나 우클릭, Enter, →로 팝업을
  닫지 않고 그 줄 옆에 메뉴를 연다(gpui-base `Popup`). ←나 Esc로 닫힌다. "추적된 브랜치"를 고르면 같은
  자리가 그 원격 브랜치의 메뉴로 바뀐다. 두 번째 오버레이로는 그 자리에 놓을 수 없다: 팝업 안의 누른
  자리는 Herdr가 오버레이를 놓는 좌표가 아니다. 메뉴는 macOS 블록에서는 팝업 왼쪽(팝업이 창 오른쪽
  끝에 있으므로), 다른 OS(Commit list 툴바의 위젯)에서는 오른쪽에 열린다. 메뉴 항목은 손을 뗄 때가
  아니라 누를 때 고른다.
- **VCS widget 팝업의 자리.** 누른 위젯 요소의 2px 아래에 열고, macOS 블록에서는 블록 오른쪽 끝을 넘지
  않게 왼쪽으로 민다(`ui-size.js`의 `belowSpot`).
- VCS widget 팝업의 브랜치 메뉴 항목은 Branch tree와 같은 표(`log-menus.js`)에서 나오고, 처리는
  `POPUP_ACTIONS`에 따로 있다. `log-menus.test.mjs`가 Branch tree의 브랜치·태그 메뉴 항목마다 두 처리
  표에 모두 있는지 본다(원격 폴더 메뉴와 툴바는 팝업에 없어서 빼고, 태그 푸시는 팝업에만 있다).

### 새 워크트리

- **위치는 Herdr가 worktree를 만들 때와 같은 자리다**: `<worktrees.directory>/<주 저장소 이름>/<slug>`.
  같은 자리에 모여야 Herdr 사이드바와 다른 worktree 도구가 한 곳에서 찾는다. 칸은 사람이 고치기 전까지
  브랜치를 따라가고, 고친 값은 그대로 쓴다.
  - 칸은 브랜치가 바뀐 그 차례에 정해진다(`worktreePath`는 기계에 묻지 않는 계산이다). 그래서 Create가
    새 브랜치를 앞 브랜치의 경로로 보내는 틈이 없다. 그 앞의 폴더(설정, 홈, git common dir)는 창을 열 때
    한 번 읽고, 읽기 전에는 제안이 없어 경로를 직접 넣어야 Create가 켜진다.
  - slug(`git-worktree.js` `pathSlug`): NFC로 맞춘 뒤 유니코드 글자·결합 기호·숫자·`.`·`_`·`-`는
    대소문자까지 그대로 두고, 그 밖의 연속은 `-` 하나, 양끝 `-` 제거. 남는 게 없으면(기호만 든 이름)
    `branch-`와 코드 포인트의 FNV-1a 해시 8자리라 그런 브랜치끼리 폴더를 나눠 쓰지 않는다. slug가
    `.`이나 `..`이면(`!.!`) 저장소 폴더 자신이나 그 위를 가리키므로 같은 해시 이름을 쓴다. Herdr의 slug는
    여기서만 다르다.
  - 주 저장소 이름은 git common dir에서 얻어 연결된 worktree에서 열어도 같다. `<project>/.bare`처럼
    worktree 옆에 숨긴 bare 저장소는 `<project>`다.
  - 자리가 차 있어도 다른 이름으로 넘어가지 않는다. Herdr처럼 그 경로를 제안하고, Create를 누르면 git이
    거절해 그 말이 창에 보인다. 차 있는지를 미리 맞히려면 대소문자를 가리지 않는 볼륨, 링크, 폴더는
    지웠지만 등록은 남은 worktree를 git과 똑같이 판단해야 하는데, 어긋나면 git이 거절할 이름을 제안하게
    된다.
- **`worktrees.directory`는 Herdr와 같은 규칙으로 읽는다**(`worktree-host.js` `readHerdrSettings`가
  글을 읽고 `worktreesRoot`가 JSON 파서로 해석한다). 파일이 없거나 `worktrees.directory`가 없거나
  `null`이면 기본값 `~/.herdr/worktrees`. `\`는 `/`로, `~`와 `~/…`는 space 기계의 홈 폴더로 펼쳐
  칸에 전체 경로로 넣고(`createWorktree`가 `~`를 받지 않으므로), 끝의 `/`는 떼되 디스크 맨 위(`/`, `H:/`)의
  것은 둔다. 기계 종류는 뗀 값이 아니라 받은 홈으로 가른다: `H:`나 빈 값은 어느 기계인지 말하지 않는다. 읽기 실패, JSON이
  아닌 파일(빈 파일 포함), 규칙 밖 값(빈 값, 문자열 아님, 상대 경로, `~user/…`)이면 칸을 비우고 이유를
  칸 아래에 보인다. 기본값으로 덮으면 사람이 고른 자리가 아닌 곳에 몰래 만들기 때문이다. 직접 입력은
  그때도 받는다. 홈 폴더나 git common dir 읽기가 실패해도 같다.
- **설정의 드라이브 경로(`C:/…`)와 공유 경로(`\\server\share`)는 space 기계가 Windows일 때만 기본 위치로
  제안한다.** 아니면 git이 `C:/Dev/wt`를 상대 경로로 읽어 저장소 안에 worktree를 만들고, 공유 경로는 `\`가
  `/`로 바뀌어 디스크 맨 위의 폴더가 된다. 공유 경로인지는 바꾸기 전 글로 가린다: `//srv/wt`로 적은 것은
  Unix의 전체 경로이기도 하다. 기계 종류는 홈 폴더의 형태로 정한다
  (`git-worktree.js` `machineOf`: 드라이브나 `//`로 시작하면 Windows, `/` 하나로 시작하면 Unix, 홈을 모르면
  드라이브 경로를 제안하지 않는다). 저장소 경로로는 가를 수 없다: git은 Windows 공유의 저장소를
  `//server/share/repo`로 적는다.
- **손으로 친 위치는 기계에 묻지 않고 받는다**(`createWorktree` `fullPath`): `/`, 드라이브(`C:/`, `C:\`),
  공유(`\\`)로 시작하면 git에 그대로 넘긴다. 홈은 기본 위치 제안과 `~` 풀이에만 쓴다: `sh`가 없어 홈을 읽지
  못하는 Windows 원격에서도 `C:/…`를 쳐서 만들 수 있어야 하기 때문이다. Windows가 아닌 기계의 git은 드라이브나
  공유로 친 위치를 저장소 안의 폴더로 읽는다. 그래서 저장소 경로가 `/` 하나로 시작하면 만든 뒤 그 자리의
  `rev-parse --show-toplevel`을 `path`로 돌려줘, space와 setup이 실제 폴더를 받는다.
- **원격 브랜치에서 New branch를 켜고 만들면 `--no-track`이다.** git의 `branch.autoSetupMerge` 기본값은
  원격 추적 브랜치를 새 브랜치의 upstream으로 잡아, 새 브랜치의 push가 `origin/main` 같은 원래 브랜치로
  가게 된다. 로컬 브랜치에서 만들 때는 git이 원래 upstream을 잡지 않으므로 옵션을 붙이지 않는다.
- **PR에서 연 창은 PR의 브랜치 하나만 시작점으로 받는다**(`openPrWorktree`, `sourceOnRemote`). 가져오지 못했거나
  목록에 없을 때 현재 브랜치로 넘어가면 엉뚱한 코드를 PR의 것으로 알고 고치게 된다. 그래서 Source branch는
  바꿀 수 없고, 이유(`blocked`)는 칸을 고쳐도 지워지지 않으며 Create는 꺼진 채다.
  - 가져오기는 창이 아니라 owner 사본이 저장소의 쓰기 잠금 아래서 한다(`worktree-fetch`). 창이 Esc로 닫혀도
    끝나고, `after`가 없어 아무것도 열지 않는다. 닫힌 창은 늦은 답과 늦은 읽기를 버린다.
  - 원격에 그 브랜치가 없는 것과 원격에 닿지 못한 것은 `git fetch`에서 종료 코드가 같다. 문구는 언어마다
    다르므로, 페치가 실패하면 `ls-remote --exit-code`를 불러 2(맞는 ref 없음)일 때만 없다고 한다. 그 밖에는
    다른 페치처럼 git의 말을 보인다. 원격이 로컬 브랜치로 바로 받도록 설정돼 있어도(`refs/heads/*:refs/heads/*`) 로컬
    브랜치가 움직이지 않도록 `--refmap=`을 붙인다. 원격 이름은 `git remote` 목록과, 브랜치 이름은
    `check-ref-format`과 대조한 뒤 넘긴다: refspec 안의 `*`나 `:`는 다른 뜻이 된다.
  - 가져오기 직전에 잠금 아래서 그 원격의 주소가 아직 PR의 head 저장소인지 다시 읽는다(`remoteRepo`). 창은 앞서 읽은
    원격 이름으로 열리므로, 그 사이 주소가 바뀌면 다른 저장소의 같은 이름 브랜치를 PR의 것으로 열게 된다.
  - 새 브랜치가 PR의 브랜치 이름 그대로일 때만 `upstream`을 넘겨 `--track`으로 만든다. 이름을 바꾼 브랜치의 push가
    PR에 올라가면 안 되기 때문이다. git은 원격이 가져오기로 정한 브랜치만 upstream으로 받으므로, 브랜치
    하나만 따르는 clone(`--single-branch`, `--depth`)에서도 되도록 그 명령에만 `-c remote.<원격>.fetch`를 더한다. 저장소의
    설정은 그대로라 그런 clone에서는 `@{upstream}`이 풀리지 않지만 push와 pull은 그 브랜치로 간다.
  - 같은 이름의 로컬 브랜치가 있으면 그것을 열고 옮기지 않는다: 거기에만 있는 커밋을 잃지 않는다. 앞뒤 개수를
    세지 못하면 같다고 하지 않고 이유를 적는다. 그 브랜치의 upstream이 PR의 브랜치가 아니면 경고로 알리고 만들기는
    막지 않는다: 이름만 같은 다른 fork의 브랜치일 수 있지만, 여는 것은 사용자가 정한다. upstream은 설정에서 읽는다. git은 원격이
    가져오기로 정하지 않은 브랜치를 upstream으로 답하지 않는다.
  - 새 브랜치에 대해 창이 알리는 것은 upstream까지다. push 주소와 push 설정은 따로 정할 수 있어, push가 어디로 가는지는
    upstream만으로 알 수 없다.
- **로컬 브랜치를 그대로 체크아웃할 때는 그 브랜치가 있는지 먼저 읽는다**(`createWorktree`). 없으면 git은 같은 이름의 원격
  브랜치로 새 브랜치를 만들거나 태그의 커밋에 분리된 HEAD를 두고 성공으로 답한다.
- **New branch를 끄고 원격 브랜치를 고르면 그 커밋의 분리된 HEAD다**(`worktree add --detach <위치> refs/remotes/<이름>`).
  `--detach`가 없으면 git은 이름이 글자 그대로 `refs/remotes/<이름>`인 로컬 브랜치를 대신 체크아웃한다. 같은 이름의 로컬 브랜치를 만들거나 체크아웃하지 않는다: 그 이름을
  고르려면 대소문자만 다른 로컬 브랜치(대소문자를 가리지 않는 디스크에서 git이 같은 브랜치로 여긴다),
  심볼릭 ref인 로컬 브랜치, 다른 worktree가 쥔 브랜치를 모두 git과 똑같이 가려야 하고, 어긋나면 두 worktree가
  한 브랜치를 옮긴다. 그래서 원격 항목에는 다른 worktree에 체크아웃돼 있다는 경고가 없다(`worktreeSources`의
  `checkedOut`이 null). 제안 위치의 slug만 원격 이름 뒤의 부분(`worktreeSources`의 `local`, 이름에 `/`가
  든 원격도 가장 긴 원격으로 자른다)으로 정하고, 어느 원격 이름으로도 시작하지 않으면 원격 브랜치 이름 전체다.
- **새 브랜치를 만드는 worktree add가 실패해도 git이 만든 브랜치는 남는다.** git은 `-b`의 브랜치를 먼저
  만들고 자리를 본다(New branch를 켰을 때). 그래서 실패 뒤 그 브랜치가 있으면 git의 말에 남은 브랜치와,
  git이 실제로 저장한 upstream(`branch.autoSetupMerge`가 `always`면 로컬 source도 upstream이 된다)을 붙여 알리고
  (`worktree.leftTracking`, `worktree.leftBranch`), `changed`로 화면들이 저장소를 다시 읽게 한다. 요청한
  upstream을 적지 않는 것은 git이 브랜치를 만들고도 설정 파일을 못 써 upstream 없이 남길 수 있어서다
  (`.git/config.lock`이 잡혀 있을 때). 지우지는
  않는다: source 커밋에 있는 브랜치라 잃는 것이 없고, 다른 위치로 다시 만들 때 그대로 쓸 수 있다.
  글은 그 브랜치가 지금 저장소에 있다고만 하고 누가 만들었는지는 말하지 않는다: `checkBranchName`이 이미 있는
  이름을 먼저 거절하지만, 그 뒤 add 전에 다른 git 클라이언트가 만들었을 수 있다.
- **worktree add가 실패해도 worktree가 생겼을 수 있다.** git은 worktree를 만든 뒤 `post-checkout` 훅을
  돌리고, 훅이 0이 아닌 값으로 끝나면 git도 실패로 끝나지만 worktree는 등록된 채 남는다. 그래서 add 전과
  뒤의 `worktree list`를 견줘, 요청한 위치에 전에 없던 worktree가 청한 HEAD(그 브랜치, 또는 원격 브랜치면
  분리된 HEAD)로 생겼으면 성공으로 돌려주고 git의 말을 `worktree.madeWithError`로 붙인다. 브랜치만 보면 같은
  순간 다른 클라이언트가 다른 위치에 연 것을 이번 것으로 본다. owner 사본은 space를 열고 그 말을 알림으로 보인다(창은 성공이라
  닫힌다). 실패로 알리면 사람이 같은 위치로 다시 만들려다 "이미 있다"는 거절만 받는다. 위치
  문자열 대신 그 자리의 `rev-parse --show-toplevel`을 등록 목록과 견주는 것은 git이 경로를 실제 경로(심볼릭
  링크를 푼 것)로 적기 때문이다. 등록 목록은 친 대소문자를, `--show-toplevel`은 디스크의 대소문자를 따르므로
  대소문자와 유니코드 꼴은 가리지 않고 견준다.
- **새 space에는 이름을 주지 않는다**(`space.new`에 `name` 없음). Herdr가 worktree로 여는 space와 같이
  checkout 폴더를 따라 이름이 붙고 사이드바에서 저장소 아래에 묶인다.
- **순서는 worktree add → `space.new` → 창의 답 → setup 단계다.** Herdr 터미널판이 워크트리를 만들고
  작업공간을 연 뒤 `worktree.created`를 보내고, 훅을 스레드로 띄워 아무도 끝을 기다리지 않는 것과 같다
  (Herdr `src/app/api/worktrees.rs` `emit_worktree_created_event`, `src/app/api/plugins/runtime.rs`).
  add만 저장소 쓰기 잠금 안에서 돈다(`serve-actions.js` `worktree-create`의 `run`). 잠금을 돌려주고
  "changed"를 알린 뒤 같은 owner 사본이 `after`(`ui.js` `serveRequest`)에서 `space.new`를 부르고
  (`view-worktree.js` `openWorktree`), 창에 답한 다음 `after`가 돌려준 함수로 setup을 시작한다. 창과 space
  열기는 setup을 기다리지 않는다(`ui-serve.test.mjs`). setup의 실패는 그 훅이 끝나는 대로 플러그인 이름을
  단 경고 알림이라 창이 닫힌 뒤에도 보인다. setup에만 쓰는 저장소 이름(`label`)과 새 checkout의 HEAD도
  잠금·창의 답·space 열기 뒤 setup 단계에서 읽는다(`git-worktree.js` `setupFacts`). 오류 띠는 `after` 전에 비운다: 그동안 같은 저장소의 다른 쓰기가
  실패하면 그 실패가 띠에 남는다. Esc로 창을 닫아도 owner가 space 열기와 setup을 마친다. owner 사본(그
  pane)이 닫히면 남은 setup의 알림은 오지 않는다.
- **setup은 이 컴퓨터 space에서만 돈다.** 다른 기계 space는 setup 없이 연다: 그 기계의 Herdr 플러그인
  목록을 읽을 길이 없고, 플러그인 명령은 이 컴퓨터의 경로다.
- **명령마다 Herdr `exec` 한 번이다.** `/bin/sh -c`가 상태 폴더를 만든 뒤 `exec`로
  `env -u <호출별 변수>… <플러그인 변수>… <명령>`이 되므로, `exec`가 띄운 프로세스가 곧 그 명령이고 `exec`의
  `timeout`(5분)이 그 명령을 끝낸다. node나 감독 프로세스가 필요 없다. 켜진 훅은 모두 함께 띄우고 각자
  시한을 둔다: 하나가 오래 걸려도 다른 훅을 막지 않는다. 알림은 훅마다 끝나는 대로 나가므로 끝난 순서다.

#### setup 단계의 계약

Herdr 플러그인 중 `worktree.created`를 받는 것을 Herdr 터미널판이 이벤트 명령을 부르는 것처럼
부른다. 특정 플러그인을 이름으로 고르지 않는다. 코드는 `core/app/worktree-setup.js`
(`runWorktreeSetup`), 실행은 `adapters/out/worktree-host.js` `worktreeSetup`.

- **먼저 거르는 것**: Windows(`window().platform`)면 `Worktree setup didn't run` 경고 하나로 끝난다.
  `XDG_CONFIG_HOME`·`XDG_STATE_HOME`·`HOME`과 `uname -s`는 `exec`의 `/bin/sh`로 읽는다. 폴더 이름에 줄바꿈이 들 수 있어 값은
  NUL로 나눈다. 그 `exec`가 거절되거나 0이 아닌 코드로 끝나거나 값이 넷이 아니면 `~/.config`로 넘어가지 않고 같은 제목의 경고 하나로 끝난다(없음과
  못 읽음을 가른다. space는 이미 열려 있다). `HOME`이 비면 Herdr `home()`을 쓴다.
- **목록**: `$XDG_CONFIG_HOME/herdr/plugins.json`, 없으면 `~/.config/herdr/plugins.json`. 파일이 없으면 조용히 아무 일도 없다. 읽기
  실패, JSON이 아닌 파일, 배열이 아닌 JSON은 경고 알림 하나(`Worktree setup didn't run`)이고 setup만
  건너뛴다. 없음과 실패를 가르는 것은 플러그인을 안 쓰는 사람에게 매번 경고를 띄우지 않으면서, 깨진
  목록 때문에 setup이 몰래 빠지는 일은 알리기 위해서다.
- **고르기**: `enabled`가 `true`(불리언 그 자체)인 플러그인의 `events` 가운데 `on`이
  `worktree.created`이고 `command`가 빈 인자 없는 비지 않은 배열인 것마다. `plugin_id`나
  `plugin_root`가 없는 항목은 건너뛴다. 고른 명령은 모두 함께 시작한다. 플랫폼은
  Herdr의 `effective_platforms`·`ensure_platform_supported`(`src/app/api/plugins/manifest.rs`)대로, 훅의
  `platforms`가 있으면 그것, 없으면 플러그인의 `platforms`가 이 시스템(`uname -s`가 `Linux`면 `linux`,
  `Darwin`이면 `macos`, 그 밖은 Herdr처럼 `windows`)을 담을 때만 돈다. 둘 다 없으면(`null` 포함) 돈다.
  있는데 문자열 배열이 아니면 그 훅은 돌지 않는다: 없는 것으로 읽으면 모든 시스템으로 넓어진다. 둘 다
  `plugins.json`에 실린다(`InstalledPluginInfo.platforms`, `PluginManifestEventHook.platforms`).
- **폴더**: 작업 폴더는 `plugin_root`(`exec`의 `cwd`). 상대 경로 명령(`./run`)은 그 폴더에서, 이름만
  있는 명령은 `PATH`에서 찾는다(Herdr `src/plugin_command.rs` `program_for_cwd`와 같다). 상태 폴더
  `<state>/plugins/<id>`는 Herdr처럼 명령 전에 만들고, 만들지 못하면 명령을 시작하지 않는다(시작 실패
  경고에 `mkdir`의 말). 설정 폴더 `<config>/plugins/config/<id>`는 경로만 넘기고 만들지 않는다: Herdr는
  설정 폴더가 없을 때 옛 폴더(`<config>/plugins/<plugin id>`나 `<slug>-<해시>`)를 복사해 만드는데, 여기서
  빈 폴더를 먼저 만들면 그 이관을 막는다. `<config>`는 `plugins.json`이 있는 폴더, `<state>`는
  `$XDG_STATE_HOME/herdr`, 없으면 `~/.local/state/herdr`다. `<id>`(`folderPart`)는 플러그인 id의 UTF-8
  바이트 가운데 소문자 ASCII 글자·숫자·`.`·`_`·`-` 밖의 것을 `%XX`로, 끝의 `.`을 `%2E`로 바꾸고,
  빈 이름은 `%plugin`, Windows 예약 이름(`con` 등)은 앞에 `%`, 120자를 넘으면 앞 107자와 `-`와
  id의 SHA-256 앞 12자리다(`src/plugin_paths.rs`). 앱 엔진에 crypto가 없어 SHA-256은 `sha256Hex`가 직접 센다.
- **환경**: `env -u`로 앱에서 물려받은 환경에서 Herdr 터미널판이 호출마다 넣는 변수
  (`HERDR_CALL_VARS`: `src/app/api/plugins/runtime.rs`·`env.rs`·`panes.rs`의 것, 다른 호출의 소켓·
  작업공간·탭·pane id·플러그인 변수)를 지우고 `HERDR_PLUGIN_ROOT`, `HERDR_PLUGIN_CONFIG_DIR`,
  `HERDR_PLUGIN_STATE_DIR`, `HERDR_PLUGIN_ID`, `HERDR_PLUGIN_EVENT`, `HERDR_PLUGIN_EVENT_JSON`을 넣는다.
  `HERDR_PLUGIN_EVENT`는 선택자인 점 이름 `worktree.created`(`EventKind::dot_name`), 봉투의 `event`는
  직렬화한 이름 `worktree_created`(`EventKind`의 snake_case)다. 봉투:
  `{"event":"worktree_created","data":{"type":"worktree_created","worktree":{"path","branch","is_bare","is_detached","is_prunable","is_linked_worktree","label"}}}`
  (`EventEnvelope`, `WorktreeInfo`의 칸 순서). `branch`는 git에 청한 브랜치가 아니라 새 checkout에서
  읽은 HEAD다(`post-checkout` 훅이 HEAD를 분리하거나 옮길 수 있다). 분리된 HEAD면 `branch`가 없고
  `is_detached`가 참이다. HEAD를 읽지 못하면 청한 브랜치를 쓴다.
  `label`은 저장소 이름: git common dir에서 얻은 주 저장소 폴더 이름(`git-worktree.js` `repositoryName`,
  `worktreeFolder`와 같은 규칙)이라, 링크된 worktree에서 열어도 그 checkout 폴더가 아니라 저장소 이름이다.
- **Herdr와 다른 점**: Herdr 서버가 없으므로 `HERDR_SOCKET_PATH`, `HERDR_ENV`, `HERDR_BIN_PATH`,
  `HERDR_PLUGIN_CONTEXT_JSON`, `HERDR_WORKSPACE_ID`·`HERDR_TAB_ID`·`HERDR_PANE_ID`를 주지 않는다
  (`HERDR_ENV=1`만 주면 플러그인이 없는 소켓으로 `herdr`를 부른다). 봉투에 `data.workspace`와
  `worktree.open_workspace_id`를 넣지 않는다: space는 열려 있지만 `WorkspaceInfo`의 `workspace_id`·
  `active_tab_id`는 Herdr 서버의 id이고 `agent_status`·`number`도 이 앱에 같은 값이 없어, 넣으려면 지어내야
  한다. Herdr는 시한 없이 기다리지만 여기서는 명령마다 5분이다. 매니페스트를 다시 읽지 않는 것은 "알려진
  한계"에 있다.
- **시간과 실패**: 명령 하나에 5분. 0이 아닌 종료 코드(`env`가 명령을 찾지 못한 127 포함)는
  `Worktree setup failed: <plugin>` 경고 알림(종료 코드와 마지막 출력 세 줄)이고, 시간 초과와 시작 실패는
  같은 제목에 그 이유다. 시한은 그 명령만 끝내므로 시간 초과 경고는 명령이 띄운 프로그램이 아직 돌 수 있다고
  적는다. `exec`는 시한과 시작 실패 둘 다 거절로 답하므로, 거절까지 걸린 시간이 시한에
  닿았으면 시간 초과로 본다. 보이는 출력은 stderr, 비었으면 stdout이다. 가리기는 글 길이를 따라 비싸므로
  그 끝 4,096자만 떼어 내고, 떼어 낸 자리가 줄 가운데면 그 줄을 버린 뒤(잘린 자리가 URL의 사용자 부분
  안일 수 있다) URL 자격 증명을 `git-console.js` `hideCredentials`로 가리고, 그다음 마지막 세 줄을
  400자로 자른다. 그 줄기가 Herdr `exec`의 출력 한도(8 MiB, UTF-8 바이트로 셈)에 닿았으면 글은 보이지
  않고 출력이 너무 길어 잘렸다고만 적는다: 진짜 끝은 사라졌고, 잘린 자리가 URL 자격 증명 안일 수 있다. 마지막
  줄이 4,096자보다 길어 버릴 때도 같은 글이다. 한도 가까운 출력은 끝의 공백과 바이트를 세는 데만 작업 단계
  한도를 넘을 수 있어, 1,048,576자(`SCAN`)마다 화면의 시계로 단계를 나눈다(`pause`). 어느 경우에도
  worktree와 space는 남는다. `<plugin>`은 플러그인의 `name`, 없으면 id다.

### 비교와 보기 탭

- **같은 종류의 탭은 하나다.** `space-tabs.js`의 `openSpaceTab`이 보이는 space에서 탭 이름 틀로 찾아,
  있으면 새 탭을 먼저 열고 옛 탭을 닫는다. space의 마지막 탭을 닫으면 space가 닫히기 때문이다. 그래서
  새 탭은 옛 자리에 오지 않는다. 탭 정보에 props가 없어 이름으로 찾으므로, 사용자가 이름을 바꾼 탭은
  다른 탭이 된다.
- 작업 트리 비교는 git이 추적하는 파일만 본다(`git diff <ref>`). 브랜치 비교는 현재 브랜치를 먼저 둔다.
  작업 트리 비교의 머리말은 읽을 때마다 지금의 현재 브랜치(분리된 HEAD면 해시)로 다시 적는다: 탭을
  둔 채 체크아웃하면 비교하는 작업 트리가 다른 브랜치의 것이 된다. 분리된 HEAD에서 연 브랜치 비교는
  `HEAD`가 아니라 그 커밋의 해시로 비교해, 뒤의 체크아웃이 탭 이름의 해시와 다른 커밋을 비교하게
  하지 않는다.
- **현재 브랜치**는 `git-branch.js`의 `headBranch` 하나로 읽는다. Branch tree·VCS widget(`readBranches`),
  작업 트리 비교의 머리말, 새 워크트리가 처음 고르는 브랜치, 로컬 변경 패치의 제안 이름이 이것을 쓴다.
  `symbolic-ref -q`의 exit 1만 분리된 HEAD이고, git이 답하지 못하면 분리된 HEAD로 보이거나 다른 브랜치를
  고르지 않고 git의 실패로 끝난다(패치는 커밋을 만들기 전에). 전체 ref를 읽어 자르므로 같은 이름의
  태그가 있어도 `heads/<이름>`이 되지 않는다. Reset·Reset HEAD·Stash·Unstash 대화창의 현재 브랜치 줄,
  Update Project와 Pull의 추적 브랜치와 `branch.<이름>.rebase`, 브랜치 업데이트의 현재 브랜치 판정, 커밋 고치기의 보호 브랜치 판정, Push의
  대상, Conflicts·Merge Revisions의 열 이름도 이것으로 읽는다.
- **HEAD의 커밋**은 `git-branch.js`의 `headCommit` 하나로 읽는다. `rev-parse --verify --quiet`의
  exit 1만 "아직 커밋 없음"이고, 그 밖의 실패는 커밋 없는 저장소로 읽지 않고 git의 실패로 끝난다
  (Branch tree·VCS widget, 작업 트리 비교, Commit list, Last commit, 새 태그, 패치, 스냅샷, Rollback).
  `git-branch.test.mjs`가 다른 모듈의 `symbolic-ref`·`HEAD^{commit}` 읽기를 막는다.
- **가져오기**(리비전에서, 브랜치에서)는 그 판의 파일로 작업 트리와 인덱스를 바꾸고, 판에 없는 파일은
  `git rm`으로 지운다. 로컬 변경이 있는 경로만 먼저 Rollback snapshot으로 남기고, 남기지 못하면 아무것도
  바꾸지 않는다.
- **패치**는 `git diff --output`으로 space의 기계에 쓴다(`--binary -M --no-ext-diff --no-textconv`).
  첫 커밋은 빈 트리와 비교한다. 베이스 경로가 저장소 루트면 그대로, 저장소를 담은 폴더면 그 사이
  폴더가 경로 앞에 붙고, 저장소 안 폴더면 `--relative`, 그 밖이면 거절한다. 떨어진 여러 커밋의 패치는
  가장 오래된 커밋의 부모부터 가장 새 커밋까지라 사이의 고르지 않은 커밋도 들어간다.
- **로컬 변경의 패치**(VCS Operations popup의 패치 ▸ 패치 생성…이 여는 Create Patch dialog)는 체크한 파일로 HEAD 위에 ref 없는
  커밋을 만든 뒤(`git-patch.js`의 `changesCommit`) 그 커밋으로 위의 패치 파일 설정 창을 연다. 커밋은
  git 폴더의 임시 인덱스 `git-tools-patch-index`에서 쓰기 잠금 아래 만들어 실제 인덱스와 작업 트리를
  건드리지 않는다. 처음 체크와 메시지는 Commit panel이 주인이면 그 체크와 메시지 초안, Log panel이
  주인이면 모든 파일이다. 제안 이름은 `<브랜치>__<메시지 첫 줄>.patch`이고 메시지는 패치 글에
  들어가지 않는다(`git diff` 꼴). 빈 메시지는 `Local changes`로 둔다(`commit-tree -m ""`는 표준 입력을
  기다린다).
- **패치 적용**(Apply Patch dialog, 파일에서와 클립보드에서)은 먼저 글을 읽어(`readPatchFiles`, 순수 함수) 파일과 상태를
  보이고, 체크한 파일만 `--include`(글자 그대로 이스케이프한 경로)로 적용한다. 창이 보인 파일을 모두
  체크해도 늘 이름으로 넘겨, 목록이 놓친 파일은 들어가지 않는다. 순서는 `apply --check`,
  작업 트리에만 적용, 실패하면 `apply --3way`(인덱스도 쓴다)다. 충돌은 git의 글이 아니라
  `ls-files -u`로 가르고, 충돌이 남으면 패널이 Conflicts dialog를 연다. 충돌 없는 3-way는 "스테이징
  되었습니다" 알림을 띄운다. 3-way도 거절되면, 패치가 아닌 글이면, 없는 파일이면 아무것도 바꾸지
  않는다. 단, 체크한 파일이 1000개를 넘거나 경로마다 `길이×6+11`로 어림한 합이 60,000을 넘으면
  명령 줄 한도 때문에 여러 번에 나눠 `git apply`하고(`git-port.js`의 `chunks`), 그때 뒤 부분이 거절되면
  앞 부분은 적용된 채 남는다. 클립보드의 글은 그 기계의 임시 파일 `git-tools-result.XXXXXXXX`로 넘기고 패널이 적용한 뒤
  지운다. 파일에서 읽는 패치는 `readTextFile`의 한도인 1 MiB까지이고, 한도는 UTF-8 바이트로 잰다.
  경로의 `~`와 `~/…`는 패치가 있는 기계의 홈 폴더로 푼다(이 컴퓨터는 `home()`, 원격은
  `printenv HOME`). git과 읽기가 셸 없이 돌아 따로 풀어 줄 곳이 없기 때문이다. `~이름` 꼴은 입력한
  그대로 둔다.
- **상위 항목에 대한 변경 내용 표시**는 고른 커밋의 그 파일을 부모와 비교하는 compare Diff 탭을 연다.
  병합 커밋이면 부모마다 연다. 이름 변경 전 이름은 첫 부모와의 Diff에만 쓴다(`git-compare.js`의
  `parentDiffs`).
- 하위 커밋은 Log가 보이는 범위(`--branches --remotes --tags HEAD`, 브랜치를 골랐으면 그 브랜치)에서
  찾고, 여럿이면 고르는 팝업을 연다.
- 소스 편집은 새 탭의 편집기 pane으로 연다. Files panel과 cmd-클릭이 여는 편집 화면과 같은 화면이라, 저장과
  충돌 처리와 초안이 한 길이다. 저장소 버전 열기는 Revision file tab(`view-file.js`)에 읽기 전용으로 연다.

### Branch tree의 순서와 즐겨찾기

- 순서는 현재 → Favorite branch → 이름순이고 원격도 같다(`branch-order.js`). 폴더로 묶은 Branch tree는
  단계(묶음, 폴더, 원격)마다 현재 → Favorite branch → 폴더(이름순) → 나머지 이름순이다(`orderTreeRows`). VCS widget 팝업의 로컬·원격
  묶음만 Favorite branch → 현재 → 이름순이다. 팝업은 읽기만 하는 설계라 팝업의 별은 보이기만 한다.
- main·master는 처음부터 Favorite branch다. 사용자가 풀면 `gittools.unfavorite`에 남는다.
- 내 브랜치 표시는 `user.email`의 커밋을 하나라도 담은 브랜치만 보인다(`for-each-ref --contains`).
  `user.email`이 없으면 설정하라는 안내만 보인다.
- 패널 설정(한 번 클릭, 디렉터리별 그룹화, 태그 표시, 내 브랜치, 숨김)은 앱 설정 `branchTree`에 둔다.
  숨기면 툴바 폭(30px)만 남는다.

### Commit list의 그래프와 표시 옵션

- 값은 앱 설정 `log.options` 하나다. 잘못된 값은 항목마다 기본값으로 돌아간다. 저장한 뒤 버스 사건
  `log-options`로 다른 Log panel이 다시 읽는다.
- Commit details 툴바의 보기 옵션은 "그룹화 기준: 디렉터리"(기본 켜짐) 하나이고 앱 설정
  `log.detailsOptions`에 둔다. 끄면 파일 옆에 폴더를 흐리게 보이는 평면 목록이다. 저장한 뒤 다른 Log
  panel도 다시 읽는다.
- 정렬과 첫 번째 상위 항목은 `git log` 인자다. 병합 없음은 git의 `--no-merges`가 부모를 다시 쓰지
  않으므로, 병합을 JS에서 빼고 그 첫 부모로 선을 잇는다.
- 선형 브랜치 접기는 부모 하나·자식 하나·Ref label 없는 커밋을 숨기고 숨긴 구간을 점선으로 그린다.
  고른 커밋 가운데 접혀 행이 없어진 것은 고른 것에서 빠진다: Commit details와 툴바가 같은 커밋들을
  가리켜야 한다.
  긴 엣지를 끄면 30행 넘는 선은 양 끝 한 행만 그리고 끊긴 자리에 화살표를 둔다. Cherry-Pick된 커밋이
  아님은 다른 브랜치로 한정했을 때만 `git cherry HEAD <브랜치>`로 가른다.

### Git console

- 기록은 실행기(`makeGit`의 `record`)가 한 곳에서 남긴다. `READ` 명령과 주기 읽기는 남기지 않는다.
  시각, 저장소, 기계, 명령 줄, 종료 코드, 출력(4,000자가 넘으면 앞과 끝만, 아래)을 앱 홈
  `workbench/console.jsonl`에 한 줄씩 쌓고, 512 KiB를 넘으면 오래된 것부터 버린다. 한 사본의 순서를
  지키려고 기록은 명령마다 기다린다.
- 4,000자가 넘는 출력은 앞과 끝을 약 2,000자씩 남기고 가운데를 버린다(`git-console.js` `keepEnds`).
  git은 무엇이 잘못됐는지를 마지막에 말하므로(길게 출력한 pre-push 훅 뒤의 `error: failed to push some
  refs`), 앞만 남기면 가장 필요한 줄이 빠진다. 각 쪽은 틈에 가까운 절반 안에 줄바꿈이 있으면 거기서
  끊어 줄을 통째로 두고, 없으면 줄 안에서 자른다. 긴 한 줄을 통째로 버리면 남는 것이 거의 없기
  때문이다. UTF-16 두 반쪽으로 된 글자(이모지)는 가르지 않는다. 결합 문자(악센트, 한글 자모)는 앞 글자와
  갈릴 수 있다. 화면에 떠 있는 악센트나 자모 한 글자가 보일 뿐이라 따로 막지 않는다. 4,000은 문자열
  길이(UTF-16 단위)로 재지만, 생략 표시의 글자 수는 사람이 세듯 코드 포인트로 센다(이모지 하나가 한 글자).
  세기는 네이티브 정규식으로 한다(높은 반쪽이 있는지 먼저 찾는다). 앱의 엔진은 JIT가 없어, 글자마다 도는 JS
  반복은 몇 MB 출력에서 수백 ms가 걸린다. 틈은 65,536단위씩(반쪽 사이에서 끊지 않고) 세고, 이어진 반쪽 쌍을
  한 번에 지운 길이로 센다. 일치마다 배열 칸을 만들면 이모지 몇 MB에서 칸 수백만 개가 한꺼번에 생기는데, 모든
  mod가 힙 하나를 함께 쓰기 때문이다.
- 기록은 생략 표시의 말을 담지 않는다. `output`은 앞과 끝을 줄바꿈 하나로 이은 글이고,
  `omitted: { after, chars }`(틈 앞의 줄 수, 버린 글자 수)가 틈의 자리를 말한다. 콘솔은 그 자리에
  그릴 때의 언어로 `… 1,234자 생략 …` 줄을 넣는다(`consoleRows`의 `omitted` 행). `omitted`를 모르는
  읽기도 `output`만으로 git의 마지막 줄을 본다. 이전 버전이 쓴 기록(끝을 `…`로 자르고 `omitted`가
  없는 것)은 담긴 그대로 그리고, 출력에 맞지 않는 `omitted`는 무시한다. 남기는 글자 수는 4,000
  그대로라 기록 크기와 mod 힙이 늘지 않는다. 명령 줄은 앞(명령과 첫 경로)이 뜻을 담으므로 4,000자에서
  앞만 남기고 `…`를 붙인다. 긴 인자(커밋 메시지)는 첫 줄의 앞 60자로 보이고, 가리기도 그 줄의 앞
  4,000자에만 한다. 인자는 몇 MB일 수 있다.
- 대화상자로 가는 답(`serveRequest`)과 다른 Commit panel에 가는 push 실패 글(`push-failed`)도 같은
  꼴이다(`shared-text.js`, `git-console.js` `cutMiddle`). 이 글은 이미 패널의 언어로 쓴 문장이라 생략
  표시도 그 언어의 한 줄로 넣고, 표시까지 4,000자 안에 둔다. 공유 값에 실려 사용자 상태와 함께
  저장되고 모든 사본에 가기 때문이다. 같은 이유로 URL의 자격 증명을 콘솔처럼 가린다(짧은 글도). 한도 안의
  글은 가린 뒤 그대로 두고, 긴 글은 먼저 자르고 남긴 앞과 끝만 가린다(`git-console.js` `hideEnds`).
  한도 안의 글이 가려서 넘치면 긴 글처럼 원문에서 자른다(아래 생략 수). 가리는 값은 글 길이를 따라 늘고(자격 증명이 줄마다 있으면 앱의 엔진에서
  1 MB에 약 350 ms), 받는 작업 한 단계는 약 0.5초에 끊기므로(`herdr-mod-platform.md`) 몇 MB를 통째 가리면
  끊긴다. 자른 자리가 URL 안이면 잘린 조각은 더는 URL로 보이지 않아 따로 가린다: 앞 조각이 `://` 뒤 사용자
  부분으로 끝나면 `://***`로, 끝 조각이 `@` 앞 사용자 부분으로 시작하면 `***@`로(자른 자리가 `://` 뒤 공백, `/`,
  `"`, `?`, `#`보다 뒤면 사용자 부분이 아니라 그 `@`는 쿼리의 이메일 같은 것이다. 다만 `:`가 `?`·`#`보다 앞에
  있고 `@`가 없으면 비밀번호 안에서 잘린 것으로 보아 끝 조각의 첫 `@`까지 가린다. 가린 부분에 `?`·`#`이 들었으면
  그 뒤는 쿼리 값의 나머지로 읽는다). 끝 조각이 스킴 가운데서
  시작하면(`foossh://…`가 `ssh://…`로 잘림) 그 스킴이 URL의 것인지 모른다: ssh로 읽으면 사용자를 남기므로,
  자른 자리 바로 앞이 스킴 글자면 사용자 부분 전체를 가린다. 자격 증명이 없는 URL이
  그 자리에서 잘리면 호스트까지 가려지는데, 덜 가리는 것보다 낫다. 쿼리의 비밀은 앞 조각에서는 잘린 자리까지
  값으로 읽혀 그대로 가려진다. 끝 조각이 사용자 부분 뒤(호스트, 경로, 쿼리)에서 시작하면 같은 줄에서 자른 자리
  앞의 URL을 끝내는 마지막 글자 뒤 첫 `://`부터 자른 자리까지를 앞에 붙여 가린 뒤 떼어 내, URL이 온전할 때와
  같이 가린다. 쿼리 안 URL에서 잘렸으면 바깥 URL부터 붙어, 그 뒤로 이어지는 바깥 쿼리도 읽힌다. 거꾸로는
  4,096단위까지만 보고, 그 안에 URL을 끝내는 글자가 없고 그 앞에 `://`가 있으면 비밀 값 안에서 잘린 것으로 보아
  첫 매개변수를 가린다. 줄바꿈에서 잘렸으면 줄이 온전해 그대로
  가린다. 가려서 길어진 조각(`***`보다 짧은 사용자 부분)은 잘린 끝에서 덜어 한도 안에 둔다. 가린 사용자
  부분은 통째로 덜고, 생략 수는 두 조각이 원문에서 끝나는 자리 사이의 글자를 센다. 가려서 밀려난 글자 수를
  더하면 `***`로 늘어난 몫까지 세어진다(`https://x@h/y` 1,000개에서 실제 10,501자를 10,571자로).
- 답의 `msg`도 git의 글을 담을 수 있다(Reset의 `reset.notRecorded`, Rollback이 건너뛴 파일 목록). 대화상자는
  `msg`가 있으면 그것으로 다시 쓰므로(`sentence`), `msg`의 문자열도 가리고 `err`와 합쳐 4,000자 안에
  둔다(`shareAnswer`). 대화상자가 `msg.key`로 보일 꼴을 정하므로 키는 남기고 문자열만 자른다: 문자열의
  합이 2,000자를 넘으면 긴 것들을 같은 길이로 잘라 합을 2,000자 안에 두고(짧은 목록은 그대로), `err`는
  받은 글 그대로를 남은 자리에 맞춰 한 번 자른다. 자른 `msg`로 다시 써서 또 자르면 생략 줄이 원문에서 빠진
  수가 아니라 다시 쓴 글에서 빠진 수를 센다. 몫이 생략 표시 줄보다 작으면 앞과 끝을 `…` 하나로 잇는다
  (`cutMiddle`). 패널 자신의 띠(`writeFailed`)는 공유 값이 아니라 git의 글 전체를 받아, 받을 때 보일 값을
  한 번 만든다(아래 "받을 때 준비"). 대화상자를 대신 실행한 패널은 답을 먼저 보내고 띠의 값을 만든다. 값을
  만들다 한 단계 한도를 넘어 끊겨도 대화상자는 답을 받는다.
- 기록이 늘면 버스로 `console`만 알린다. 기록 자체는 공유 값에 넣지 않는다.
- URL의 자격 증명은 명령과 출력 모두 `***`로 가린다(`git-console.js` `hideCredentials`). ssh 계열(스킴에 `ssh`가 든 것:
  `ssh`, `git+ssh`)은 비밀번호만 가린다(사용자는 로그인 이름이라 `ssh://git@…`의 사용자는 남는다). 다른 스킴은
  사용자 부분 전체를 가린다(`https://tok@…`, `git+https://tok@…`처럼 토큰을 사용자 자리에 두는 일이 많다).
  사용자 부분은 공백, `/`, `"`, 그리고 쿼리나 조각을 여는 `?`·`#` 앞의 마지막 `@`까지다(그 뒤의 `@`는
  `?email=me@example.org` 같은 매개변수의 것이다). 다만 사용자 부분에서 `:`가 `?`·`#`보다 앞에 있고, 그 앞에 `@`가
  없고 뒤에 `@`가 있으면 `?`·`#`도 비밀번호의 글자로 보아 공백, `/`, `"` 앞의 마지막 `@`까지 가린다
  (`https://user:pa?ss@host`). 그래서 포트 뒤 쿼리에 `@`가 든 URL(`https://h:8443?email=a@b`)은 호스트까지
  사용자 부분으로 가려진다. 이때 쿼리는 가린 부분 안에서 시작했을 수 있어, 그 뒤의 비밀(`&access_token=…`)은
  호스트부터 쿼리로 읽어 가린다. 훅이 찍는 비밀번호에 `'`, `@`, `?`, `#`이 있을 수 있고, 조금 더 가리는 편이 나머지를
  남기는 것보다 낫다. 쿼리에서는 이름에 비밀을 뜻하는 낱말(`token`, `secret`, `passw`,
  `pwd`, `key`, `signature`, `credential`, `auth`, 또는 이름 전체가 `sig`, `pass`, `pw`. `bypass`나 `swipe`는
  아니다)이 든 매개변수의 값을 대소문자 없이 가린다(`private_token`, `access_token`, `X-Amz-Security-Token`,
  `client_secret`, `api_key`). 이름의 `%XX`는 판정할 때만 풀어 본다(`%74oken`, `private%5Ftoken`). 글에는
  받은 그대로 남는다. 값을 모두 가리지
  않고 이 목록으로 고르는 것은 원격이 찍는 링크(merge request를 만드는 `…/new?merge_request%5Bsource_branch%5D=…`)가
  그대로 열리게 두기 위해서다. 목록에 없는 이름의 비밀(`?t=…`)은 남고, 낱말이 든 다른 이름(`author`, `keyword`)은
  더 가려진다. 쿼리는 사용자 부분 뒤 첫 `?`에서 URL 끝(공백, 제어 문자, `"`, `<`, `>`, git의 인용을 닫는 `'`)이나
  다음 `://`까지다. `'`는 그 뒤가 글 끝, 공백, 제어 문자, 따옴표, `<`, `>`, `:`, `,`, `.`, `;`, `)`, `]`, `}`일 때만 URL을
  끝낸다: 경로의 `O'Brien`은 이어지고, git 문장의 `'…/': …`는 끝난다. 쿼리 안 URL(`?redirect=https://…`)의 글이
  바깥 URL이 끝날 자리까지 이어지면 바깥 쿼리도 그 안으로 이어져, 안쪽 URL의 호스트부터 매개변수
  (`&access_token=…`)를 읽는다. 안쪽 URL의 `?`는 바깥 쿼리 뒤쪽 값의 것(`&next=/p?q=1`)일 수 있어 거기서부터 읽지 않는다. 매개변수는 `&`, `;`, `?`, `#`로 나누어 조각(`#` 뒤)과 쿼리 안 URL의 것도 읽는다.
  비밀 값은 다음 `&`나 `#`, 또는 매개변수(이름과 `=`)를 여는 `;`·`?`까지다: 비밀번호에 `?`나 `;`가 있을 수 있다.
  그래서 git이 인용한 URL 끝에 붙이는 `/`도 함께 가린다(`'…?private_token=***'`). 원격의 URL처럼 URL 하나를
  통째로 받는 자리(Git Remotes)는 `'`를 URL의 글자로만 읽는다(`hideUrl`, `shownUrl`). 스킴은 글자가 아닌 것 뒤에서 시작한다: `://` 바로 앞에 스킴
  글자(영문자, 숫자, `+`, `.`, `-`)가 이어진 구간에서, 앞이 글자가 아닌 첫 영문자부터다. 단어 경계(`\b`)는 밑줄(`_https://…_`), 숫자, 숫자로 끝나는 터미널
  코드(`ESC 7`), 8비트 색 코드(`0x9B` `31m`) 바로 뒤의 URL을 놓친다. 글자로 끝나는 색 코드(`ESC[31m`)는
  스킴에 붙어(`mhttps`) 함께 잡히고 글은 그대로 남는다. 그래서 색 코드 바로 뒤의 ssh URL은 사용자도
  가린다(`mssh`는 ssh 계열이 아니다). URL은 정규식이 아니라 `://`를 네이티브로 찾는다. `@`는 그 URL의 사용자
  부분(공백, `/`, `"` 앞까지) 안에서만 보고, 다음 `@`와 `?`는 한 번 찾아 두었다가 그 앞의 URL들이 지나는 동안
  쓴다. 스킴은 `://`에서 거꾸로 한 번 읽는다. 그래서 글의 각 부분을 대략 한 번 읽는다. 스킴 자리마다
  시도하는 정규식(`(?<![A-Za-z])[A-Za-z][A-Za-z0-9+.-]*:\/\/…`)은 숫자 뒤 영문자마다 다시 시작해, 긴 16진수
  낱말(해시, 키)이 든 줄에서 길이의 제곱으로 든다: 앱의 엔진에서 그런 줄 8,000자에 313 ms, 16,000자는
  끊겼다. URL마다 앞의 `@`를 거꾸로 찾아도(`lastIndexOf`) 자격 증명 없는 URL이 많고 뒤에 `@`가 있는 줄에서
  같은 제곱이 된다: `a://b `를 되풀이한 줄 20,000자에 198 ms, 40,000자는 끊겼다. 지금은 그런 줄 100,000자에
  12 ms, 16진수 줄 100만 자에 11 ms다. 테스트는 결과를 그 정규식과 견주고, 네이티브 찾기와 정규식이 읽은 글자가 글
  길이의 6배 안인지 본다. 다만
  한 줄에 URL이 16자마다 있으면 URL마다 JS로 도는 값이 커서 정규식의 약 2배다(96만 자 한 줄에 약 0.3초).
  가리는 글은 한도(100,000단위) 안으로 먼저 잘리므로 그런 줄도 약 30 ms다. 찾기는 `://` 뒤 같은 줄에 `@`나 `?`가
  있는 줄에만 한다(URL은 줄을 넘지 않고, 사용자 부분의 자격 증명에는 `@`, 쿼리에는 `?`가 있다). 앱의 엔진은 JIT가 없어, 몇 MB
  출력(첫 커밋의 `create mode` 줄, 줄마다 링크를 찍는 훅)을 통째로 훑으면 수백 ms가 걸린다. 다만 그런 줄이
  줄마다 있으면 줄마다 따로 부르는 값이 통째 한 번보다 크다. 그래서 64줄을 넘고 그 줄들이 평균 128단위
  안쪽으로 붙어 있으면, 거기서 마지막 `@`나 `?`의 줄까지는 한 번에 훑는다. 가릴 것이 없으면 받은 글을 그대로
  돌려준다. 쿼리는 URL마다 정규식 하나(`SECRET_PARAM`)가 비밀을 뜻하는 이름의 매개변수만 찾는다. 앱의 엔진에서는
  정규식을 한 번 부르는 값이 그것이 읽는 몇 글자보다 커서, 매개변수마다 나누고 이름을 따로 보면 URL마다 여섯 번쯤
  부르게 된다. 이름에 `%`가 든 매개변수도 같은 정규식이 찾아 내고, 그 이름만 풀어 본다. `%`는 이름의 첫 `%`부터 찾아
  `%`가 이어진 이름도 한 번 읽는다. 이 정규식은 앞보기로 이름 끝의 `=`와 값의 첫 글자부터 확인한다: 없으면
  비밀 낱말이 이어지고 뒤에 값이 없는 긴 이름(원격이 찍는 `?keykeykey…` 한 줄, `=`가 없거나, `=` 뒤가 비었거나
  `&`나 매개변수가 곧바로 오는 것)을 낱말마다 이름 끝까지 다시 읽어 길이의 제곱이 든다(bun에서 200,000자에 약
  7.7~15초, 앱의 엔진에서는 8,000~12,000자에서 끊긴다). 비밀 값 안의 `;`·`?` 뒤를
  보는 앞보기는 다음 구분자까지만 읽는다. URL의 글과 비밀 값의 정규식은 한 글자 묶음이 이어진 구간과 그 사이의
  `:`·`'`(값은 `;`·`?`)로 펼쳐 쓴다: 글자마다 고르는 꼴은 앱의 엔진에서 `?keykey…` 100,000자 한 줄에 약 65 ms,
  펼친 꼴은 약 8 ms다. URL의 글은 다음 `://`에서 멈춘다: 이어 읽으면 쉼표로 이은 URL 줄에서
  URL마다 뒤의 URL들을 다시 읽어 글 길이의 약 1,000배를 읽는다. 테스트는 정규식이 되돌아가며 읽는 몫까지 보려고,
  이런 줄 200,000자 열두 가지(이름, `%` 이름, 값, 작은따옴표, `:`, `@`, `=` 뒤가 비었거나 `&`·`;`·`?`가 곧바로 오는
  이름, `%`만 든 `=` 이름, `%`가 이어진 이름)가 bun에서 1초 안인지 본다.
  쿼리 URL이 줄마다 있는 100,000단위 글은 느린 컴퓨터의 앱에서 약 10~40 ms다(큰 쪽은 쓰레기 수거가
  낀 때).
- 화면도 같이 가린다. 띠와 대화상자의 글은 모두 `ui.js` `scrollText`·`errorStrip`을 거치고, 가운데 놓이는
  글(`ui.js` `notice`, 읽기 실패를 보이는 곳이 있다)도 같다. 알림은 `ui.js` `notify(n, tr)`가 제목과 본문을
  가린다(`shownNote`, 린트가 다른 파일의 Herdr `notify` import를 막는다). 받을 때 준비한 실패(`failure`)를
  본문으로 받으면 그 `shown`을 그대로 쓴다(VCS widget의 `writeFailed`): 다시 가리면 같은 단계에서 같은 값을 한 번
  더 치러, 쿼리 토큰이 줄마다 있는 긴 출력에서 그 단계가 느린 컴퓨터의 앱에서 100 ms를 넘는다. 생략 줄은 알림을 만든 쪽의 `tr`로
  쓴다: `await` 뒤에는 화면의 `speakAs`가 끝나 있어 `words()`가 영어다. `scrollText` 밖에서 git의 글을
  그리는 몇 곳(Push dialog의 파일 읽기 실패, Log panel 필터의 읽기 실패, Restore·Deleted Branches 목록의
  읽기 실패)은 받을 때 준비한 값의 `shown`을 그린다. Push dialog는 계획의 원격(추적 브랜치의 원격은 이름 대신
  URL일 수 있다)과 계획 오류(git의 글일 수 있다)를 계획을 받을 때 한 번 가려 두고(`planShown`), 대상 줄, 계획
  오류, Push·▾ 툴팁, 아래 안내 줄에 그것을 그린다. 계획 자체는 git이 준 그대로 두어 Push 직전에 다시 읽은
  계획과 견준다. Git Remotes도 원격의 URL을 읽을 때 한 번 가려 두고 그린다(원격 정의 창의 URL 칸은 원문). URL을
  통째로 받으므로 그 안의 `'`는 URL의 글자로 읽는다(`shownUrl`).
  가린 글을 다시 가려도 같으므로, 공유 값으로 온 글은 온 그대로 보인다.
- **받을 때 준비**: 실패의 글은 받는 자리에서 한 번, 보일 값으로 만든다(`ui.js` `failure`·`failureOf`,
  `shared-text.js` `prepared`: `{ text, shown, inConsole }`). 받는 자리는 실행기의 답을 받은 작업,
  `askOwner`의 답, `push-failed`, 대화상자를 대신 실행한 패널의 `writeFailed`다. `shown`은 가리고
  `SHOWN_CHARS`(100,000단위) 안으로 자른 글이고, `inConsole`은 원문으로 정한 링크 여부다(아래). 그 값은 띠를
  가진 화면의 상태(`error`, `writeError`)에 있어 화면이나 띠가 닫히면 함께 놓이고, 그리기는 준비된 값만
  읽는다. 띠는 열린 동안 다시 그릴 때마다 그려지고 패널 자신의 띠는 git의 글 전체(훅이 길게 찍으면 몇 MB)를
  받으므로, 그릴 때 가리면 그리기마다 그 값을 치르고 그리기 한도(약 50 ms)를 넘는다. 받는 작업도 한 단계가
  약 0.5초에 끊기고, 자격 증명이 줄마다 있는 글을 통째 가리면 2 MB에서 끊긴다. 그래서 100,000단위를 넘는
  글은 공유 글처럼 먼저 자르고 앞과 끝만 가린다(`hideEnds`). 띠에는 앞과 끝, 그 사이 생략 줄이 남는다. 콘솔도
  출력의 앞과 끝 4,000단위만 남기므로(위), 가운데는 어디에도 남지 않는다. 그 값은 글 길이를 따라 늘어, 5 MB를
  받는 한 단계(띠의 값과 대화상자로 갈 답)가 느린 컴퓨터에서 약 0.17초다. 생략 수를 세려면 버린 가운데까지
  읽어야 하므로, 한 실패를 여러 자리로 자를 때(대화상자의 답과 `push-failed`의 글은 4,000단위, 띠는
  100,000단위) 처음 자르기는 어느 자르기처럼 버린 가운데만 세고, 같은 글을 다시 자르면 두 자르기의 경계
  사이만 더 읽는다(`git-console.js` `gapChars`). 띠의 글 앞에 저장소 이름이 붙어도(`fromRepo`, 화면이 그사이
  다른 저장소로 옮김) 같은 글로 본다. 센 값은 그것을 센 코드의 실행이 끝나면(마이크로태스크) 놓아, 긴 글이 그
  단계 뒤에 mod 힙에 남지 않는다. 그래서 자르기는 한 실행 안에서 잇달아 한다: `serveRequest`가 답을 보낸 바로
  뒤에 띠를 자르고, `await` 앞에서 자르면 다시 센다. `push-failed`의 글은 다시 자르지 않고 보낸 답의 `err`와
  `inConsole`을 그대로 쓴다(Push의 `failed`, `remoteFailure`가 `msg`를 비우므로 같은 글을 같은 언어로 같게
  자른 것이다): 긴 한 줄은 자를 때마다 줄의 처음까지 거꾸로 훑는다. 읽기 실패와 Restore·Deleted
  Branches의 일부만 된 결과도 받을 때 한 번 같은 값으로 만들고 링크는 없다(`ui.js` `readFailure`,
  `shownOnce`: 콘솔은 읽기를 기록하지 않고, 일부만 된 결과는 실패가 아니다). 문자열로 남는 것은 화면의 자기
  문장뿐이고, 짧아서 그릴 때 `shownText`로 가린다. 탭과 패널은 연 뒤 시스템의 언어로 바뀔 수 있어(아래
  "언어"), 화면이 지은 읽기 실패(`msg`나 키로 지은 글)는 언어가 바뀔 때 다시 짓는다(`ui.js` `reworded`, 각
  화면의 `spoke`). git의 글만인 실패는 언어와 상관없어 받은 값 그대로 둔다.
- **호스트 실패는 화면의 글로 보인다**(`host-failure.js` `hostFailure`, `shared-text.js` `prepared`). Herdr는 API가
  실패하면 코드 없이 글만 주고, 그 글은 읽기 어렵다: 기계에 닿지 않으면
  `` `herdr.exec`: <기계> is unreachable: cannot reach <기계>: ssh: … ``처럼 API 이름이 앞에 붙고 기계 이름이 두 번
  나오며, 언제나 영어다. 그래서 받을 때 준비하는 보일 글(`shown`)에서 한 줄 전체가 본 적 있는 호스트 실패인 줄을
  화면의 언어로 바꾼다: 닿지 않는 기계("{machine} 기계에 연결할 수 없습니다." 다음 줄에 ssh의 이유를 받은 그대로),
  동시에 도는 `exec`가 너무 많아 거절됨, git이나 git을 돌리는 `env`를 시작하지 못함(git이 없거나 폴더가 없음:
  글로는 둘을 가를 수 없다), 실행기가 답을 포기함. 글의 꼴은 모두 `host-failure.js` 하나에 있고, 근거가 있는 꼴만
  읽는다([플랫폼](herdr-mod-platform.md)). 짐작으로 넓히면 git의 글("Network is unreachable")을 기계 이름으로
  읽는다. 그래서 hc의 글처럼 API 이름이 없는 줄은 "cannot reach <기계>:"까지 있어야 받는다. 그 밖의 Herdr 글은 받은
  그대로다. 한 줄 전체만 바꾸므로 git의 글과 화면의 문장은 그대로고, 줄 안에 인용된 호스트 실패(패널이 옮긴 뒤
  `fromRepo`가 저장소 이름을 붙인 줄)도 그대로다. `text`(화면이 견주는 값)와 `inConsole`(콘솔 링크)은 받은 글
  그대로로 정한다. 바꾸기는 가리고 자른 뒤의 글(100,000단위 안)에 하므로 자격 증명이 든 이유도 가려져 있고,
  그리기는 준비된 값만 그린다. 바뀐 줄이 있는 값은 `reword(t)`를 갖고, 탭과 패널의 `spoke`가 `reworded`로 다시
  짓는다(Commit panel의 두 띠와 양식의 띠, Log panel의 띠, 각 화면의 읽기 실패). 다시 짓기는 가리고 자른 글에서
  줄만 다시 보므로(그 글을 `base`로 함께 쥔다) git의 글을 다시 가리지 않는다. 그래서 생략 줄("… n자 생략 …")은
  처음 언어로 남는다. `reword`는 실패마다 만든 클로저가 아니라 모두가 함께 쓰는 함수 하나다: Commit panel은 그린
  값을 내용으로 견주어(`commit-shown.js`) 같으면 다시 그리지 않는데, 닿지 않는 기계는 폴링마다 같은 글로 실패하므로
  같은 값이어야 한다. 대화상자는 연 쪽의 언어로 고정이라 다시 짓지 않는다.
- 준비된 값은 객체라 `.child()`에 그대로 넘기면 render가 예외로 끝나 창이 마지막 그림에 멈추고, 문자열
  자리(툴팁, 문자열 잇기, `t(…)`의 인자)에 넣으면 `[object Object]`가 된다. `ui.js`는 herdr를 import해
  모든 화면을 그려 볼 수는 없으므로, `failure-fields.test.mjs`가 화면 소스를 훑는다: 준비된 값을 받는 필드와
  지역 변수, 그것을 넘겨받는 메서드 인자가 참·거짓 판단(`if`, `!`, `?:`의 조건, `&&`의 왼쪽, 비교),
  `shown`·`inConsole`, 그리고 `errorStrip`·`scrollText`·`notice`의 인자로만 쓰이는지 본다. `||`·`??`·`?:`로
  넘어가는 값도 그 값을 받는 호출이 그 셋이어야 하고, 템플릿의 `${…}`나 `+` 옆에는 올 수 없다. 같은
  테스트가 `ui.js` `notify`의 호출이 모두 두 번째 인자로 `t`를 넘기는지(여러 줄, 끝 쉼표도), 탭과 패널이
  준비된 값(`readFailure`, `failure`, `failureOf`, `shownOnce`)으로 채운 필드를 `reworded`로 다시 짓는지도 본다. 필드가 아닌 곳(Stash 탭의 Map 항목)에 둔
  글은 그 클래스의 `spoke`가 무언가를 `reworded`로 다시 짓는지만 본다. 보지 못하는 것: 준비 함수를 한 번도
  거치지 않는 필드(통째로 문자열인 화면), 패널이 부분(Log panel 필터, Stash 탭)의 `spoke`를 부르는지.
- 시각 칸은 시:분:초만이고, 날이 바뀌는 자리(첫 기록 앞 포함)에 날짜 줄 하나를 둔다: 오늘, 어제, 그 밖은
  날짜. 날짜 줄은 다른 줄과 높이가 같은 한 줄이라 창 목록(WindowedList)의 고정 줄 높이와 끝으로 가기가
  그대로다. 시각 앞에 날짜를 붙이면 시각 칸 너비가 줄마다 달라져 저장소·명령 칸이 어긋나고, 같은 날짜가
  줄마다 되풀이된다. 행(`consoleRows`)은 날짜 줄의 시각만 갖고, "오늘"은 그릴 때의 로컬 날짜로 화면이
  정한다(`formatDay`).
- 실패 띠의 "콘솔에서 보기"는 콘솔에 그 실패가 있을 때만 있다: 띠의 글에, 기록기가 받은 최근 실패
  20개 가운데 하나의 stderr 첫 줄이나 stdout 첫 줄이 들어 있을 때(`git.js` `inConsole`, 이 기억은 3절
  "사본과 상태"의 예외다). 둘을 보는 것은 실행기의 `err`가 stderr이고, stderr가 비면 stdout이어서다.
  줄 맞추기는 git을 실행한 사본이 실패를 받을 때 한 번, 실행기가 준 글 그대로에만 쓴다(위 "받을 때 준비").
  대화상자로 가는 답과 다른 Commit panel에 가는 push 실패 글은 가리고 잘려(위) 맞출 줄이 빠지거나(가린 URL,
  가운데로 빠진 stderr 첫 줄) 다른 실패와 같은 줄만 남을 수 있다. git의 여러 오류가 같은 안내(`'git <command> [<revision>...] -- [<file>...]'`)로
  끝나고, 생략 표시는 잘렸다는 것만 말할 뿐 어느 명령의 글인지 말하지 않는다. 그래서 실행한 사본이 자르기
  전의 글로 판정해 답과 `push-failed`에 `inConsole`(참·거짓)을 싣고, 받는 화면은 그 값을 띠에 그대로 둔다
  (`ui.js` `failureOf`: 대화상자는 `askOwner`의 답에서, Commit panel은 `push-failed`에서). 그 띠는 줄을
  다시 맞추지 않으므로, 가린 뒤 같아지는 두 실패(URL의 사용자만 다른, 기록된 쓰기와 기록되지 않은 읽기)도
  띠마다 보낸 쪽의 답을 따른다. 패널 자신의 띠는 git의 글 전체(몇 MB)를 받을 수 있다. 기억한 줄 최대
  40개를 몇 MB에서 찾으면 앱의 엔진에서 1 MB에 약 150 ms라 받는 작업의 한도를 누른다. 그래서 8,000단위를
  넘는 글은 앞과 끝 4,000단위에서만 찾는다. 실행기의 `err`는 기억한 첫 줄로 시작하고, 더 깊은 곳의
  줄은 링크가 빠질 뿐 틀린 링크를 얻지 않는다. 10자보다 짧은 줄(`error`, `FAILED`, 훅의
  `lint:`)은 거의 모든 띠에 맞으므로 기억하지 않는다. 콘솔은 `READ` 읽기를 기록하지 않으므로 그런 읽기의
  실패, git을 부르기 전 검사의 문장, Files panel의 자체 오류에는 링크가 없다. 링크가 있으면 콘솔이 다른
  저장소의 지난 실패 같은 엉뚱한 끝을 보인다. 화면마다 띠의 출처를 표시하는 대신 글로 맞추는 이유는,
  한 띠(Log panel의 띠 등)가 읽기·쓰기·검사 문장을 함께 받아 출처가 자리마다 갈리기 때문이다. `READ`
  읽기의 실패를 기록하지 않는 이유는, 종료 코드가 답인 읽기(`rev-parse --verify`, `merge-base --is-ancestor`,
  `config --get` 등)가 많고 주기 읽기가 같은 실패로 기록 파일을 거듭 다시 쓰기 때문이다.
- **두 자리.** workbench 레이아웃에서는 Git panel의 Console 탭(블록), 다른 레이아웃에서는 space마다 하나인
  탭이다. Git Console과 "콘솔에서 보기"는 `ui.js` `showConsole` 하나로 간다: `git-panel.js` `showSteps`가
  자리가 있다고 하면 콘솔 자식을 고르고(`layout.select`) stack을 보인 뒤(`layout.show`) `console-end`를
  보내고, 없으면 탭을 고르거나 연다. 고르기를 먼저 하는 것은 숨은 부모를 보이며 자식을 고르는 앱 명령이
  하나로 없어서다(Commit panel을 여는 `cmd-k`와 같다). Herdr의 `select`는 stack의 `active`만 옮기므로,
  고른 자식이 스스로 숨어 있으면 그 자식도 보인다(`pickSteps`). 탭 줄도 같은 함수로 고른다.
- **Log panel이 연 대화상자는 묻기 전에 Log panel을 앞에 낸다** (`ui.js` `askOwner`). 사본은 그릴 때 요청을
  받는데(`main.js` render의 `pump`), 콘솔 뒤의 Log panel은 그려지지 않는다. 대화상자의 "콘솔에서 보기"가
  콘솔을 앞에 낸 뒤 다시 누르면 요청이 3초 뒤 만료됐다. 그래서 Git panel의 Log panel 사본은 버스 id가
  `log-panel-`로 시작하고(`subscribe`), 그 사본이 연 대화상자는 Log panel이 앞이 아니면 `showSteps(…, "log")`를
  먼저 부른다. 이어서 올리는 요청이 공유 값을 바꿔 창 전체를 다시 그리므로, 앞에 온 사본이 그때 요청을 받는다.
- **모두 지우기는 화면에서만.** 기록 파일은 모든 콘솔이 함께 보므로 지우지 않는다. 누른 사본은 그때 읽은
  마지막 기록의 id를 기억하고, 파일에서 그 뒤에 쌓인 기록만 보인다(`git-console.js` `afterClear`). 시각으로
  가르지 않는 것은 기록의 시각이 명령을 시작한 때여서다: 다른 저장소에서 먼저 시작해 나중에 끝난 push는
  더 이른 시각으로 뒤에 쌓인다. 그 id가 오래되어 파일 앞에서 잘려 나갔으면 남은 기록이 다 그 뒤다.
  사본이 새로 시작하거나(레이아웃 전환, 앱 재시작) Git Console·"콘솔에서 보기"가 그 콘솔을 앞에 내면
  다시 다 보인다: workbench 레이아웃의 콘솔은 창에 하나라, 지운 채로 두면 띠의 실패를 볼 길이 없다.
  `console-end`는 앞에 낸 콘솔만 가리킨다(`git-panel.js` `consoleEndFor`): 보낸 창의 Git panel 콘솔, 또는 고른
  space 탭의 콘솔(탭 화면은 main.js가 찾은 자기 pane으로 탭을 안다). 다른 콘솔은 보던 자리 그대로다.
  사건은 모든 창의 사본에 가므로, Git panel 콘솔은 사건에 실린 창의 활성 space가 자기 창의 것일 때만 받는다
  (`commit-focus`와 같다). 자기 탭을 아직 모르는 콘솔은 고른 탭인지 알 수 없다: 탭의 `console-end`를 받으면
  끝으로만 가고(`"end"`) 모두 지우기는 풀지 않는다. 풀면 다른 콘솔의 모두 지우기까지 풀린다. 그래서 Git
  panel이 없는 레이아웃의 콘솔 탭도 `newTab`으로 열어 claim을 단다: Herdr가 pane을 주지 않아도 재시작 뒤 그
  claim으로 자기 pane, 곧 자기 탭을 찾는다. 예전 판이 claim 없이 연 탭은 재시작 뒤 자기 pane을 모를 수 있어,
  그런 콘솔은 모두 지우기를 끄고 툴팁으로 탭을 닫고 Git 콘솔로 다시 열라고 한다(`clearable`, `tabPane`으로
  본다): 지우면 "콘솔에서 보기"가 실패를 다시 보일 길이 없다.
- **소프트 랩은 행을 잘라서 한다.** 목록(`WindowedList`)은 모든 행을 한 높이로 그리므로 글자가 스스로
  감싸게 둘 수 없다. 켜면 긴 줄을 목록 너비에 맞는 행 여러 개로 자른다(`console-wrap.js`). 너비는 재지
  않고 고정폭 글꼴의 칸으로 센다: 12px 글꼴의 0.6 em(기본 글꼴과 대부분의 고정폭 글꼴)이 한 칸, 넓은 글자(CJK,
  전각, 그림으로 그리는 이모지)는 두 칸, 행 끝에 한 칸을 비운다. U+10000 아래의 그림 이모지(✅ ☕ ⭐ 같은 East
  Asian Width W)도 두 칸으로 센다: 커밋 제목의 gitmoji가 흔히 이것이다. 기본이 글자인 이모지(❤ ✔ ☺)는 그림
  선택자(VS16)가 없으면 한 칸이다: 글꼴이 그림으로 그리면 한 칸씩 모자라고, 행 끝에 비운 한 칸이 하나까지만
  받아 준다(README 알려진 한계). 한글·한자는 대체 글꼴이 두 칸보다
  좁게 그리므로 행이 조금 일찍 끝날 뿐이다. macOS 이모지 글꼴은 이모지를 약 2.2칸(12px에서 두 칸 14.4 px를
  16 px로) 그려, 이모지가 많은 행은 끝이 가려질 수 있다(README 알려진 한계, 세는 방식은 그대로). 0.6 em보다
  넓은 터미널 글꼴이면 행 끝이 가려질 수 있다. 맞는 마지막 공백 뒤에서 자르고, 없으면 칸이 다한 곳에서 자른다. 명령의 다음 행은 시각과
  저장소 자리를 보이지 않게 그려 글이 명령 글 아래에서 시작한다: 글꼴이 그 둘을 몇 px로 그리든 맞는다. 시각과
  자리가 남기는 칸이 8칸보다 적으면(좁은 목록의 긴 저장소 이름과 기계) 그 둘이 한 행을 따로 쓰고, 글은 그
  아래 출력 들여쓰기에서 출력 칸으로 자른다(`commandColumns`가 null, 행의 `alone`).
- 그린 글자 하나 안에서는 자르지 않는다(`starts`): 서로게이트 쌍, 앞 글자에 붙는 부호(유니코드 범주 M 전부:
  결합 부호, 가나의 탁점, 인도계 문자의 모음 기호, 이체 선택자. QuickJS의 정규식은 `\p{M}`을 안다), 음절에서
  떨어져 쓴 한글 중성·종성(NFD, macOS가 파일 이름을 이렇게 쓸 수 있다),
  ZWJ와 그 뒤 글자, 피부색, 태그 문자, 국기의 두 번째 지역 표시자(앞의 지역 표시자 수가 짝수면 새 국기).
  grapheme 규칙 전체는 QuickJS에 없는 `Intl.Segmenter`가 있어야 해서 이 목록만 본다. 결합 부호와 이은
  이모지는 그리지 않는 칸도 한 칸으로 세어, 틀려도 넓은 쪽으로 틀린다.
- 켜고 끄기는 앱 설정 `console.softWrap` 하나라 모든 콘솔이 같다(처음엔 꺼짐). 너비가 바뀌거나 켜고 끄거나
  기록을 다시 읽을 때 맨 위에 있던 글자가 든 조각이 맨 위에 남고(`pieceAt`), 끝을 보고 있었으면 끝이 남는다.
  맨 위 행은 배열 자리가 아니라 기록 id, 기록 안의 행, 글자 위치로 찾는다(`recordAt`·`rowAtRecord`): 가득
  찬 기록은 다시 읽을 때 맨 앞 기록을 잃어 배열 자리가 밀린다. 그 기록마저 빠졌으면 첫 행으로 간다. 자르기가
  끝나기 전에는 자르지 않은 행이나 옛 너비의 조각을 그려 맨 위 조각이 그 글자에서 시작하지 않으므로, 마지막으로
  남긴 글자를 그 행이나 조각이 아직 담는 동안 기억해 둔다(`top`). 자른 행은 행이나
  너비가 바뀔 때만 다시 만들고, 끄면 버린다. 첫 읽기 전에는 자르지 않는다: 레이아웃 전환으로 다시 시작한
  사본은 크기를 기록보다 먼저 받는데, 그때 빈 행을 자르면 읽은 뒤에도 그 빈 자르기를 그릴 수 있다.
- **저장은 한 번에 하나만 한다** (`turnWrap`). 버튼은 누르는 즉시 화면을 바꾸고, 저장 중에 다시 누르면 그
  저장이 끝난 뒤 마지막으로 누른 값을 다시 저장한다. 그래서 빨리 여러 번 눌러도 설정은 버튼이 보이는 대로
  끝난다. 저장 중에는 다른 콘솔의 `console-wrap`을 받아도 설정을 다시 읽지 않는다: 아직 옛 값이 적힌
  파일을 읽어 방금 누른 값을 되돌릴 수 있다. 같은 까닭으로 누르기 전에 시작한 읽기가 저장 뒤에 끝나면 그 값을
  버린다: 읽기와 누름마다 순번(`wrapAsks`)을 올리고, 끝난 읽기는 자기 순번이 마지막일 때만 쓴다.
- **자르기는 타이머 차례마다 나눠 한다** (`wrapJob`·`wrapTurn`). 가득 찬 기록(512 KiB)을 한 번에 자르면
  느린 컴퓨터의 앱에서 94~169 ms 동안 화면이 멈췄다. 사건과 타이머의 한도(500 ms)에는 닿지 않지만 그동안
  아무것도 그리지 못한다. 한 차례는 8 ms(`TURN`)가 지날 때까지 조각(part)을 자른다. 한 조각은 자른 글자 수에
  보이는 행마다 16(`ROW_COST`)을 더해 약 16,000(`SLICE`)에서 멈춘다: 좁은 목록에서는 행을 만드는 일이
  글자 세기보다 커서 행도 센다. 첫 차례는 바꾼 자리에서 바로 자르므로 짧은 기록은 곧바로 바뀐다. 다 자를
  때까지 목록은 너비가 바뀌었으면 옛 너비로 자른 행을, 켤 때와 새로 읽은 행은 자르지 않은 행을 그린다(`view`):
  다른 읽기의 자르기는 다른 줄을 보이기 때문이다.
- **다시 읽은 기록은 전에 자른 조각을 물려받는다** (`carry`). 기록은 끝에서만 자라거나, 최대 512 KiB를
  넘으면 맨 앞의 오래된 기록을 통째로 잃는다. 그래서 새 행의 첫 기록을 옛 자르기에서 id로 찾고, 옛 자르기가
  자른 행이 옮긴 자리에서 모두 같은지 행마다 본다: 손으로 고친 기록(지운 토큰)은 id가 그대로라, 끝 행만 보면
  옛 글의 조각이 계속 보인다. 가득 찬 기록의 다시 읽기 한 번이 JIT 없는 node에서 0.5~1.4 ms다. 맞으면 그
  조각을 그대로 가져오고 새 행만 자른다. 조각마다 `from`은
  두고 `shift`만 늘려, 배열을 고치지 않고 통째로 복사한다(`rowOf` = `from - shift`): 하나씩 고치면 좁은
  목록에서 16 ms가 들었다. 그래서 새 명령은 읽기와 같은 차례에 잘려 나온다. 모두 지우기 뒤 다시 전부 보일
  때는 옛 자르기에 없던 기록으로 시작하므로 물려받지 않는다. 진행 중인 자르기를 먼저 보고, 맞지 않을 때만
  마지막으로 끝난 자르기를 본다: 기록이 이어 올 때 끝난 짧은 자르기부터 물려받으면 같은 구간을 다시 자른다.
  저장소마다 센 명령 칸(`byPlace`)은 물려받지 않는다: 물려받은 조각은 다시 세지 않고, 사라진 저장소의 칸만
  쌓인다.
- `console-wrap.test.mjs`가 조각마다 읽은 글자와 만든 행이 예산을 넘지 않는지(마지막 행 하나만큼까지) 4,000과
  기본 예산(`SLICE`)으로 세어 보고, 가득 찬 기록이 기본 예산으로 30조각보다 많이 나뉘는지 본다. 시간은
  `node --jitless`로 2,000,000번 도는 빈 반복과 견줘 잰다. 목표는 중앙값 조각이 그 1/20(앱에서 약 5 ms)이지만,
  빈 반복과 작은 문자열·객체를 많이 만드는 자르기의 비가 컴퓨터마다 달라(1/20의 0.4~1.0배) 검사는 1/10까지
  둔다. 다섯 바퀴가 각각 빈 반복과 조각을 재고, 가장 빠른 빈 반복과 폭마다 가장 빠른 중앙값 조각을 견준다:
  다른 일은 아무 바퀴나 늦추고, 한 덩어리인 빈 반복을 더 자주 늦춘다. 가장 긴 조각은 같은 이유로 보지
  않는다. 조각의 크기는 세어 본 예산이 막고, 시간 검사는 몇 배 느려진 조각(예산이 없으면 39~106배)을 잡는다.
- 넓은 글자는 `replace`로 지우고 줄어든 길이로 센다. QuickJS(wasm)에서 넓은 글자가 섞인 줄 약 12만 자의
  칸 세기가 글자를 하나씩 볼 때 12 ms, `replace`로 2 ms였다. 전역 `match`는 맞은 글자마다 문자열을 만들어
  더 느리다. 자를 자리는 넘친 칸의 반씩 줄여 찾는다. 공백은 그 조각 범위 안에서만 뒤로 찾는다(`lastSpace`):
  `lastIndexOf`만 쓰면 공백 없는 긴 줄의 조각마다 줄 처음까지 다시 읽는다.

### VCS widget과 VCS Operations popup

- 위젯은 시작할 때, 따라가는 폴더가 바뀔 때, 그 저장소의 `changed`, git 폴더에서 ref·HEAD·진행 중
  동작의 상태 파일·index가 바뀔 때(이 컴퓨터만, `git-log.js`의 `stateChanged`), 보이는 동안 10초마다 읽는다
  (창이 보이지 않으면 뒤의 둘은 쉰다: 위 "패널이 따르는 저장소").
  터미널의 `git merge`·`checkout`은 파일을 여럿 쓰는데 감시는 첫 파일에 깨어나고, 다음 감시를 걸기 전에
  쓰인 나머지는 놓칠 수 있다. 그래서 감시로 깬 화면(Commit panel, Log panel, 위젯)은 곧바로 읽고 1초 뒤에
  한 번 더 읽는다(`folder-watch.js`의 `watchSettled`). Commit panel의 작업 트리 감시는 `.git` 안의
  상관없는 변경에는 깨지 않고(`folderChanged`, 아래 Files panel), 그 사이에 또 깨면
  1초가 지나기를 기다려 한 번에 읽는다(`gap`): dev 서버 캐시나 로그처럼 계속 바뀌는 폴더가 바뀔 때마다 git 다섯
  번을 부르지 않게 하고, 변경이 보이는 것은 많아야 1초 늦어진다. 그 패널의 읽기는 마지막 그림과 같은 것을 읽으면
  다시 그리기를 청하지 않는다(`commit-shown.js`)
  (`git-heads.js`의 `widgetFace`가 무엇을 보일지 정한다). 최근 브랜치는 HEAD reflog의
  `checkout: moving from X to Y`에서 최대 5개, 지금 있는 로컬 브랜치만이다. 팝업은 380×520 고정이고
  거르면 항목만 준다.
- **위젯은 진행 중인 작업이 있을 때만 `git status`를 돌린다**(`git-operation.js` `readOperation`의
  `ongoing`). `git status`는 작업 트리 전체를 훑어 파일이 많을수록 비싸고, 위젯은 충돌 파일을 작업이
  진행 중일 때만 쓴다(`widgetFace`, 팝업에 넘기는 `ongoing(op)`). 그래서 상태 파일을 먼저 읽고 아무것도
  없으면 거기서 끝낸다: 파일 20,000개 저장소에서 진행 중 작업 읽기 한 번의 CPU가 약 230 ms에서 약 15 ms다.
  그 답의 `conflicts`는 충돌한 stash 풀기 뒤에도 비어 있고 `head`는 null이라, 그 둘을 쓰는 화면은 이
  선택지 없이 읽는다. Status bar의 Git Section도 같은 위젯이라 같다.
- **앱을 켤 때의 "폴더 없음"은 답이 아니다.** 앱을 켠 직후에는 Herdr가 이 컴퓨터의 레이아웃을 다 읽을
  때까지 `spaces()`가 비어 따를 폴더가 없다([플랫폼](herdr-mod-platform.md)). 위젯 블록이 그것을 "폴더
  없음"의 답으로 받으면 빈 위젯을 그려 블록이 4px로 접히고, 폴더가 온 뒤의 스켈레톤 막대는 그 4px에 그려져
  안 보이다가 첫 답에서야 넓어진다. 탭 줄이 한 번 밀렸다 돌아오는 것이다. 그래서 `location()`이 폴더가
  없을 때 Herdr가 아직 읽는 중인지(`loading`, `focus-repo.js`의 `layoutLoading`)를 함께 주고, 위젯은
  그동안 `read`를 켜지 않아 스켈레톤 막대가 레이아웃이 기억한 폭을 지킨다. 읽는 중인지는 `machines()`의
  `layout`으로 가른다: 활성 space가 있으면 그 기계가 `loading`일 때, 없으면 어느 기계든 `loading`이거나
  목록이 비었을 때다. Herdr가 첫 읽기가 끝나면(실패해도) `loading`을 거두므로 막대가 남지 않는다. 다 읽은
  뒤에도 폴더가 없으면 접힌다. 읽기가 끝나는 것은 다음 `render`의 `catchUp`이 보고, 다시 그려지지
  않으면 10초 주기 읽기가 본다. 그 답은 그 자리에서 `cx.notify()`로 그린다: 폴더가 오지 않아 맥락이 그대로라
  다른 무엇도 스켈레톤 막대를 다시 그리지 않는다. 시간 상한은 두지 않았다: 짧으면 느린 시작에 접힘이 돌아오고, 길면
  Herdr의 신호와 같아진다. Log panel 안의 위젯은 `read`로 그리지 않아(첫 답 전에는 아무것도 없음) 보이는
  차이가 없고, Commit panel과 Log panel은 폴더가 없으면 아무것도 결론 내지 않고 스켈레톤에 남는다.
- VCS Operations popup의 항목 표는 `vcs-ops.js`의 `VCS_OPS`, 처리는 `view-vcs-ops.js`의 `VCS_ACTIONS`다.
  처리가 없는 항목은 보이지 않는다. 지금은 모든 항목에 처리가 있고, `vcs-ops.test.mjs`가 처리 없는
  항목이 없는지 본다. 보이는 앞 10개에 1~9·0이 붙고, 꺼진 항목의 번호는 아무것도 고르지
  않는다. 팝업은 고른 것을 주인 패널에 버스로 답하고 그 패널이 실행한다(메뉴와 같은 방식). 롤백은
  Commit panel만 처리하므로 Log panel이 주인이면 빠진다. 브랜치…는 VCS widget 팝업을 연다. 변경 내용
  스태시 취소…는 가장 최근 stash로 연다.
- 메뉴 막대 API가 없어 Git 메뉴 대신 이 팝업이 같은 항목을 모은다.

### PR button과 PR popup

- **버튼의 글자는 팝업이 열렸든 닫혔든 `foreground`다.** Git 버튼처럼 패널을 켜고 끄는 버튼이 아니라 팝업을 여는
  버튼이다. 꺼진 버튼의 `muted`로 그리면 쓸 수 없는 것처럼 보인다. 옆의 VCS widget과 같은 색을 쓰고, 열림은 배경만으로 알린다. 흐린
  표시는 읽지 못했을 때만 쓴다.
- **버튼의 아이콘은 옆 Git 버튼 아이콘의 파랑이다**(`ui-icons.js` `VCS_BLUE`). Git 버튼은 파일의 색을 그대로 그리고 PR 아이콘은 다른
  세트의 단색 그림이라, 같은 값을 상수로 두고 `ui-icons.test.mjs`가 파일의 색과 대조한다.
- **읽기, 저장, 열기는 버튼 사본이 한다.** 팝업 사본은 닫히면 다음 `await` 뒤로 돌지 않아, 팝업이 스스로 저장하면
  고르고 바로 닫을 때 잃을 수 있다. 팝업은 버스로 부탁하고(`pr-read`, `pr-save`, 받을 사본은 `owner`) 여는 명령은
  답으로 넘긴다. 읽은 값은 모듈 상태 하나(`pr-state.js`)라 팝업의 새로고침이 버튼의 수도 바꾼다.
- **평소에는 셋만, 팝업을 열 때 다섯을 찾는다**(`pr-read.js`의 `full`). 팀 요청과 리뷰한 풀 리퀘스트는 버튼의 수에 들지
  않는다. 보이는 계정 가운데 읽었지만 다섯을 다 찾지 않은 것이 있으면(`prModel`의 `partial`, 지금 가진 목록에서 계산한다) 팀 묶음, 팀 요청,
  봇의 머리줄에 수를 적지 않는다: 읽은 봇이 있어도 그 수는 틀린 말이 된다. 한 번도 읽지 못한 계정은 여기에 넣지 않는다: 이유를
  실패 줄이 말하고, 늘 실패하는 계정 하나가 다른 계정의 수를 지우지 않는다.
- **다섯을 찾은 답은 늦게 와도 받고, 짧은 읽기의 늦은 답만 버린다**(`readPrList`). 짧은 읽기는 팀 요청을 찾지 않아, 먼저
  끝난 짧은 읽기 때문에 긴 답을 버리면 팀 요청을 잃는다. 긴 답에 섞인 몇 초 앞선 값은 다음 읽기가 바로잡는다.
- **팀은 본 읽기와 나란한 요청 하나로 따로 묻는다**(`readTeams`). `read:org`가 없는 토큰이 팀 필드를 물으면 GitHub가 그
  조회 전체를 거절할 수 있어, 합치면 풀 리퀘스트 목록까지 잃는다. 이 요청의 실패는 계정의 실패가 아니다: 계정의
  `teams.failed`에만 남고 버튼은 흐려지지 않으며, 앞서 읽은 팀이 있으면 그것을 쓴다(`keepTeams`). 본 읽기의 답은 이 답까지
  기다려 함께 받는다. 팝업의 줄이 "팀 요청"에 모였다가 곧 흩어지지 않게 하려는 것이다.
- **팀 묶음은 조직과 slug로 가르고 이름은 보이는 데만 쓴다**(`teamBook`, `teamGroup`). 이름은 조직마다 같을 수 있고 바뀐다. 계정이
  여럿이면 모든 계정의 팀이 내 팀이고, 요청받은 팀은 그 요청을 지금 받은 계정들의 답만 합친다: 요청이 떠난 계정에는 옛 답이 남아 있을 수 있다. 그래서 계정 메뉴는
  줄을 줄일 뿐 줄의 묶음을 바꾸지 않는다. 내 팀이 하나도 안 맞을 때 요청받은 팀이 하나뿐이면 그 팀으로 본다: 부모 팀으로 온
  요청은 부모의 이름으로 온다. 여럿이거나 볼 수 없는 리뷰어(`null`)가 섞여 있으면 어느 것이 나를 부른 것인지 알 수 없어 "팀 요청"에 둔다.
- **팀 이름의 말은 `teamLabels` 하나가 만든다.** 머리줄과 툴팁이 함께 쓴다. 같은 이름인지는 만든 말로 비교한다: "디자인"과 "디자인
  팀"은 다른 이름이지만 화면에서는 같다.
- **팀의 조용한 부분은 접힘 id의 표시가 팀 열쇠 앞에 온다**(`team-quiet:`). 뒤에 붙이면 slug가 `shop-quiet`인 팀의
  묶음과 id가 같아져 둘이 함께 접힌다.
- **다섯을 찾는 동안에는 다른 읽기를 시작하지 않는다.** 그 답이 짧은 읽기의 것까지 가져온다. 읽기마다 시작할 때까지
  뜬 버튼 사본의 수를 적어, 그 뒤에 뜬 사본은 기다리지 않는다: 레이아웃을 바꾸면 읽던 사본이 사라지고 그 답은 오지 않는다.
- **수는 읽은 것만 센다.** 찾기 하나가 넘겨주는 50개를 넘은 것은 어느 묶음에 들지 모르므로 묶음에 더하지 않고, 찾기마다
  한 줄(`over`)로 전체 수와 GitHub의 그 찾기를 보인다. 찾는 조건은 `prSearch` 하나가 읽기에는 `@me`로, 페이지 주소에는
  로그인으로 만든다: 브라우저가 다른 계정으로 로그인해 있을 수 있다.
- **일부만 온 답은 그 찾기의 앞선 목록을 지우지 않는다**(`keepPrs`). 빠진 것이 닫힌 것인지 이번에 못 읽은 것인지 가를 수
  없어 남기고, 이유는 그 찾기를 다시 온전히 읽을 때까지 보인다. 그 사이 닫힌 풀 리퀘스트도 그때까지 남는다.
- **닫힌 내 풀 리퀘스트는 다른 계정의 앞선 목록에서도 지운다**(`closedOf`). 팀 요청과 리뷰한 것은 팝업을 열 때만
  다시 찾으므로, 다른 계정이 리뷰한 내 풀 리퀘스트는 병합한 뒤에도 그 목록에 남는다. 올린 계정의 찾기에 있다가,
  그 찾기를 50개 안에서 온전히 다시 읽으니 빠진 것만 닫힌 것으로 본다. 처음부터 없던 것은 그 계정의 토큰이
  저장소를 못 보는 것일 수 있어 남긴다.
- **숨김은 더 새로운 갱신을 읽었을 때만 풀린다**(`changedHidden`). 파일에서 지울 기록은 읽은 그때
  주소와 숨긴 갱신 시각으로 정한다(`showChanged`): 저장할 때 다시 정하면 그 사이 옛 사본만 남은 목록이 풀린 숨김을
  되살린다. 그 뒤 다시 숨긴 기록은 남는다. 목록에 없는 것은 닫혔다는 증거가 아니다: 로그아웃, 실패, 50개 초과가
  똑같이 보인다. 대신 저장할 때 `HIDDEN_MAX`까지만 두고, 넘으면 목록에 없는 것부터 버린다(`capHidden`).
- **수는 숨긴 것을 안 뒤에 보인다.** 설정 파일을 읽기 전의 수는 숨긴 풀 리퀘스트까지 세므로, 그 전에는 `PR`만
  보인다. 설정 파일 읽기가 실패하면 타이머마다 다시 읽고, 세 번 실패하면 수가 영영 안 나오지 않게 그대로 보인다. GitHub를
  읽지 못하면 앞의 수를 흐리게 두고 0으로 바꾸지 않는다.
- **읽지 못한 계정이 있으면 없다고 말하지 않는다.** 보이는 계정 가운데 읽지 못한 것이 있고 내 차례가 0이면 팝업은 수를
  `—`로 적는다: 못 읽은 계정에 리뷰 요청이 있을 수 있다. 한 번도 읽지 못한 계정의 수도 0이 아니라 없음(`null`)이다.
- **환경 변수의 토큰은 gh의 활성 계정으로 읽는다**(`accountsOf`의 `fromEnv`). `GH_TOKEN`이나 `GITHUB_TOKEN`으로만 로그인한
  계정의 토큰은 gh에 저장돼 있지 않아 `gh auth token --user`가 주지 못한다. GitHub에 닿지 못하면 gh는 그 계정의 이름을
  비워 답하는데, 이것은 로그아웃이 아니라 실패라 앞서 읽은 것을 둔다.
- **gh가 실패한 이유는 stderr의 첫 줄이 아니라 `! `로 시작하지 않는 첫 줄이다**(`ghWords`). gh는 토큰 만료일 같은 알림을 이유보다 먼저
  적는다. 알림뿐이면 이유가 없는 것으로 보고 종료 코드나 HTTP 상태를 적는다. gh를 부르는 읽기는 모두 이 함수를 쓴다.
- **로그인 거절은 GitHub의 답으로 가른다**(`pr-read.js`의 `signIn`). `gh api`는 GitHub의 오류 답을 stdout에 그대로 내므로 그
  JSON의 `message`와 `status`(401)를 읽고, 토큰이 없는 것은 종료 코드로 안다. 다시 읽기만 해서는 풀리지 않는 실패라
  할 일을 먼저 적는다. 모양이 다른 답은 보통 실패다.
- **고른 것은 바꾸는 함수로 쌓는다**(`hidePr`, `foldAs` 등). 저장할 때 파일이 지금 가진 값 위에 다시 적용하므로, 다른
  사본이 그 사이 저장한 것을 덮지 않는다. 저장하지 못하면 화면도 파일의 값으로 돌아간다. 오래 답이 없어 다음 저장에
  차례를 넘긴 저장은 다시 쓰려 할 때 `LEAVE`로 그만두어, 늦게 깨어나도 나중에 고른 것을 되돌리지 않는다.
- **메뉴 둘은 팝업이 자기 안에 그린다**(`menuSpot`). 창의 가장자리가 아니라 팝업의 가장자리에서 뒤집고 당긴다. 메뉴가
  열린 동안만 Esc를 받아 메뉴만 닫는다.
- **누름과 키는 지금 그려진 줄에 작용한다.** 새로 읽은 것은 그릴 때만 받아들이고(`look`), 메뉴가 열린 동안에는 그리기도
  받아들이지 않는다. 그 사이 줄이 바뀌면 메뉴가 놓인 줄과 메뉴의 풀 리퀘스트가 달라진다. 받아들일 때
  보이던 키보드 줄의 자리나 목록의 높이가 바뀌었으면 그 줄이 보이게 따라간다. 둘 다 그대로거나 막대를 끄는 중이면 스크롤은
  사람이 둔 그대로다. 보이지 않던 줄은 Enter가 열지 않고 먼저 보인다.
- **다른 계정을 고르면 목록은 맨 위에서 시작한다**(`narrow`). 스크롤, 키보드와 포인터의 줄, 펼친 제목을 비운다. 앞 목록에서 있던
  줄을 따라가면 새 계정의 첫 풀 리퀘스트들을 건너뛴다. 새로 읽기, 숨기기, 접기는 같은 목록이 바뀌는 것이라 자리를 지킨다.
- **Tab은 팝업의 키 문맥에 묶는다**(`cx.bind_keys`). 팝업의 `on_key_down`에는 Tab이 오지 않는다
  (`docs/herdr-mod-platform.md`). 문맥은 Tab이 계정 메뉴를 열 때만 준다: 메뉴가 열렸거나 계정이 하나면 창의 Tab 그대로다.
  팝업에서 이 바인딩이 창의 것보다 먼저 받는지는 [미확인: 화면].
- **보이는 줄만 그린다**(`linesView`). 묶음 머리와 행의 높이가 다르고 제목을 펼친 행은 더 높아 `WindowedList`를 쓰지
  않는다. `tools/render-budget.mjs`의 `pr-popup`이 팀 묶음이 여럿인 행 200개와 워크트리마다 여러 에이전트로 재고, 펼친 행이 실제로 그려졌는지도 본다.
- **막힌 이유는 새 팝업이 아니라 같은 팝업의 목록 자리에 그린다**(`PrBlockers`). Herdr는 overlay를 한 번에 하나만 둔다. 목록의 필드는
  그대로 두므로 돌아오면 스크롤과 키보드 자리가 같고, 그 사이 읽은 목록은 돌아올 때 받아들인다. Esc는 `takeEscape`로 받아 목록으로 간다.
- **막힌 이유도 버튼 사본이 읽고, 가장 최근에 부탁한 읽기의 답만 받는다**(`askPrBlockers`, `readPrBlockers`). 부탁마다 상태 객체를
  새로 두고 답이 왔을 때 그 객체가 아직 상태인지 본다. 주소로 비교하면 같은 풀 리퀘스트를 나갔다 다시 연 뒤에 앞선 답이 덮는다.
- **화면과 복사한 글은 같은 문자열을 쓴다**(`shownText`). 복사한 글은 에이전트가 따르는 지시가 되고 댓글은 누구나 쓸 수 있다. 화면에
  보이지 않는 글자(폭 없는 글자, 방향 표시, 태그 문자)를 읽는 곳에서 지워, 사람이 보지 못한 글이 넘어가지 않게 한다. 같은 이유로 GitHub의
  `body`가 아니라 `bodyText`를 읽는다: `body`에는 화면에 안 나오는 HTML 주석이 있다. 복사할 글은 댓글마다 `> `를 붙이고 남이 쓴 글이라는
  안내를 앞에 둔다.
- **뺀 것을 기억하고 고른 것은 기억하지 않는다**(`picked`). 다시 읽어 새로 온 대화가 저절로 골라진다. 대화는 첫 댓글의 주소로, 검사는
  이름으로 잇는다: 다시 돌린 검사는 주소가 바뀐다.
- **댓글의 높이는 그린 뒤에 잰다**(`on_size_change`, `measured`). 줄바꿈 자리를 미리 알 수 없어 처음에는 글자 폭으로 어림하고, 잰 값으로
  바꿀 때 화면 위쪽에서 시작한 댓글이면 스크롤도 같이 옮겨 읽던 글이 움직이지 않게 한다. 화면보다 긴 댓글은 ↑ ↓가 한 쪽씩 넘긴 뒤 다음 줄로 간다.
- **없다는 말은 온전한 답에만 한다**(`insteadOfBlockers`). 빠진 것이 있거나 한 번에 받는 수를 넘으면 "GitHub에서 모두 보기"를 둔다. GitHub의
  합계는 실패인데 실패한 검사가 답에 없는 것도 일부만 읽은 것이다.
- **검사가 왜 실패했는지는 펼칠 때 읽는다**(`readCheck`). 주석을 처음 조회에 함께 넣으면 검사가 많은 풀 리퀘스트에서 답이 몇 초씩 늦어져,
  처음에는 검사 번호와 GitHub Actions의 것인지만 받는다. 번호가 같은 검사의 로그는 바뀌지 않으므로 화면을 떠날 때까지 다시 읽지 않고, 다시
  돌린 검사는 번호가 달라 새로 읽는다. 답은 번호에 붙이므로 앞선 실행의 늦은 답이 새 실행의 자리에 들어가지 않는다.
- **여러 검사를 펼쳐도 하나씩 읽는다**(`readPrChecks`). `exec`의 동시 실행 한도를 모든 mod가 나눠 쓴다. 검사 하나의 주석과 로그는 함께 부탁한다. 읽는
  차례(`runs`)는 화면을 연 동안 같은 객체라, 떠난 뒤 온 답은 그 객체가 지금 것인지 보고 버린다.
- **그리기는 읽기를 부탁하지 않는다**(`askChecks`). 처음부터 펼친 검사와 다시 돌린 검사는 팝업의 0.5초 타이머가 찾아 부탁한다. 타이머는 못 읽은 것을 다시
  부탁하지 않는다: 새로고침하거나 다시 펼칠 때만이고, 주석과 로그 가운데 못 읽은 쪽만 읽는다.
- **로그는 셸에서 끝만 남겨 받는다**(`gh`의 `tail`). 전체는 `exec`가 넘겨주는 한도를 넘을 수 있다. 파이프의 종료 코드는 `tail`의 것이라 gh의 것을 다른
  디스크립터로 돌려받는다: 잃으면 GitHub의 오류 답이 로그로 보인다. 출력 앞에 빈 줄을 하나 넣어, 그 줄이 남아 있으면 잘리지 않은 것으로 안다. 잘렸으면 첫 줄은 글자
  중간에서 시작할 수 있어 버린다.
- **로그가 없다는 것은 404로 안다**(`statusOf`). GitHub는 JSON으로, 로그를 둔 저장소는 XML로 답한다. JSON에서는 `status`를, XML이면 gh가 적은 `HTTP 404`를 읽는다. 없는
  것은 실패가 아니라 주석만 보이는 답이다.
- **로그는 마지막 `##[error]`에서 끝낸다**(`logPart`). 그 뒤에는 정리하는 줄만 온다. 표시는 줄의 맨 앞에 있을 때만 오류로 친다: 스크립트가 그 글자를 찍을 수
  있다. 실행기가 단계의 시작과 끝을 적는 `##[start-action …]`과 `##[end-action …]` 줄은 사람이 읽을 말이 없어 세기 전에 뺀다. 보일 줄만, 줄마다 앞부분만 다듬는다. 한 줄이 십만 자를 넘는 로그가 있고 엔진은 한 단계가 길면 끊는다.
- **펼친 검사는 끝이 보이게 붙잡아 둔다**(`endShown`). 로그가 오고 높이를 잴 때마다 자리가 바뀌므로, 사람이 스크롤하거나 ↑ ↓를 누를 때까지 그릴 때마다 다시 맞춘다.
- **화면에 보이는 검사의 글과 복사하는 글은 `checkTold` 하나에서 나온다.** 로그가 있으면 빼는 주석도 여기서 정해, 화면에 없는 주석이 복사되지 않는다. 접힌 검사는
  보이지 않으므로 이름과 주소만 복사한다.
- **두 버튼(작업으로 이동, `…`)의 자리는 늘 비워 둔다.** 마우스를 올릴 때 제목이 움직이지 않게 하려는 것이다. 갈 곳이 없는
  줄도 자리는 같다.
- **브랜치 이름과 원격이 함께 맞아야 그 풀 리퀘스트의 워크트리다**(`worktreeOf`). upstream만으로 고르면
  `origin/develop`에서 만든 브랜치가 develop을 올린 풀 리퀘스트의 작업으로 보인다. 자기 이름을 따라가는 브랜치는 그
  원격까지 본다: 이름이 같은 fork의 브랜치를 가른다. 다른 이름으로 받아 둔 브랜치는 찾지 못한다.
- **줄마다 워크트리 전체를 다시 훑지 않는다**(`rowPlaces`). 브랜치 이름으로 한 번 묶어 찾고, 읽은 워크트리와 줄이 그대로면
  앞의 답을 쓴다. 줄과 워크트리가 수백 개면 접고 펼칠 때마다 렌더 한도에 다가간다.
- **"현재 브랜치"는 VCS widget과 같은 함수(`location`)로 정하고, 팝업을 띄우기 직전에 읽는다.** 따로 정하면 위젯과
  다른 브랜치를 가리킬 수 있고, 뜬 팝업이 포커스를 가져갈 수 있다. 새로고침도 그때의 폴더를 쓴다.
- **워크트리는 기계마다 명령 하나로 읽고, 기계마다 따로 받는다**(`readPrPlaces`). `exec`의 동시 실행 한도를 Git 화면과
  나눠 쓰고, 닿지 않는 기계가 다른 기계의 표시를 막지 않는다. 읽지 못한 기계는 앞의 값도 지운다: 확인하지 못한
  표시보다 없는 쪽이 낫다. 답마다 차례를 적어, 뒤에 시작한 읽기의 답을 받은 뒤에는 앞선 답을 버린다.
- **읽기 스크립트의 답은 NUL로 끊는다**(`PLACES_SCRIPT`). 경로에는 줄바꿈이 있을 수 있다. 셸의 명령 치환은 끝의 줄바꿈을
  지우므로 경로 뒤에 글자 하나를 붙였다 뗀다. 끝 표시가 없는 답은 잘린 것이라 통째로 실패다. 저장소 하나의 목록을 못
  읽으면 그 저장소만 뺀다.
- **터미널이 어느 워크트리에 있는지는 git의 최상위 폴더로 가린다.** 워크트리가 다른 워크트리 폴더 안에 있을 수 있어
  경로의 앞부분만 보면 바깥 것의 터미널로 센다. 목록에 그 최상위 폴더가 없으면 폴더의 HEAD 브랜치로 잇는다(`checkoutOf`):
  대소문자를 가리지 않는 디스크에서는 목록의 경로와 글자가 다를 수 있고, 서브모듈은 목록에 git 폴더로 나온다. 경로를 소문자로
  바꿔 비교하면 대소문자를 가리는 디스크에서 다른 폴더를 하나로 본다.
- **에이전트가 있는 자리와 상태는 따로 읽는다.** 자리는 git에 물어야 하므로 워크트리를 읽을 때 함께 받아 주소로 남기고
  (`placesOf`의 `agents`), 상태는 팝업의 0.5초 타이머가 Herdr의 목록에서 받아 그릴 때 주소로 찾는다(`agentsIn`). 상태를 워크트리에
  적으면 상태가 바뀔 때마다 `rowPlaces`의 답을 버리게 된다. 그 사이 폴더를 옮긴 에이전트는 새로고침까지 앞의 자리에 보인다.
- **팝업의 그리기는 `terminals()`를 읽지 않는다**(`takeAgents`). 읽으면 터미널이 바뀔 때마다 다시 그려진다. 타이머가 읽은 것 가운데
  줄에 보이는 것(주소, 상태, 이름)만 `stamp`에 넣어, 제목이나 출력만 바뀌면 그리지 않는다.
- **space에 보이지 않는 에이전트도 센다**(`agentTerminals`). 다른 에이전트가 띄운 작업자가 그 브랜치에서 일하고 있을 수 있다.
  `agents()`에는 이들이 없어 `terminals()`의 상태를 쓴다. Herdr의 사이드바처럼 error는 사람이 볼 일이라 blocked로, done은 결과를 띄운
  에이전트가 받으므로 idle로 친다. 네 상태가 아닌 말은 뜻을 몰라 세지 않는다.
- **에이전트는 고르는 순서와 이동에 끼지 않는다.** 여러 워크트리 가운데 고르기(`held`)와 작업으로 이동은 space에 보이는 터미널만 본다.
  보이지 않는 터미널로는 포커스를 옮길 pane이 없다.
- **점은 움직이지 않는다.** 사이드바의 도는 표시를 줄마다 두면 제목을 읽는 눈을 빼앗는다.
- **작업으로 이동은 누른 뒤 그 폴더를 다시 읽는다**(`goTo`, `judgeWork`). 팝업은 몇 분 전에 읽은 것을 그리고 있을 수
  있다. 판정은 저장소의 워크트리 목록이 아니라 그 폴더 자신의 HEAD로 한다: 목록의 경로에 다른 워크트리를 가리키는 링크가
  놓일 수 있다. 폴더가 없음, 그 브랜치가 아님, 읽지 못함을 갈라 알리고 어느 경우에도 다른 곳을 열지 않는다. 다시 읽기와
  이동은 버튼 사본이 한다.
- **워크트리로 열기…의 창은 버튼 사본이 주인이다.** 가져오기와 만들기가 그 사본의 쓰기로 저장소 잠금 아래서 돌아, 버튼
  사본도 VCS widget의 host처럼 `serve`, `setBusy`, `writeFailed`를 가진다. git이 그 저장소에서 쓰는 중이면 창은 말없이 열리지
  않으므로, 버튼 사본이 먼저 보고 이유를 알린다.
- **가짜 Herdr 모듈로 돌려 보는 워크트리 표시.** `pr-popup-scene.test.mjs`는 진짜 임시 저장소에서 읽기 스크립트를 돌려
  표시, 에이전트의 점, 메뉴, 이동, 실패 알림, 늦은 답을 보고, 막힌 이유 화면과 펼친 검사, 복사한 글 전체도 본다. 다른 기계는 이 컴퓨터의 셸로 대신한다. 못 잡는 것: 모양, 좁은 줄에서 실제로 잘리는
  순서, 진짜 다른 기계의 `sh`와 git.

### Status bar

- **항목 표 하나를 Status bar와 Settings popup이 함께 읽는다**(`status-items.js`의 `STATUS_ITEMS`). 항목마다 id,
  Section, 처음 보임이 있고 표의 순서가 그리는 순서다. 표에는 Agent·Git·System 세 Section의 항목 14개가 다 있다.
- **그리는 Section도 한 곳에서 정한다**(`status-read.js`의 `DRAWN_SECTIONS`, 지금은 Agent, Git, System 셋 다). 그 가운데 이
  플랫폼에서 읽기가 도는 것은 `sectionsOn`이 Herdr의 `window()` 플랫폼으로 가린다(System은 macOS만). `statusItems`는 그 밖의
  항목을 늘 none으로 두고, Settings popup(`status-settings-rows.js`)은 그 Section의 줄만 나열하고 센다. 지금 보이는지가 아니라
  플랫폼으로 가르므로 macOS에서 꺼 둔 항목도 다시 켤 수 있고, 다른 OS에서는 켜도 보일 수 없는 System 줄을 보이지 않는다. 그래서
  Section에 읽기를 붙일 때 여기에 더하면 Status bar와 Settings popup이 함께 따르고, 그리지 않는 항목이 체크박스로만
  남지 않는다. 저장 파일의 다른 Section 항목 키는 읽고 쓸 때 그대로 둔다(`status-settings.js`의 `choose`). Settings popup의
  단도 `SECTIONS` 순서로 그리는 Section만 놓은 것이다.
- **Settings popup은 계정 폴더 목록만 스크롤하고 그 위에 스크롤 막대를 겹친다**(`view-status-settings.js`). 팝업 높이는 열 때
  정해지고(`SETTINGS_POPUP.height`, 자리도 그 높이로 셈한다) 열린 뒤 overlay는 자라지 않는다. 계정 폴더 수는 팝업이 열린
  뒤 타이머에서 `listFolders`로 알고 사람이 더할 수도 있어, 열 때 내용에 맞춘 높이를 정할 수 없다. 항목 수는 정해져 있으므로
  항목과 추가 단추는 고정하고, 남는 높이를 목록이 쓴다. 폴더를 더한 결과와 거절 이유가 폴더 수와 상관없이 보인다. 목록 끝에
  걸린 줄이 더 있다는 표시로 막대를 보인다. `overflow_y_scrollbar()`는 요소를 감싸므로 평범한 `overflow_y_scroll()` 영역에 같은
  id의 `Scrollbar.vertical`을 겹친다(`ui.js` `scrollText`와 같은 꼴). 더한 폴더는 찾은 폴더 뒤에 놓여 목록 밖일 수 있어,
  목록을 다시 읽을 때 그사이 더한 폴더가 있으면(`addedAt`) 그 줄이 보이게 스크롤한다. 뺀 폴더는 더하기 전에도 줄이 있어,
  줄이 아니라 고른 폴더(`statusFolders()`의 `add`)끼리 견준다.
- **Settings popup의 안내는 머리줄 아래와 폴더 목록 위에 하나씩, 두 줄까지다**(`settingsNote`, `folderNote`). 안내가 차지하는
  만큼 폴더 목록이 줄어, 둘이 모두 두 줄이어도 폴더 두 줄이 남게 한 것이다. 원인이 둘이면 저장 실패를 앞에 두고 한 안내에 이어
  적고, 두 줄을 넘는 글은 툴팁에서 다 읽는다. 파일이나 키를 쓸 수 없어 실패한 저장은 같은 원인의 읽기 이유를 대신한다
  (`SAME_CAUSE`). 폴더 저장의 실패는 머리줄 아래의 읽기 이유를 지우지 않는다: 누른 순간 안내가 사라지면 그 아래 줄이 모두
  포인터 밑에서 밀려 올라간다.
- **항목 상태는 넷이고 core가 정한다**(`status-read.js`의 `statusItems`). none은 그리지 않는다: 꺼 두었거나, 아직 읽은
  값이 없거나, 이 플랫폼에 그 항목의 읽기가 없다. shown은 값, failed는 마지막 읽기의 실패 이유 한 줄과 그 전에 읽은
  값(있으면 그 값을, 없으면 `—`를 흐리게), stale은 `STALE_MS`(65초)보다 오래 전에 읽은 값과 경과 시간(흐리게)이다.
  화면(`view-status-bar.js`)은 상태를 `status-face.js`의 `faceOf`로 모양(글자, 미터의 켠 칸, 경고색, 흐림, 툴팁)으로
  바꿔 그리기만 한다. 경고색은 CPU 85% 이상, 디스크 90% 넘음, 메모리 압력 warning이 `ansi3`, critical이 `ansi1`이다.
  경고색은 미터의 켠 칸에 칠하고, 켠 칸이 없으면(스왑을 쓰지 않거나 1/12보다 덜 쓴 메모리 압력 경고) 값을 그 색으로 그린다:
  칸을 켜면 쓰지 않은 스왑을 쓴 것처럼 보인다.
  System popup도 같은 `faceOf`에서 경고색과 흐림을 받아 줄과 팝업이 다르게 말하지 않는다.
- **읽기는 포트 하나로 바깥에 닿는다**(`status-port.js`). 포트는 `snapshot`(Herdr의 `window()`: 플랫폼, 보이는지,
  앞인지), `exec`, `readFile`, `now`, `settings`(고른 것과 계정 폴더 `accounts`)를 가진 객체 하나이고, Agent Section의 읽기를 위해
  `workspace`(Herdr의 `focused`·`agents`·`spaces`, 그리고 pid가 필요할 때만 읽는 `terminals`), `home`, `wait`(사본의 시계)를
  더 가진다. 팝업이 그리는 포트(`statusHere`)에는 `workspace`가 없어, 팝업의 그리기가 Herdr의 포커스·에이전트를 읽지 않는다.
  git 로직이 `exec`를 인자로 받는 것과 같은 까닭으로, 읽기와 판단을 node 테스트가 기록한 명령 출력과 가짜 시계·창으로
  돌린다. `statusPort`는 읽기 전에 멤버가 함수인지 보고, 아니면 그 이름을 대며 던진다.
- **System 읽기는 `exec` 한 번이다**(`status-system.js`). `iostat -n 0 -c 2 -w 1`, `vm_stat`,
  `sysctl -n hw.memsize kern.memorystatus_vm_pressure_level vm.swapusage`, `df -k /System/Volumes/Data`를 `sh -c` 하나에
  묶고, 명령마다 이름 줄과 종료 코드 줄로 감싸 한 명령의 실패가 다른 값을 지우지 않게 한다. Herdr가 동시에 돌리는
  `exec`는 16개까지이고([플랫폼](herdr-mod-platform.md)) Git 화면과 나눠 쓰기 때문이다. `top`은 표본 하나에 2~3초가
  걸리고 "사용 중" 메모리에 파일 캐시를 넣어 쓰지 않는다. iostat의 첫 표본은 부팅 뒤 평균이라 1초 뒤의 둘째 표본을
  써서, 읽기 한 번이 약 1.1초 걸린다. 메모리는 (anonymous − purgeable + wired + compressor) 페이지 × 페이지 크기,
  디스크는 Data 볼륨이 든 APFS 컨테이너에서 쓸 수 없는 몫(크기 − available)이다. 10초 안에 끝나지 않으면 실패다.
- **주기는 창의 상태를 따른다**(`dueRead`). 창이 앞이면 `FAST_MS`(5초)마다, 다른 창 뒤면 `SLOW_MS`(30초)마다 읽고,
  창이 보이지 않으면(`window().visible`이 거짓, 숨기거나 최소화) 읽지 않는다. macOS가 아니거나 System 항목이 모두
  꺼져 있어도 읽지 않는다. CPU·메모리는 초마다 바뀌지만 몇 초마다 보면 충분하고, 읽기 한 번이 프로세스 넷을 1초 남짓
  돌리기 때문이다. 사본의 `FAST_MS` 타이머 하나가 울릴 때마다 `dueRead`에 묻고, 타이머가 몇백 ms 일찍 울려도 읽도록
  1초를 봐준다. 사본은 한 번에 하나만 읽고, `STUCK_MS`(30초) 동안 답이 없는 읽기는 버린 뒤 그 늦은 답을 쓰지 않는다:
  Herdr의 `exec`가 끝내 답하지 않은 적이 있다. 읽지 않는 틱에도 창이 보이고 막대에 시간으로 바뀌는 값이 있으면 다시
  그려, 오래된 값이 제때 stale로 바뀌고 경과 시간이 늘어난다(`status-read.js` `ages`). 그런 값은 System·Agent 항목의
  shown·stale과 실패 뒤 흐리게 그린 Agent 값이다: Agent의 캐시 경과와 한도의 나이는 그릴 때의 시각으로 센다. Git 항목은
  읽어야 바뀌므로 세지 않는다. 그런 값이 없으면(Git Section만 보임, 그런 항목이 모두 꺼짐) 다시 그리지 않는다: 화면에
  바뀔 것이 없다. stale 기준 65초는 느린 주기 두 번과 틱 하나다. 읽기 작업을 Herdr가 거절하면(호스트 작업 한도)
  `spawnOrUndo`로 `busySince`를 되돌려, 다음 틱이 `STUCK_MS`를 기다리지 않고 읽는다. 풀 리퀘스트 읽기의 `prBusy`도 같다.
- **첫 읽기는 `init`이 아니라 타이머에서 시작한다.** 레이아웃을 바꿔 돌아올 때 `init`에서 곧바로 시작한 읽기는 답도
  거절도 없이 멈춘 적이 있고([플랫폼](herdr-mod-platform.md)), 그 읽기가 도는 것으로 세는 동안(`STUCK_MS`) 다른 읽기가
  시작하지 않는다. 그래서 `init`이 `cx.timer.after(0)`에서 설정 파일 읽기를 시작하고, 어느 Section의 첫 읽기든 그 읽기가
  답한 뒤에 시작한다: 저장된 선택을 알기 전에 읽으면 항목을 모두 꺼 두었어도 명령을 한 번 돌린다. 틱은 그때까지 읽지 않고,
  VCS widget은 `quiet`라 읽기를 미뤘다가 0 ms 타이머로 하며(`startReads`), 풀 리퀘스트 읽기는 `choicesRead`를 기다린다. `FIRST_LOOK`(6초)까지
  한 번도 답이 없는 System 읽기는 버리고 한 번 다시 하고, 그때까지 끝나지 않은 설정 파일 읽기도 다시 한다. 그 다시 한
  읽기마저 `LAST_LOOK`(12초)까지 답하지 않으면 더 기다리지 않고 모듈이 가진 선택(다른 사본이 읽지 않았으면 기본값)으로
  모든 Section의 읽기를 시작한다: 설정 읽기가 답을 잃은 사본이 영영 읽지 않는 것보다, 꺼 둔 항목에 명령을 한 번 돌리는 편이
  낫다. 늦게 온 설정 답은 그대로 받는다. 다시 한 읽기를 요청한 것만으로 첫 읽기의 답을 버리지 않는다: 첫 읽기가 늦게라도
  먼저 답하면 그 답이 선택이다. 설정 답은 더 새 읽기의 답이나 저장을 이미 받은 뒤에만 버리고(`takeRead`, 요청 때 받은 차례
  `asked`와 받은 차례 `taken`), 실패한 읽기는 아무것도 받지 않으니 다른 답을 버리게 하지도 않는다. 그래서 버려진 답은
  늘 더 새 선택이 이미 있다는 뜻이고, 그 뒤에 `choicesRead`를 참으로 둬도 저장된 선택 없이 읽지 않는다. 시작 때 거는 타이머
  (Status bar의 넷, VCS widget을 두는 `WidgetHost`의 셋) 가운데 Herdr가 거절한 것은 남겨 두었다가 다음 `render`가 0 ms 타이머로
  다시 건다(`startTimers`, `keepTimers`): 하나라도 빠지면 그 사본은 그 읽기를 영영 하지 않는다.
- **System popup은 스스로 읽지 않고 Status bar의 읽기를 그린다**(`view-system-popup.js`). 열 때 Status bar 사본이 지닌
  읽기(`kept`)를 props로 받고, 열린 동안 1초마다 사본들이 남긴 가장 새 읽기(`latestKept`, 모듈 상태)를 가져온다. 그래서
  값은 Status bar의 주기로 바뀌고, 같은 값을 얻으려 `exec`를 두 번 돌리지 않는다. 다시 그리기는 창 전체를 칠하므로 1초 틱은
  줄의 모델(`systemRows`)이 마지막으로 그린 것과 다를 때만 `notify`한다: 새 읽기, stale로 바뀌는 값, 보이는 경과
  시간(마우스를 올린 막대의 것도). 창이 보이지 않으면(`window().visible`) 아무것도 하지 않는다. CPU·메모리 줄의 막대그래프는 `keepReading`이 남긴
  최근 좋은 읽기 `SERIES`(24)번의 몫이다(창이 앞이면 2분). 머리줄의 메모리 크기는 System 읽기가 남긴 총량
  (`memoryTotal`)이라, Memory 항목을 꺼서 그 줄이 없어도 남는다.
- **System popup의 막대는 바로 위에 적힌 값을 잰다**(`system-rows.js`). 메모리 압력은 몫이 아니라 단계라 막대가 없고, 그
  줄의 막대는 `스왑 사용량` 아래에 스왑의 몫을 보인다. 압력의 경고색도 단계 글자에만 칠한다: 스왑 막대까지 칠하면 막대가
  압력을 재는 것으로 읽힌다. 디스크 막대는 채운 쪽 위에 쓴 용량, 빈 쪽 위에 남은 용량을 적는다. 흐린 줄의 이유(실패나
  지난 시간)는 흐리게 하지 않는다. 팝업 높이는 연 때의 줄 수를 따르고(`systemPopupSize`), 열린 동안에는 그대로다: 팝업은
  위 끝에서 놓이므로 높이가 바뀌면 막대와 띄거나 막대를 덮는다. 그사이 다른 창에서 켠 항목으로 줄이 넘치면 줄이
  스크롤된다.
- **System popup의 추이는 마우스를 올린 막대를 머리줄에서 읽는다**(`view-system-popup.js` `point`). 툴팁은 포인터가 멈춰야
  뜨고 글이 바뀌면 빠지는데, 창이 앞이면 5초마다 막대가 밀려 글이 바뀐다. 들어감·나감의 규칙은 Agent popup의 차트와
  같다. 가리킨 자리는 가장 새 막대에서부터 센다(`{ id, back }`): 막대는 오른쪽 끝에 붙어 왼쪽으로 밀리므로, 그래야 새 읽기가
  와도 포인터 아래의 막대를 읽는다. 읽은 간격이 5초와 30초로 섞여 자리만으로는 시각을 알 수 없어, `keepReading`이 몫마다 읽은
  시각을 남긴다.
- **Git Section은 VCS widget 하나를 품어 읽는다**(`view-status-bar.js`, `status-git.js`). Status bar는 VCS widget 블록과
  같은 `WidgetHost`를 상속해 자기 `VcsWidget`을 하나 두고, 저장소 고르기(포커스된 pane의 폴더, `ui.js`의 `location`),
  읽기(`readHeads`를 태그 없이, `readOperation`), 이 컴퓨터의 git 폴더 감시(`watchSettled`), `changed` 이벤트, 떠난 폴더의
  기억, 팝업과 그 쓰기·대화상자 처리를 그대로 쓴다. 읽기는 `POLL`(10초)마다, 감시가 ref·HEAD·진행 중인 작업의 변화를
  알리면 곧바로다. 다른 기계의 space에서는 git을 그 기계에서 돌리고 감시 없이 `POLL`만 받친다. 항목 상태는 `gitStates`가
  위젯과 같은 `widgetFace`로 정해, 블록과 Status bar가 다르게 말하지 않는다. 진행 중인 작업이 있으면 브랜치와 보낼·받을
  커밋 자리에 그것 하나를 보인다. 저장소가 아닌 폴더나 닿지 않는 기계(`repoRoot` 실패)는 위젯과 같이 none이고, 읽기
  실패는 git의 첫 줄과 같은 폴더에서 전에 읽은 값을 흐리게 보인다(그 값은 폴더가 바뀌면 버린다). 브랜치와 진행 중인
  작업은 툴팁에 그 전체 이름을 실패 이유 앞에 둔다(`status-face.js`의 `named`). 글은 240px에서 줄어 이름이 잘릴 수 있어서다. 위젯의 값은 공유 상태로
  나오지 않아, 블록과 Status bar는 같은 저장소를 따로 읽는다(7절).
- **긴 글은 줄이고, 좁으면 왼쪽 구역이 먼저 물러난다**(`view-status-bar.js`의 `TEXT_MAX`, `zone`). 항목의 글은
  240px(막대의 12px 고정폭 글꼴로 약 33자)까지이고 넘으면 끝을 `…`로 줄인다. 흔한 브랜치 이름이 들어가고, 다른 항목의
  가장 넓은 글(`7d 59% · 5h 18%`)의 약 두 배다. 전체 이름은 툴팁에 남는다. 막대가 모든 항목을 담기에 좁으면 Agent·Git
  구역(`status-left`)이 줄어들며 오른쪽 끝이 잘리고(`min_w(0)`, `overflow_hidden()`), System 구역과 설정 단추는
  `flex_none()`이라 폭을 지킨다. 200자 브랜치가 System Section과 설정 단추를 막대 밖으로 밀지 않게 하기 위해서다.
- **창이 보일 때만 Git을 읽는다.** `hostWidget`의 `quiet`가 peek 중, 창이 보이지 않을 때(`window().visible` 거짓), Git
  항목 넷이 모두 꺼졌을 때 참이고, 그동안 미룬 읽기는 `peekHold`가 `quiet`가 풀리면 한 번 한다. 다른 창 뒤에 있는 것은
  보이는 것으로 친다: Agent·System의 `SLOW_MS`와 달리 위젯 블록과 같은 주기다.
- **풀 리퀘스트는 이 컴퓨터의 gh로 읽는다**(`status-pr.js`의 `readPr`). 원격 space여도 원격의 주소만 그 기계의 git으로
  읽고, gh는 저장소를 요청 경로에 적어(`gh api repos/<owner>/<name>/…`) 이 컴퓨터에서 돌린다. 다른 기계에 gh와 로그인을
  요구하지 않기 위해서다. 추적 브랜치의 원격과 그쪽 이름(없으면 `origin`과 로컬 이름)으로 `head=<owner>:<branch>`를
  물어 포크의 같은 이름 브랜치를 빼고, 열린 것을 먼저, 없으면 가장 새것을 고른다. 한 번 읽기는 목록 GET 하나와 그
  head 커밋의 check run·commit status GET 둘이다(`ciOf`가 fail, pending, pass, none으로 합친다). `gh pr` 대신
  `gh api --include`를 쓰는 것은 결과를 메시지 문자열이 아니라 종료 코드와 HTTP 상태로 가르기 위해서다.
- **check run은 첫 쪽만 읽고, 다 못 읽으면 통과로 보이지 않는다**(`ciOf`). GitHub은 한 쪽에 100개까지 주고 답의
  `total_count`에 전체 수를 적는다. 첫 쪽(`per_page=100`)만 읽어, 검사 읽기는 늘 GET 2번(check run 한 쪽과
  commit status)이다. 전체가 더 많은데 읽은 100개 가운데 실패가 없으면 `ciOf`는 null(모름)이다. 읽지 않은 것 가운데
  실패가 있을 수 있어서다. 그래서 100개 넘게 모두 통과한 풀 리퀘스트도 통과가 아니라 모름으로 보인다(7절). check run이
  100개 넘는 커밋은 드물어, 받아들인 한계다.
- **gh는 늘 github.com에 묻는다.** 저장소를 github.com 주소로 찾았으니 `gh api`와 `gh auth status`에 모두
  `--hostname github.com`을 준다. 주지 않으면 Herdr가 물려받은 `GH_HOST`(GitHub Enterprise 등)가 gh를 다른 서버로
  보낸다(`gh help environment`). 목록의 풀 리퀘스트는 주소가 그 저장소의 것(`https://github.com/<owner>/<name>/pull/`)일
  때만 고른다. GitHub의 소유자·저장소 이름은 대소문자를 가리지 않아 소문자로 견주니, 원격이 다른 대소문자로 적혀도
  보인다.
- **숨은 이유는 코드로 가른다**(`PR_REASONS`). 셸의 127은 gh 없음(`noGh`), gh의 4는 로그인 안 됨(`signedOut`), 모든
  계정이 401·404·403(레이트 한도 403은 빼고)이면 접근 못 함(`noAccess`), github.com이 아닌 주소나 없는 원격은
  `notGithub`, 빈 목록은 `noPr`, 분리된 HEAD는 `noBranch`다. 상태 줄이 없는 답(네트워크 실패)과 레이트 한도는 이유가
  아니라 failed로, 전에 보인 풀 리퀘스트를 흐리게 둔다. 비공개 저장소는 읽지 못하는 계정에 404로 답하므로 404도 거절로
  친다.
- **계정은 바꾸지 않고 토큰은 인자에 두지 않는다.** 먼저 그 소유자에 마지막으로 답한 계정(없으면 gh의 활성 계정)이
  묻고, 거절되면 `gh auth status --json hosts`가 준 github.com 계정이 한 번씩 묻는다. 다른 계정의 토큰은 셸 스크립트
  (`GH_SCRIPT`)가 `gh auth token --hostname --user`로 읽어 `GH_TOKEN` 환경 변수로만 gh에 넘긴다. 프로세스 목록의 인자에
  토큰이 나오지 않는다. 활성 계정은 사람이 터미널에서 쓰는 gh와 같은 설정이라 `gh auth switch`는 쓰지 않는다. 답한 계정은 소유자별로 기억한다(`keepPr`).
- **풀 리퀘스트 주기는 따로다**(`prDue`). 폴더·저장소 루트·브랜치를 묶은 키(`prKey`)가 바뀌면 곧바로(`render`가 0 ms
  타이머를 건다), 같은 키면 `PR_MS`(60초)마다, 창이 보일 때만 읽는다. 한 번에 하나이고 `PR_STUCK_MS`(2분)보다 오래된
  읽기는 버린다. gh 호출 하나는 20초 안에 답이 없으면 실패다.
- **끈 항목은 읽지 않는다.** 풀 리퀘스트 항목이 꺼져 있으면 gh를 돌리지 않고, 그 사본이 설정 파일을 읽기 전에도
  돌리지 않는다(`prWanted`의 `choicesRead`). Git 항목 넷이 모두 꺼져 있으면 위젯이 읽지 않는다(`quiet`). 다만 Git 쪽은
  모듈 상태의 고른 것을 보고, 어느 사본도 아직 설정 파일을 읽지 않았으면 모든 항목이 처음 보임(켜짐)이다. 그래서 mod가
  막 불린 뒤 첫 사본은 설정을 읽기 전에 `after(0)`의 첫 읽기로 git을 한 번 돌릴 수 있다(7절).
- **Settings popup의 이유 줄은 Status bar가 마지막으로 그린 Git 상태에서 온다**(`latestGitStates`). Status bar 사본이 그릴
  때마다 Git 항목 상태(풀 리퀘스트의 `prState` 포함)를 모듈 상태에 남기고, Settings popup은 그릴 때 그것을
  `statusItems`에 넘겨 none인 항목의 `why`를 줄 아래에 보인다. 팝업은 스스로 gh를 돌리지 않는다. 팝업에는 반복
  타이머가 없어, 열린 동안 Status bar가 새로 읽어도 팝업이 다시 그려질 때까지 줄은 그대로다.
- **팝업 자리는 누른 곳 바로 위다**(`ui-size.js`의 `pressAbove`). Status bar가 창 맨 아래에 있고 System Section이 오른쪽
  끝이라, 팝업의 오른쪽 끝을 누른 요소의 오른쪽 끝에 맞추고 요소 2px 위에 둔다. 막대를 오른쪽 누르면 누른 요소가 막대
  전체라, 그때는 팝업 오른쪽 끝을 누른 x에 둔다(`edge: "press"`). 창 왼쪽·위 끝 밖으로는 나가지 않는다.
  Git 항목은 Git Section이 왼쪽에 있어, VCS widget의 팝업(380×520)을 왼쪽 끝을 누른 항목의 왼쪽 끝에 맞춰 연다(`edge`
  "left"). 그 팝업은 위젯 자신의 `popupPress`를 쓴다.
- **막대의 항목과 설정 단추는 막대 높이를 꽉 채운다**(`h_full`, 내용은 그 안 가운데). `pressAbove`는 누른 요소의 위를
  기준으로 삼으므로, 요소 위가 곧 막대 위여야 어느 요소를 눌러도 팝업 아래 끝이 막대 2px 위에 온다. 항목이 내용 높이로
  막대 가운데 놓이면 요소 위가 막대 위보다 낮아 팝업이 그만큼 막대 안으로 내려간다. 누를 자리도 막대 높이만큼 넓어진다.
- **자리는 창 px로, 크기는 zoom을 곱해 셈한다.** Herdr는 `at`을 창 px 그대로 쓰고 `width`·`height`는 zoom을 곱해
  그린다(`docs/herdr-mod-platform.md`). 누른 자리도 창 px라, `pressAbove`가 크기에 zoom을 곱해 뺀다. Status bar가 여는
  팝업(System, Agent, Settings, Git 항목의 VCS widget 팝업)은 모두 `view-status-bar.js`의 `spotAbove` 하나로 자리를 받고,
  그것이 `settings()`에서 `zoomOf`로 zoom을 읽어 넘긴다. 팝업마다 따로 곱하지 않는다. `openOverlay`에 주는 크기는 레이아웃
  px 그대로다.
- **팝업 카드 높이는 px로 준다**(`systemPopupSize`의 높이, `AGENT_POPUP.height`, `SETTINGS_POPUP.height`, VCS widget 팝업의
  `HEIGHT`). 팝업 오버레이는 mod가 그린 내용의 높이를 따르므로 `size_full()`로 그린 카드는 내용에서 끝나 막대와 띈다.
  System popup과 Settings popup은 `popupPress` 하나를 함께 써서, 한 팝업을 닫는 누름이 다른 팝업을 열지 않는다. 다른
  팝업을 닫은 누름으로 연 팝업은 `init`의 첫 호출이 답하지 않기 때문이다(`popup-press.js`). 같은 까닭으로 Settings
  popup도 설정 파일을 타이머에서 읽는다.
- **설정은 앱 전체에 하나다**(`status-settings.js`). 고른 것은 레이아웃의 `options`가 아니라 앱 홈
  `workbench/settings.json`의 키 `statusItems`(`{ "<id>": true | false }`)에 둔다. 설치가 레이아웃을 다시 만들 때
  `options`는 옮기지 않고([ADR 0013](adr/0013-status-bar-lives-in-the-workbench-mod-and-layout.md)), 어느 레이아웃의 Status bar든 같은 항목을 보여야 하기 때문이다. 파일
  읽기(`app-files.js`의 `readAppSettings`)는 missing(파일 없음: 모두 처음 보임), ok(그 키의 값), broken(JSON 객체 하나가
  아님: 처음 보임과 Settings popup 머리줄 아래의 이유 한 줄), error(읽지 못함: 전에 쓰던 것 그대로) 넷을 가르고,
  `takeSettings`가 넷을 저마다 받는다. 키의 값이 객체가 아니어도(`[false]`, `null`) broken으로 받되 이유 줄에 파일과 키
  이름을 함께 적고(`status.settings.keyBroken`), 넷 밖의 값은 던진다. broken인 파일은 그대로 두고 저장하지 않는다(다른 설정과
  같다). 키만 깨졌으면 쓰는 순간에 다시 보고(`savedWith`가 null, `changeAppSetting`에 `LEAVE`) 파일을 건드리지 않은 채
  실패로 알린다: 그 파일의 다른 설정은 멀쩡할 수 있다. 객체가 아닌 `accountFolders`도 같다(`foldersOf`가 null이면 `LEAVE`,
  폴더 목록 위의 안내에 `status.folders.keyLeft`).
- **고르면 먼저 보이고, 저장은 팝업을 연 막대가 한다.** 모듈 상태는 둘로 나뉜다: 파일에서 마지막으로 확인한 선택
  (`chosen`·`folders`, 읽었거나 쓴 것)과 아직 저장하지 않은 바꿈(`pending`은 항목마다 마지막 누름, `folderChanges`는 계정
  폴더의 바꿈을 한 순서대로). 보이는 것은 앞의 것 위에 뒤의 것을 얹은 것이라(`withPending`), Settings popup의 줄을
  누르거나(`pickChoice`) 폴더를 체크·해제·지우면(`pickFolders`) 모든 Status bar 사본과 System popup이 다음 그림부터, Agent
  읽기가 다음 읽기부터 따른다. 팝업은 저장하지 않고 `status-save` 이벤트에 자기를 연 막대의 버스 id(`props.owner`)를 실어
  보낸다. 팝업은 저장 중에도 Esc나 바깥 누름으로 닫히고 닫힌 사본은 다음 `await` 뒤를 실행하지 않으므로, "창의 쓰기"처럼
  오래 사는 쪽이 맡는다. 사본끼리는 약속이나 콜백 없이 공유 모듈 상태와 이벤트만 오간다. 막대(`saveChoices`)는 한 번에
  하나만 저장하고(모듈 상태 `savingSince`, `STUCK_MS`보다 오래된 표시는 무시), 저장이 도는 동안 온 바꿈은 그 저장이 끝난 뒤
  이어서 저장해 마지막 누름이 이긴다. `STUCK_MS`를 넘긴 저장은 다음 저장이 시작된 뒤에도 답할 수 있으므로, 저장은 자기가
  아직 주인인지(`savingSince`가 자기 시작 시각인지)를 `changeAppSetting`의 쓰기 시도마다, 그리고 답을 받은 뒤 다시 본다.
  주인이 아니면 `LEAVE`로 쓰지 않고 답도 받지 않는다. 이미 떠난 쓰기가 새 저장보다 늦게 닿을 수는 있어(새 저장이 쓸 것이
  없었으면 내용 비교 쓰기가 막지 못한다), 주인이 아닌 저장이 성공으로 답하면 보낸 항목을 지금 보이는 대로 다시 저장한다
  (`restate`, `shownOf`). 계정 폴더의 저장도 같은 규칙이되, 다시 저장하는 것은 지금 보이는 폴더 목록 전체
  (`foldersShown()`)를 바꿈 하나로 둔 것이다: 폴더 바꿈은 앞 바꿈의 결과 위에 얹는 함수라 보낸 것만 따로 다시 보낼 수
  없다. 그 바꿈 하나가 다른 바꿈 모두를 대신할 수 있어, 저장은 보낸 바꿈을 개수가 아니라 그 바꿈 자체로
  `folderChanges`에서 뺀다. 한 번의 저장은 `changeAppSetting`이 쓰는 순간의 파일이 가진 키 위에 보낸 바꿈만 얹어,
  다른 사본이 그사이 저장한 것을 지우지 않는다. 연 막대가 이벤트를 받기 전에 사라졌으면 어느 막대든 다음 틱이 남은 바꿈을
  저장한다. 저장이 끝나면 `status-choices` 이벤트(`broadcast`)를 받은 사본들이 파일을 다시 읽는다. 저장이 실패하면 보낸
  바꿈을 버리고 파일을 다시 읽어 줄이 파일대로 돌아가고 이유를 보인다. 그 읽기마저 실패하면 마지막으로 확인한 선택으로
  돌아간다. 저장이 끝나면 받은 차례를 새로 받아(`taken`), 그 전에 요청한 파일 읽기의 늦은 답은
  버린다. 실패 이유(`failure`)는 그것을 그린 Settings popup이 닫히거나(`forgetFailure`가 그 팝업이 그린 실패만 지움)
  다음 저장이 성공할 때까지 남는다: 팝업을 닫은 뒤에 실패한 저장은 다음에 여는 팝업이 알린다. 계정 폴더 알림
  (`folderNote`)도 그것을 그린 팝업이 닫힐 때만 지우고, 저장 실패 알림은 폴더 저장이 성공하면 지운다.
- **폴더 추가도 팝업을 연 막대가 한다**(`status-add-folder`). 시스템의 폴더 고르기 창이 떠 있는 동안 팝업이 닫힐 수
  있고(창이 팝업을 닫는지는 실제 창에서 확인할 것), 닫힌 팝업은 고른 폴더를 받지 못한다. 그래서 막대가 창을 열고, 고른
  폴더를 목록의 `exec` 하나로 검사해 더한 뒤 위처럼 저장한다. 거절 이유는 모듈 상태(`folderNotice`)로 남기고
  `status-choices`로 팝업을 다시 그린다. 막대마다 창은 한 번에 하나다.
- **Agent Section은 Active session 하나만 읽는다**(`active-session.js`의 `followAgent`, `status-agent.js`). 포커스된 pane의
  에이전트, 에이전트가 아닌 pane에서는 같은 space에서 마지막으로 포커스한 에이전트이고, 그 에이전트의 pane이 닫히거나 다른
  space로 옮겨 가면 없다. Herdr는 포커스 기록을 두지 않고 포커스가 움직이면 Status bar를 다시 그리므로, 그릴 때마다
  `noteFocus`가 space별 기억을 고치고 다른 에이전트로 옮겨 가면 곧바로 읽는다. Herdr가 에이전트로 알리는 것은 모두 따르고,
  읽을지는 아래의 기록 읽기 표로 정한다. 주기는
  System과 같은 `dueRead`이고(앞 5초, 뒤 30초, 숨으면 읽지 않음), Agent 항목을 모두 끄면 읽지 않는다. 에이전트의 pid는
  읽을 때만 Herdr의 `terminals()`에서 그 터미널의 전경 프로세스로 얻는다. 그리기에서 `terminals()`를 읽으면 터미널이 바뀔
  때마다 다시 그려지기 때문이다.
- **에이전트별 규칙은 기록 읽기 표 하나에서 나온다**(`core/domain/agent-readers.js`의 `AGENT_READERS`). 항목은 Herdr 프로그램
  표의 키(`Program.key`)로 찾고, 없으면 에이전트가 스스로 알린 이름(`AgentInfo.app`)으로 찾는다(사람이 Herdr 표에 다른 키로
  더한 Claude Code). 종류 판정(`agentKind`), 계정 폴더 이름과 그 안의 기록 폴더(`agent-accounts.js`), 다른 기계에서 읽는지,
  한도가 계정 폴더 옆에 있는지 기록에 실려 오는지, This session을 요약하는지(`summaryTarget`), Settings popup·Today·Accounts에
  보이는 이름과 Usage index의 종류 순서가 모두 이 표에서 나온다. 이유: 종류 분기를 파일마다 두면 하나를 빠뜨린 자리에서 새
  에이전트가 조용히 Claude Code 경로로 떨어진다(Claude 기록 찾기를 돌리거나 Claude 문구를 보인다). 표는 데이터만 두고, 읽는
  함수는 `status-agent.js`의 `AGENT_READS`가 키별로 쥔다. `core/domain`은 `core/app`을 가져오지 않기 때문이다. 둘의 키가
  갈리거나 항목의 `read`·`values`가 함수가 아니면 `status-agent.test.mjs`가, 표의 기록 폴더가 `ACCOUNTS_SCRIPT`가 알리는 폴더 밖이면 `agent-accounts.test.mjs`가
  실패한다. 계정 폴더(`folder`)가 없는 항목(Pi, omp, OpenCode)은 `ACCOUNT_READERS`에서 빠져, 계정 폴더 찾기와 Usage index(Today·Accounts)가
  보지 않는다. 그런 항목을 읽을 때 `readAgent`는 계정 폴더 목록을 만들지 않는다: 쓰지 않는 목록의 실패나 시간 초과가 그 읽기를 막으면 안 된다. 표에 없는 에이전트와, 표에 있어도 그 기계에서 읽지 않는 에이전트(다른 기계의 Codex·Pi·omp·OpenCode)는 `readAgent`가 명령도 파일
  읽기도 없이 `unread` 상태를 돌려준다. model 항목 자리에 Herdr의 프로그램 이름과 아이콘만 흐리지 않게 보이고, 누르면
  Agent popup이 열려 This session이 "이 탭은 <이름> 기록을 읽지 않습니다" 한 줄을 보인다. Codex 세션도 같은 줄이고, 이름은
  둘 다 Herdr가 그 프로그램에 준 이름, 없을 때만 표의 이름이다. 팝업 머리줄은 이름을 한 번만 보인다(`unread` 값의 `agent`는 null).
  `unread` 상태는 그 앞의 마지막 읽기를 `last`로 지니고, 같은 터미널로 돌아오면 `readAgent`가 그 읽기에서 잇는다. 이유:
  Claude Code 기록은 꼬리 `RECORD_MAX`부터 읽고 늘어난 만큼 더하므로, 새로 읽으면 그보다 앞에서 센 토큰이 빠져 수가 준다. 이어
  읽기 전에 종류·pid·세션 경로를 다시 확인하므로(다른 종류는 새로, 다른 pid는 다른 세션, 다른 기록은 처음부터) 남의 세션 값을
  잇지 않고, `unread` 상태인 동안 `last`의 값·누름·실패는 보이지 않는다. Accounts의 행은 에이전트를 아이콘으로 보이고, 아이콘이 없는
  동안(Herdr가 아직 답하지 않았거나 주지 않음) 행 이름 앞에 표의 `short`를, 툴팁에 `name`을 쓰고, 다른 기계의 계정 폴더 찾기(`REMOTE_SCRIPT`)도 표의 Claude Code `folder`에서 만든다.
  Usage index의 기록 파일 이름 규칙과 줄 해석은 도우미 스크립트 안에 남는다: node로 따로 도는 스크립트라 표의 함수를 부를 수
  없고, 그 규칙은 표의 칸이 아니라 그 에이전트의 줄 해석과 함께 바뀐다.
- **포커스를 옮겨도 Status bar는 자리를 지키고, 확인하기 전의 값은 누를 수 없다**(`status-held.js`, `view-status-bar.js`).
  막대가 키가 바뀐 것을 본 순간 새 방문이 시작된다. Agent Section의 키는 기계와 터미널, Git Section의 키는 기계와 포커스된
  폴더다. 방문의 읽기가 답하기 전에는 그 대상에서 마지막으로 그린 얼굴을 진하게, 처음 보는 대상이면 옮기기 직전 프레임에
  그 Section이 그리던 얼굴(사본의 `drawn`)을 그린다. 막 시작한 사본은 그 자리에 아무것도 그리지 않는다. 자리표시(`—`)를
  그리면 값이 두 번 바뀌어 보이기 때문이다. 방문이 기다리는 읽기(Agent, Git, 풀 리퀘스트 중 실제로 할 것: 대상이 있고 그
  Section 항목이 켜져 있고 창이 보일 때, 풀 리퀘스트는 Git이 브랜치를 찾은 뒤)가 모두 답하면(실패도 답) 세 가지가 같은
  프레임에 바뀐다(`shownParts`). 방문 시작 뒤 `SWAP_MS`(2초)가 지나면 답한 것부터 각자 바뀐다. 다만 Git 읽기가 보인 뒤
  풀 리퀘스트 자리에는 그 폴더에 기억한 얼굴만, 그것도 기억할 때의 풀 리퀘스트 키(`prKey`, 저장소와 브랜치)가 이번 Git
  읽기의 키와 같을 때만 그리고(방문의 `own`, `heldPr`: 키는 그 폴더의 기억 항목에 얼굴과 함께 있어 같이 최근이 되고 같이 버려진다), 직전 프레임에서 빌려 온 것뿐이거나 그사이 브랜치가 바뀌었으면 풀
  리퀘스트 읽기가 답할 때까지 비운다. 빌려 온 것은 다른 폴더나 브랜치의 풀 리퀘스트라 새 브랜치 옆에 두면 그 브랜치의 것으로 읽힌다. Agent
  Section은 읽은 얼굴과 붙든 얼굴을 섞지 않아 이런 일이 없다. 그때 다시 그리는 타이머는
  한 번짜리 하나다(`oneTimer`). 바뀌는 순간의 페이드는 넣지 않는다: Herdr의 `.transition`은 속성 값이 바뀔 때만 움직여
  내용이 바뀌는 순간의 페이드는 주기 타이머 없이 만들 수 없다. 그리는 동안은
  누름·포인터·툴팁이 없다: 같은 터미널이 다른 세션을, 같은 폴더가 다른 저장소를 가질 수 있고 툴팁의 나이와 이유는 틀린다.
  방문 전에 떠난 읽기의 답은 확인으로 치지 않는다. Agent는 그런 답이 오면 다시 곧바로 읽게 한다. Git은 사본의 첫 방문 뒤
  방문이 정해지는 그때 위젯이 따르던 폴더를 놓게 한다(`leave`): 빨리 돌아와 위젯이 폴더를 떠난 적이 없어도 다음 읽기는 누가
  청하든(위젯의 `catchUp`, 폴링, `changed`) 다른 폴더로 옮긴 것과 같은 길(`moveTo`)을 탄다. 그 길이 저장소·브랜치를 비우고
  앞서 떠난 읽기를 버리며(`reads.drop`, 80초 넘게 늦은 답도) 감시를 멈추고 저장소를 다시 찾는다. 그래서 따로 루트를 다시 찾는
  장치가 없다: 그사이 앞 저장소 안에 새 저장소가 생겼어도 옛 루트로 시작한 읽기는 쓰이지 않는다. Git Section은 그 옮김 뒤에
  시작한 읽기가 답해야(`answer > since`) 확인으로 치고, 그 전엔 기억한 얼굴을 누름 없이 그린다. 바꿀 준비가 된 뒤 폴더가 없거나 이번
  방문의 읽기가 저장소가 없다고 답한(git이 "저장소가 아니다"라고 한 `notRepo`) 방문은 빈 Git Section을 그린다. 기계에 닿지
  못하거나 git이 거절한 루트 찾기는 저장소 없음이 아니라 실패한 읽기라, 이유와 함께 흐리게, 누를 수 없게 그린다. 위젯은 타이머가 옮김을 받기 전까지 앞 폴더의 저장소를
  쥐고 있고, 그 폴더에 기억한 풀 리퀘스트는 저장소가 없으면 옆에 둘 브랜치가 없다. Agent 읽기는 끝난 그때 알린다
  (`readStatus`의 `agentRead`). 뒤따르는 System 읽기를 기다리면 System 명령이 늦을 때 앞 에이전트가 `SWAP_MS`를 넘어 남는다.
  누름은 그린 때의 대상(세션 경로나 rollout과 그것을 읽은 pid, 저장소 루트, 풀 리퀘스트
  주소)과 누른 때의 대상을 견주고, 다르면 아무것도 열지 않는다. pid가 대상에 드는 까닭: 같은 세션을 새 pid로 이어 가면(재개) 세션
  경로는 같고, 그 사이 끝난 읽기는 새 pid를 보아 아래 `readsNow`도 맞으므로, 옛 프로세스 위에 그린 항목의 누름이 열린다. 실패한 Agent 읽기는 앞 세션을 지닐 수 있어 누를 수 없다.
  Agent 항목은 그 읽기가 본 Herdr 프로그램(`programOf`: `program.key`와 `app`을 함께, 공용 키인데 `app`이 없으면 `program.name`도), 에이전트 종류, 포그라운드 pid가 누른 때의
  터미널 것과 같은지도 본다(`readsNow`). 프로그램은 그리기(`activeState`)와 읽을 때(`agentDue`)도 대조한다(`sameAgent`): 표에
  없는 두 에이전트는 종류가 둘 다 null이고 Herdr가 pid를 주지 않으면 pid도 같아, 프로그램을 보지 않으면 Gemini를 끄고 다른
  에이전트를 띄운 터미널에 Gemini 이름이 새 아이콘과 함께 남고 누르면 Gemini의 팝업이 뜬다. 키만으로는 모자라다: Herdr는 자기 표에 없는
  프로그램에 모두 키 `program`(에이전트면 `agent`)을 주므로(`herdr.d.ts`의 `Program.key`), 그런 두 에이전트는 알린 `app`으로, 그것도 없으면 이름으로 갈린다. 누름은 그린
  세션을 지금 에이전트의 읽기(`activeState`)가 아니라 쥐고 있는 읽기와 견준다: 그 사이 프로그램이 바뀌면 `activeState`는 null이라
  그것과 견주면 `readsNow`에 닿기 전에 끝나 다시 읽기를 청하지 못한다. 다르면 열지 않고
  곧바로 다시 읽는다: 읽기는 5초마다라, 그 사이 같은 터미널에서 Claude Code를 끄고 Codex를 띄우면 앞 세션의 팝업이 새 에이전트
  위에 뜬다. 누를 때 이미 떠난 읽기(Agent는 답하고 System을 기다리는 읽기 등)가 있으면 그 읽기가 끝나며 남기는 Agent 값도 다시 읽을
  때로 둔다(`staleAsk`): 읽기는 한 번에 하나라 누름이 청한 읽기는 그 읽기 뒤에 돌고, 그 읽기가 끝나며 읽은 시각을 되돌리면 청한
  읽기가 `FAST_MS` 뒤로 밀려 옛 pid의 모델이 남는다.
  기억은 모듈 상태라 모든 사본이 함께 쓰고, 그린 사본이 그 자리에서 고친다(자기 사본으로 덮어쓰지 않는다). 종류마다
  `HELD_MAX`(8)개, 오래 안 그린 것부터 버린다. 렌더 예산의 `status-bar-held`는 다른 에이전트·폴더에서 한 번 그리고 위젯이 그 폴더를
  따르게 한 뒤, 기억이 찬 채 포커스를 옮긴 프레임을 Status bar의 실제 `render()`로 잰다: 앞 방문을 놓는 일(`widget.leave()`)과
  목적지 읽기를 잡는 일(위젯의 따라잡기 타이머, Agent 읽기)과 그 값을 보일 다시 그리기를 잡는 일(`swapSoon`)도 그 프레임의 몫이다. 앞 방문은 정리한 뒤 시계를 시작한다: 그 그림이 건
  두 타이머(따라잡기, `swapSoon`)는 울린 것으로, 선택은 읽은 것으로 둔다. `check`에서는 타이머가 울리지 않아, 남은 타이머가 잰 프레임의 일정 잡기를
  건너뛰게 한다. 앞 방문을 떠나지 않았거나, 목적지 읽기나 그 다시 그리기를 잡지 않았거나, 그린 얼굴이 목적지에 기억한 것과 다르면(다른 대상의 얼굴은 글이 달라 가린다) 예산 줄을 내지 않아 실패한다. 새 사본은 마지막 System 읽기(`latestKept`, `systemKept`만)를 첫 그림부터
  그린다. `latestKept`는 System을 실제로 읽었고 그 시각(`asked`)이 공유된 것보다 같거나 새로운 읽기만 바꾼다. Agent만 읽은
  사본이 자기 옛 표본을 다시 내면 다른 사본의 새 표본이 뒤로 간다. space를 옮길 때 사본이 새로 시작되지는 않는다(작성 가이드: 블록이 레이아웃에 있는 동안 사본이 살아 있고,
  다른 레이아웃이 새로 시작한다). 레이아웃을 바꾸면 새로 시작한다.
- **계정 폴더는 `sh` 하나로 찾고 실제 경로로 하나로 친다**(`agent-accounts.js`). 홈의 `.claude*`·`.codex*`(기록 읽기 표의 `folder`)와 사람이 더한
  폴더를 `cd`·`pwd -P`로 실제 경로와 함께 나열하고, 기록(`sessions/`, Claude는 `projects/`도)이 없는 폴더와 뺀 폴더를
  거른다. 계정 폴더는 링크로 서로의 `projects/`·`sessions/`를 함께 쓰기도 해서 그 폴더들의 실제 경로도 실어, 기록을 읽는
  쪽이 같은 폴더를 한 번만 센다. 목록은 10분(`ACCOUNTS_MS`)마다, 그리고 고른 것(`accountFolders`)이 바뀌면 곧바로 다시
  읽는다. 고른 것은 `statusItems`와 같은 설정 파일의 다른 키이고 같은 네 결과(`takeFolders`)를 따른다. 다른 기계의 space는
  그 기계의 `~/.claude*`(표의 Claude Code `folder`)만 보고 고른 것을 쓰지 않는다: 고른 것은 이 컴퓨터의 경로다.
- **Claude Code 기록은 꼬리부터, 그다음 늘어난 부분만 읽는다**(`claude-session.js`). `<계정 폴더>/sessions/<pid>.json`이
  세션 id와 폴더를 알려 주고, 기록은 `projects/<폴더 이름>/<id>.jsonl`이다. 여러 계정 폴더가 같은 pid를 가지면
  `updatedAt`(없으면 `startedAt`)이 가장 새 것을 고른다. 기록은 수백 MB까지 크고 `readTextFile`은 1 MiB에서 멈추므로
  `sh`의 `tail`로 처음엔 마지막 `RECORD_MAX`(512 KiB), 그다음엔 inode와 읽은 위치에서 늘어난 바이트만 받는다. 파일이 바뀌거나
  줄면 처음부터, 두 읽기 사이에 `RECORD_MAX`보다 많이 늘면 마지막 `RECORD_MAX`부터 다시 센다. 기록의 처음부터가 아닌 읽기가
  응답을 하나도 찾지 못하면(툴 결과 한 줄이 수 MB일 수 있고, 두 응답 사이에 약 8 MB가 쓰인 기록이 있었다) `lookBack`이 그
  파일을 처음 읽기 시작한 곳(`start`) 앞 `LOOK_BACK`(16 MiB)부터 읽은 끝까지에서 응답 후보와 그 요청 줄만 한 번 받아, 모델·
  컨텍스트·캐시를 그 응답에서 잇고 토큰은 그 응답부터 센다(그 사이에 쓰인 응답이 없으므로 `since`가 맞다). 끝에서 재면 이미
  읽은 꼬리가 16 MiB를 갉아먹고, 시작에서 재면 꼬리 경계에 걸친 응답도 한 줄로 받는다. 찾기는 `exec` 한 번이다. `awk`가
  `"type":"assistant"`와 `"usage"`가 들고 `"isSidechain":true`도 `"model":"<synthetic>"`도 들지 않은 줄(응답 후보) 가운데
  가장 새 `ANSWER_LINES`(4)줄의 위치와 길이를 새것부터 세고, `sh`가 그 줄과 요청 줄을 넘기면 JS가 새것부터 `JSON.parse`와
  `isAnswer`로 본 흐름의 응답인 첫 줄을 고른다(`answerOf`). sidechain·`<synthetic>`을 바이트로 먼저 거르는 것은 실제 기록에
  `<synthetic>` 줄이 길게 이어지기 때문이다(잰 두 기록에서 후보의 63%·69%, 연속 최대 85줄·120줄). 거르지 않으면 그런 줄이
  4줄 넘게 이어질 때 응답이 넘긴 줄 밖으로 밀려 모델이 빈다. 알려진 한계: 툴 입력 안에 그 두 글자 중 하나가 그대로 든 본
  흐름 응답은 후보에서 빠져, 그 앞 응답이 마지막 응답으로 쓰인다. 바이트 맞춤은 안에 응답을 품은 줄(하위 에이전트의
  progress)과 창 시작에 잘린 응답의 끝은 가리지 못해 판정은 여전히 `JSON.parse`가 한다. 넘긴
  줄 안에 응답이 없는데 더 앞 후보가 남았거나, 더 새 후보가 `JSON.parse`되지 않거나 `ANSWER_LINE`(1 MiB)보다 길거나 한
  `exec`의 출력 예산 `ANSWER_BYTES`(4 MiB, Herdr 한도 8 MiB의 절반)를 넘으면 답을 모르는 것이라 앞 응답을 두지 않고
  비운다(`last` null): 확인하지 못한 줄을 더 새 응답이 없다는 근거로 쓰면 앞 응답을 지금 값처럼 보인다. 이 컴퓨터에서 잰
  응답 줄은 가장 긴 것이 831 KB였다. 요청 줄은 고른 응답의 것만 쓰고, `REQUEST_LINE`(64 KiB)보다 길면 넘기지 않아 그 응답의
  캐시는 응답 시각부터 센다(이 컴퓨터의 기록에서 잰 요청 줄은 가장 긴 것이 약 14 KB). 요청 줄과 `requestRef`는 `awk`가
  글자로 고른다: 응답 표식이 있는 줄은 후보이고, 그렇지 않으면서 `"type":"api-request"`가 든 줄이 그 줄의 첫 `"id"`로 요청 줄이
  되며, 후보의 `requestRef`는 줄의 첫 것이다. 고른 요청 줄은 `answerOf`가 파싱한 `type`과 `id`로 다시 확인하고, 아니면 응답만
  넘긴다. 줄마다 `index`·`match`로 한 번만 훑는다: 문자열 밖 괄호 깊이를 글자마다 세면 macOS `awk`에서 4 MiB 줄 하나가 읽기
  제한 시간(원격 5초, 되짚기 10초)을 넘는다. 알려진 한계: 원격·되짚기 읽기는 한 줄에 `requestRef`가 여럿이거나(툴 입력 속 것이
  먼저), 응답 없이 같은 id의 요청을 품은 줄(하위 에이전트의 progress)이 있거나, 요청 줄이 응답 표식도 담거나, id에 따옴표가
  들었거나 같은 id의 요청이 둘이거나, 응답이 최근 `REQUESTS_MAX`(16)개보다 먼 요청을 가리키면 캐시 남은 시간이 팝업·로컬 순차
  읽기와 다를 수 있다. 그때도 그 응답 자신의 요청 줄이나 응답 자신의 수명·시각을 쓰고, 다른 요청의 수명은 쓰지 않는다. 되짚기는
  고른 응답의 요청 줄만 되살리므로, 되짚은 뒤에 쓰인 응답의 요청 줄이 처음 읽은 꼬리보다 앞에 있으면 그 응답도 자기 수명과 시각으로
  센다. 훑기(`awk`)가 실패하거나 창의 바이트를
  다 지나지 못하면 `exit 3`으로 실패를 돌려, 찾지 못한 것과 가르고 아래 `fallback`과 다시 찾기가 돈다. `sh`는 꺼낸 응답 줄과
  요청 줄마다 바이트 수(`wc -c`)를 `awk`가 센 수와 견주고, 하나라도 다르면 묶음을 `@@short`로 끊는다. `answerOf`는 응답을 고르기
  전에 그것을 보고 실패로 돌린다(`tail`이 실패하거나 그사이 파일이 줄면 줄이 짧게 온다): 잘린 줄을 `JSON.parse`가 못 읽은 줄로 보면
  답을 모른다고 비우거나 더 앞 응답을 고른다. 더 새 후보가 멀쩡히 왔어도 묶음 전체가 실패다: 짧은 줄은 후보를 고른 뒤 파일이 바뀌었다는
  뜻이다. 받은 글이 아니라 셸에서 바이트로 세는 까닭: 다른 기계의 창은 파일 끝에서 끝나, 쓰는 중인 줄이 여러 바이트 글자 한가운데서
  끝날 수 있고, 그 글을 디코드하면 U+FFFD로 바뀌어 길이가 달라진다. 그런 줄은 `JSON.parse`가 못 읽어 답을 모르는 것이 된다.
  창이 줄 가운데서 시작하면(창 앞 바이트가 줄바꿈이 아니면) 첫 줄은 창이 자른 줄이라, 요청 줄로 쓰지 않고 후보면 바이트를 넘기지 않은 채
  `@@cut`으로 알려 답을 모르는 것으로 본다: 앞부분이 창 밖이라 어차피 읽을 수 없다. 후보가 하나도 응답이 아니면 같은 파일에서 앞서 읽은 응답을 두고 토큰은 숨긴다. 다만 파일이 제자리에서
  앞서 읽은 끝보다 작아졌으면(같은 inode) 그 응답은 기록에 없어 두지 않는다. `lookBack`의 `exec`가 실패하면 그 응답을
  `fallback`으로 남겨 실패한 읽기는 흐리게 그리고, 다음 읽기의 찾기가 그것으로 돌아간다. 남기지 않으면 다음 찾기는 창 밖의
  그 응답을 되살리지 못한다. 이것이 없으면 다른 에이전트를 보고 돌아오거나(`kept.agent`가 한 칸이라 기록을 새로 읽는다) 한 턴이 큰
  결과를 쓰는 동안 모델·컨텍스트·캐시·토큰이 사라진다. 한 응답은 content 블록마다
  같은 message id·request id·usage로 여러 줄이라 한 번만 세고(최근 64개 id를 기억), `<synthetic>` 줄과 sidechain 줄은 세지
  않는다. 캐시는 응답이 쓰인 때가 아니라 그 응답의 `requestRef`가 가리키는 api-request 줄의 시각부터 산다. 창 크기·자동 압축
  지점·정가는 모델 id로 `claude-models.js`가 정한다(기록에 창 크기가 없다).
- **첫 응답 전의 모델은 요청 줄에서 읽고, 첫 메시지 전에는 이름만 보인다**(`claude-session.js`의 `askedModel`,
  `status-agent.js`의 `beforeAnswer`). Claude Code는 세션 기록을 첫 메시지를 보낼 때 처음 쓰므로, 그 전에는
  `sessions/<pid>.json`만 있고 기록 읽기는 `@@missing`을 받는다. 메시지를 보내면 api-request 줄이 응답보다 먼저
  쓰이고, 그 `params.model`과 `params.output_config.effort`가 이 메시지가 고른 모델과 effort다. 그래서 읽은 응답이
  없으면 가장 새 요청 줄의 모델과 effort를 model 항목에 보이고, 컨텍스트·캐시·토큰은 응답이 올 때까지 없다. 요청
  줄도 없으면(첫 메시지 전, 그리고 응답만 받아 오는 다른 기계의 읽기(`claude-remote.js`)에서 첫 응답 전) model 항목은 Herdr가 그 프로그램에 준 이름과 아이콘만, 흐리지 않게 보인다. 한도와
  버전만 남은 막대는 읽기가 멈춘 것처럼 보이기 때문이다. 이름을 누르면 다른 Agent 항목처럼 Agent popup이 열리고,
  이 세션 탭이 기록이 아직 없다고 말한다(`status.agent.missing`). 설정의 `model`(`opus` 같은 별칭일 수 있다)이나 `--model`로 모델을 짐작하지
  않는다: 별칭은 버전을 말하지 않고, 사용자·프로젝트·로컬 설정과 환경 변수의 우선순위를 따라 해야 한다(ADR 0014).
- **구독 한도는 Claude Code의 캐시에서 `awk`로 두 키만 꺼낸다**(`claude-limits.js`, [ADR 0014](adr/0014-agent-values-come-from-records-and-caches.md)). 계정의 `.claude.json`(기본 계정
  `~/.claude`는 옆의 `~/.claude.json`)은 1 MiB를 넘게 자라므로, `cachedUsageUtilization`과 `oauthAccount` 두 최상위 키의
  줄만 출력한다. 문서 없는 내부 캐시라 키가 없거나 모양이 다르면 짐작하지 않고 failed다. 60초(`LIMITS_MS`)마다 읽는다.
  받은 지 30분(`LIMITS_STALE_MS`, 5시간 창의 10분의 1)이 넘으면 상태는 stale이지만, 값이 있는 한 막대는 오래된 값도 실패한
  읽기 뒤의 마지막 값도 흐리게 그리지 않는다(`status-face.js` `limits`의 `bright`). Claude Code가 이 값을 몇 시간에 한 번만
  받기도 해서, 흐림이 거의 늘 켜져 아무것도 알리지 못한다. 나이와 실패 이유는 툴팁이 말하고, 읽은 시계로 초기화 시각이 지난 창은
  `left before the {time} reset`·`초기화 전 … 남음, {time}에 초기화됨`으로 그 값이 초기화 전 값임을 적는다. Claude Code가 이 값을 고치는
  때가 일정하지 않아 그 주기로 기준을 정할 수 없다. 막대의 글과 미터는 7일 창의 남은 양이고(없으면 가장 긴 창), 다른 창은 경고 기준
  (25% 남음) 이하일 때만 글 뒤에 붙는다(`status-face.js` `limits`). 5시간 창은 캐시에 있을 때도 없을 때도 있어, 그 창을 앞에 두면
  같은 계정의 글이 읽을 때마다 바뀐다. 색은 가장 적게 남은 창을 따르므로, 그 창이 글에 보여야 색의 이유가 보인다. 초기화
  시각은 읽은 시각(`readAt`, 받은 시각이 시계보다 늦어도 시계)의 현지 날짜와 견주어 오늘이면 시각만, 내일이면 `tomorrow`·`내일`을, 그 뒤면 날짜를 붙인다. 받은 지 지난 시간을 비롯한
  Status bar와 Agent popup의 모든 경과 시간은 한 규칙(`ago`·`ageSpan`)으로 쓴다: 1분 미만은 초, 1시간 미만은 분, 하루 미만은
  시간, 그 뒤는 일(모두 내림).
- **Codex는 프로세스가 연 rollout으로 찾는다**(`codex-session.js`). `lsof -p <pid>`가 준 `rollout-*.jsonl` 가운데 Codex 계정
  폴더 `sessions/`의 실제 경로 아래이고 첫 줄 `session_meta`의 `source`가 `"cli"`인 것이 정확히 하나일 때만 그 세션이다.
  프로세스는 하위 에이전트의 rollout도 열어 두고, resume한 세션은 옛 rollout에 이어 써서 이름의 시각으로는 이을 수 없다.
  첫 줄(버전)과 마지막 `turn_context`(모델·effort)는 새 rollout을 처음 볼 때 한 번 읽고 나머지는 Claude 기록처럼 꼬리에서
  읽는다. `token_count`가 세션 누계라 꼬리만으로 세션 전체 토큰을 안다. 캐시 수명이 기록에 없어 캐시 항목은 마지막 응답 뒤
  지난 시간이고, 한도는 마지막 `rate_limits`다.
- **omp는 터미널마다 남기는 메모로 찾는다**(`pi-session.js`). omp는 세션 하나를 Pi의 세션 형식으로
  `<에이전트 폴더>/sessions/--<cwd>--/` 아래 JSONL 하나로 쓰고(표의 `dir`), 첫 메시지 전에는 쓰지 않는다. 터미널(TTY)마다
  `terminal-sessions/<터미널 id>`에 cwd·세션 파일·(아직 안 썼으면) `fresh`를 적어 두어, foreground 프로세스의 `ps -o tty=`로 그
  파일을 읽고 cwd가 그 터미널의 것과 같을 때만 믿는다. 같은지는 적힌 그대로, 또는 둘을 `cd -P`·`pwd -P`로 푼 폴더로 본다: omp는
  macOS의 `/private/tmp`를 `/tmp`로 적고 프로세스의 cwd는 `/private/tmp`일 수 있다. 메모가 있는데 `head`가 읽지 못하거나,
  메모가 없다는 답이 검색할 수 없는 위 폴더 때문일 수 있으면 "없음"이 아니라 읽기 실패다. 터미널 id는 tty 장치 경로에서 `/dev/`를 떼고 `/`를 `-`로 바꾼 것이라
  (omp `ttyid.ts` `getTerminalId`) Linux의 `pts/3`은 `pts-3`이다. omp는 표준 입력의 터미널로 id를 정하므로, 입력이
  파일이나 파이프인 omp(`omp -p < 파일`)에게 `ps`의 tty로 찾은 메모는 앞 세션의 것이다. 그래서 그 프로세스의 세션을 처음 찾을 때
  한 번 `lsof -a -d 0`으로 표준 입력을 보고, 그 tty가 아니면 고르지 않고 이유(`{ why: "stdin" }`)를 나른다. `lsof`가 없거나 아무것도
  말하지 않으면 메모를 믿는다. `--no-session`으로 띄운 omp는 메모를 바꾸지 않고, 기본이
  아닌 프로필(`--profile`)은 메모를 그 프로필 폴더에 써서, 기본 폴더에 남은 메모는 앞 세션의 것이다. 그래서 Herdr가 주는
  foreground의 `argv`(인자 하나가 한 원소)를 omp 파서의 규칙대로 읽어(`unrecordedBy`: `--` 뒤는 모두 프롬프트, `--이름=값`은
  그 플래그라 `--no-session=<값>`도 `--no-session`, `--profile`은 다음 원소나 `=` 뒤 값, `default`는 기본, 값을 받는
  플래그(`TAKES_ANY_WORD`, omp `flag-tables.ts`의 `STRING_SETTERS`에서 `--plan`을 뺀 것)는 다음 원소를 무엇이든 값으로 가져가
  그 원소는 옵션도 `--`도 아니다. `--plan`이 다음 원소를 가져가는지는 확장에 달려 `argv`로 알 수 없어 두 가지로 다 읽고, 어느 쪽이든
  그런 실행이면 그렇게 본다) 그런 실행이면 메모를 읽지 않고 이유(`unrecorded`)를 This session까지 나른다. `ps -o
  args=`는 인자 경계를 잃어 프롬프트 안의 낱말을 옵션으로 읽기 때문에 쓰지 않는다. `OMP_PROFILE`로 고른 프로필은 `argv`에
  없어 기본으로 본다. Herdr가 폴더를 알리지 않아도 `argv`의 이유는 나른다. `ps`가 출력 없이 1로 끝나면 프로세스가 끝난 것이고, 그 밖의 실패(실행 거부 등)는 읽기 실패다: 둘을 섞으면
  앞 값을 지우고 기다림으로 보인다. 프로세스는 있는데 기록이 없는 동안(`waiting`)과 읽은 바이트에 응답이 아직 없는 동안에는
  model 항목이 이름만 보이고, 누르면 This session이 이유를 말한다: 이유를 열 항목이 없으면 이유도 보이지 않는다. Windows에는
  `sh`·`ps`가 없어 omp는 읽지 않는 에이전트로 둔다. 컨텍스트는 omp가 자기 화면에 쓰는 정의를 그대로 따른다: 그 요청이 보낸
  양(`contextSnapshot.promptTokens`, 없으면 `contextTokens`, 없으면 입력·캐시 읽기·쓰기, 거기서 `historyRewriteTokensRemoved`를
  뺌, omp `correctedPromptTokens`). 압축 뒤와 `/clear`가 쓰는 `reset_boundary` 뒤에는 다음 응답까지 모르는 값이라 비운다(합계와
  압축 수는 그대로). 컨텍스트에서는 omp가 따로 적는 orchestration 토큰을 뺀다(보낸 양이 아니다). omp가 화면에서 더하는 "마지막
  응답 뒤 메시지의 어림"은 더하지 않는다. 창은 기록에 없어 `claude-models.js`에서 그 컨텍스트를 낸 응답의 모델 창을
  쓰고(`contextModel`: 뒤의 usage 항목이 다른 모델이어도 창은 그 응답의 것), 모르는 모델이면 창 없이 보인다. 토큰은 읽은 바이트
  안의 모든 모델 호출(응답, usage·`model_usage` 항목, 압축·갈래 요약, 도구 결과의 자체 호출, task 도구 결과의 `details.usage`)을
  트리의 버려진 갈래까지 센다: 쓴 토큰이기 때문이다(omp 자신의 합계는 지금 대화의 메시지만 센다). 호출 하나의 토큰은 omp가 적은
  `totalTokens`다: 일부 제공자가 따로 알리는 orchestration 토큰이 거기 들어 있다. omp가 적은 금액은 구독에서도 적혀 쓰지 않고,
  그래서 토큰 툴팁은 "이 모델의 정가 없음"이 아니라 이 에이전트는 금액을 세지 않는다고 말한다(`noCost`). omp가 생각 수준을
  `null`로 적으면(모델에 정한 수준이 없음) 보이던 수준을 지운다. 처음 읽은 꼬리 512 KiB는 앞 바이트가 줄바꿈이면 첫 줄부터
  온전한 줄이라 버리지 않는다(`readPiRecord`가 한 바이트 더 읽어 `lineStart`로 알린다). 그 꼬리에 응답이 없으면(큰 도구 결과
  하나), 또는 꼬리가 생각 수준이나 컨텍스트를 정하지 않았으면(`toldEffort`·`toldContext`: 수준을 적지 않은 응답, 실패한 응답만
  있는 꼬리) `lookBackPi`가 그 앞 `LOOK_BACK`(16 MiB)에서 `awk`로 응답·수준 변경·압축·reset 가운데 마지막 `LOOK_LINES`개와, 그보다 앞에 있으면 마지막 응답·수준을 정한 마지막 줄·컨텍스트를 정하거나 지운 마지막 줄을 받아(한 칸의 줄이 이어져도 다른 칸의 줄이 밀려나지 않는다),
  꼬리가 정하지 않은 칸만 칸마다 따로 새 줄부터 찾는다: 모델·시각은 마지막 응답, 수준은 마지막 수준 변경이나 수준을 적은 응답,
  컨텍스트는 컨텍스트를 알리는 마지막 응답(그보다 새 압축·reset이 있으면 모름). 모델 하나가 나머지 칸까지 정하지 않는다: 그
  응답 앞의 수준 변경이 꼬리 밖에 남을 수 있고, 실패한 응답에는 컨텍스트가 없다. 꼬리의 사건(명시적 수준 지움, 압축·reset)은 더
  새로워 이긴다. 꼬리가 줄 가운데서 시작하면 그 줄을 끝까지 읽어 후보로 본다: 앞부분만 보면 그 응답의 표시를 못 찾고 더 앞의
  응답을 지금 값으로 쓴다. 읽지 못하는 줄(잘림, `LOOK_LINE` 초과)을 만나면 아직 찾는 칸은 모르는 값으로 둔다. `tail`이나 `awk`가
  stderr에 쓰거나 `awk`가 실패하면 읽기 실패로 내고 `looked`를 두지 않아 다음 읽기가 다시 본다(`awk`가 앞에서 끝내면 `tail`은
  SIGPIPE로 끝나므로 `tail`의 종료 코드는 보지 않는다).
- **OpenCode는 폴더와 시각으로 세션을 추정한다**(`opencode-session.js`). OpenCode는 세션을 SQLite 데이터베이스
  (`~/.local/share/opencode/opencode.db`, 표의 `db`, `finds` `db`)의 `session_v2` 행으로 두고, 메시지는 `session_message`·
  `session_part`에 둔다. 데이터베이스를 여는 것은 TUI가 아니라 따로 뜨는 `opencode serve` 서버이고, 어디에도 pid나 터미널이
  적혀 있지 않다. 그래서 foreground 프로세스의 실제 폴더(`lsof -d cwd`)와 시작 시각으로 고른다. `lsof`는 로캘이 UTF-8이 아니면
  (로캘이 아예 없을 때도, 앱이 그렇게 돌 수 있음) ASCII 밖 바이트를 `\xNN`으로 바꿔 내므로 `LC_ALL=C.UTF-8`로 돌리고, 나머지 명령만
  `LC_ALL=C`다: 폴더 이름이 `directory`와 바이트 그대로 맞아야 한다(macOS `lsof`로 실측). `argv`는 OpenCode 2.5.1 파서
  (`parse.rs`)와 같은 규칙으로 읽는다(`-s=<id>`, `-cs <id>`, `--fork=false`, `--fork false`, `--no-fork`, 전역 플래그). 고르는 순서:
  `--server`(다른 서버의 데이터베이스)나 `run --worktree`(새 worktree의 세션)면 추정하지 않고 `unrecorded`
  `{ why: "elsewhere", flag }`로 이유를 나른다. 이름 붙은 세션은 TUI면 `--continue`가 없을 때의 `--session`/`-s`(OpenCode
  `startup.rs` `run`이 이어 받기를 뒤에 적용), `run`·`mini`면 `--fork`가 없을 때의 `--session`(`target.rs` `select_session`이
  이름을 먼저 봄). `--fork`는 OpenCode가 새 세션을 만들므로 이름으로 쓰지 않고, `--session`과 함께면 그 id를
  `fork_session_id`로 가진, 기준 시각 뒤에 만든(`time_created`) 하나뿐인 행을 고른다. 여럿이면(같은 세션을 fork한 실행이 또 있음) 어느 것인지 알 수 없어 고르지 않고 `{ why: "forks", count }`를 나른다. 폴더는 보지 않는다: `projectFork`가 fork에 부모의
  폴더를 주므로 다른 폴더에서 띄운 fork도 찾는다. 부모 자체는 결과로 쓰지 않는다. `run --archived`는 첫 프롬프트 전에 새 세션을
  보관하므로(`run.rs`), 그 세션을 찾을 근거(이름 붙은 세션이나 fork 원본)가 없으면 추정하지 않고 `{ why: "archived" }`를 나른다
  (`--continue`만이면 이어 받은 세션으로 읽고, 이어 받을 세션이 없으면 새 세션이라 같은 이유를 나른다). 이름 붙은 세션은 첫 pick이다(시작 직전에 쓰인 세션이 `etime`의 초 단위 오차로 시작 뒤에 쓰인 것처럼 보일 수 있어, 그 1초를 뺀 시작 뒤에 쓰인 것만 다음 읽기부터 따라간다). 같은 pid가 이미 고른 세션이
  있으면(이름 붙은 것이거나 그 폴더의 보관되지 않은 최상위 세션으로 남아 있을 때) 그것을 쓰고, 없으면 이름 붙은 세션, 이름도
  없으면 그 폴더(`directory`)의 최상위(`parent_id` 없음)·보관되지 않은 세션 가운데 기준 시각 뒤에 바뀐(`time_updated`) 가장 새 것을
  고른다. 다만 시작 뒤 그 폴더에서 다른 OpenCode를 본 적이 없으면(고르기 전에 본 것도 셈, `pick.neighbour` false) 같은 후보 가운데 고른 세션보다
  `time_updated`가 큰 가장 새 것이 먼저다: TUI가 새로 연 세션이나 옮겨 가 쓴 세션을 따라간다. `run`은 프롬프트를 한 세션에
  보내고 옮기지 않으므로 따라가지 않는다(첫 pick, `-s`면 그 세션이 실행 내내). 기준 시각은 프로세스 시작(`etime`에서 1초를 더 뺀 시각)이고,
  `--continue`(이름 없이)면 0이라 시작 전의 세션도 고른다(OpenCode가 그 폴더의 가장 최근 세션을 이어 받음). 첫 메시지 전에는 행이
  없어 고르지 않는다. 이웃을 본 뒤 고른 세션에 머무는 까닭: 이웃이 쓴 세션은 이 프로세스가 옮겨 간 세션과 가려지지 않는다.
  이웃을 보지 않았을 때 따라가는 까닭: 같은 폴더의 새 세션은 거의 늘 TUI 안의 새 세션 명령이나 세션 옮기기에서 오고, 두 읽기
  사이에 다른 OpenCode가 와서 쓰고 끝나는 일은 그보다 드물다. 고른 세션은 `picks[kind][address][pid]`(pid, 기준 시각, 세션, `neighbour`)로 터미널과 pid마다 상태에 실어, 다른 터미널의
  에이전트를 읽는 동안에도 같은 pid가 도는 동안 유지하고(Herdr가 더는 알리지 않는 터미널의 것, 찾기가 낸 그 종류의 pid 목록 `alive`에
  없고 그 터미널의 foreground도 아닌 pid의 것은 버림), 읽기 실패에도 버리지 않는다. pid마다 두는 까닭: 한 터미널에서 멈춘(ctrl-z)
  에이전트 옆에 다른 에이전트를 띄우면 터미널 하나의 pick을 새 것이 덮어, `fg`로 돌아온 앞 에이전트가 이웃의 세션을 추정한다.
  같은 사용자의 OpenCode 프로세스가 같은 폴더에 둘 이상이면(`lsof`가 폴더를 말하지 않은 것도 같은 폴더일 수 있어 셈) 고르지 않고
  `unrecorded` `{ why: "crowded", count }`로 This session까지 이유를 나르며, 기준 시각을 그 순간으로 옮기고 `neighbour`를 켠다
  (아직 고른 세션이 없어도). 그 읽기에서 본 이웃 pid(`seen`)가 foreground이거나 pick의 pid인 터미널(읽는 터미널 자신의 멈춘 에이전트도)의 그 pid pick에도 `neighbour`를 켜고 기준 시각을
  비워(pick이 없던 터미널에는 새로 만들어), 어느 터미널을 읽었든 양쪽이 기억한다. 어느 터미널의 것인지 모르는 이웃(한 번도 읽기 전에 멈춘 에이전트)은 pid만 따로(`UNPLACED`) 기억해, 그 pid를 처음 읽을 때 이웃을 본 것으로 시작한다. 이름 붙은 세션은 그것이 아직 고른 세션일 때만 붐벼도 고른다: TUI가 다른 세션으로
  옮겼으면 그 세션은 추정이다. 그러면 이웃이 끝난
  뒤에도 이웃의 세션을 가져가지 않고, 고른 세션이 있었으면 그 pid 동안 거기에 머물며, 없었으면 그 뒤 이 프로세스가 쓴 세션만
  고른다. 이웃이 터미널의 foreground면 Herdr의 `argv`로, 아니면 ps의 `args`로 명령을 읽는다. `args`는 공백으로 이은 글자라 낱말 경계를 되살릴 수 없어, 프로그램 다음 낱말이 세션을 쓰지 않는다고
  소스로 확인한 명령(`serve`, `models`, `mcp` 등과 `session list`·`session export`)일 때만 빼고 나머지는 모두 세션을 쓸 수 있는
  OpenCode로 센다. 그 명령 뒤에 플래그가 아닌 낱말이 이어지고 프로세스 폴더의 경로에 그 명령과 공백으로 시작하는 이름이 있으면(`opencode "models experiment"`로 연 TUI) 그것도 센다. `api`는 프롬프트도 보낼 수 있고 `session import`는 세션을 만든다. `serve`는 모든 클라이언트가 거쳐 쓰는
  서버라 빼고, 그 클라이언트를 센다. 실패는 셋으로 가른다: `sqlite3`가 없으면
  이유(`noSqlite`), 데이터베이스 파일이 없으면 기록 없음, ps 실패·lsof 없음·잠긴 데이터베이스·읽기 오류·찾아 들어갈 수 없는 폴더
  안의 데이터베이스(`test -e`가 없다고 하므로 있는 가장 가까운 위 폴더의 검색 권한으로 가름)는 `status.recordFailed`이고 앞 값과
  pick을 그대로 둔다. 프로세스를 훑은 뒤의 실패는 그 훑기가 본 이웃은 기억한다(`failedGuess`). 실패를 "찾음"으로 기억하지 않는다. 읽기는 `sqlite3 -init /dev/null
  -readonly -bail -batch`에 busy timeout `BUSY_MS`(300 ms)다: `-init /dev/null`은 사용자의 `~/.sqliterc`가 출력 모양을 바꾸지 않게
  하고, `-readonly`는 OpenCode 서버의 데이터베이스에 쓰지 않으며, 짧은 timeout은 서버가 쓰는 동안 읽기가 render 주기를 붙잡지
  않게 한다. 한 읽기에 sqlite3는 한 번이고, 그 질의가 만든 stamp(`familyStamp`)가 앞과 같으면 stamp만 돌려준다. stamp는 세션 id와
  `time_updated`, 가족(세션과 하위 세션들)의 수·가장 새 `time_updated`·토큰 칸 합, 가족 메시지와 part의 수·가장 새 `time_updated`·
  마지막 seq다: OpenCode는 사용량을 기록할 때 `time_updated`를 그대로 두고(`projector.ts` `applyUsage`), 압축 끝·도구 part 완료는
  그 행만 고친다. id가 들어 있어 같은 밀리초에 바뀐 다른 세션을 앞 세션으로 보지 않는다. This session도 같은 식을 쓴다. 바뀌었을 때만 값을 읽는다: 모델(`model` JSON의 id·provider·variant, `default` variant는 생각 수준 없음), 컨텍스트, 토큰.
  컨텍스트는 OpenCode 사이드바의 정의(`sidebar_context.rs` `usage()`)를 따른다: 마지막 완료된 압축 뒤, revert가 가리키는 메시지 앞의
  토큰 있는 마지막 응답의 input+output+reasoning+cache read+cache write이고, revert의 메시지를 찾지 못하면 없다. 창은 기록에 없어
  `claude-models.js`에서 그 응답의 모델 창을 쓴다. 토큰은 그 세션과 `parent_id`로 이어진 모든 하위 세션의 토큰 칸 합이다. 필요한
  칸만 SELECT하고 `account` 표와 메시지 글은 읽지 않는다. 약 250 MB 데이터베이스에서 찾기 질의는 약 10 ms였다.
- **Pi도 폴더와 시각으로 기록을 추정한다**(`pi-guess.js`, OpenCode와 함께 쓰는 판단은 `session-guess.js`). Pi는 세션을
  `~/.pi/agent/sessions/<폴더 이름>/<시각>_<id>.jsonl`(표의 `dir`, `finds` `cwd`)에 쓰고, 첫 줄은 폴더를 적은 머리줄
  (`type: "session"`, `cwd`)이다. 기록에 터미널도 pid도 없고 쓸 때마다 파일을 열고 닫아 `lsof`로도 못 찾는다. 그래서 OpenCode와
  같은 규칙으로 고른다: `PROCS_SCRIPT`가 이 사용자의 `pi` 프로세스(Pi는 시작할 때 `process.title`을 `pi`로 바꿔 ps의 comm이
  `pi`다, macOS에서 실측)와 그 실제 폴더를 내고, `planGuess`가 이웃·기준 시각을 정하며, 터미널마다 pick을 지키는 일은
  `status-agent.js` `readGuessed`가 두 에이전트에 똑같이 한다. 폴더 이름은 Pi `getDefaultSessionDirPath`의 규칙(앞 구분자를 빼고
  `/`·`\`·`:`를 `-`로, 양쪽에 `--`)이라 `/a-b`와 `/a/b`가 같은 폴더를 쓴다: 머리줄의 `cwd`가 프로세스 폴더와 같은 기록만 고른다.
  `FILES_SCRIPT`는 `find -H`(심볼릭 링크인 세션 폴더를 따라가고, 그 안의 `.jsonl` 링크는 파일을 가리킬 때만 그 파일의 시각으로 넣음) `-print0 | xargs -0 -r -n 256 stat`로 기록을 묶음씩 넘겨 인자 길이 한도를 넘지 않고, GNU `stat -c`와 BSD
  `stat -f`는 기록이 아니라 `/`에 `-c`를 돌려 고른다(GNU에서 `-f`는 파일 시스템 정보를 찍는다). 시각은 `/`에 `%.9Y`(BSD `%.9Fm`)를
  돌려 소수점이 나오면 나노초까지, 아니면 초 단위로 받는다. 초 단위 시각은 그 초의 시작이라, 기준 시각(프로세스 시작, 이웃이 떠난
  뒤 읽기, 첫 pick)과 같은 초에 쓴 기록은 기준보다 앞선 것으로 보아 고르지 않는다(이웃이 0.3초에 쓰고 0.8초 읽기가 기준이면 같은 초라도
  가져오지 않는다). 가장 새 8개는 첫 줄(16 KiB까지)과 함께 넘기고, id를 찾을 때는 새 것부터 묶음(256개)마다 `head -n 1` 한 번으로
  첫 줄을 읽어(`/dev/null`을 앞에 두어 파일이 하나여도 head가 파일 표시를 붙임), JSON 공백을 뺀 줄에 `"id":"<id>`가 있거나
  역슬래시(JSON 파서만 읽는 escape)가 있는 줄만 넘기고, 한 묶음에 `"id":"<id>"`가 있으면 더 오래된 묶음은 읽지 않는다. 그 글자가 머리줄 안쪽 다른 값의 id였으면(파싱한 최상위 `id`가 아님) 멈추지 않고 한 번 더 읽는다. 기록마다
  하위 프로세스를 띄우면 기록 2,200개에서 10초 시한을 넘었다. 판정은 JS가 파싱한 머리줄의 `id`로 Pi `resolveSessionPath`처럼 똑같은 것을 먼저, 없으면 그것으로 시작하는 하나를 고른다(`findById`가 파일 이름이
  아니라 머리줄을 본다). 그것으로 시작하는 id가 여럿이면 Pi는 마지막 메시지 시각이 가장 새 것을 여는데 파일 시각으로는 그것을 알 수 없어 고르지 않고 추정으로 돌아간다. 파이프 어디서든 stderr에 쓰면 실패다: 읽지 못한 머리줄이나 16 KiB보다 긴 첫 줄을 건너뛰고 더 오래된 기록을
  고르지 않는다. 폴더가 없으면 기록 없음, 읽거나 들어갈 수 없는 폴더는 읽기 실패이고, 지킨 기록이 없을 때도 그 위에 들어갈 수 없는
  폴더가 있으면 지워짐이 아니라 읽기 실패다. 이름 붙은 기록(`--session`, `--session-id`)을 아직 찾지 못했으면 붐빔을 판단하기 전에
  기록을 읽고, 찾았을 때만 이웃 곁에서도 고른다: 못 찾은 이름으로 추정해 이웃의 기록을 보이지 않는다. 고르는 순서: 지킨 기록이 이름
  붙은 것이거나 이 실행의 폴더(연 기록 머리줄의 `cwd`, 아니면 프로세스 폴더) 것으로 남아 있으면 그것, 다만 이웃을 본 적 없고 출력
  실행(`--mode json`, 또는 `--mode rpc` 없는 `-p`; Pi `resolveAppMode`)이 아니면 첫 pick 뒤에 쓰였고 그보다 새 그 폴더의 기록으로 옮긴다(`/new`, `/fork`, `/resume` 뒤 쓴 기록; pick의
  `from`이 첫 pick 시각). 없으면 이름 붙은 기록, `--continue`의 첫 pick이면 Pi `continueRecent`처럼 머리줄 `cwd`와 상관없이 세션
  폴더에서 머리줄이 있는 가장 새 기록, 없으면 기준 시각 뒤에 바뀐 이 폴더의 가장 새 기록이다. 이름 붙은 기록은 pick의 `named`에 남아 다음 읽기에서도
  이름 붙은 것으로 선다. `--continue`가 고른 기록은 `continued`에 남아 다음 읽기에서도 머리줄 `cwd`와 상관없이 서지만 붐빔의
  예외는 아니다: 인자가 그 파일을 가리키지 않았다. 연 기록 머리줄의 `cwd`가 프로세스 폴더와 다르면 그 폴더에서 도는 Pi도
  이웃이다(`planGuess`의 `also`): Pi가 그 기록 옆에 쓰는 새 기록은 그 폴더를 적어 거기 Pi가 쓴 것과 가를 수 없으니, 그런 Pi를
  보면 연 기록에 머문다. 반대 방향(그 폴더의 Pi가 이 Pi를 이웃으로 보는 것)은 그 Pi의 프로세스 폴더만 보아 하지 않는다. 출력 실행이
  경로로 연 기록은 세션 폴더 인자를 비워 그 파일만 읽는다: 옆 파일의 권한·크기·내용은 Pi가 연 기록과 상관없다. `argv`는 Pi 1.2.0 `parseArgs`(`cli/args.js`)의 규칙으로 읽고(값을 받는 플래그는 다음 낱말을
  무엇이든 가져가고, `--이름=값`은 모르는 플래그, `--` 뒤는 메시지), `createSessionManager`(`main.js`)의 순서를 따른다:
  `--no-session`(`{ why: "off" }`)과 `--session-dir`(`{ why: "elsewhere" }`)은 추정하지 않고 이유를 나르며, `--fork`는 새 기록이라
  추정에 맡기되 `--session-id`가 있으면 그 id, `--session`은 경로(구분자가 있거나 `.jsonl`로 끝남, Pi `resolvePath`처럼 `~`·`~/`는 홈,
  `file://` URL은 푼 경로, 나머지는 프로세스 폴더 기준; Pi `SessionManager.open`이 그 파일의 폴더를 세션 폴더로 쓰므로 이후 읽기도
  그 폴더를 본다)나 id 앞부분,
  `--continue`는 기준 시각 0, `--session-id`는 id 전체(쓰기 전에는 고르지 않음)다. 다른 폴더 기록의 id는 이 세션 폴더에 없어 추정으로
  돌아간다. 컨텍스트는 Pi의 정의다: 마지막 정상 응답 usage의 `totalTokens`, 없으면 입력·출력·캐시 읽기·쓰기 합(Pi
  `calculateContextTokens`, 0이면 없음), 그 뒤의 압축이나 `context_edit`이 있으면 Pi가 어림으로 바꾸므로(`estimateProjectedContextTokens`)
  다음 응답까지 비운다. 그 응답은 활성 갈래의 것이다: Pi `buildSessionPath`처럼 마지막으로 쓴 항목에서 `parentId`를 따라 올라가 처음
  만나는 응답(그 사이의 압축·`context_edit`이면 없음)이고, `/tree`로 떠난 갈래의 응답은 아니다. 그래서 Pi 기록은 모든 줄을 파싱해
  `tree`(id → 부모·컨텍스트)를 쌓는다. 앞부분을 건너뛴 읽기에서 갈래가 읽은 바이트 밖으로 나가면 파일 순서의 값(lookback이 채움)을
  쓴다. 그런 읽기에 온전한 항목이 하나도 없으면(도구 결과 한 줄이 읽은 크기보다 김) leaf를 모르는 것이라, 응답 없는 갈래로 보지
  않고 컨텍스트를 모름으로 두어 lookback이 채운다. 모든 줄을 파싱하고 읽을 때마다 트리(Map)를 복사하는 값은 bun에서 512 KiB
  첫 읽기(1,865줄) 약 0.6 ms, 항목 10만 개 트리에 한 줄 더하기 약 0.5 ms였다. QuickJS가 100배 남짓 느려도 작업 단계
  한도(0.45초)에 못 미친다고 보지만 QuickJS에서 잰 값은 아니다. 토큰 합계는 그대로 모든 갈래다. 나머지 기록 읽기·셈·lookback·요약은 omp와 같은 코드(`pi-session.js`, `pi-summary.js` `PI_SCRIPT`)이고
  금액은 쓰지 않는다.
- **다른 기계의 Claude Code는 그 기계에서 `exec` 한 번으로, 한 번에 하나만 읽는다**(`claude-remote.js`). `REMOTE_SCRIPT`가 그
  기계의 `~/.claude*`에서 `sessions/<pid>.json`을 찾고 세션 id로 `projects/*/<id>.jsonl`을 찾는다. 세션 파일은 모두 앞 16 KiB씩
  돌려주지만 답 후보는 `findSession`과 같은 규칙(pid가 맞고 `updatedAt`, 없으면 `startedAt`이 가장 새 것, 같으면 먼저 것)으로
  `sh`가 고른 세션 하나(`@@answer`)만 낸다. 계정 폴더가 여럿이어도 출력은 답 하나만큼이고, 세션 파일 줄도 `ANSWER_BYTES`에
  센다. JS가 `JSON.parse`로 고른 세션이 `sh`가 고른 것과 다르면 모델을 비운다. 기록의 크기를 읽지 못하면(`wc` 실패, 숫자 아닌 답)
  이유와 함께 `exit 3`으로 읽기가 실패하고 앞 모델을 흐리게 둔다: 크기 없이 셈을 이어 가면 창이 기록의 처음부터가 되어 엉뚱한 줄을 넘긴다.
  넘긴 줄이 머리의 바이트 수와 다를 때도 같다. 후보는 꼬리 512 KiB에서, 거기 후보가
  `ANSWER_LINES` 이하면 같은 `exec`에서 꼬리 `LOOK_BACK`에서 센다. 세고 내는 `sh`는 `claude-session.js`의 `ANSWER_SH`
  하나이고, 답은 `answerOf`가 이 컴퓨터와 같은 규칙으로 고르며 모르면 모델을 비운다. 셸은 JSON을 읽지 못해 이 판정을 그
  자리에서 할 수 없다. 폴더 이름을 cwd로 만들지 않는 것은 ASCII가 아닌 cwd에서 `sh`가 Claude Code와
  같은 이름을 만들 수 없기 때문이다. 한 줄로는 세션 전체 토큰도 계정도 알 수 없어 토큰과 한도는 없다. 다른 기계의 `exec`가
  몇 분 답하지 않은 적이 있고 Herdr는 동시 `exec`를 16개로 막으므로, Herdr의 timeout과 사본의 시계(`port.wait`)로
  `REMOTE_MS`(5초)에 포기하고(`status.remoteSlow`), 그 `exec`가 아직 돌아오지 않았으면 다음 원격 읽기를 시작하지 않고
  곧바로 `status.remoteBusy`로 실패한다. 늦은 답은 이미 풀린 약속에만 닿는다. `Promise.race`를 쓰지 않는 것은 앱의 엔진이
  이긴 쪽의 값을 진 쪽이 끝날 때까지 쥐었기 때문이다([플랫폼](herdr-mod-platform.md)).
- **mod가 쥐기에 큰 기록은 node 도우미가 읽고 요약만 돌려준다**(`node-helper.js`의 `runHelper`). `sh -c`가 먼저
  `command -v node`로 찾고(없으면 `@@no-node`를 찍어 스크립트 실패와 가른다) `node -e`로 스크립트를 인자로 넘긴다. 같은
  호출이 mod가 깔리지 않은 다른 기계에서도 돌고, 아무것도 남지 않는다. 결과는 `noNode`·`busy`·`slow`·`failed` 넷으로
  가른다: 기계마다 한 번에 하나만 돌리고(다른 것이 아직 돌면 busy), 사본의 시계로 상한(기본 `HELPER_MS` 20초, Herdr
  timeout은 2초 더)을 넘기면 slow이고 그 늦은 답은 버린다. 출력은 `OUTPUT_MAX`(64 KiB)를 넘으면 파싱하기 전에 실패로 친다.
  상주 프로세스는 두지 않는다.
- **This session 탭은 세션 도우미가 기록 전체를 한 번에 요약한다**(`session-helper.js`). Active session의 기록과
  `subagents/*.jsonl`을 node가 줄마다 읽어, 막대(많아야 `BARS` 60개)마다 든 요청 가운데 가장 큰 캐시 쓰기와 가장 큰
  출력(`PEAK_KINDS`, 그 요청의 시각과 압축 바로 뒤인지), 첫·마지막 요청 시각, 종류별 토큰과 금액(`COST_KINDS`: 입력, 두 수명의
  캐시 쓰기, 캐시 읽기, 출력), 캐시 쓰기와 출력이 가장 큰 요청 `TOP` 3개씩, 하위 에이전트 몫, 압축, 식은 캐시, 기록이 종류마다
  그 칸을 적는지(`known`)를 돌려준다. 막대·두 목록·최근 1시간은 네 도우미가 같은 node 원본(`summary-shape.js`
  `SHAPE_SCRIPT`의 `shapeOf`)을 제 스크립트에 넣어 만들고, `summary-shape.test.mjs`가 네 도우미에 같은 세션을 주어 같은 모양인지
  대조한다. 종류별 금액은 요청마다 총액과 같은 단가로
  나눈 값을 더하고, 총액은 그 합이라 둘이 갈리지 않는다. 정가는 `claude-models.js`의 `priceRules()`를
  인자로 넘기고, 도우미 안의 `costOf`·`tokensOf` 사본은 `session-helper.test.mjs`가 같은 usage로 mod의 것과 대조한다. 탭이
  보이는 동안 30초(`REREAD_MS`)마다 다시 돌리고, 기록과 하위 기록의 크기·시각이 같으면 도우미가 곧바로 `same`으로 답한다.
  다른 기계의 세션은 그 기계에서 돌린다. 요약은 기록 읽기 표에서 `summary`인 항목만 하고, 어느 스크립트로 읽을지는
  `SUMMARY_SCRIPTS`가 표의 key로 정한다(Claude Code는 `SESSION_SCRIPT`, Codex는 `codex-summary.js` `CODEX_SCRIPT`, omp와 Pi는
  `pi-summary.js` `OMP_SCRIPT`·`PI_SCRIPT`, 컨텍스트 정의만 `KIND`로 가름). omp 기록에는 창이 없어 `readSummary`가
  `claude-models.js`의 그 모델 창을 채운다. 그 모델은 컨텍스트를 낸 응답의 것이라(`model`) Agent Section과 같은 창이 된다. 압축
  항목의 `tokensAfter`는 압축 뒤 크기(`post`)로 쓴다. task 도구 결과의 `details.usage`는 하위 에이전트 호출 여럿의 합이라
  세션 합계와 하위 에이전트 몫(`sub`, 요청 수는 `details.results[].requests`의 합, 없으면 결과 수, 그것도 없으면 하나)에만 넣고,
  막대·두 목록·평균의 요청 하나로 넣지 않는다. 컨텍스트 계산은 node 쪽 사본과 `pi-session.js` `contextOf`를
  `pi-summary.test.mjs`가 같은 기록에서 대조한다. OpenCode는 `opencode-summary.js` `OPENCODE_SCRIPT`가 node에서
  `sqlite3 -readonly`를 두 번까지 돌린다: 먼저 stamp만, 다르면 세션의 응답·압축 행. 요청은 토큰 있는 응답과 토큰 있는 압축 자체의
  호출이고(하위 세션도 같은 규칙), 완료된 압축 다음 요청의 막대에 표시를 단다. 합계는 OpenCode가 세션마다 센 토큰 칸이고, 하위
  세션은 합계와 `sub`에만 든다(요청별 막대에는 넣지 않음). fork는 부모의 정리된 메시지를 사용량째 복사해 오고 토큰 칸은 0에서
  시작하므로(`projector.ts` `projectFork`), 복사된 메시지(부모에서 fork 경계 앞, 또는 경계까지의 마지막 seq 이하, 부모가 없으면 fork보다
  먼저 만들어진 것)는 컨텍스트에만 쓰고 요청 수·막대·최근 사용량·두 목록·압축 수에서 뺀다. 아직 확정하지 않은 revert는 메시지를
  남기므로, revert 메시지 뒤의 요청과 완료된 압축도 막대·압축 수·표시에 넣고, 컨텍스트만 revert 메시지 앞에서 끝낸다(Agent Section과
  같음). 데이터베이스가 있지만 들어갈 수 없으면(`stat`의 `ENOENT`·`ENOTDIR`이 아닌 오류) 없음이 아니라 실패다. 컨텍스트 계산은 `opencode-summary.test.mjs`가
  같은 데이터베이스에서 `takeRow`와 대조한다. 약 250 MB 데이터베이스에서 요청 313개짜리 세션 요약이 87 ms, 바뀌지 않은 stamp는
  36 ms였다. 대상에는 데이터베이스 경로와 세션 id가 함께 실려(`sameTarget`이 id도 본다) 같은 파일의 다른 세션을 같은 대상으로 보지
  않는다.
  `summaryTarget`이 대상에 kind를 실어, 표 밖의 갈래가 다른 곳에 생기지 않는다. 두 스크립트의 답은 같은 모양이라
  `takeSummary`와 탭이 하나로 그린다.
- **Codex 요약은 요청을 `token_usage_record`로 센다**(`codex-summary.js`). `token_count`의 `last_token_usage`도 요청마다의
  사용량이지만, Codex는 같은 누계의 `token_count`를 거듭 쓰고 몇몇 요청 뒤에는 쓰지 않는다. 이 컴퓨터의 rollout을 세었을 때
  둘 다 있는 파일은 모두 `token_usage_record`가 같거나 많았고, 짝이 맞는 줄의 사용량은 모두 같았다. Codex는 요청의 record를
  그 `token_count`보다 먼저 쓰므로, 누계가 늘어난 `token_count`는 사용량이 같은 앞의 record와 짝지어 이미 센 요청으로 본다. 짝을 기다리는
  record가 하나도 없으면(그 줄을 쓰지 않는 Codex가 쓴 rollout이나 그 부분, 새 Codex 뒤에 옛 Codex로 이어 쓴 부분도) 요청 하나로 센다.
  기다리는 record가 있는데 사용량이 다르면 그 record의 것인지 알 수 없어 세지 않고, 기다리던 record는 모두 짝지은 것으로 친다.
  누계가 줄면(옛 Codex가 누계를 새로 시작) 새 기준점이지 요청이 아니고, 입력·출력이 모두 0인 `token_count`(Codex가 누계를 창까지
  채울 때)도 요청이 아니다. `input_tokens`는 캐시 읽기와
  캐시 쓰기를 품고 `total_tokens`는 입력과 출력의 합이라, 입력에서 두 캐시를 빼야 종류별 합이 `total_tokens`와 같다.
  Codex 모델의 정가가 없어 토큰 기준이고, 기록에 캐시 수명이 없어 식은 캐시 판정(`cold`)을 하지 않는다. 지금 컨텍스트는
  요청 셈과 따로, record와 `token_count` 가운데 `total_tokens`가 있는 가장 나중 줄의 값이다: 압축 뒤 Codex는 새 요청 없이
  어림한 남은 양을 `token_count`로 쓰고(막대는 늘지 않는다), Agent Section의 context 항목(`codex-session.js` `takeRollout`)도
  같은 `token_count`를 읽는다. 분모인 창은 그 값을 낸 줄의 것이다: `token_count`면 그 줄의 `model_context_window`, record면
  그 턴의 `task_started`가 적은 창, 모르면 창 없이 보인다. 다른 모델의 `task_started`는 그 모델의 첫 요청보다 앞서 오므로 그것만으로
  창을 바꾸지 않는다. 두 정의는 node 스크립트와 mod 코드에 따로 있어
  `codex-summary.test.mjs`가 같은 rollout에서 두 값(압축 뒤 포함)을 견준다. Agent Section은 `token_count`만 읽어서, 마지막
  `token_usage_record` 뒤에 `token_count`가 오지 않은 동안에는 그 앞 요청의 값을 보인다. 캐시 쓰기는 사용량에 `cache_write_input_tokens`
  칸이 있을 때만 기록된 것으로 본다(`known.write`): 칸이 없는 Codex의 rollout은 쓰기를 적지 않은 것이지 0을 쓴 것이 아니다. 하위 에이전트는 rollout을 따로 써서 세지 않는다. Codex가
  압축한 `.jsonl.zst`는 사용량 색인과 같이 node의 zstd로 읽고, 못 읽으면 이유와 함께 실패로 보인다(빈 요약으로 두지 않는다).
- **This session 탭은 본문을 토큰으로만 그리고 금액은 툴팁에 둔다**(`agent-popup-model.js` `sessionModel`). 구독으로 쓰는
  사람에게 API 정가 금액은 실제 청구가 아니어서, 본문의 금액은 낸 돈으로 읽힌다. 그래서 금액은 ⓘ 툴팁과 줄 툴팁에만 "API 정가
  환산"과 함께 둔다. 머리줄은 세 탭이 같이 쓰는 자리라 그대로 둔다.
- **맨 위는 "지금 압축할 때인가, 캐시가 살아 있나"에 답한다**(`context`, `cache`). 컨텍스트는 창 대비 막대에 스스로 압축하는
  지점의 표시를 긋고 그 지점까지 남은 어림값을 적는다. 창과 압축 지점은 요약의 마지막 요청에서 정한다(`readSummary`): Claude Code는
  그 요청의 모델과 요청한 모델(`[1m]`)로 Status bar와 같은 `windowOf`를 쓰고, Codex는 rollout이 그 요청에 적은 창만 쓴다.
  팝업을 연 뒤 모델이 바뀌어도 옛 읽기의 창이 새 모델에 붙지 않는다. 압축 지점(`compactAt`)은 모델 설정 문서의 어림값이 아니라
  기록에서 압축이 시작되는 크기다. 기록에는 요청 없이 55분쯤 지나 1시간 캐시가 끝나기 전에 압축되는 경우도 있다. 문서에 없고 늘
  일어나지도 않아서, `idleFrom`부터 55분이 지날 때까지만 추정으로 함께 적는다. Claude Code 기록의 컨텍스트는 마지막 요청의 값이라,
  그 뒤에 압축됐으면(`justCompacted`) 압축 전 크기다. 압축 줄의 `postTokens`는 시스템 프롬프트와 도구를 빼고 세므로 대신 쓰지 않고,
  다음 요청까지 압축된 시각만 보인다. 캐시를 다시 쓰는 금액도 압축 전 크기로 센 값이라 그동안 뺀다. 캐시 유지는 마지막 요청이 고른 수명이 지나지 않았는지의
  추정이다. 수명과 그 시작은 요약이 마지막 요청에서 Status bar와 같은 규칙으로 직접 읽는다(`ttl`, `cacheFrom`): 응답이
  가리키는 요청 줄(`requestRef`)의 수명과 요청 시작 시각, 그 줄이 없으면 응답이 적은 수명과 응답 시각이다. 줄의 글자는
  파싱할 줄을 고르는 데만 쓰고 요청·응답·압축은 파싱한 최상위 `type`으로 가른다: 응답의 도구 입력에 요청 줄의 표식이 있어도
  응답이다. 다른 기계의 요약은 그 기계 시계의 시각이라 `readSummary`가 도우미의 실행 시각과 답을 받은 이 컴퓨터 시각의
  차이만큼 `cacheFrom`을 옮긴다(`recent.at`과 같은 차이, 실행에 걸린 시간만큼 늦을 수 있다). Status bar의 원격 읽기도
  그 기계의 `date +%s`를 함께 받아 같은 보정을 한다(`claude-remote.js`). 출처가 하나라
  Status bar의 읽기를 팝업에 넘겨 어느 쪽이 새 요청인지 가릴 필요가 없다. 기록이 수명을 전혀 말하지 않으면 요약은 `null`로
  두고 팝업은 `미확인`이라 쓴다(Status bar는 Claude Code 기본값 5분을 가정한다). 다시 쓰는 금액(`rewrite`)도 도우미가
  그 요청의 조건(fast 모드, US 전용)으로 계산하고, 정가가 없으면 툴팁에서 뺀다. 남은 분이 바뀔 때 다시 그린다(`turn`).
  수명을 모르는 에이전트(Claude Code 밖 모두)는 유지 여부를 `미확인`으로 쓴다: 마지막 요청 뒤 경과만으로는 유지를 말할 수 없다.
- **새 토큰은 캐시 읽기를 뺀 합이다**(`fresh`, `FRESH_KINDS`). 캐시 읽기는 같은 컨텍스트를 요청마다 다시 세어 전체의 대부분을
  차지하므로, 함께 더하면 이번 세션이 새로 만든 양이 가려진다. 캐시 읽기는 옆에 따로, 전체 토큰 가운데 몫과 함께 둔다.
  위의 프롬프트 캐시와 같은 칸(`HALF_W`)에 세워 캐시에 관한 두 값을 한 세로선에서 읽게 한다. 이 폭은 아래 두 목록의 칸과도 같다.
- **모르는 값은 0으로 그리지 않는다**(`known`, `미확인`, `기록 없음`). 도우미는 종류마다 읽은 요청이 그 칸에 숫자를 적는지
  내보내고, 적지 않은 종류는 띠의 몫과 목록 줄 없이 `기록 없음`이다. 차트 줄은 자리를 지키고 막대 없이 눈금 자리에 `기록 없음`을
  적는다: 에이전트마다 탭의 배치가 달라지지 않고, 줄이 빈 이유가 그 자리에 보인다. 띠의 범례는 이름이 밀리지 않게 값 자리에
  `–`를 두고 툴팁이 기록 없음을 말하며, 종류별 금액도 `기록 없음`이다. 구성(띠, 캐시 읽기)은 하위 요청까지 센 기록 여부(`knownAll`)로
  가린다: 하위 요청만 적은 0도 전체 구성에서는 0이다. Pi·omp·OpenCode는 토큰이 있어 센 요청만 기록 여부에 넣는다(OpenCode는 포크의
  복사본도 뺀다). OpenCode는 하위 요청이 종류마다 숫자 필드를 적었는지 메시지에서 읽는다: 세션의 토큰 열은 적지 않은 필드도 0이라
  명시한 0과 가를 수 없다. 세션 전체 합계에 양수가 있는 종류는 요청이 적지 않았어도
  구성에 넣는다: OpenCode처럼 합계에 하위 세션이 들면 본 대화에 응답이 없어도 토큰이 있다. 적었지만 0인 종류는 0이고 목록이 그렇다고 말한다. 둘을 하나로
  그리면 Codex처럼 캐시 쓰기를 적지 않는 기록이 "캐시를 쓰지 않았다"로 읽힌다. 압축 지점·창·캐시 수명을 모르면 `미확인`이고,
  어림값(`유지 추정`, `만료 추정`, `재작성 추정`)은 추정이라고 적는다.
- **차트는 금액 대신 캐시 쓰기와 출력의 막대마다 최댓값을 두 줄로 그린다**(`chart.rows`). 비싼 요청은 대개 캐시를 크게 다시 쓴
  요청이거나 출력이 긴 요청이라, 둘을 따로 보면 어느 쪽이 튀었는지 보인다. 한 막대에 여러 요청이 들면 합이 아니라 가장 큰
  요청이다: 합은 묶음 크기에 따라 커져 튄 요청을 가린다. 두 줄은 눈금이 따로다(두 종류의 크기가 크게 다르다). 압축 직후 막대는
  그 막대의 가장 큰 요청이 압축 바로 뒤였을 때만 색을 바꾸고, 제목 줄 오른쪽 범례가 같은 색 사각과 압축 횟수로 뜻을 적는다(색만으로
  뜻을 전하지 않는다). 마지막 압축의 전후 크기는 범례 툴팁, 요청당 평균과 최근 1시간 금액은 차트 ⓘ 툴팁, 하위 에이전트의 요청과
  금액은 제목 옆 `하위 에이전트 N 별도`의 툴팁에 있다.
- **두 목록은 캐시 쓰기와 출력이 가장 큰 요청 3개씩이다**(`lists`). 캐시 쓰기 줄의 이유는 압축 바로 뒤면 `압축 직후`, 도우미가
  그 요청을 식은 캐시 뒤 쓰기로 판정했으면(`cold`: 앞 요청의 캐시 수명을 알고, 이 요청이 앞 요청의 시작부터 그 수명이 지난 뒤 시작했으며, 쓴
  토큰이 읽은 토큰보다 많음, 식은 캐시 힌트와 같은 함수. 앞 요청의 수명을 모르면 어느 쪽으로도 판정하지 않는다) `재작성 추정`, 첫 요청이면 `첫 요청`, 그 밖엔 `새 내용`이다. 이유는 시각 열과 토큰을 뺀 폭에 들도록
  짧게 쓰고(영어 `compacted`, `cold (est.)`, `1st request`, `added`), 줄 툴팁 첫 줄에 온전한 이유를 둔다. 툴팁은 기록으로 확인되는 것만 말한다: 첫 요청도 앞서 쓴 캐시를 읽었을 수 있고, `새 내용`은 캐시가 유지됐다는 뜻이 아니다(수명을 모르는 앞 요청 뒤일 수 있다). 쓴 것이 읽은 것보다 많다는 것만으로는 첫 쓰기와
  가를 수 없어 판정은 도우미가 한다. 출력 줄은 첫 줄 대비 막대다. 요청 번호는 사람에게 뜻이 없어 줄에 두지 않는다. 식은 캐시의 횟수와
  다시 쓴 양은 캐시 쓰기 목록 제목의 툴팁에 있다.
- **도구 결과와 되풀이된 결과는 요약하지 않는다.** 둘은 글자 수로 세어 토큰 단위의 다른 값과 견줄 수 없고, 탭이 답하는
  질문(압축할 때인가, 캐시가 살아 있나, 어느 요청이 튀었나)에 들지 않는다. 최근 1시간은 도우미가 실행 시각 앞 1시간을 1분 칸
  60개(`recent`)로 내보내고, 팝업이 그릴 때의 now로 아직 1시간 안인 칸만 더한다. 칸의 기준 시각 `recent.at`은 도우미의 실행 시각이고, 다른 기계의 세션이면 답을 받은 때의 이
  컴퓨터 시계다(`readSummary`): 다른 기계의 시계가 몇 분 틀려도 칸이 그만큼 늙거나 젊어지지 않는다. 이 컴퓨터의 세션은 시계가 하나라
  옮기지 않는다: 옮기면 실행에 걸린 시간만큼 칸이 젊어진다. 적중률은 보낸 컨텍스트(입력,
  두 수명의 캐시 쓰기, 캐시 읽기) 가운데 캐시 읽기의 몫이다.
- **막대는 요청 순서 그대로 두고, 마우스를 올린 막대를 축 줄 자리에서 읽는다**(`view-agent-popup.js` `point`, `{ row, i }`). 시각 축으로
  바꾸면 쉬는 밤이 빈칸으로 자리를 먹는다. 막대마다 첫·끝 시각과 요청 수(`spans`)는 도우미가 내보낸다. 막대마다 툴팁을 달지
  않고 `on_hover`로 상태 하나를 바꾼다: 막대가 바뀔 때만 다시 그리고(같은 막대에 머물면 그리지 않음), 기둥의 나감은 받지
  않는다. 그래서 막대 사이 1px 틈에서는 마지막 막대가 켜진 채 남아, 마우스를 천천히 끌어도 띠와 축 읽기가 깜빡이지 않고
  옆 막대로 옮길 때 한 번만 그린다(틈에서 ↓를 누르면 보이는 그 막대에서 시작한다). 줄(This session의 줄, Today의 날들)을
  나갈 때는 포인터가 그 줄의 막대일 때만 지운다(`pointOff`). 그래서 다른 줄의 막대에 들어감이 앞 줄의 나감보다 먼저 와도
  새 막대는 꺼지지 않고, 차트 밖으로 나가면 지워진다. Herdr가 두 이벤트를 어느 순서로 보내는지는 확인하지 않았다.
  막대는 차트 높이의 기둥 안에 서서 낮은 막대 위도 가리킬 수 있고,
  올린 기둥은 hover 바탕을 깔아 색만이 아니라 모양으로도 표시한다.
- **팝업의 지난 시각은 한 규칙이다**(`agent-popup-model.js` `pastTime`, `dayWord`). 오늘이면 시각만, 아니면 현지 날짜의
  단어(어제, 그제, n일 전)와 시각이다. 월·일은 쓰지 않는다: "12월 14일"은 오늘에서 얼마나 떨어졌는지를 셈하게 한다. 날 수는
  그릴 때의 now로 현지 자정을 세어(서머타임의 23·25시간 날도 반올림해 하루) 자정을 넘기면 바로 바뀐다. Today의 날별 막대도 같은
  단어를 쓴다. Status bar의 리셋 표기(`resetWords`)는 앞날을 같은 꼴로 쓴다.
- **Today 탭은 최근 30일 막대로 오늘을 평소와 견준다**(`todayModel`, 색인 도우미의 `days`). 색인이 세션 × 현지 날짜로
  합계를 두므로 도우미가 날마다 더해 내보낸다(`USAGE_DAYS`). 목록 밖 Claude Code 폴더의 세션은 어느 날에도, 오늘 합계와 오늘의
  세션·프로젝트 목록에도 세지 않는다(같은 `charted` 조건): 한 탭의 숫자가 같은 세션들에서 나와야 세션 한 줄이 총액보다 크거나
  $0인 날에 유료 요청이 나열되지 않는다. 그 폴더의 토큰은 Accounts의 모델별 합계에만 센다. 7일 평균은 오늘을 뺀 앞 7일이고 쓴 게 없는 날은 0이다.
  쓴 게 없는 날은 막대 없이 빈칸이고, 조금이라도 쓴 날은 1px 이상이다: 빈칸이 곧 "사용 없음"이라는 뜻이 축 툴팁 하나로 맞는다.
  다만 색인이 온전하지 않으면(아래 `none`의 조건) 그 툴팁은 "읽은 기록에 사용 없음"으로 한정하고, 오늘 칸 읽기는 토큰 0 대신
  머리줄 값(`사용량 미확인`)을 쓴다: 머리줄과 차트가 오늘을 다르게 말하지 않게 한다. 오늘 토큰이 0인 세션(사용량 필드가 모두 0인
  응답)은 오늘 목록과 그 개수에 넣지 않는다(`summary`가 자르기 전에 거른다).
  막대는 색인이 시작한 날(그보다 이른 날을 센 기록이 있으면 그날)부터다: 색인이 지켜본 날은 쓴 게 없어도 0인 날이다. 색인이
  7일보다 어리면 있는 날만으로 나누고 그 수를 글에 적는다: 색인 전의 날은 0이 아니라 모르는 날이다.
- **Today는 토큰으로 센다, 금액은 툴팁에 둔다**(`todayModel`). Accounts의 모델별 표와 같은 단위여야 두 탭의 숫자를 견줄 수
  있고, 정가 없는 토큰(Codex 등)이 많은 사람에게도 차트·평균·목록이 같은 척도로 맞는다. 그래서 정가 없는 날을 따로 쓰는 표시
  (`+`, `정가 없음`, 정가 없는 날의 윤곽선)가 필요 없다: 그런 날도 토큰 막대다. 금액은 오늘 툴팁과 막대 읽기, 줄 툴팁에만
  두고, 정가 없는 토큰이 있으면 그 양을 함께 적어 금액이 무엇을 빼고 셌는지 남긴다. 목록 순서도 같은 이유로 토큰이 먼저, 같으면
  금액이다(`usage-index.js` `summary`의 `order`): 화면 값과 순서가 어긋나면 위 줄이 더 작아 보인다.
- **오늘 토큰이 0이어도 "사용 없음"은 확실할 때만 쓴다**(`todayModel` `today.state`). 색인이 다 읽었고(`done`), 건너뛰거나 읽지
  못한 기록이 없고(`skipped`, `unreadable`), 마지막 실행이 성공했을 때만 `none`이고, 아니면 `unknown`(`사용량 미확인`)이다.
  최신 파일부터 읽어 오늘이 먼저 차지만, 읽지 못한 기록이 오늘 것일 수도 있다. 일부 기록을 읽지 못함은 Accounts의 발 줄뿐 아니라
  Today의 알림 줄에도 보인다. 알림 줄은 한 줄로 끝이 잘리므로 누락을 실패 이유보다 앞에 두고, 툴팁에 실패 이유 전문과 개수를 둔다.
- **금액이 API 정가 환산이라는 말은 금액의 툴팁에 둔다**: 머리줄 금액(`popupHead`의 `tip`), Today의 오늘 토큰 툴팁(오늘 정가
  있는 사용이 있을 때), 목록 줄 툴팁, 차트 ⓘ 툴팁. 막대 읽기는 한 줄이라 금액만 적고(`shortMoney`), 그 기준은 차트 ⓘ가 말한다
  (`status.usage.chartMoney`): 오늘은 정가 없는 사용뿐이어도 지난 막대의 금액 기준을 팝업 안에서 알 수 있다. Codex 세션이면 머리줄에 금액이 없어 머리줄에만 두면 같은 컴퓨터의 Claude
  세션이 만든 금액이 설명 없이 남는다. 몸통 아래 한 줄은 높이 16px를 세 탭 모두에서 먹으므로 두지 않는다. 문구는 Status bar 토큰
  툴팁과 같은 `status.listPriced`에서 나온다(차트 ⓘ만 금액 없이 기준을 말하는 `status.usage.chartMoney`).
- **Today 목록은 이름만 보이고 나머지는 툴팁에 둔다**. 프로젝트는 폴더의 끝 두 마디(앞 마디는 흐리게), 세션은 끝 마디다. 세션
  시작 시각은 같은 이름의 세션이 둘 이상일 때만 이름 아래에 둔다: 그때만 줄을 가르는 데 필요하다. 경로(색인이 두는 앞 400자까지: 앞이 같은 더 긴 두 경로는 한 프로젝트로 합쳐진다), 세션 수·시작 시각,
  토큰과 금액은 줄 툴팁에, 오늘 쓴 전체 개수는 목록 제목 툴팁에 둔다. 두 목록은 카드 둘로 나란히 두고 줄은 36px로, 이름과 시작
  시각 두 줄이 들어가며 알림 줄이 있어도 몸통(404px)에 든다.
- **Usage index는 나눠 읽고 진행을 저장한다**(`usage-index.js`). 첫 색인은 모든 기록(수십 GB)을 읽어야 해서, 한 번은
  `INDEX_BUDGET_MS`(10초) 읽은 뒤 파일마다 읽은 위치를 색인 파일에 저장하고 답한다. 실행마다 적어도 한 조각(4 MiB)은 읽어
  반드시 나아가고, 최신 파일부터 읽어 오늘 합계가 먼저 찬다. 뒤처져 있으면 팝업이 곧바로(`BEHIND_MS`, 다음 1초 틱) 다시
  돌리고 남은 양을 보이며, 따라잡으면 탭이 보이는 동안 60초(`USAGE_MS`)마다 돌린다. 파일은 inode가 같고 줄지 않는 동안 읽은
  위치에서 이어 읽고, Claude Code가 이름을 바꿔 옮긴 기록(같은 inode, 이름의 세션 부분이 같음)은 옛 위치를 잇는다. 그 밖에는
  처음부터 읽고 중복 키가 두 번 세지 않게 막는다. 중복 키는 `message.id`+`requestId`의 53비트 해시를 8바이트로 한 문자열에
  둔다(요청 14만 개에 약 1.1 MB). Codex는 세션 id마다 센 누계의 최고값을 두고 그 위로 늘어난 만큼만 세어, 압축본
  `.jsonl.zst`(다른 inode)가 더하는 것이 없다. Claude 세션의 계정은 `session-env/<id>`를 가진 계정 폴더가 하나일 때 정하고
  바꾸지 않으며(에이전트가 기록과 함께 그 폴더를 지운다), Codex는 rollout의 `creator_account_id`를 계정 폴더 `auth.json`의
  `tokens.account_id`와 맞춘다. 두 파일과 `archived_sessions/`는 계정 폴더를 찾을 때 푼 실제 폴더(`real`)에서 읽고, 계정의 이름은 경로다:
  팝업은 열린 동안 찾은 목록을 쥐므로 링크 경로로 읽으면 그사이 다른 계정으로 바뀐 링크가 찾은 기록에 다른 계정을 붙인다. 정한 Claude 계정은 폴더 경로라서, 그 폴더를 목록에서 빼도 세션은 그 경로를 지키고 요약의 계정 목록에
  그 경로를 가진 목록 밖(`other`) 항목으로 남는다(빠진 폴더는 읽지 않으므로 한도 카드가 없다). 합계는 세션 × 현지 날짜로 두고 기록이 사라져도 지우지 않는다. 날짜는 도우미(node)의
  현지 시간대이고, 도우미는 그 하루가 끝나는 시각(`ends`)을 답에 싣는다: node는 mod와 다른 시간대로 돌 수 있어, 팝업이 제
  날짜와 견주면 유효한 답을 다른 날로 버린다. 같은 이유로 집계 시작일(`began`)도 도우미가 제 날짜로 실어, 그 전 기록의 첫날(`since`)과 같은 달력으로 견주고 적는다. 파일은 임시 이름에 쓴 뒤 rename하고, 모르는 모양의 파일은 건드리지 않고 이유 한 줄을 보인다.
- **모델은 합계와 따로, 에이전트 × 날짜 × 모델의 토큰만 둔다**(`usage-index.js`의 `m`). 세션·날짜의
  `[토큰, 금액, 정가 없는 토큰]`은 모델을 모르고, Today·금액·세션과 프로젝트 목록·차트·한도는 그것만 쓴다. 그래서 모델을
  더해도 그 값은 모델 전과 같은 규칙으로 쌓인다(요청마다 금액을 더하고 반올림하는 순서까지). 모델 표는 Accounts의 표가 쓰는
  만큼만 둔다: 표는 세션을 나누지 않으므로 세션별로 두면 색인만 커진다. Claude는 응답 줄의 `message.model`, Codex는
  token_count 증가분을 그 rollout에서 그때까지 모델을 적은 마지막 줄의 모델에 센다: `turn_context`의 `model`, 또는
  `thread_settings_applied` 이벤트의 `thread_settings.model`(`modelSet`). 하위 에이전트(guardian, thread_spawn)의 rollout은
  부모에게서 이어받은 누계를 담은 첫 token_count를 첫 `turn_context`보다 먼저 쓰고, 보통 그 앞에 이 이벤트를 쓴다. 이벤트가
  그 첫 token_count 뒤에 오는 rollout은 첫 누계가 모델 미상으로 남는다: 뒤의 줄을 미리 보려면 예산에 끊긴 평문 rollout의
  보류 몫을 색인에 따로 둬야 한다. 모델을 적지 않은 `turn_context` 뒤는 앞 모델이 아니라 모델 미상이다.
  `thread_settings_applied`는 모델을 모를 때만(rollout 처음부터, 또는 모델을 적지 않은 `turn_context` 뒤) 모델을 정하고,
  모델을 적지 않은 것은 아무것도 바꾸지 않는다. 모델을 아는 동안 그 표시를 찾지 않아, 보통 rollout의 읽기 비용이 늘지 않는다. 파일 항목(읽은 위치 옆)에 그 위치의 모델을 두어, 예산으로 끊겨 파일 중간부터 이어
  읽어도 모델을 안다. 그 모델은 그것이 맞는 위치와 함께 두어, 위치만 옮기는 옛 빌드가 이어 읽은 뒤에는 쓰지 않는다. 모델을 모르는 토큰은 모델 `""`(모델 미상)에 센다. id는 기록에서 오므로 `MODEL_MAX`(120)자에서 자르고,
  id를 키로 쓰는 표는 자체 프로퍼티만 본다(`constructor`, `__proto__` 같은 id도 제 몫으로, JSON에서 다시 읽은 표도).
- **에이전트·날짜마다 모델별 토큰의 합은 그 에이전트 세션들의 그날 토큰 합과 같다**(`splitOf`). 이 컴퓨터에서 센 응답은 합계와
  모델 표에 함께 더하므로 늘 맞는다. 모자라는 몫(아래의 옛 색인이나 옛 빌드가 센 몫)은 빌린 모델로 채우고 나머지를 모델 미상으로 둔다.
  그래서 표의 합은 기간마다 Today·차트와 같은 세션 합계에서 나온다.
- **파일 형식은 모델 전 형식(`v: 1`) 그대로이고 필드를 더하기만 한다**(`m`, `lent`, Codex 파일 항목의 그 위치 모델과 그
  모델이 맞는 위치). 모델 전 빌드는 모르는 필드를 그대로 다시 쓰고 항목을 `slice`로 이어 쓰므로, 되돌려도 색인을 broken으로
  보지 않고 합계를 잇는다. 그 빌드가 센 몫은 모델 표에 없어 모델 미상이 되고(`splitOf`), 위치를 옮긴 rollout의 옛 모델은
  위치가 맞지 않아 쓰지 않는다. 형식 표시를 올리면 옛 빌드가 broken으로 보고 그 안내대로 지우면 지워진 기록의 합계를 잃는다.
- **`m`이 없는 색인(모델 전 빌드가 만든 것)은 그대로 이어 쓰고, 모델만 한 번 빌려 온다.** 다시 세면 옛 색인이 이미 센 응답을
  다른 세션·날짜에 다시 세거나(포크한 기록의 읽는 순서, 같은 세션의 다른 rollout), 지워진 기록의 몫을 새 사용이 덮을 수 있다.
  그래서 읽은 위치, 중복 키, Codex 누계, 세션·날짜 합계, `started`, 한도를 모두 그대로 잇고, 위치 뒤만 새 사용으로 센다.
- **실행마다 새 기록을 먼저, 모델 전 빌드와 같은 순서·예산으로 읽는다.** 빌려 읽기는 그 뒤 남은 예산으로만 한다. 빌려 읽기가
  먼저 예산을 쓰면 Codex 증가분을 세는 순서가 바뀌어, 늦게 읽은 rollout의 누계가 이미 지난 값이 되어 날짜별 합계가 옮겨진다.
  그래서 한 실행에서 두 빌드가 같은 바이트를 읽으면 Today·날짜별 합계·금액·목록이 같고, 빌려 읽기가 어디까지 왔든 이 점은
  바뀌지 않는다. 대가: 옛 색인이 읽다 멈춘 rollout이 빌려 읽기 전에 자라면, 그 위치의 모델을 아직 몰라 다음
  `turn_context`까지의 몫은 모델 미상이다.
- **예산은 실제 시계라, 두 빌드가 실행마다 같은 곳에서 끊긴다는 보장은 없다**(알려진 한계). 이 빌드는 새 기록을 읽으며
  rollout마다 모델도 찾아 바이트당 일이 조금 많다. 그 차이를 줄이려고 `turn_context` 줄은 표시만 찾고, token_count 줄 앞과
  청크 끝에서 그 앞의 마지막 하나만 해석한다(`scan`, `turnBefore`). 빈 색인에서 끝까지 읽은 실측: 실제 Codex 기록
  3.44 GB는 모델 전 빌드 9.0~11.4초, 이 빌드 12.8~13.6초(표시 찾기가 한 번 더 도는 몫), Claude 기록은 차이가 없고,
  `turn_context`만 이어진 rollout 141 MB는 22 ms 대 약 215 ms다. `thread_settings_applied`는 모델을 모를 때만 찾아, 실제 Codex
  기록 3.45 GB에서 그 표시를 찾지 않는 빌드와 차이가 없다(12.3~14.1초 대 12.5초). 그래도 끊기는 곳이 달라지면, 모델 전 빌드가 느린
  컴퓨터에서 그러듯 두 가지가 달라질 수 있다: 한 Codex 세션이 rollout을 여럿 썼을 때 증가분이 어느 rollout의 날짜로 가는지(먼저
  읽힌 rollout의 누계가 기준이 된다), 그리고 다음 실행 전에 지워진 기록의 몫. 실행마다 같은 바이트를 읽게 하려면 시간 대신
  정해진 읽기 경계가 필요한데, 그러면 느린 컴퓨터에서 한 실행이 도우미의 기다림(`INDEX_MS`)을 넘길 수 있어 두지 않는다.
- **옛 색인이 센 몫의 모델은 "빌려 읽기"(`lent`)로 채운다**: 옛 색인이 위치를 가진 파일마다 처음부터 그 위치까지(압축본은
  통째로) 읽어 응답마다 모델을 보되, 합계에는 더하지 않고 빌린 표(에이전트 × 날짜 × 모델)에만 더한다. Claude 응답은 옮기기
  시작 때 옛 색인의 키 가운데 아직 빌리지 않은 것만 한 번 세고(그 키 집합이 `lent.keys`, 빌릴 때마다 준다), Codex는 빌려 읽기
  전용 누계로 증가분을 세되 옛 색인의 세션 누계(`cap`)를 넘지 않는다. 파일은 수정 시각이 오래된 것부터 읽지만, 이는 같은
  세션의 rollout이 쓰인 순서를 보장하지 않는다(알려진 한계: 아래). 예산으로 끊기면 다음 실행이 잇고, 그동안 `done`은 거짓이며
  진행률의 분모에는 빌려 읽기를 시작할 때 읽어야 했던 바이트(`lent.bytes`)가, 남은 양에는 아직 빌려 읽을 바이트가, 읽은 양에는
  빌려 읽은 바이트가 더해진다: 기록이 그대로면 진행률은 뒤로 가지 않고, 포기했거나 없어진 파일은 읽은 것으로 친다. 읽지 못한
  파일(경로나, 압축본으로 옮겨 간 rollout의 압축본을 조회하지 못한 것도)은 `unreadable`에 세고 다음 실행에 다시 읽으며, `LEND_TRIES`(3)번 실패하면 그 몫을 모델 미상으로 둔다. `unreadable`은 그 실행에서 읽지 못한 경로의 수라, 한 파일이 새 기록 읽기와
  빌려 읽기에서 모두 실패해도 하나다. 빌린 표가 에이전트·날짜의 옛 몫보다
  크면(시간대가 바뀌어 날짜가 옮겨진 응답 등) 모델마다 비율대로 내림해 줄이고, 옛 몫에서 남는 만큼이 모델 미상이다: 지워졌거나
  바뀐 기록, 이름이 바뀌었거나 줄어든 파일, zstd 없는 node가 못 읽는 압축본의 몫이다. 빌려 읽을 파일은 목록에서 뺀 폴더에 있어도
  경로로 읽는다(모델 표는 모든 세션을 센다). 빌려 읽기와 새 기록 읽기를 모두 마치면 그 결과를 모델 표에 한 번 접어 쓰고 빌린
  상태(키, 남은 파일, 표)를 버려 색인이 커지지 않는다. 빌려 읽기만 먼저 끝나면 키는 비우되 빌린 상태는 두어, 새 기록이 남은
  실행에서도 진행률의 분모가 `lent.bytes`를 잃지 않는다(접으면 분모가 줄어 진행률이 뒤로 간다).
- **그릴 합계가 없는 실행은 빌려 읽기를 다음 실행으로 미룬다**(`readUsage`의 `lend: false`, 스크립트 인자 `LEND_LATER`).
  팝업이 그릴 합계가 없을 때(이 팝업의 답도 앞 팝업이 남긴 답도 `usageShown`이 그리지 않을 때), 예컨대 설치로 mod 메모리가
  빈 뒤의 첫 팝업이 그렇다. 빌려 읽기는 실행마다 남은 예산을 다 쓸 수 있어, 기다리면 그동안 흐린 블록만 보인다(옮기기 전
  색인 사본과 실제 기록 약 49 GB에서 10초씩). 그래서 그 실행은 새 기록만 읽고, 빌린 상태는 보지도 바꾸지도 않은 채 답한다.
  같은 사본에서 그 첫 실행은 0.3초였다. 답은 `done`이 거짓이고 남은 양에 빌려 읽을 바이트를 모두 넣는다. 그래서 다음 실행이
  곧바로 와서, 탭이 합계와 진행률을 그리는 동안 남은 예산으로 빌려 읽는다. 새 기록 읽기의 순서·예산·결과는 미루든 않든 같다.
  `LEND_LATER`와 빈 값이 아닌 인자는 색인을 건드리기 전에 거절한다.
- **옛 몫의 모델 나눔은 틀릴 수 있고, 합계는 틀리지 않는다**(알려진 한계). 한 Codex 세션이 rollout을 여럿 썼으면 빌려 읽기가
  파일의 수정 시각 순서로 누계를 세어, 앞 rollout의 몫이 뒤 rollout의 모델로 가거나 모델 미상이 될 수 있다. 옮기기 전에 이미
  바뀐 기록(지워지거나 같은 자리에 다시 쓰인 기록)의 몫도 모델 미상이다. 고치려면 세션의 누계를 파일 사이에서 시간순으로
  모아야 하는데, 지워진 앞부분은 되살릴 수 없어 그 몫의 근거가 없다. 어느 경우에도 모델별 합과 모델 미상의 합은 세션
  합계와 같다(`splitOf`).
- **요약은 모델별 토큰을 모든 세션에서 센다**(`models`, `modelRows`). 목록 밖 폴더, 다른 계정, 계정 없는 세션도 포함이라 같은
  기간이면 모델별 합의 총합이 세션 전체의 합과 같다. 한 에이전트에서 `modelName`과 같은 이름(`claude-models.js`의
  `nameRules()`로 도우미가 만든 이름, `usage-index.test.mjs`가 `modelName`과 대조)인 id(날짜 붙은 id, `[1m]`, 모르는 id는 그 자체)를 먼저 한 행으로 합친 뒤, 30일 토큰, 다음 전체 토큰이 많은
  `MODEL_ROWS`(40)행까지 싣는다. 행은 많이 쓴 id부터 `MODEL_IDS`(6)개까지 id를 싣고, 나머지 이름은 에이전트마다 한 줄(`rest`:
  몇 개인지)로 합쳐 버리지 않는다. 직렬화한 답이 도우미 출력 상한(`node-helper.js`의 `OUTPUT_MAX`)을 넘으면 화면에서 잃는 것이 적은 것부터, 넘는 동안만 줄인다(`fit`):
  (1) 목록에서 뺀 Claude 폴더의 계정 행을 뺀다(한도를 읽지 않아 카드가 없다), (2) 도우미에 건넨 폴더의 행은 경로 대신
  `ACCOUNTS` 안의 자리(`folder`)로 싣고 `readUsage`가 경로를 되돌린다(화면에서 잃는 것이 없다). 행마다 그 표현이 경로보다
  짧을 때만이라 짧은 경로가 오히려 길어지지 않는다, (3) 모델 행마다 id를
  하나만 싣는다(나머지는 툴팁용), (4) 적게 쓴 이름부터 `rest`로 합친다(토큰은 모두 어떤 행에 남는다), (5) 폴더 없는 계정의 행을
  목록 끝부터 뺀다(그 한도 카드). 보장하는 범위: 폴더 경로가 길거나 많은 것, 모델 id가 긴 것은 탭을 실패시키지 않는다. 오늘의
  세션·프로젝트 목록, 날짜별 합계, 폴더 행에 붙은 Codex 한도(기록에서 온 값)만으로 상한을 넘으면 여전히 너무 긺으로 실패한다.
  모델 전 빌드는 (1)~(5)가 없어, 긴 경로의 폴더가 많으면 같은 입력에서 실패했다. 그래서 30일 상위 40개 안의 모델도 요약
  크기 때문에 `그 밖의 모델`로 합쳐질 수 있다. `takeUsage`는 같은 상수로 이 모양만 받는다. 계정 목록은 한도 카드에 필요한 것만이다: 폴더,
  그리고 폴더 없는 Codex 계정은 토큰을 쓴 적이 있고 한도가 있을 때만, 모두 `ACCOUNT_ROWS`(64)개까지.
- **Accounts의 합계는 에이전트·모델별 토큰 표 하나다**(`modelTable`). 금액은 싣지 않는다: 구독 사용자에게 정가 환산은 청구액과
  달라 오해를 낳고, 비교할 것은 모델별로 쓴 양이다. 이름은 Status bar의 model 항목과 같은 `modelName`이라 날짜 붙은 id와
  `[1m]`은 한 행이 되고, 그 함수가 모르는 id(Codex)는 원문이다. 같은 이름이라도 에이전트가 다르면 다른 행이다. 행은 30일
  토큰, 다음 전체 순서다: 지금 쓰는 모델이 위에 온다. 30일에 쓰지 않은 모델과 요약이 상한 밖으로 합친 이름은 에이전트마다 `그 밖의 모델`
  한 줄(툴팁에 30일에 쓰지 않은 모델은 이름, 요약이 합친 이름은 개수만), 모델 미상은 `모델 미상` 한 줄로, 둘 다 모든 모델 행 뒤에 에이전트끼리 모아 둔다: 행 순서가 에이전트를
  섞으므로 "그 에이전트 행들의 맨 아래"는 없고, 옮기는 동안 커지는 모델 미상이 쓰는 모델 사이에 끼지 않게 한다.
- **Agent popup의 키는 탭과 차트를 옮기고, Esc는 Herdr에 둔다**(`view-agent-popup.js` `keyDown`, 판단은 `agent-popup-model.js`의
  `stepTab`·`chartLanes`·`walkOn`·`litBar`·`walkKey`·`stepBar`). ←/→는 꺼지지 않은 옆 탭으로 가고 양 끝에서 멈춘다. 출발점은 그린
  탭 목록이 아니라 지금의 탭이라, 다시 그리기 전에 두 번 눌러도 두 칸 간다. 마우스 누름과 같은 `pick`을 써서 탭을 바꾼
  뒤의 읽기도 같다. ↓는 보이는 차트(This session의 막대가 있는 줄, Today의 날)를 키보드로 걷게 하고, 켜진 막대가 있으면 그것을,
  없으면 가장 최근 막대를 켠다. 상태는 포인터 아래 막대(`pointer`), 키가 선 막대(`walk`, 걷지 않으면 null), 마지막 입력(`last`)
  셋이고, 켜진 막대는 `litBar` 규칙 하나로 정한다: 키가 나중이고 `walk`가 있으면 `walk`, 아니면 `pointer`, 그것도 없으면 `walk`. 막대 하나를
  두 출처가 함께 들면 어느 쪽이 지우고 덮는지가 입력 순서마다 어긋나므로, 각 출처는 제 값만 들고 보이는 것은 매번 계산한다.
  그래서 포인터가 막대에 오르면 키로 켠 같은 막대라도 포인터가 이겨 걷기를 끝내도 남고, 차트를 떠나면 키가 선 막대가 다시 보인다.
  키는 늘 켜진 막대에서 출발한다. render는 그린 본문의 줄에 맞춰 상태를 정규화해(`walkOn`) 다시 저장한다: 그 줄들에 없는
  `pointer`는 버리고(새 요약의 막대가 줄 때 마우스가 그대로면 Herdr가 hover를 다시 보내는지는 확인하지 않았다), `walk`는 `walkedBar`로 같은 줄 안으로
  당기며 그 줄이 없어지면 남은 첫 줄로 보낸다. 그래서 다음 키는 보이는 막대에서 한 칸 간다. 테두리는 켜진 막대의 줄에 둔다.
  걷는 동안 ←/→·Home/End는 막대를, ↑/↓는 This session의 다른 줄을 고르고(툴팁의 키 안내는 막대가 있을 때만, ↑/↓ 안내는
  막대가 있는 줄이 둘일 때만), 첫 줄에서 ↑는 걷기를 끝낸다: 탭 줄이 차트 위에
  있어 들어온 길로 나가는 것과 같다. Tab은 팝업의 `on_key_down`에 오지 않아(`docs/herdr-mod-platform.md`) 쓰지 않는다. 탭이 바뀌거나 그린 본문에 막대가 없으면(스켈레톤, 한 줄, 막대 0개,
  Today의 날이 바뀜) 두 값을 모두 지워 다음 요약이 포인터 없이 막대를 다시 켜지 않는다. 걷는
  줄의 테두리(`accent` 1px)는 막대 위에 `absolute`로 겹친다: 막대 영역에 테두리를 주면 높이가 늘어 몸통에 맞춘 탭이 넘친다. 키는
  `keystroke`로 견주어 수식 키가 붙은 ←/→(cmd-left 등)는 받지 않는다. Esc는 Herdr의 `overlay.close`가 `on_key_down`보다 먼저 받아
  팝업을 닫으므로(`docs/herdr-mod-platform.md`) 걷는 중에도 닫는다. Accounts 탭은 키로 스크롤하지 않는다: `ScrollHandle`은 위치를
  읽고(`offset`) 직계 자식을 보이게(`scroll_to_item`)만 할 뿐 위치를 정하지 못하며(`gpui-kit.d.ts` `ScrollHandle`), 그 영역의 직계
  자식은 한도·표·발 줄 셋이라 한 줄·한 화면씩 옮길 수 없다.
- **Agent popup은 열린 탭의 도우미만, 열려 있는 동안만 돌린다**(`view-agent-popup.js`, 판단은 `agent-popup-model.js`의
  `nextRun`). 1초 틱마다 할 일을 묻고 한 번에 하나만 돌린다. This session은 열 때 Status bar가 따르던 세션을 props로 받아
  그것만 요약하고, Today·Accounts는 이 컴퓨터의 계정 폴더로 색인을 돌리며 Accounts는 Claude 계정마다 한도도 읽는다. 할 일이
  탭이 돌릴 도우미가 없으면(이 컴퓨터에 읽을 기록이 없을 때) `checkNode`로 node가 도는지만 본다. node가 없으면 세 탭을 모두 끄고(`disabled`로 꺼진 것을 알린다) 이유를 보인다. 닫힌 뒤 답한
  실행은 버린다. 마지막 요약(대상마다, 최근 `KEPT_SESSIONS`개)은 모듈 상태로 남아, 같은 대상으로 다시 연 팝업이 곧바로
  그리고 This session 탭이 보이자마자 한 번 다시 돈다(`nextRun`의 `recheck`). 이 첫 읽기는 기억한 stamp를 넘기지 않고 기록 전체를
  다시 읽는다. stamp는 sub-agent 기록을 개수·전체 크기·가장 늦은 시각으로만 보므로, 같은 크기로 바뀐 기록을 놓칠 수 있다. 같은 팝업의
  다음 읽기는 그 팝업이 받은 stamp를 넘겨, 기록이 그대로면 짧게 답한다. 요약이 없는 답(시간 초과, 기록 없음)은 남기지 않고 그 대상의 기억을 지워, 다음 팝업은 스켈레톤에서 시작한다.
  요약 뒤에 온 실패도 남기지 않고 그 실패를 받은 팝업에서만 보인다. Today·Accounts의 마지막 좋은 답도 남는다(`rememberUsage`,
  하나): 색인 답과 그것을 읽은 고른 폴더(`statusFolders().folders`)·찾은 계정 폴더 목록. 실패를 뺀 Claude 계정 한도는 읽은 고른 폴더, 읽은 때 계정 폴더마다의
  실제 경로와 함께 따로 둔다: 한도 읽기가 성공할 때마다(색인 실행이 실패한 뒤에도) 그 값만 바꾸고, 고른 폴더가 같고 그 계정 폴더의 지금
  실제 경로가 같은 것만 꺼낸다. 고른 폴더가 링크면 그 링크가 다른 계정을 가리키게 바뀌어도 고른 폴더는 같아, 실제 경로를 보지 않으면 옛 계정의
  한도가 새 계정에 붙는다. 한도도 찾을 때 푼 실제 폴더에서 읽는다(`accountLimits`; 기본 폴더 `~/.claude`의 것은 home의
  `.claude.json`이라 그대로): 링크 경로로 읽으면 찾은 뒤 읽기 전에 링크가 바뀔 때 다른 계정의 한도가 찾은 때의 실제 경로로 기억된다. 계정 폴더 목록을
  읽을 때마다 고른 폴더가 같은데 목록에 없거나 실제 경로가 다른 폴더의 한도는 버린다(`forgetLimits`): 사라진 폴더의 자리에 뒤에 생긴 다른
  계정은 실제 경로까지 같아 견주기만으로는 가를 수 없다. 한 항목에 묶으면
  색인이 실패한 팝업에서 새로 읽은 한도가 남지 않아, 다음 팝업이 이 팝업보다 옛 한도를 그린다. 다음
  팝업은 이것을 곧바로 진하게 그리고, 없을 때와 똑같이 색인을 돌려 새 답으로 바꾼다. 그리는 쪽(`usageShown`)은 그릴 때마다
  고른 폴더와 합계의 하루가 끝났는지(`ends`)를 대조한다: 세션 요약이 도는 동안 색인이 미뤄지면 실행 쪽 대조가 돌지 않으므로, 실행 때만 대조하면
  옛 폴더의 합계가 보인다. 찾은 계정 폴더 목록이 기억과 다르면 팝업의 목록 읽기가 끝나는 그 자리에서 공유 기억의 그 항목을
  지우고(`forgetUsage`) 다시 그리기를 요청해 스켈레톤으로 바꾼다: 고른 폴더가 같아도 폴더가 사라질 수 있고, 뒤의 색인 실행은
  길거나 실패할 수 있어 그 답을 기다리면 옛 합계가 남고 다음 팝업이 같은 기억을 다시 꺼낸다. 팝업의 첫 한도 읽기는 기억한
  한도(`keptLimits`)를 이전 값으로 넘기되 읽은 시각은 버려 반드시 새로 읽는다. 기억한 색인 답이 없어도(앞 팝업의 색인 실행은 실패하고 한도
  읽기만 성공했을 때) 한도 기억은 그대로 쓴다. 그 읽기가 실패해도 `accountLimits`가 이전 값을
  지키므로 기억의 한도가 빈 값으로 덮이지 않는다. 이 팝업은 그 값 아래에 실패 이유를 한 줄 보인다(`limitsOf`의 `fail`): 이유를
  숨기면 옛 값이 새로 읽은 값처럼 보인다. 같은 팝업에서 다시 읽다 실패해도 같다. 고른 폴더가 바뀌기 전에 떠난 실행의 답은 버리고 다음 틱에 다시 나열해 읽는다. 성공한
  실행의 합계는 그 하루가 끝나면(`ends`) 다음 틱에 다시 읽는다. 자정 전에 시작해 자정 뒤 끝난 실행도 앞날의 `ends`를 실으므로
  곧바로 다시 돈다. 새 답은 새 하루의 `ends`를 실어 틱마다 돌지 않는다. 그리는 쪽은 그린 답의 `ends`에 한 번짜리 타이머 하나를
  걸어 그때 다시 그린다(`dayEnds`, 같은 `ends`면 다시 걸지 않고 닫을 때 취소. 울리면 그 `ends`를 잊어, 시계가 뒤로 가 하루 끝 전에 울려도 다음 그리기가 남은 시간으로 다시 건다. 타이머는 지연으로 걸려 시계가 앞으로 뛰면 늦게 울리므로, 1초 틱이 지금이 `ends`를 지난 것을 보면 읽는 중에도 그 틱이 대신 한 번 다시 그린다(`dayEnded`). Herdr가 타이머를 거절해도 `ends`는 남겨 두어 같은 틱이 다시 그린다): 판정은 그릴 때만 돌므로, 세션 요약이 도는 동안이나
  아무것도 바뀌지 않는 밤에는 다시 그릴 일이 없어 전날 합계가 남는다. 실패한 실행은 앞 합계를 쥐고 있어도 하루 끝으로
  판정하지 않고, 끝난 시각 `at`부터 `usageDue`의 물러남을 기다린다. 실패한 답과 node 없음은 기억하지 않는다.
- **지킨 힙 규칙.** 모든 mod가 힙 하나(256 MB)를 함께 쓰고 순환 쓰레기와 다시 불러오기의 비용은 앱을 다시 시작할
  때까지 남으므로([플랫폼](herdr-mod-platform.md), 5절), 늘 도는 Status bar는 쥐는 것을 고정된 크기로 둔다. 사본이
  지니는 것은 항목마다 마지막 값과 실패, 차트마다 숫자 24개뿐이다(`keepReading`). 모듈이 지니는 것은 마지막
  System 읽기 하나와, 에이전트·폴더마다 `HELD_MAX`개의 그린 얼굴(글, 아이콘 경로, 켠 칸 수, 색 이름)뿐이다. Agent 읽기의 상태는 세션 하나의
  값과 기록을 이어 읽을 위치, 최근 응답 id 64개와 요청 16개(`claude-session.js`), 열린 rollout마다 첫 줄에서 얻은 값
  (`codex-session.js`), 원격이면 마지막 답 하나(`{ last }`)뿐이다. 기록의 바이트와 큰 첫 줄은 해석한 결과만 남기고 놓는다.
  Agent popup은 도우미의 요약(`OUTPUT_MAX` 안)만 쥐고 기록을 읽지 않는다. 닫힌 뒤 남기는 것도 그 답들뿐이다: 요약
  `KEPT_SESSIONS`개와 색인 답·한도 한 벌, 에이전트 아이콘 경로 표 하나(닫힌 팝업의 늦은 답과 더 앞선 요청의 답은 쓰지 않는다), 모두 평범한 데이터이고 팝업·`cx`·함수를 쥐지 않는다. 읽기는 사본마다 하나이고 버린 읽기의
  늦은 답은 쓰지 않는다. 타이머는 사본마다 늘 도는 `FAST_MS` 하나와 시작 때 한 번 도는 셋(0 ms, `FIRST_LOOK`, `LAST_LOOK`), System
  popup과 Agent popup은 열린 동안 1초 하나, Settings popup은 시작 때 한 번 도는 하나다. System popup은 `exec`를 돌리지 않고
  Status bar의 읽기를 가리키며 닫힐 때 그 참조를 놓는다. Settings popup은 열 때와 바꿀 때 계정 폴더를 `exec` 한 번으로 다시
  나열한다. `render()`의 일은 표의 항목 수만큼이다.

### Log의 읽기와 필터

- 커밋은 1,000개씩 읽고 끝에 가까워지면 다음 1,000개를 읽는다. 그래프는 앞 묶음의 레인 상태를
  이어받고, 그래프 부분은 Commit list 폭의 절반까지 넓어진 뒤 가로로 스크롤된다.
- **다시 읽기도 태그 때문에 느린 저장소에서는 태그 없는 목록을 먼저 보인다**(`log-list.js` `quicker`·`leads`). 태그가
  수만 개면 전체 읽기가 1초를 넘고 태그 없는 읽기는 그 몇 분의 일이라, 전체 읽기만 기다리면 커밋이나 체크아웃 뒤
  새 커밋이 늦게 보인다. 먼저 보인 목록에는 태그에만 달린 커밋이 없으므로, 사람에게서 무엇을 뺏지 않을 때만 쓴다.
  - **느린 까닭이 태그일 때만**: 이 저장소에서 지난 전체 읽기가 300 ms(`SLOW`)를 넘었고, 태그 없는 읽기가 그
    절반보다 짧았다(`cost`, 묶음 하나를 읽은 시간). 다른 까닭으로 느린 저장소라면 같은 일을 두 번 해 전체
    읽기까지 늦어진다. 빠른 저장소의 git 호출은 늘지 않는다.
  - **잃는 것이 없을 때만**(`leads`): 목록이 맨 위이고 첫 묶음까지만 읽었고, 접기·Non-Picked Commits·Go to Hash
    검색·다음 묶음 읽기·남은 오류가 없고, 고른 커밋과 기준점이 목록에 있다. 읽기 시작할 때와 답이 왔을 때 두 번
    보고, 답에 고른 커밋이나 그리던 행의 커밋이 없으면(`misses`) 쓰지 않는다: 그 커밋이 사라졌다 돌아온다.
  - **태그 이름표는 해시로 옮겨 붙인다**(`withTags`). 이름표가 깜빡이지 않는 대신, 지우거나 옮긴 태그의 이름표는
    전체 읽기가 올 때까지 옛 자리에 남는다.
  - **전체 읽기가 실패하면 그 전에 다 읽은 목록을 되돌린다**(`whole`, `putBack`). 태그에만 달린 커밋이 빠지고
    이름표가 옛것인 목록이 다 읽은 것처럼 남으면 안 된다. 그사이 고른 새 커밋은 고름에서 빠지고, 다음 읽기가
    성공할 때까지는 전체 읽기만 한다. 전체 읽기를 기다리는 동안 폴더를 떠나면 기억도 `whole`에서 한다(`keep`).
  - **전체 읽기에도 있을 행까지만 먼저 보인다**(`lasting`). 전체 읽기의 첫 묶음에는 태그에만 달린 커밋도 자리를
    차지하므로, 태그 없는 답의 끝쪽 커밋은 그 묶음 밖일 수 있다. 거기까지 보이면 그사이 고르거나 내려 본 커밋이
    전체 읽기가 올 때 사라진다. 행 번호로 셈하므로 git이 준 커밋이 모두 행인 목록(No Merges가 꺼진 것)에서만 쓴다.
- **같은 보기의 다시 읽기는 보이는 곳까지만 읽는다**(`reread.js` `readsShort`·`rereadCount`, `log-list.js` `depth`).
  짧게 읽어도 되는지는 순수 함수 `readsShort`가 가르고, 화면(`LogList.fetch`)은 보기·옵션을 읽기를 시작할 때,
  Collapse와 살아 있는 Go to Hash 검색은 판정할 때마다 읽어 넘기고 git을 부르기만 한다.
  refs가 바뀌어 같은 보기를 다시 읽을 때, No Merges와 Collapse Linear Branches가 꺼져 있으면(git이 준 수가
  곧 행 수다) 처음부터 읽되 그리는 행(맞는 행과 아래에 일부만 보이는 행 하나)과 그 아래 60행(다음 묶음을
  읽기 시작하는 거리), 고른 커밋, Shift 범위의 기준점(anchor, 고름에서 빠졌어도)까지를 1,000개 단위로
  읽고 그 아래 행은 놓는다. 이 보기에서 읽었던 가장 깊은 수(`deepest`)를 넘지 않고, 지킬 깊이가 지금 든 행보다
  깊어도 `deepest` 안이면 그 깊이까지 한 번에 읽는다(3,000개를 읽었다가 1,000개로 줄어든 목록에서 950~980행을
  그리면 2,000개).
  이 개수와 다음 묶음의 시작은 한 식(`WindowedList` `want`, `nearEnd`는 그보다 적게 들 때 참)에서 나와,
  다시 읽은 직후 스크롤 없이 다음 묶음을 읽지 않는다. 내려가면 다음 묶음으로 다시 읽는다. 위쪽만 새로
  읽어 옛 행에 잇지 않는 것은, 같은 초에 찍힌 커밋이 있으면 위에 커밋 하나만 더해도 `--date-order`가 아래
  수천 개의 순서를 바꿔 이을 경계가 없기 때문이다. 1만 개까지 내려 본 뒤 맨 위에서 태그가 바뀌면 다시
  읽는 git 출력이 2,203 KB에서 219 KB로 준다.
  **다시 읽기는 많아야 두 번이고, 두 번째는 이 보기에서 읽었던 가장 깊은 수(`deepest`)다.** 다음 묶음의
  `--skip`은 지금 든 수(`seen`)를 쓰고, 짧게 다시 읽어 `seen`이 줄어도 `deepest`는 남는다. 그래서 3,000개를
  읽고 999번 커밋을 고른 뒤 위에 커밋이 하나씩 두 번 생겨도, 두 번째 다시 읽기는 1,000개를 읽고 고른 커밋이
  없으면 3,000개를 다시 읽는다. 저장소를 잊으면(`forget`) 지운다. 보기가 바뀌면 새 보기의 첫 읽기도 옛 보기의
  `deepest`까지 읽고, 새 보기의 행이 놓일 때(전체 읽기나 미리보기) `deepest`를 그 보기의 `seen`으로 다시 잡는다.
  main으로 한정해 3,000개를 읽고 짧게 다시 읽어 1,000개가 된 뒤 한정을 풀어도 3,000개를 읽어, 다른 브랜치의
  커밋에 밀려 1,000번째 아래로 간 고른 커밋을 지킨다. 첫 답이 꽉 찼는데 고른 커밋, anchor,
  그리던 행 가운데 답에 없는 해시가 있거나(위에 생긴 커밋이 밀어냈거나 `--topo-order`에서 한 브랜치의
  커밋 하나가 다른 브랜치를 뒤로 보냈거나 amend로 사라졌다), git이 답하는 동안 더 내려가거나 더 아래를
  고르거나 Collapse를 켜서 필요한 깊이가 첫 개수를 넘으면, 첫 답을 놓고 맨 위부터 그 깊이까지 한 번 더 읽는다.
  그래도 없는 고른 커밋은 놓는다(7절). 두 번 모두 읽기를 시작할 때 정한 브랜치 한정·필터·그래프 옵션을 쓴다.
  답에 없는 해시는 지킬 해시의 Set에서 답을 훑으며 지워 찾고, 다 지우면 그 자리에서 멈춘다. 답 크기의 배열이나
  Set을 만들지 않아, 옛 행과 새 답이 함께 든 힙에 임시로 더 드는 것은 지킬 해시 수만큼이다.
  Go to Hash가 커밋을 찾아 묶음을 읽는 동안(`seeking`에 든 검색 중 `live()`가 참인 것이 있을 때)에는 짧게 읽지
  않고 `deepest`까지 읽는다. 다른 커밋을 클릭하거나 새 검색이 넘겨받은 검색은 git 답을 기다리는 중이어도 깊이를
  지키지 않는다. 찾는 동안은
  화면을 내리지 않으니 화면 기준으로 자르면 찾아 읽은 묶음을 버리고, ref가 자주 바뀌면 같은 구간을 되풀이하다
  찾지 못한다.
  화면의 행이 어느 보기의 것인지(`rowsView`)를 마지막으로 요청한 보기(`view`)와 따로 들어, 다른 보기를
  요청한 읽기가 아직 오지 않았을 때 그 보기를 다시 읽으면 옛 보기의 행으로 깊이를 재지 않는다.
  No Merges, Collapse Linear Branches, 다른 보기는 목록을 읽었던 깊이까지 읽는다.
- **ref 상태는 모든 ref의 요약값 하나다**(`git-log.js`의 `readRefsState`). 10초 확인과 감시가 깨운
  확인은 이 상태가 지난번과 다를 때만 목록을 다시 읽는다. `for-each-ref`가 낸 모든 ref의 해시·이름·HEAD
  표시를 `git hash-object --stdin`(`-w` 없이)에 넣어 해시만 받고, 분리된 HEAD가 옮겨 간 것은 ref에
  안 나와 `rev-parse HEAD`를 함께 읽는다. 상태는 같은지 견주고 메뉴의 편집 사실(`facts-cache.js`)을 찾는
  열쇠로만 쓰므로 목록 자체는 필요 없다: ref 32,090개 저장소의 목록은 2 MB가 넘고, 10초마다 받아 다음
  확인까지 쥐게 된다. 태그의 이름을 빼고 짧은 해시(`%(objectname:short=4)`)만 받으면 출력은 줄지만, git이
  태그마다 겹치지 않는 길이를 pack마다 찾아야 해서 pack이 많은 ref 40,866개 저장소에서 5.2초가 걸렸다
  (요약값은 44 ms).
  파이프는 git alias로 돌려 git이 가져오는 셸에서, git이 도는 기계에서 돈다. 파이프의 종료 코드는 마지막
  명령의 것이라 `for-each-ref`의 코드를 따로 꺼내 돌려준다: 그러지 않으면 읽지 못한 저장소가 ref 없는
  저장소로 보인다. 답이 해시가 아니면(셸이 없는 자리) 목록을 한 번 읽어 그것을 상태로 쓴다. 이때만 태그를
  짧은 해시로 받는다(7절).
  Branch 필터의 이름 목록은 `refs/heads`와 `refs/remotes`만 읽는다.
- 저장소, 브랜치 한정, 필터가 바뀐 첫 화면은 두 번 읽는다. 태그를 뺀 읽기를 먼저 보이고 전체
  읽기로 바꾼다. 태그가 아주 많은 저장소에서 전체 읽기는 느리기 때문이다. 다음 묶음은 전체 읽기
  뒤에만 이어 읽는다.
- **브랜치 한정의 짧은 이름은 브랜치다.** 화면은 한정할 브랜치를 짧은 이름(`main`, `origin/main`)으로
  들고 있고, git은 짧은 이름을 같은 이름의 태그로 먼저 읽는다. 그래서 읽기 직전에 그 이름의 로컬
  브랜치, 없으면 원격 브랜치의 전체 ref 이름으로 바꿔 넘긴다. 태그는 처음부터 전체 이름으로 든다.
- 여러 커밋을 고른 Commit details의 파일 목록에서 범위 안에서 이름이 바뀐 파일은 마지막 이름으로
  한 번만 나오고, 범위 앞의 이름에서 바뀐 것으로 적힌다. Show Diff와 파일 메뉴는 그 파일을 고친
  가장 새 커밋 하나에 대한 것이라, 행의 상태와 옛 이름이 아니라 그 커밋 자신의 변경을 쓴다.
- 필터는 화면에서 거르지 않고 `git log` 인자로 만든다(`git-log-filter.js`의 `filterArgs`). 아직
  읽지 않은 커밋까지 걸러진다. 검색과 User는 git의 확장 정규식이고, 그냥 친 글자는 이스케이프한다.
  Date의 시작은 `--since-as-filter`여서 git 2.37 이상이 필요하다. Path는 `:(literal)`로 글자 그대로 넘기고
  앞뒤 공백도 다듬지 않는다(`name.txt `와 `name.txt`는 다른 파일). 다듬기는 사람이 친 값을 받는 곳(Path 칸,
  props의 `filters.path`)이 하므로, 기록 표시가 넘긴 경로는 그 파일 하나를 가리킨다.
- **User 필터의 일치 규칙.** 목록에서 고른 이름은 `--author=^<이름> <`이어서 그 이름과 정확히
  같은 작성자만 건다. 직접 친 글자는 이름과 이메일의 일부로 찾는다. 여러 명을 고르면 그 가운데
  누구의 커밋이든 남는다.
- **대소문자.** git에는 `--grep`과 `--author`가 함께 쓰는 대소문자 스위치가 하나뿐이다. 고른
  이름만 있으면 스위치를 꺼서 대소문자까지 같은 이름만 건다. Match Case를 끈 검색이나 직접 친
  글자가 함께 걸리면 스위치가 켜져 고른 이름도 대소문자를 가리지 않는다.
- **`.mailmap` 이름.** 작성자 목록은 `log --use-mailmap --format=%aN%x00%aE`로 읽고, 필터에도
  `--use-mailmap`을 붙인다. git의 `--author`는 매핑된 이름에 맞추기 때문이다. Commit list,
  Commit details, Push dialog도 매핑된 이름(`%aN`)을 보여 주어 목록과 화면의 이름이 같다.
- 작성자 목록은 팝업을 열 때 읽고, 저장소마다 마지막 목록을 8개 저장소까지 Log panel 사본의
  인스턴스에 둔다.
- **Git console 뒤의 Log panel은 Git panel을 숨겼을 때와 똑같이 동작한다.** stack의 뒤 자식도 사본이
  살아 있고 타이머가 돈다. 그래서 `shown()`은 stack이 보이고 앞의 자식이 Log panel일 때만 참이다
  (`git-panel.js` `logInFront`). 그동안 10초 읽기·감시·다른 화면의 `changed`는 밀렸다는 표시만 남기고,
  폴더를 옮긴 읽기와 도구 줄 VCS widget은 숨었을 때처럼 돈다. 콘솔 뒤만의 약속은 두지 않는다: 숨은 Log
  panel과 다르게 굴면 그 차이마다 새 경계가 생기기 때문이다. 밀린 것이 있으면 타이머
  하나가 1초마다 `layout()`을 보아, 앞으로 돌아오면 곧바로 한 번 읽는다(`lookForFront`). 쓰기 잠금과 보임은
  따로 본다: 콘솔 뒤에서 잠금을 만난 10초 확인도 이 타이머를 건다. 잠금이 그사이 풀리고 `changed`가 오지
  않아도 돌아오면 따라잡는다. 10초 읽기만으로도
  밀림 표시가 생기므로 이 타이머는 숨었거나 콘솔 뒤인 동안 내내 돈다: 1초에 한 번 `layout()` 트리(파일로 약 6 KB)를
  받는 값이고, git 읽기와 다시 그리기는 없다. 돌아온 첫 그림의 `catchUp`만으로는 다음 10초 읽기까지
  기다리는 것을 보았기 때문이다([플랫폼](herdr-mod-platform.md)). 숨김에서 보임으로 올 때 render의 `catchUp`이
  도는지는 확인하지 않아 숨은 동안의 간격도 늘리지 않았다.
  사본은 그대로라 돌아와도 스켈레톤 없이 보던 자리다. 판단은 쓸 때마다 `layout()`을 읽는다: 레이아웃
  파일을 다시 쓴 직후 시작한 사본의 `init`은 바로 전 트리를 받을 수 있다.

### Diff tab

- **여는 흐름.** 파일을 더블클릭하거나 Enter, Show Diff(메뉴와 버튼)를 누르면 `openDiff`(비교 탭과
  Commit details의 비교는 `openFileDiff`)가 창 위에 Diff popup을 연다. 창의 0.8×0.8 dialog이고 modal이
  아니라 바깥 클릭과 Esc에 닫힌다(`diff-popup.js` `popupOverlay`). 누를 때마다 탭이 쌓이지 않고, 대화
  옆에 두고 볼 diff만 pane이나 탭으로 옮기게 하려는 것이다. 머리줄의 Keep Beside는 기준 창 오른쪽에
  `pane.split`으로 같은 화면을 열고, Open in New Tab은 지금까지의 Diff tab을 연 뒤 팝업을 닫는다.
  - **옆에 둔 창의 이름**은 Diff tab처럼 파일 이름이다(위 "창의 이름").
  - **나가는 길은 한 번만.** 팝업 하나는 나가는 길 한 벌(`popupExits`)을 열려 있는 동안 쓰고, 옮기기나
    닫기가 한 번 되면 Keep Beside, Open in New Tab, ×가 모두 더는 아무것도 하지 않는다. 더블클릭으로
    팝업을 연 손은 버튼도 더블클릭하기 쉽고, 팝업은 두 번째 클릭이 올 때 아직 떠 있어 탭이 둘 열리기
    때문이다. 실패해서 팝업이 남은 Keep Beside(기준 창이 닫힘, Herdr의 거절)는 다시 누를 수 있다.
  - **기준 창**은 팝업을 열 때 포커스가 있던 창(패널이 따르던 창, 보통 터미널)이다(`anchorPane`). 누를
    때는 포커스가 팝업이나 다른 곳에 있을 수 있어 열 때 잡는다. 레이아웃 블록의 터미널처럼 포커스된
    창이 없으면 Keep Beside를 그리지 않는다. 누를 때 기준 창이 `panes()`에 없거나 Herdr가 나누기를
    거절하면 알림을 띄우고 팝업은 남긴다. 원격 창은 `panes()`가 주는 기계 접두사 그대로 쓴다: 팝업의
    props는 저장되지 않는다.
  - 팝업만의 props(overlay id, 기준 창 `anchor`, 언어 `lang`, 넘길 목록 `files`)는 옮기는 pane·탭에 넘기지 않는다
    (`movedProps`). 저장되는 props에 언어가 남으면 시스템 언어를 바꾼 뒤에도 그대로이기 때문이다.
    목록은 옮긴 화면이 쓰지 않는다.
  - 대화상자(Restore dialog, Interactive Rebase dialog)에서 연 Diff, Commit details와 Stash 탭의 "새 탭에
    Diff 표시", 병합 커밋의 "상위 항목 변경"(부모마다 하나)은 곧바로 탭으로 연다(`openDiff`의 `tab`).
    dialog 위에 dialog가 뜨는지는 확인하지 않았고, 팝업 여럿이 겹쳐 뜨면 앞의 것을 볼 수 없다.
  - 팝업과 옮긴 pane·탭은 다른 사본이다. 옮긴 쪽은 diff를 다시 읽는다. 옮기는 누름은 같은 mod의 팝업
    사본을 닫으면서 새 사본을 연다. [플랫폼](herdr-mod-platform.md)에는 한 누름이 옛 팝업을 닫고 새
    팝업을 열 때와, 한 명령이 같은 mod의 탭을 닫고 새 탭을 열 때 새 사본이 `init`에서 곧바로 띄운 첫
    읽기가 답을 받지 못한 경우가 있다. 옮기기에서도 그런지는 확인하지 않았지만 같은 꼴이라 같은 틈이
    있을 수 있다고 보고, Diff 화면은 첫 읽기를 타이머(`cx.timer.after(0)`)에서 시작하고 6초
    (`FIRST_LOOK`) 뒤에도 읽은 것이 없으면 한 번 더 읽는다.
  - 팝업 사본은 탭 기록을 하지 않고(`props.overlay`), 닫히면 다른 사본처럼 폴더 감시를 멈추고(`close`)
    쥔 데이터를 놓는다(`main.js` `close`의 `letGo`).
    `letGo`는 한 번뿐이라, 닫힌 사본은 새로 읽지 않고 닫힌 뒤 도착한 읽기 결과도 버린다: `load`의
    맨 앞과 `await` 바로 뒤의 `closed` 확인. `FileDiff`(compare-diff)는 이 `load`를 물려받고 무엇을
    읽을지(`take`, `readable`, `read`)만 따로 두며, `diff-popup.test.mjs`가 소스로 확인한다. 팝업은 열리자마자 키보드를 받아 ↑ ↓, PageUp
    PageDown, Home End가 탭에서처럼 움직인다.
- **변경 사이 이동.** 변경 하나는 이어진 추가·삭제 줄 한 덩어리다(`diff-nav.js` `changesOf`). `@@` 하나에
  여럿일 수 있고, git의 `\ No newline` 줄은 덩어리를 끊지 않는다. 변경은 읽을 때 한 번 찾고, render와
  누름은 찾아 둔 목록만 본다.
  - **지금 변경**의 줄 왼쪽 끝에 띠를 그린다. 파일 끝에서는 목록이 더 내려가지 않아, 띠가 없으면 옮긴 것이
    보이지 않는다. 덩어리가 모두 보이면 스크롤하지 않고, 아니면 첫 줄이 문맥 3줄 아래에 오게 한다. 3줄도
    안 들어가는 낮은 화면에서는 문맥을 줄인다: 옮긴 변경이 화면 밖에 남으면 다음 누름이 같은 변경을 또
    고른다.
  - **어디서부터 다음인가.** 지금 변경이 한 줄이라도 보이면 그 앞뒤이고, 사람이 스크롤해 다 벗어났으면 화면
    맨 위 줄 기준이다. 스크롤 없이 벗어난 것(다시 읽어 위쪽에 줄이 늘었다)은 사람이 떠난 것이 아니라서 지금
    변경에서 이어 간다. `WindowedList`의 `moves`가 그대로인지로 가른다.
  - **다시 읽어 줄이 바뀌면** 새 파일의 줄 번호가 가장 가까운 변경이 지금 변경이 되고 스크롤은 그대로다.
    지운 줄만 있는 변경의 번호는 그 자리에 온 새 줄의 것이다.
  - **끝에서 한 번 더.** 마지막 변경에서 다음을 누르면 본문 아래에 다음 파일의 이름을 적고, 한 번 더 눌러야
    넘어간다. 모르고 다른 파일로 가지 않게 하려는 것이다. 그 줄은 눌렀을 때의 `moves`를 쥐고, 목록이
    움직였거나 다른 이동을 하면 사라진다. 이미 끝이라 목록이 안 움직이는 휠도 이동으로 친다. 줄이 본문의
    높이를 줄여 지금 변경을 가리면 `moves`를 늘리지 않고 그만큼만 올린다. 누르고 있는 키의 반복은 변경
    사이에서만 가고 파일은 넘기지 않는다. 파일을 옮기는 키도 같다: 누르고 있으면 목록을 훑고 지나간다.
- **파일 사이 이동(Diff popup만).** 여는 화면은 `openDiff`·`openFileDiff`의 `files`로 자기 목록을 넘기고, 팝업
  사본은 그대로 둔 채 파일만 바꾼다. 팝업을 새로 열면 창이 깜박이고 크기와 포커스를 다시 잡는다.
  - **목록은 연 순간의 것이다.** 그려진 순서이고 접힌 폴더와 묶음의 파일도 든다(접힘 없이 줄을 다시 만든다:
    `openedFrom`, Commit panel의 `unfolded`). 떠 있는 동안 바꾸지 않는다: 커밋되거나 되돌려진 파일이 빠지면
    번호와 다음 파일이 손 밑에서 달라진다. 그런 파일은 차이가 없다고 나온다.
  - **props에 실린다.** 파일마다 경로와 연 파일과 다른 것만 싣고(`filesProp`), 2,000개(`FILES_MOST`)가 넘으면 연
    파일 둘레의 2,000개만 싣는다. 위치와 전체 수는 실제 목록의 것이다. 갈 파일이 없으면 싣지 않고, 그러면
    팝업은 파일 버튼과 수를 그리지 않는다.
  - **파일의 것은 한 곳에서 비운다**(`take`, `empty`). 경로와 커밋부터 읽은 줄, 색칠, 오류, 가로 위치까지다.
    `this.file`은 이번에 보인 파일의 표라서, 답은 읽기를 시작한 표가 아직 그대로일 때만 쓴다. 성공, 실패,
    예외가 모두 같고, 떠났다가 돌아온 파일도 새 표다. 커밋 파일로 가면 폴더 감시와 10초 타이머를 끝내고, 작업
    파일로 오면 다시 건다(`follow`). 6초 뒤 다시 읽기와 빈 본문의 타이머는 앞 파일 것을 끝내고 새로 건다.
  - **도는 읽기는 둘까지다**(`readTurns`의 `most`). 떠난 파일의 git을 멈출 수 없으므로 새 파일은 그 곁에서 바로
    읽고, 빠르게 넘기면 더 쌓지 않는다. 하나가 끝날 때 보이는 파일을 읽으므로 마지막에 멈춘 파일은 꼭 읽힌다.
    같은 파일을 겹쳐 읽지는 않는다.
  - **본문은 150 ms(`BLANK`) 동안 비워 둔다.** 앞 파일의 줄을 새 이름 아래에 두지 않고, 대개 그 안에 답이 와서
    넘길 때마다 스켈레톤이 깜박이지 않게 하려는 것이다.
  - **나가는 길은 지금 보이는 파일의 것이다.** `popupExits`는 한 벌인 채로 두고 props를 누를 때 읽는다.
  - **연 목록이 따라온다.** 옮길 때마다 버스로 `diff-moved` 하나를 낸다. 연 사본(`to`)이 같은 저장소와 기계를
    보고 있을 때만 받아(`ui.js` `movedHere`) 그 파일의 줄을 고르고 보이게 한다. 커밋이 다르거나 줄이 접혀
    그려지지 않으면 선택을 그대로 둔다. 접힘은 사용자가 정한 것이라 펼치지 않는다. Commit panel은 한 경로가 두
    묶음에 있을 수 있고 Stash 탭과 사본이 같아, 파일에 `mark`를 실어 되받는다.
- **이름이 바뀐 파일.** Commit details는 이름 변경을 감지해(`diff-tree -M`) 옛 경로를 Diff tab에
  넘긴다. Diff tab은 경로로 묻지 않고 두 파일 자체를 비교한다
  (`git diff <부모>:<옛 경로> <커밋>:<경로>`). git이 둘을 다시 짝짓는지에 기대지 않으려는
  것이다. 부모에 그 경로가 없으면 보통의 커밋 파일처럼 읽는다. 이름만 바뀐 파일은 줄이 없다.
- **작업 파일은 파일을 따라간다.** 다시 읽는 때는 넷이다: 저장소 루트의 폴더 감시가 이 diff를
  바꿀 수 있는 변경을 알릴 때(이 컴퓨터만), 10초마다, 다른 사본이 git 쓰기를 알릴 때, Refresh.
  커밋의 diff는 바뀌지 않으므로 한 번만 읽는다.
- **어떤 변경이 이 diff를 바꾸는가**는 `git-diff.js`의 `touchesDiff`가 정한다. 그 파일, 그 위의
  폴더, 그 이름 아래의 경로(폴더가 그 자리를 차지함), 루트의 `.git` 아래(`objects` 제외. HEAD나
  브랜치가 움직였다)다. 루트 아래로 볼 수 없는 경로는 변경으로 친다. 감시가 "모두 다시 읽으라"는
  뜻으로 루트를 보내고, 다르게 적힌 경로는 판단할 수 없기 때문이다.
- **가려진 탭은 읽지 않는다.** 사본은 다른 탭 뒤에서도 살아 있고 타이머와 감시도 계속 돈다.
  그래서 감시와 타이머는 "마지막으로 읽은 뒤 그려진 탭"만 다시 읽는다. 읽기는 언제나 다시
  그리기로 끝나므로 화면에 있는 탭은 다음에도 읽고, 가려진 탭은 표시만 해 두었다가 다시 보일
  때 한 번 읽는다.
- **구문 색은 이 mod가 직접 칠한다** (`diff-syntax.js`). Herdr 편집기는 줄 배경을 칠할 수 없어
  Diff 화면이 쓰지 않으므로, 편집기의 구문 색도 쓸 수 없다. 언어는 편집기 pane의 편집기처럼
  `editorLanguage`로 고르고, 주석 기호·블록 주석·문자열 구분자·키워드 집합 같은 언어 가족 표
  하나로 여러 언어를 덮는다. 편집기 문법을 빌려 쓰지만 낱말이나 주석이 다른 언어(Swift, Protocol
  Buffers, Zig, PowerShell, Julia, HCL, TOML)는 확장자로 제 가족을 고른다. 빌려 준 언어의 변수
  이름이 키워드색이 되지 않게 하려는 것이다. HTML 계열(`.html`, `.vue`, `.svelte`, `.astro`)의
  `<script>`·`<style>` 본문은 태그의 `lang`·`type`에 따라 JS·JSON·CSS 가족으로 읽고, 그 가족과
  상태를 쪽 상태에 함께 담아 줄을 넘긴다. SVG도 같다. XML(`.xml` 등)에서는 `<script>`·`<style>`도
  여느 요소다(Android `styles.xml`의 `<style name="…">`). 표에 없는 언어는 단색이다. 색 이름은 편집기 pane의 편집기와 같다(키워드
  `ansi5`, 문자열 `ansi2`, 주석 `dim`, 함수 `ansi4`, 타입 `ansi3`, 숫자 `ansi1`, 상수 `ansi6`).
  정규식 대신 글자를 하나씩 읽고 낱말은 집합에서 찾는다. 앱 엔진은 캡처가 255개를 넘는
  정규식을 거부하고, 긴 대안 정규식은 느리다.
- **옛 쪽과 새 쪽을 따로 읽는다.** 여러 줄 주석과 문자열은 hunk 안에서 옛 쪽(문맥과 삭제 줄)과
  새 쪽(문맥과 추가 줄)에 따로 이어진다. 삭제한 `/*`가 추가한 줄을 주석으로 칠하지 않게 하려는
  것이다. 두 쪽이 다르게 열려 있으면 문맥 줄은 새 쪽 색으로 그린다. hunk마다 처음부터 다시 읽고,
  git의 `\ No newline` 줄은 건너뛴다. 4,000자가 넘는 줄은 단색이고 그 쪽의 상태를 바꾸지 않는다.
- **색은 render 밖에서 나눠 칠한다.** render는 50 ms쯤에서 끊기므로, 읽은 뒤 타이머 차례마다
  8,000자쯤씩 칠한다(`paintSome`, `later.js` `oneTimer`). 앱 엔진에서 가장 큰 diff(5,000줄,
  40만 자)는 다 칠하는 데 70~200 ms, 한 차례가 보통 1~3 ms다. 아직 칠하지 않은 줄은 단색으로
  그리고, 보이는 줄이 칠해지면 다시 그린다. 다시 읽은 줄이 그대로면 색도 그대로 둔다(작업 파일은
  10초마다 읽는다). `diff-syntax.test.mjs`가 조각마다 읽은 글자가 예산 안인지(마지막 줄 하나만큼까지,
  두 쪽이 다르게 읽는 문맥 줄은 읽은 횟수만큼) 5,000과 기본 예산(`SLICE`)으로 세어 보고, 가장 큰 diff가 30조각보다 많이 나뉘는지 본다. 가장 큰
  diff는 테스트가 만든 코드(`codeSample`)로 짜서 다른 파일을 고쳐도 바뀌지 않는다. 여러 줄 doc 주석과
  템플릿 문자열이 있어 두 쪽이 다르게 읽는 문맥 줄이 많고, 테스트는 그런 줄이 열에 하나보다 많은지도 본다:
  적으면 그 줄을 덜 세는 예산 계산이 걸리지 않는다. 시간은
  `node --jitless`로 콘솔의 소프트 랩과 같이 잰다: 다섯 바퀴의 가장 빠른 빈 반복과 가장 빠른 중앙값 조각을
  견주고, 목표 1/20 대신 1/10까지 둔다.
- **한 줄은 색 종류마다 텍스트 하나로 겹쳐 그린다** (`diff-syntax.js` `layers`). gpui-kit에는 한
  텍스트 안에서 글자 범위마다 색을 주는 방법이 없다(TextView의 `highlight_range`는 Markdown의
  배경뿐). 색 조각마다 텍스트 요소를 나란히 두면 조각 경계마다 약 0.65 px씩
  오른쪽으로 밀린다(조각 60개 줄은 끝에서 4~5칸, [플랫폼](herdr-mod-platform.md)). 요소 너비가
  픽셀 단위로 올림되는 것으로 보이나 소스로 확인하지 않았다. 그래서 보이는 칸(`left`부터
  `columns + 8`)을 그 줄에 나온 색 종류마다 텍스트 하나로 만들고, 다른 종류의 글자는 공백으로
  바꿔 모두 같은 자리에서 겹친다(첫 층만 흐름 안, 나머지는 `absolute`). 층마다 단색 줄처럼 한
  run이라 글자가 단색 줄과 같은 칸에 오고, 요소는 조각 수(수십)가 아니라 종류 수(최대 8)다.
  합자(`===`, `=>`)는 한 종류 안이라 그대로 이어진다. 앱 엔진에서 보이는 45행(240칸)을 만드는
  데 조각 5~7개 줄은 1~2 ms로 조각을 나란히 둘 때와 같고, 조각 65개 줄은 4~5 ms다(나란히 9~12 ms).
- **공백과 너비가 같다고 아는 글자는 출력 가능한 ASCII뿐이다.** 한글·한자·이모지는 더 넓고 결합
  문자는 너비가 없어서, 공백으로 바꾸면 그 뒤 칸이 틀어진다. 보이는 칸에서 그런 글자가 처음 나오는
  조각이 보이는 마지막 조각이면(줄 끝의 한글 주석이나 문자열, 한 줄 전체가 주석인 줄) 층으로
  그린다. 다른 층은 그 글자 앞에서 끝나기 때문이다. 뒤에 다른 색 조각이 오면(`t("저장");`의
  `);`) 조각을 나란히 그린다. 그런 글자가 가로 스크롤로 보이는 칸 밖에 있으면 층으로 그린다.
  그런 글자는 정규식 하나로 찾는다. `layers`는 그릴 때마다 보이는 행마다 돌고, 앱 엔진에서
  정규식이 글자마다 도는 반복보다 몇 배 빠르다.
- **색은 조각마다 숫자 하나(시작 칸과 종류)인 평범한 배열이다.** 조각 앞의 공백은 뒤 조각에 붙여,
  공백으로 끝나는 조각은 줄 끝에만 있다. 닫힐 때 `letGo`가 비운다(typed array는 비우지 않는다).

### Files panel

- **폴더는 펼칠 때 읽는다.** 뿌리와 펼친 폴더만 `sh`(Windows의 이 컴퓨터는 PowerShell)로 읽고,
  폴더당 500개, 전체 5,000개까지 둔다. 아주 큰 폴더도 한도에서 읽기를 멈추므로, 잘릴 때 남는
  항목은 정렬 전 읽은 순서다. 폴더를 닫으면 그 아래 읽은 것을 버려 전체 한도의 자리를 돌려준다.
  `.git`은 보이지 않는다.
- **펼쳤지만 아직 읽지 못한 폴더 아래에는 "로드 중" 줄이 있다.** 판단은 순수 모듈
  (`visibleRows`)이 한다: 열렸고 항목이 아직 없고 읽기에 실패하지 않은 폴더. 키보드는 그 줄을
  건너뛴다. 읽기에 실패하거나 사라진 폴더는 아래가 비고 오류는 오류 띠에 보인다. 실패한 폴더에
  "로드 중"이 남으면 끝나지 않는 읽기처럼 보이기 때문이다.
- **권한이 없어 읽을 수 없는 폴더는 오류다.** `sh`의 목록은 권한이 없어도 항목 0개로 성공하므로,
  읽기 전에 읽기(`-r`)와 들어가기(`-x`) 권한을 보고 아니면 따로 알린다. 뿌리면 안내 자리에,
  펼친 폴더면 오류 띠에 "<폴더> 폴더를 읽을 권한이 없습니다"가 보인다. 문구는 그릴 때 짓는다
  (데이터 모듈은 언어를 모른다). PowerShell 쪽은 따로 가리지 않고 그 오류 글을 보인다.
- **닫은 폴더 읽기 오류는 그 오류가 이어지는 동안 다시 띄우지 않는다.** 새로고침은 실패한 폴더를
  모두 모으고, 순수 모듈(`stripFailure`)이 손으로 닫지 않은 첫 실패를 고른다. 같은 폴더의 같은
  오류만 닫힌 채로 남고, 다른 폴더나 바뀐 오류, 한 번 사라졌다 돌아온 오류는 다시 뜬다. 권한 없는
  폴더를 펼쳐 둔 채 띠를 닫아도 10초마다 다시 뜨지 않게 하려는 것이다. 폴더를 눌러 펼칠 때의 오류는
  닫은 적이 있어도 보이고(누른 사람이 물은 것이다), 그 오류는 닫힌 목록에서 빠져(`pressFailure`)
  다시 닫을 때까지 다음 새로고침에도 남는다.
- **새로고침은 그동안 펼친 폴더의 읽기를 덮지 않는다.** 화면은 폴더별 읽기 결과 하나를 들고,
  새로고침은 마지막 기다림 뒤 곧바로 자기 결과에 그사이 펼쳐 읽은 폴더를 합쳐 갈아 끼운다
  (`keepPressed`). 새로고침이 git 표시를 기다리는 사이 끝난 펼침이 덮이면 펼친 폴더가 다음
  새로고침까지 빈 채로 보이기 때문이다. 잘림 표시도 폴더별 결과에서 다시 만든다. 단, 위의 폴더
  하나라도 읽기가 실패(권한, 사라짐)한 폴더의 결과는 옛 것이든 그사이 펼친 것이든 남기지 않는다.
  갈아 끼운 뒤에 끝난 펼침도 쓰기 전에 위의 폴더가 모두 읽혀 있는지 보고 아니면 버린다(`pressLands`).
  보이지 않는 폴더가 잘림 안내를 남기거나 다른 폴더의 몫을 줄이지 않게 하려는 것이다.
- **git 표시는 한 번의 `status`로 읽는다**(`--ignored=matching --untracked-files=normal`). 무시된
  폴더와 추적하지 않는 폴더가 한 줄로 와서 출력이 바뀐 파일 수 정도로 작다. 그 아래 경로의 표시는
  `files-tree.js`의 `markLookup`이 가장 가까운 조상 폴더로 정한다. 폴더의 점은 아래에 바뀐
  파일(삭제 포함, 무시 제외)이 있다는 뜻이다. 뿌리가 추적하지 않는 폴더나 무시된 폴더 안이면
  git은 그 폴더 한 줄만 내므로, 그 표시를 뿌리 자체의 표시(키 `""`)로 두고 안의 모든 경로가
  마지막 기본값으로 받는다. 더 가까운 표시가 있으면 그것이 이긴다.
- **처음 보는 폴더는 git 표시를 100 ms만 기다린다**(`view-files.js` `MARKS_WAIT`). 큰 저장소의 `status`는 몇 초가
  걸리는데 폴더 읽기는 수십 ms라, 폴더를 다 읽고 100 ms 안에 표시가 오지 않으면 표시 없이 먼저 그리고 오면
  색을 입힌다. 그 안에 오면 한 번에 그려, 작은 저장소에서 색이 뒤늦게 켜지지 않는다. 표시가 있는 다시 읽기와
  기억한 폴더, 고를 경로(`want`)가 있는 읽기, 타이머를 Herdr가 거절한 읽기는 표시까지 기다려 한 번에 그린다.
  먼저 그린 뒤에는 폴더와 오류 띠를 다시 넣지 않는다: 그사이 닫거나 새로 뜬 오류가 뒤집히지 않게.
  표시를 기다리는 동안(`marking`)은 저장소 안인지 모르는 때다. 저장소가 아닌 때로 다루면 메뉴에서 항목이
  빠지거나 틀린 상대 경로가 복사되므로, 메뉴는 Show Diff·Show History·Copy Relative Path를 끈 채 보이고 답이
  오면 켠다. 이때 떠난 폴더는 기억하지 않는다: 돌아오면 저장소 밖의 폴더처럼 보인다.
- **git 읽기 실패는 보이지 않는다.** 지난 표시를 그대로 둔다. git의 오류는 Commit panel이
  보이고, git이 없는 기계에서 10초마다 오류가 뜨지 않게 하기 위해서다. 폴더 읽기 실패만 보인다.
- **읽기는 `.git` 아래를 고치지 않는다**(`READ`). 감시가 자기 읽기에 다시 깨지 않게 하기
  위해서다. 남이 `.git` 안에 쓴 것도 보이는 것이 움직이지 않았으면 깨지 않는다(`git-log.js`의
  `folderChanged`, Commit panel의 저장소 폴더 감시와 같은 규칙): git의 fsmonitor daemon은 `git status`가
  돌 때마다 거기에 파일을 만들고, 오브젝트와 잠금 파일은 늘 쓰인다. 바뀐 경로가 모두 그 폴더의 `.git/`
  아래이고 HEAD·ref·index·진행 중 동작의 상태 파일이 하나도 없을 때만 지나친다. 빈 목록, 폴더나 `.git`
  자체, 밖의 경로, 이름으로 가를 수 없는 `reftable/`은 바뀐 것으로 친다. `.git/info/exclude`나 config를
  고친 것은 10초 타이머가 읽는다. 감시(이 컴퓨터만)와 10초 타이머로 다시 읽고, 패널이 가려진 동안에도 읽는다. 쉬는 것은
  peek 밑과 창이 보이지 않을 때뿐이고, 끝나면 한 번 읽는다(위 "패널이 따르는 저장소").
- **계속 바뀌는 폴더는 1초에 한 번 읽고, 바뀐 것이 없으면 다시 그리지 않는다.** 감시의 첫 변경은 곧바로
  읽고, 그 뒤 1초 안의 변경은 1초가 끝날 때 한 번에 읽는다(`folder-watch.js`의 `WATCH_GAP`, Commit panel과
  같은 값). 1초 뒤의 두 번째 확인은 없다(`settle: 0`): 감시는 깨자마자 다시 듣고, 읽는 동안의 변경은 그
  읽기 뒤에 이어 읽는다. 읽기가 끝나면 마지막 그림과 견주어(`files-shown.js`의 `shownOf`) 같으면 다시
  그리기를 청하지 않는다: 다시 그리기는 창 전체다. 견주는 것은 화면에 든 줄과 그 줄의 git 표시·점, 전체 줄
  수, 스크롤 자리, 오류와 안내다. 읽은 항목 전체를 견주면 폴더가 클수록 비싸 그리기보다 더 들 수 있다: JIT
  없는 엔진에서 5,000줄 전체가 2.4 ms, 화면에 든 41줄이 0.04 ms였다. 누른 폴더의 읽기는 늘 그린다.
- **찾기 목록은 찾기를 시작할 때 읽는다**(찾는 중 폴더가 바뀌면 다시). 찾는 동안 새로고침(감시,
  10초 타이머)이 오면 마지막 목록이 들어온 지 10초가 지났을 때만 다시 읽고, 새 목록이 올 때까지
  옛 결과를 그대로 보인다. 다시 읽기가 실패하면 옛 목록을 둔다. 저장소 밖의 20,000개 훑기를 감시
  이벤트마다 돌리지 않고, 결과가 "로드 중"으로 깜박이지 않게 하려는 것이다.
- 저장소 안은 추적 파일(`ls-files --cached`)과 새 파일(`ls-files --others --exclude-standard`)을
  따로 읽어 이어 붙이고, 디스크에서 지운 것과 서브모듈을 뺀다. 서브모듈은 `.gitmodules`가 이름한
  경로만 `ls-files --stage`로 찾아 모드 `160000`인 것이다. 색인 전체의 모드를 읽으면 경로마다 약
  50바이트가 더 붙어 큰 저장소에서 출력 한도에 일찍 닿기 때문이다. `.gitmodules`가 이름하지 않은
  gitlink(`.gitmodules` 없이 더한 중첩 저장소, 깨졌거나 작업 트리에서 지워진 `.gitmodules`)는
  걸러지지 않고 파일처럼 나온다.
  저장소 밖은 폴더를 직접 훑는다(`.git` 제외, 폴더 링크를 따라가지 않음). 어느 쪽이든 20,000개에서
  자르고 잘렸다고 알린다. 저장소 안에서는 추적 파일(경로순)이 먼저 남고 새 파일은 그 뒤다.
  `.gitignore`에 빠진 생성 폴더가 새 파일 수만 개를 내도 추적 파일이 밀려나지 않게 하려는 것이다
  (`--cached --others`를 한 번에 읽으면 git이 새 파일을 먼저 낸다). 순위는 경로의
  일부를 대소문자 없이 찾고, 파일 이름에 든 것이 먼저, 각각 경로순, 200개까지다. 글자를 칠 때마다 도는
  계산이라 맞는 것을 모두 정렬하지 않고, 훑으면서 앞 200개가 될 수 있는 것만 들고 자른다(`firstOf`). 소문자
  꼴은 파일마다 한 번만 만든다. 거의 다 맞는 20,000개에서 앱 엔진으로 약 45 ms이고, 모두 정렬하면 약 420 ms로
  사건 처리 한도(500 ms)에 가깝다.
- **파일을 누르면 패널 밖에서 연다.** 누름은 미리보기 탭(포커스된 pane의 탭에 편집기 pane이 없으면 파일 팝업),
  두 번 누름은 남는 탭, Cmd 누름은 그 편집기 pane이나 포커스된 pane 옆 새 편집기 pane의 남는 탭이고
  (`files-tree.js` `pressOf`), 트리는 그대로 남는다. 패널 안에 편집기를 두지 않아 패널이 사는 동안 쥔
  편집기가 없다. 옆에 여는 키는 macOS가 Cmd(`modifiers.platform`), Windows·Linux가 Ctrl(`control`)이다:
  그곳의 `platform`은 Windows 키·Super 키라 누름에 쓰지 않는다. 저장 키도 같은 규칙이다(`cmd-s`,
  `ctrl-s`: `file-edit.js` `saveKey`). 두 번 누름의 두 번째 누름(`click_count` 2)은 이 패널의 팝업이
  열려 있을 때만 버린다: 첫 누름이 연 팝업을 다시 열거나 바깥 누름으로 닫지 않게 하려는 것이다. 패널이 버려도
  그 누름은 팝업 밖 누름으로 Herdr에 가므로, 팝업도 자기 밖에 온 두 번째 누름을 삼킨다(`file-popup.js` `render`의
  `on_mouse_down_out`, `diff-popup.js` `strayPress`). 한 번 누름은 그대로 팝업을 닫는다. 첫 누름이
  팝업을 닫기만 했으면 두 번째 누름이 연다. 팝업이 닫혔는지는 팝업이 `close`에서 공유 값
  `workbench.file-popup-closed`(overlay id, Esc로 닫혔는지, 시각)로 알리고, 패널은 연 팝업의 id(`openOverlay`의
  답)와 맞춰 본다. mod에는 열린 overlay를 묻는 API가 없다. 버스가 아니라 따로 둔 값인 것은 팝업이 파일을
  볼 때마다 닫혀서, 버스가 화면마다 남기는 마지막 몇 개를 밀어내지 않게 하려는 것이다. 공유 값이 바뀌면 모든
  mod가 다시 그려지므로([문서]) 패널은 render에서 보고 타이머에서 받으며, 누름 때에도 한 번 더 본다. 찾기 칸의
  Enter로 연 팝업을 Esc로 닫으면(`takeEscape`) 찾기 칸이 키보드를 다시 받는다. 찾기 칸의 Enter는 칸의 submit과 패널의 키로 두 번
  올 수 있어, 같은 파일을 400 ms 안에 다시 열지 않는다(`TWICE`). 포커스된 pane이 없으면 Cmd 누름은
  파일 팝업을 열고, 그 팝업에는 옆에 두기가 없다(Diff popup과 같은 규칙). 메뉴의 오른쪽 분할에서 열기도 그때는 없다.
- **편집기의 구문 색은 파일 이름으로 고른다** (`editor-language.js`의 `editorLanguage`). Herdr 편집기는
  syntect 기본 문법 묶음만 갖고 있고, 언어 이름을 그 문법들의 확장자로 찾는다. 묶음에 없는 흔한
  형식은 가장 가까운 문법을 빌린다: HCL(`.tf`, `.hcl`)·Elixir·Julia·CoffeeScript는 Ruby,
  `.env`·Dockerfile·ignore 파일·CMake·PowerShell·GraphQL·`.conf`는 셸, INI·`.gitconfig`·
  `.editorconfig`는 Java Properties, TOML은 YAML, Kotlin은 Scala, Swift·Protocol Buffers는 Go,
  Dart는 Java, Zig는 Rust, F#은 OCaml, Elm은 Haskell, 셰이더는 C, SCSS·LESS는 CSS, 템플릿
  (Astro, Handlebars, Jinja 등)은 HTML, Starlark(Bazel)는 Python. 빌린 문법은 주석·문자열·숫자를
  맞게 칠하고, 키워드는 두 언어가 같은 것만 칠한다. 이름으로 정하는 파일(`Makefile`,
  `Gemfile`, `Dockerfile`, `.bashrc`, `BUILD.bazel` 등)은 확장자보다 먼저 본다.
- **Show Diff**(메뉴에서는 "동일한 저장소 버전과 비교")는 git 표시가 있는 파일에만 있고(메뉴와 파일 팝업 머리줄), Commit panel의 작업
  파일과 같은 Diff tab(HEAD → 작업 트리)을 연다(`files-tree.js` `diffTarget`, 표시의 글자는 `LETTER` 한
  곳). 파일 팝업은 파일을 다시 읽을 때마다 그 파일의 표시도 `git status -- <path>`로 다시 읽어(`files-data.js`
  `readMark`) Show Diff를 붙이고 뗀다. 폴더 감시는 저장소의 `.git` 아래 변경에도 깬다(커밋은 작업 파일을
  건드리지 않는다). Finder에서 표시는 macOS 창이고 space가 이 컴퓨터일 때만 있다(`open -R`).
- **파일 메뉴는 표 하나다**(`file-menus.js` `ACTIONS`·`MENUS`). Files 줄, 줄 아래 빈 곳, 편집기 탭, 편집기 본문의
  메뉴 넷이 같은 표에서 나온다. 같은 동작(경로 복사, Finder, 기본 앱, Diff, 기록 표시)은 메뉴가 달라도 id 하나라서,
  다른 머신이나 플랫폼 때문에 못 하는 조건이 한곳에만 있다. Finder와 기본 앱은 머리줄 단추와 같은 `machine.js`
  `systemOpens`에 묻고 머리줄의 문구를 쓴다. 항목의 `shown`은 그 자리에서 아예 못 하는 것(다른 머신, 창의 플랫폼,
  폴더)을 빼고, `off`는 그 순간 못 하는 것(고른 글 없음, 빈 클립보드, 아직 읽는 git 표시)을 끈다. 화면은 자기가
  처리하는 id만 넘기고(`FILE_ACTIONS`, `TAB_FILE_ACTIONS`, `BODY_ACTIONS`) 표는 그것만 보이므로, 처리가 없는
  항목은 나오지 않고 구분선은 남은 항목 사이에만 선다. 메뉴 부품에 하위 메뉴가 없어(5절) 묶음은 펼쳐 둔다.
- **메뉴는 연 순간의 대상에 작용한다**(`file-actions.js` `runFileAction`). 줄 메뉴를 열 때 경로·머신·Diff 대상·저장소를
  정해 두므로, 고르기 전에 패널이 다른 폴더로 가도 그 줄에 작용한다. 실패는 `reason`으로 돌아오고(`unavailable`,
  여는 명령의 `unstarted`·`exit`·`refused`, 기록 표시의 `invalid`·`outside`, `failed`), Files panel은 오류 띠에,
  기록 표시·복사·붙여넣기는 알림으로 보인다.
- **새 파일·새 디렉터리·이름 변경·복제는 이름 창 하나가 실행한다**(`view-file-name.js`, 판단은 `file-name.js`, 명령은
  `file-ops.js`). git 잠금이 필요 없는 명령 하나라서 창이 스스로 파일의 머신(`file-access.js` `accessOf`)에서 `sh -c`
  스크립트를 돌린다. 경로는 늘 절대 경로라 `-`로 시작하는 이름이 옵션으로 읽히지 않는다. **무엇도 덮어쓰지 않는다**:
  새 경로에 무엇이든 있으면(`[ -e ] || [ -L ]`, 끊어진 링크 포함) 아무것도 하지 않고 17로 끝나 `exists`가 되고, 칸
  밑에 보인다. 대상이 폴더일 때 `mv`·`cp -R`이 그 안으로 들어가는 일도 이 검사가 막는다. 검사 뒤 그사이 다른
  프로그램이 새 경로에 링크를 놓아도 따라가 쓰지 않는다: 새 경로를 만드는 단계가 무엇이든 있으면 실패하고 링크를
  따라가지 않는 호출이다. 복제·붙여넣기는 폴더면 `mkdir -m 700` 뒤 그 안에서 `cp -RP <원본>/. .`로 채우고 원본의
  권한(umask 뺀)으로 `chmod`하며, 그 밖은 새 경로 옆에 `mktemp -d`로 만든 자기 폴더에 `cp -RP`로 만든 사본을
  `ln -nP`(link(2))로 새 경로에 놓고 그 폴더를 지운다. 두 길 모두 만든 폴더에 들어간 뒤(`cd -P`) 그 폴더가 방금
  만든 항목일 때만 쓴다(`enter`): 만든 직후 링크를 따라가지 않고 읽은 번호(`ls -di`)가 들어간 `.`의 번호와 같고,
  `..`가 대상 폴더(`-ef`, 장치와 번호)이고, 내 것·`drwx------`·빈 폴더여야 한다. 그사이 그 자리가 다른 폴더로 가는
  링크로 바뀌었으면 아무것도 쓰지 않고 `failed`로 끝난다. 들어간 뒤에는 `.` 기준 상대 경로로만 쓰므로 그 뒤의
  바꿔치기는 쓰는 곳을 바꾸지 못한다. 하드 링크가 없는 디스크에서는 링크를 `ln -sn`(symlink(2))로
  새로 만들고, 파일은 `set -C`로 만든 빈 파일이 그대로인지 본 뒤 내용을 쓴다. 이름 변경은 파일·링크면 `ln -nP` 뒤
  옛 이름을 지우고, 폴더나 하드 링크를 못 만드는 경우는 `mv -T`(GNU·uutils)·`mv -h`(macOS)로 새 경로의 링크를 따라
  들어가지 않는다. 둘 다 없는 `mv`(busybox 등)의 이름 변경과 하드 링크가 없는 디스크의 파일 복사는 다른 계정이 바꿀
  수 있는 폴더에서 거절한다(규칙과 남는 틈은 7절). 대소문자만 바꾸는 이름
  변경은 대소문자를 가리지 않는 디스크에서 새 경로가 같은 디렉터리 항목이라(링크를 따라가지 않는 `ls -di`의 번호가 같음) 막지 않는다. `-ef`는 링크를 따라가 링크와 그 링크가 가리키는 파일을 하나로 보므로 쓰지 않는다: `mv`가 링크를 파일 자리에 놓아 내용을 잃는다(Linux의 uutils `ls` 0.10.0도 `-d`로 링크를 따라가지 않는다). 복제는 폴더의 이름을 읽어
  `<이름> 2.<확장자>`부터 빈 번호를 제안하고(`freeName`, 대소문자·유니코드 꼴 무시) 칸에 채운다. 끝나면 버스에
  `files-changed { on, folder, path }`를 보내고 Files panel은 그 폴더를 다시 읽어 새 항목까지 펼쳐 고른다. 다른 머신
  폴더는 감시가 없어 이 알림이 타이머 전의 유일한 새로 고침이다. 만든 파일은 `git add` 하지 않는다.
- **삭제는 확인 창 뒤 휴지통으로만 한다**(`view-trash.js`, 판단은 `file-trash.js`, 명령은 `trash.js`). 영구 삭제
  길은 어디에도 없다. 휴지통 API가 mod에 없어 macOS 15부터 있는 `/usr/bin/trash`를 `-s`와 절대 경로로 돌린다(5절).
  그래서 휴지통으로 이동은 macOS 창이고 space가 이 컴퓨터일 때만 메뉴에 있다. 취소·Esc는 닫고, 단추·Enter는 옮기며,
  옮기는 동안에는 아무 입력도 받지 않는다. 실패하면 창이 남아 이유를 보인다(`noTrash`, `missing`, `denied`, 그 밖은
  `trash`가 인용한 설명). 성공하면 같은 `files-changed`를 보낸다.
- **복사·붙여넣기는 Finder와 같은 macOS 파일 클립보드를 쓴다**(`file-clipboard.js`, 처리는 `file-actions.js`, 복사는
  `file-ops.js` `copyInto`). mod에 파일 클립보드 API가 없어 `osascript -l JavaScript`로 AppKit의 `NSPasteboard`를
  쓰고 읽는다(5절). 그래서 macOS 창이고 space가 이 컴퓨터일 때만 메뉴에 있다(`file-menus.js`의 `clips`, 휴지통과
  같은 조건이지만 이유가 달라 따로 둔다). 경로는 스크립트 글에 끼우지 않고 osascript의 인자로 넘긴다.
  - **쓰기는 다시 읽어 경로 목록을 맞춘다.** 실측에서 `writeObjects`가 참을 돌려주고도 첫 파일만 남은 적이 있어(원인
    모름), 쓴 뒤 읽은 경로 목록이 쓴 것과 순서까지 같지 않으면 한 번 더 쓰고, 그래도 다르면 `partial`로 알린다(`held`는
    쓴 경로 가운데 클립보드에 있는 수). 수만 맞추면 그사이 다른 앱이 같은 수의 다른 파일을 넣어도 성공으로 본다. 다시
    읽은 경로는 NFD로 오므로(NSURL) 양쪽을 NFC로 맞춰 비교한다.
  - **붙여넣기는 꺼진 채 열고 읽은 뒤 켠다.** 메뉴를 열 때 클립보드를 읽으면(약 0.1초) 메뉴가 늦게 뜨므로, 붙여넣기를
    끈 채 열고(`clipboard: null`) 읽기가 파일을 찾으면 `openMenu`의 `live`로 켠다(`tab-close.js` `liveMenu`, 탭 메뉴의
    git 사실과 같은 길). 고르면 다시 읽는다: 메뉴가 열린 사이 클립보드가 바뀌었을 수 있다.
  - **붙여넣는 곳**은 폴더 줄이면 그 안, 파일 줄이면 그 부모, 줄 아래 빈 곳이면 패널 폴더다(`homeOf`, 새 파일과 같다).
    겹치는 이름은 `<이름> 2.<확장자>`부터 빈 번호로 피하고, 무엇도 덮어쓰지 않는다. 사본이 생기면(실패 전에
    생긴 것도) 첫 사본으로 `files-changed`를 보내 Files panel이 고른다. 잘라내기는 없다.
  - **"자기 안으로"는 경로 글자가 아니라 디스크 항목으로 본다.** 쓴 그대로의 경로만 비교하면 원본 안을 가리키는 링크를
    거친 대상 폴더를 놓쳐, `cp -R`이 원본 안에 자기 사본을 만든다. 링크를 풀어도(`pwd -P`) 글자는 받은 그대로라, 같은
    폴더를 NFD로 적은 경로(클립보드에서 다시 읽은 한글 이름), 대소문자만 다른 경로(대소문자를 가리지 않는 디스크),
    `/System/Volumes/Data` 경로도 놓친다. 그래서 `copyInto`의 사전 조사(`SURVEY`)가 대상 폴더를 `cd -P`·`pwd -P`로 푼
    뒤 `/`까지 부모를 하나씩 올라가며 원본 폴더와 `[ -ef ]`(장치·inode)로 견주고(macOS·Linux `sh` 공통), 같은 것이
    있으면 `i`로 알린다. `copyInto`는 아무것도 복사하지 않고 `invalid`로 끝낸다. JS 쪽의 경로 글자 비교는 명령을
    돌리기 전의 빠른 거절로만 남는다. 원본이 폴더를 가리키는 링크면 `cp -RP`가 링크로 복사하므로 막지 않는다.
- **기록 표시는 Log panel의 Path 필터다**(`log-path.js`, `panel-requests.js` `requestLogPath`). 파일 기록 탭을 새로
  만들지 않고, Git panel을 Log 앞으로 낸 뒤 버스로 `log-path { root, on, path }`를 보낸다. Log panel은 자기 저장소가
  같을 때만 Path 필터를 그 경로(저장소 루트 기준, `repoPath`)로 바꾸고, 사용자가 걸어 둔 필터는 덮어쓴다. 다르면
  "다른 저장소를 보고 있다"는 알림만 낸다. 다른 저장소로 옮겨 가는 중에 온 요청은 저장소 찾기가 끝난 뒤 따르는데,
  그때 필터 줄은 아직 새 저장소를 모른다(그리기의 `follow`가 처음 알아챈다). 그래서 Path 필터를 걸기 전에 새 저장소를
  먼저 받아들여(`log-filters.js` `takeRepo`) 떠난 저장소의 필터만 지운다. 그러지 않으면 다음 그리기의 `follow`가
  저장소가 바뀐 것으로 보고 방금 건 Path 필터까지 지운다. 따르는 폴더가 바뀐 것을 아직 받아들이지 않은 패널(숨어 있는
  동안 바뀌었고, 그리기의 `catchUp` 타이머보다 버스가 먼저 울린 경우)은 요청을 판정하기 전에 그 이동을 먼저 받아들인다
  (`view-log.js` `event`의 `refresh`). 옛 저장소로 판정하면 다른 저장소라고 알리고 요청을 처리한 것으로 표시해,
  뒤의 저장소 찾기가 새 저장소를 찾아도 요청은 다시 오지 않는다.
  - **처음 보이는 패널은 버스에 남은 요청을 찾아 집는다**(`left-request.js`, `panel-requests.js` `waitingRequest`·`tookRequest`).
    기록 표시(`log-path`)와 파일 패널에서 파일 선택(`files-reveal`)이 같은 규칙을 쓴다. Herdr는 사본을 처음 보일 때
    만들고, 사본의 버스는 만들어진 때의 최신 번호부터 받는다(`bus.js` `makeCopy`). 보내는 쪽은 패널을 앞에 낸 뒤
    곧바로 이벤트를 보내므로, 그때 처음 만들어지는 사본(레이아웃을 바꾼 뒤 Git panel이 콘솔 탭이었거나 Changes가
    앞이었을 때 등)은 그 이벤트를 받지 못한다. 그래서 Log panel과 Files panel 사본은 시작할 때 버스가 아직 쥔
    이벤트에서 자기 창의 가장 새 요청을 집고, Log panel은 첫 저장소 찾기가, Files panel은 폴더가 정해지면 따른다.
    요청을 따른(또는 다른 저장소·폴더 밖이라 알린) 사본은 `<종류>-taken { key }`(`log-path-taken`,
    `files-reveal-taken`)를 버스에 올려, 10초 안에 레이아웃을 바꿔 새로 생긴 사본이 다시 따르지 않는다. 요청마다
    `key`가 있어 두 길로 다 받은 사본도 한 번만 따른다. 버스는 이벤트를 `KEEP`개만 쥐어, 그 사이 다른 이벤트에
    밀려난 요청은 찾지 못한다. 저장소 안 경로 판정은 `under-root.js` `underRoot` 한 곳이 Log panel 이동과 함께 쓴다.
- 키보드는 줄이나 찾기 칸을 누를 때, 그리고 Herdr가 `"focus"`를 보낼 때(`pane.go`로 패널에 왔거나 패널 위
  팝업이 닫힘) 받는다. `"focus"`에는 마지막으로 키보드가 있던 곳(`keysAt`: 트리나 찾기 칸)으로 돌아간다.
  줄 메뉴가 닫히면 Herdr의 `"focus"`를 기다리지 않고 메뉴가 답하자마자 트리로 돌아간다.

### 파일 팝업과 Revision file tab

- **파일 팝업은 편집기를 쓰지 않는다.** 파일을 누를 때마다 열고 닫는 화면이라, `EditorState`를
  쓰면 놓은 편집기가 쥐던 메모리가 모든 mod가 함께 쓰는 힙(256 MB)으로 돌아오지 않을 수 있다
  ([플랫폼](herdr-mod-platform.md)). 그래서 Diff 화면처럼 줄을 요소로 그린다(`code-rows.js`: 줄 번호,
  `diff-syntax.js`의 구문 색을 타이머 차례마다 조금씩, `WindowedList`로 보이는 줄만). 줄 하나가 객체
  하나라 20,000줄과 400,000자에서 자르고 띠로 알린다(1 MiB 안에도 빈 줄 백만 개가 들어간다).
  글을 고를 수 없고 바꾸기가 없는 것은 그 값이다. 찾기는 줄이 보이는 글에서 찾고 결과를 줄 위에 칠한다(아래 "줄 보기의 찾기"). cmd-클릭이 준 줄이 있으면 그 줄에서 시작해 표시한다
  (`line-aim.js` `popupStart`).
- **고치는 곳은 편집기 pane 하나다.** Revision file tab은 늘 읽기 전용이다. 커밋의 파일은 고칠 것이 아니고,
  Herdr가 예전부터 간직한 디스크 파일의 탭은 화면에서 사라지지 않게 열어 두되 편집기에서 열기로 편집기 pane에
  넘긴다. 저장·충돌·초안이 한 길에만 있어, 같은 파일을 두 화면이 따로 고쳐 서로 덮는 일이 없다. 탭의 props가
  디스크 파일인지는 `editor-start.js` `opensInEditor`가 가른다(`rev`가 없고 `root`·`path`가 있음).
- **편집기는 사본마다 하나다.** Revision file tab이 파일을 읽으면 읽기 전용 `EditorState` 하나를 만들고,
  디스크의 변경은 같은 편집기에 넣는다. 닫을 때(`close`) 놓는다. 400,000자(`EDIT_CHARS`)를 넘는 글은
  파일 팝업과 같은 줄로 보인다.
- **디스크의 변경은 바뀐 토막만 바꿔 넣는다**(`file-edit.js` `reloadEdit`). `set_value`는 커서를 처음에, 보기를 맨
  위로 돌린다([소스]). 그래서 앞뒤로 같은 곳을 뺀 토막을 `set_selected_range`로 고르고 `replace`로 바꾼 뒤,
  커서를 변경에 맞춰 옮긴 자리에 둔다. 고르기는 그 시작이 보일 만큼만 보기를 움직이므로, 처음 다른 곳이 커서
  뒤면 토막을 커서에서 시작한다. 토막의 끝은 줄 경계라 `\r\n`이나 글자의 가운데에 걸리지 않고, 편집기가 고르기를
  글자 단위로 넓혀 결과가 다르면 `set_value`로 넣는다. 커서가 보기 안에 있으면 보기도 그대로다. 커서가 보기
  밖이면(휠로만 내려간 경우) 커서까지 스크롤된다: 편집기에는 보기 자리를 읽거나 정하는 API가 없다. 바꿔 넣기는
  편집처럼 되돌리기 한 번이 된다.
- **커서는 줄 단위 diff로 제 줄을 따라간다**(`file-edit.js` `carried`). 포매터나 checkout은 커서 위아래를 한 번에
  바꾼다. 커서 줄의 글이 남아 있으면 그 글의 같은 칸에, 그 줄이 바뀌었으면 바뀐 줄의 같은 칸에, 없어졌으면 다음 줄
  처음에 둔다. 앞뒤로 같은 글자만 보면 줄을 가르지 못한다: 커서 줄 아래에 더한 줄이 커서 줄과 같은 글자로 끝나면 같은
  곳이 그 줄까지 이어져 보인다. diff는 Myers(`line-changes.js` `sameRuns`, 변경 눈금과 같은 것)로, 바뀐 첫 줄과 끝 줄 사이만 읽고 그 안에서도 위아래로 같은 줄은 뺀다.
  읽고 비교한 줄이 80,000을 넘으면 멈추고 글자 규칙(바뀐 토막 안의 같은 줄 번호와 칸)으로 간다. 앱 엔진에서 한
  번에 약 0.5 µs라 멈추기까지 약 40 ms다. 흔한 변경(맨 위 한 줄과 아래 한 줄)은 368,000자 글에서 약 5 ms였다.
- **토막은 하나로 바꾼다.** `replace`는 부를 때마다 되돌리기 한 번이고 묶는 API가 없다. 맨 위에서 바뀌어 토막이
  보기 위에서 시작해도, 같은 프레임에 커서를 보기 안 자리에 두면 보기는 그대로였다([관측: 화면]). 그래서 여러 토막으로
  나눌 까닭이 없다. 편집할 수 없는 글로
  바뀔 때(이진, 너무 긴 글)만 편집기를 놓고 다시 만든다.
- **다시 읽기가 실패하면 옛 글을 두지 않는다**(`file-edit.js` `readStep`). 알림(1 MiB 넘음, 읽을 수 없음,
  없어짐)이 본문을 대신한다. 첫 읽기가 파일 없음이면 바로 `This file is no longer available`이다.
- **닫으면 큰 값을 비운다.** `letGo`는 닫힌 화면의 필드를 한 단계만 비우므로, Revision file tab은 `close`에서
  보인 글을 직접 비운다. 파일 팝업의 줄(`CodeRows`)은 화면을 `host`로 가져 함께 비워진다.
- **첫 읽기는 타이머에서 하고 6초 뒤 한 번 더 본다**(`FIRST_LOOK`). 새 사본은 팝업이 닫히는 그 누름에
  열리는 일이 많고, 그런 사본이 첫 순간에 시작한 읽기는 답을 잃은 적이 있다([플랫폼](herdr-mod-platform.md)).

### Icon theme

- 출처는 Atom Material Icons(`AtomMaterialUI/iconGenerator`, MIT)의 커밋
  `90e051eecb393c6380be18a1941c3096170c15d6`이다. 라이선스 전문과 출처는
  `mods/workbench/icons/theme/` 폴더의 `LICENSE`와 `NOTICE.md`에 있다.
- **고르는 규칙.** 이름 **전체**에 맞는 규칙 가운데 우선순위 숫자가 가장 큰 것이 이기고, 같으면
  원본에서 먼저 나온 규칙이 이긴다. `/`가 든 규칙은 저장소 기준 경로에 맞춘다. `ANGULAR` 묶음은
  뺀다. 맞는 규칙이 없으면 기본 `file`·`folder` 아이콘이다. 예: `package.json`은 JSON(1)보다
  NPM(100).
- **생성물.** `tools/gen-icon-theme.mjs`가 고정 커밋의 압축을 푼 폴더를 받아 `icons/theme/`과
  `icon-theme-data.js`를 만든다. 내려받지 않고, 규칙 파일 둘의 SHA-256이 다르면 거부하며, 같은
  입력에는 같은 바이트를 쓴다. 생성물은 커밋하고 손으로 고치지 않는다. 잘못 그려지는 아이콘은
  `icon-theme.js`의 `DEFAULT_EXCLUDE`에 그 규칙의 이름을 넣어 기본 아이콘으로 돌린다. 지금은
  `Zeit Now Ignore` 하나다. 거의 검은 아이콘인데 어두운 배경용 변형이 없다.
- **원본 패턴 고침.** 원본에는 규칙이 스스로 적은 이름(`fileNames`, `folderNames`)을 놓치는 패턴이
  있다. 패턴이 틀린 것(빠진 `?`·`.`·`|`, 대소문자, 확장자, 오타)은 `tools/icon-pattern-fixes.mjs`의
  `PATTERN_FIXES`에 원본 패턴, 고친 패턴, 놓친 이름, 이유를 한 항목으로 두고 생성기가 바꿔 쓴다. 지금
  파일 규칙 34개와 폴더 규칙 8개다. 고친 패턴은 원본이 잡던 이름을 모두 잡고 놓친 이름을 더한다.
  이름 쪽이 틀린 것(오타, 그 도구가 읽지 않는 이름, 다른 규칙이 맡는 이름, 다른 파일과 가를 수 없는
  이름)은 놓친 채로 두고, 그런 이름만 놓친 규칙은 원본 패턴 그대로다.
  예를 들어 ESLint Config가 적은 `eslint.config.json`은 ESLint가 읽지 않는 이름이라 JSON 아이콘이다.
  다른 규칙이 맡는 이름은 고친 패턴도 비켜 간다. OpenOffice는 `fodt`만 더하고 `odt`는 Word 규칙에,
  Automator는 `_workflows`를 Tasks 규칙에 남긴다. 그 이름의 규칙이 원본에 꼭 하나가 아니거나, 원본
  패턴이 표에 적은 것과 다르거나, 항목의 kind가 `file`·`folder`가 아니거나, 고친 규칙이 빠지면(아이콘
  없음 등) 생성기가 멈춘다. 바꾼 규칙은 `NOTICE.md`에 두 패턴과 이유로 적힌다.
  `gen-icon-theme.test.mjs`는 항목마다 고친 패턴이 놓친 이름을 모두 잡고 원본은 하나도 못 잡는지
  늘 보고, 원본 폴더가 있으면 원본 규칙들이 적은 이름 전부에서 고친 패턴이 넓히기만 하는지 본다.
  두 검사 모두 패턴마다 mod가 주는 입력을 쓴다: `/`가 든 패턴에는 `/`로 시작하는 경로, 나머지에는
  파일 이름이다.
  - Svelte: 원본 `.*\.svelte(-kit)(\.[cm]?[jt]s)?`는 `-kit`을 요구해 `.svelte`를 잡지 못한다. 고친
    패턴의 `(-kit)?`로 `x.svelte.ts`, `x.svelte.js`도 Svelte 아이콘이다. 테스트 폴더의
    `.svelte.ts`·`.svelte.js`도 Svelte(100)가 Test 폴더 규칙(50·51)보다 앞선다.
  - Test Java·Test Kotlin·Tmux의 원본 패턴은 앞에 `.*`가 없어, 이름 전체에 맞추면 `test.java`·`tmux.conf`
    같은 짧은 이름만 잡는다. Tmux는 앞에 `.*`를 붙인다. Test Java는 `(.*Test|[tT]est)\.java$`(Test Kotlin도
    같은 꼴)로 `Test`로 끝나는 이름만 더해 `MyTest.java`·`myTest.java`를 잡는다. 규칙이 적은 소문자
    `mytest.java`는 `Latest.java`·`Contest.java` 같은 평범한 클래스와 가를 수 없어 놓친 채로 둔다.
    테스트 폴더의 `FooTest.java`도 Test Java(100)가 Test Java Folder(50)보다 앞선다.
  - RSpec Files: 원본 `rspec/.*\.rbs?$`는 `/`가 있어 `/`로 시작하는 경로에 맞추는데, `rspec/` 앞에
    `.*/`가 없어 어떤 경로에도 맞지 않는다. 고친 `.*/rspec/.*\.rbs?$`로 `rspec` 폴더 안의 `.rb`·`.rbs`가
    RSpec Files(50) 아이콘이고, 그 안의 `*_spec.rb`는 Test Ruby(100)다.
- **조회 힌트.** 생성기가 규칙의 패턴을 읽어 규칙마다 `names`(맞을 수 있는 이름 전부),
  `exts`(끝 확장자), `sure`, `needles`, `path`, `rank`를 싣는다. mod는 패턴을 해석하지 않고
  규칙을 이름과 확장자 아래에 순위대로 꽂아 둘 뿐이다. 조회는 그 이름과 끝 확장자 아래의 규칙과
  힌트 없는 규칙만, 순위대로, 필요할 때 만든 정규식으로 시험한다. 결과는 이름마다 기억한다.
- **변형.** 열린 폴더는 `foldersOpen/`의 아이콘이다(`plastic`은 닫힌 것뿐이다). `_dark` 변형이
  있는 파일 아이콘은 행이 칠해진 배경색이 어두울 때 쓴다. 배경의 상대 휘도가 약 0.179 아래면
  어둡다고 본다. Herdr의 밝음·어두움 설정은 그 색을 읽지 못할 때만 쓴다. 설정과 실제 배경색이
  다를 수 있기 때문이다.
- 변경 파일 트리, Files panel의 트리와 찾기 결과, Diff tab의 머리줄에 쓴다. 버튼, 메뉴, Branch tree의
  행과 폴더는 아래 UI icon이다.

### UI icon

- 출처는 같은 저자의 `AtomMaterialUI/a-file-icon-idea` 커밋
  `12c2ce7a0dd4c00f92437034417d44dfbc8f7976`(210.0.2), MIT다. 파일은 원본 바이트 그대로이고 원본의
  `common/src/main/resources/` 아래 경로를 그대로 쓴다. 라이선스와 출처는 `mods/workbench/icons/ui/` 폴더의
  `LICENSE`와 `NOTICE.md`에 있다.
- 이름 → 파일, 컬러인지 글자색인지는 데이터다(`ui-icons.js`). `ui-icons.test.mjs`가 모든 파일이 있는지
  본다. 화면은 `uiGlyph`·`iconButton`으로만 그린다. `svg(icon(…))`는 spinner, 커밋 창 체크박스
  표시(`ui.js` `checkbox`), 메뉴 체크(`view-menu.js`, `log-filters.js`)에만 쓰고, 테스트가 다른
  자리를 막는다.
- **메뉴 체크**: 켜고 끌 수 있는 항목이 있는 메뉴(항목에 `checked`가 true나 false)는 그 항목들의 라벨
  앞에 체크박스 상자와 같은 14px 칸을 두고, 켜진 항목에만 커밋 창 체크박스의 틱(`checkbox-all`,
  11px, 상자 없이)을 그 행의 글자색으로 그린다. 그래서 라벨은 체크 여부와 관계없이 같은 자리에서
  시작한다. `checked`가 없는 행(그룹 이름)과 체크할 항목이 없는 메뉴에는 칸이 없다. 칸 폭과 그 뒤
  간격은 `ui-size.js`의 상수 하나를 화면과 `menuWidth`가 함께 쓴다. Log 필터 팝업(Branch, User,
  Date)의 행도 같은 14px 칸(`MENU_CHECK`)과 틱을 쓴다. 그 행의 간격은 8px로 메뉴와 다르다.
- **컬러**: 툴바·메뉴의 동작 아이콘과 브랜치 행(현재 브랜치, 브랜치, 태그, 별)은 파일의 색 그대로
  `image()`로 그린다. **글자색**: 트리 화살표, 폴더, 검색 칸 돋보기, Conflicts dialog의 해결 표시
  (`check`), 메뉴 체크의 틱은 같은 모양을 `svg()`로 글자색에 칠한다. Diff popup 머리줄의 Keep Beside는
  Workbench 자체의 선 아이콘(`mods/workbench/icons/beside.svg`)이고, 역시 글자색이다. 출처 묶음에 Keep
  Beside(포커스가 있던 pane 오른쪽에 둔다)에 맞는 모양이 없어 자체 그림을 쓴다. 가장 가까운
  `splitVertically.svg`는 세로 선 둘과 좌우 화살표다. 옆의 Open in New Tab은 묶음의 `openNewTab.svg`를
  제 색으로 그린다.
- **꺼진 버튼**은 같은 모양을 `t.dim`에 opacity 0.5로 칠한다. mod에는 회색 필터가 없다. 컬러 아이콘은
  hover에 밝아지지 않는다.
- **크기**는 16px이고 버튼 칸은 24px다. 트리 화살표 자리도 16px라 폴더 행과 파일 행의 줄이 맞는다.
- 어두운 변형(`_dark`)이 있는 8개는 버튼 바탕(`t.background`)의 휘도로 고른다.
- 아이콘이 없는 동작은 가장 가까운 모양을 쓴다: Restore는 시계, 필터 지우기는 깔때기, pull은 들어오는
  업데이트, Unstash는 꺼내기, 가져오기는 업데이트. 받아 둔 묶음에 맞는 모양이 없는 자리(Merge Revisions
  dialog의 화살표와 덩어리 버튼, 커밋 리베이스 창의 위·아래·되돌리기)는 글자 버튼이다.

### 뷰어: 편집기 pane과 파일 팝업

- **Herdr 탭마다 편집기 pane 하나에 파일 탭을 둔다**([ADR 0012](adr/0012-one-editor-pane-per-tab-with-file-tabs.md)).
  파일마다 pane을 나누면 대화 옆이 금세 좁아지고, 한 pane이 파일 하나만 보이면 여러 파일을 오가는 동안 앞 파일의
  자리와 수정이 사라진다. 그래서 열기는 그 탭의 편집기 pane을 먼저 찾고, 없을 때만 대화 오른쪽에 새로 연다. 탭
  모델(`editor-tabs.js`)은 순수 모듈이고, pane(`editor-pane.js`)은 보이는 탭의 보기(`file-view.js`)만 만든다(`viewPlan`).
- **미리보기 탭은 pane마다 하나다.** 한 번 누름, cmd-클릭, 고르기, 마크다운 링크, `←`는 미리보기 탭에 열고 다음
  파일이 그 자리를 차지한다. 훑어보는 동안 탭이 쌓이지 않게 하려는 것이다. 글을 치거나 두 번 누르거나 메뉴의
  "탭을 열린 상태로 유지"를 고르면 남는다(코드의 `pinned`). 화면 글에는 "고정"을 쓰지 않는다.
- **큰 파일은 편집기를 늦게 만든다**(`views.js` `bodyOf`). 미리보기 탭의 코드가 `PREVIEW_BYTES`(15 KB)를 넘으면
  편집기 없이 줄로 그리고 `편집`이 남는 탭으로 바꾼다. 줄이 편집기에 자리를 내줄 때(`file-view.js` `repaint`) 편집기는
  줄이 보이던 곳에서 시작한다: 파일을 연 줄이 보이고 있으면 그 줄, 아니면 보이던 줄의 가운데 줄에 커서를 두고 그리로
  스크롤한다(`rowsLine`). 새 편집기는 맨 위에서 시작하기 때문이다. 남는 탭의 코드가 `COLOR_BYTES`(100 KB)를 넘으면 색 없는
  편집기로 열고 `색 켜기`로 칠한다. 큰 글의 구문 색은 도는 동안 모든 mod를 붙잡기 때문이다. JavaScript는 끊기지 않는 긴
  낱말이 있으면 작은 글도 오래 붙잡아, 그 낱말을 같은 시간이 드는 코드의 크기로 쳐서 같은 한도에 견준다(`colorBytesOf`).
  편집기로 그리는 커밋 시점 파일도 한도를 넘으면 색 없이 그린다(`colorsFor`). 크기처럼 디스크의 글로 세므로 저장하지 않은
  수정에만 있는 긴 낱말은 세지 않고, 마크다운의 코드 블록과 HTML 안의 스크립트도 세지 않는다. `색 켜기`도 새 편집기를
  만들므로, 놓는 편집기의 커서 자리(저장 안 한 수정을 포함한 글에서 센 줄·칸, `placeOf`)에 새 커서를 둔다.
  두 길 모두 새 편집기를 그 단계의 맨 나중에 만들고, 커서는 다음 단계(`cx.timer.after(0)`)에서 둔다(`showFilled`).
  색 있는 큰 편집기는 만드는 데만 한 단계 한도를 넘길 수 있고, 그러면 Herdr가 그 뒤의 JS에서 단계를 끊어 같은 단계에서
  두려던 커서가 놓이지 않기 때문이다(`docs/herdr-mod-platform.md` 단계 한도).
- **닫기는 한 길이다**(`editor-tabs.js` `closePlan`, `tab-close.js`). ×, 가운데 누름, 탭 메뉴가 모두 같은 길로
  가서, 깨끗한 탭은 바로 닫고 수정이 있는 탭은 하나씩 보이며 pane 안의 띠로 저장·저장 안 함·취소를 묻는다.
  마지막 탭을 닫으면 대화 옆에 나눈 pane만, 그 Herdr 탭에 다른 pane이 있고 Workbench pane(Git 화면 포함)이
  그것 하나일 때 함께 닫는다(`paneToClose`). 탭에 혼자인 pane을 닫으면 Herdr 탭이 닫히기 때문이다. mod pane은
  제 pane id를 모르고, 어느 pane이 Git 화면인지의 기록(GIT_TABS)은 막 열린 pane에서 추측이라, 둘 이상이면
  어느 것이 이 pane인지 가릴 수 없다. 그래서 누를 때와 `pane.close` 바로 앞에 `panes()`를 읽어 그 하나가 같은
  pane일 때만 닫는다.
- **탭 메뉴는 파일 메뉴 표의 `tab`이다**(`tab-close.js` `tabMenu`, 처리는 닫기·고정은 pane, 나머지는 `file-actions.js`).
  동일한 저장소 버전과 비교·기록 표시는 그 파일의 저장소와 git 표시(`file-git.js` `readFileGit`)가 필요하다. 저장소는
  파일의 부모 폴더에서 찾는데, `\`는 Windows 꼴 경로(`under-root.js` `isWindowsPath`)에서만 구분자로 본다. macOS·Linux에서는
  파일 이름 글자라, 구분자로 보면 없는 폴더에서 찾아 두 항목이 꺼진다. 메뉴는
  기다리지 않고 둘을 끈 채 열고, 읽은 뒤 `openMenu`의 `live`로 켠다(`liveMenu`). `live`는 줄을 켜고 끌 뿐 더하거나
  빼지 못하므로 두 줄은 늘 나온다. 머신을 아직 모르는 탭(`spaces()`에 없는 space)은 Finder·기본 앱을 빼고 git도
  읽지 않는다. 파일 패널에서 파일 선택은 Files panel을 앞에 낸 뒤 버스로 `files-reveal { on, path }`를 보낸다
  (`files-reveal.js`). Files panel은 그 파일이 자기 폴더 아래이고 같은 머신이면 부모 폴더를 펼쳐 고르고, 아니면
  알림만 낸다. 패널은 포커스된 pane의 폴더를 따라가므로 그 폴더로 옮기지 않는다. 판정 전에 지금 따르는 폴더를 먼저
  받아들인다(`view-files.js` `event`의 `enter`): 옛 폴더로 판정하면 하위 폴더로 옮긴 뒤의 파일은 받아들였다가 이동의
  초기화(`reset`)가 고를 파일을 지우고, 옆 폴더의 파일은 밖이라고 잘못 알린다. 다시 읽어도 줄이 없으면(이름이
  바뀌었거나 지워진 파일) 없다고 알린다. 이 요청으로 처음 보이는 Files panel은 기록 표시와 같이 버스에 남은 요청을
  집는다(`left-request.js`, 위 기록 표시 항목).
- **본문 메뉴는 편집기를 감싼 `div`가 받는다**(`code-view.js`, `file-view.js` `bodyMenu`, 계산은 `editor-clipboard.js`).
  `on_mouse_down`은 `Editor`에 걸리지 않아(5절) 감싼 `div`에 건다. 편집기가 오른쪽 누름에도 커서를 누른 자리로 옮겨, 누름 직전의
  선택을 `pressWatch`로 먼저 잡아 두고, 같은 자리의 누름이 글을 고른 그 선택 안(양 끝 포함)이면 그 선택을, 아니면
  누름이 남긴 커서·선택을 쓴다(`editor-clipboard.js` `pressRange`). 고른 글 위를 누르면 잘라내기·복사가 그 글에
  작용하고, 다른 곳을 누르면 붙여넣기가 누른 자리에 들어간다. 메뉴가 고르지 않고 닫혀도(Esc) 키보드는 그 편집기로
  돌아간다: 답이 오는 대로, 그리고 닫힌 팝업에 대한 Herdr의 `"focus"`가 답 뒤에 와도(`editor-pane.js` `takeKeys`).
  탭 메뉴가 고르지 않고 닫히면 보이는 탭의 화면이 키보드를 받는다. 잘라내기·복사·붙여넣기는 `EditorState`의
  `value()`·`selected_range()`·`replace()`와 글 클립보드로 한다(편집기에 그 API가 없다). `replace`는 읽기 전용
  편집기에서도 되므로 편집 가능 여부는 표의 `off`(`editable`)가 막고, 고를 때 글이 누를 때와 다르면 `changed`,
  선택이 글 밖이면 `outside`로 아무것도 하지 않는다(`bodyStep`). 선택 자리는 UTF-16이라 JS 문자열 자르기와 같다.
  편집 한 번은 입력처럼 되돌리기 한 번이다. 파일 팝업은 편집기를 쓰지 않아 본문 메뉴가 없다.
- **탭 메뉴의 답은 `init`의 타이머가 그린다**(`editor-pane.js` `watchMenu`). 메뉴에서 고르고 1초 뒤에도
  탭 줄이 그대로였다가 5초 뒤에는 바뀐 적이 있어서다([플랫폼](herdr-mod-platform.md)).
  답이 다음 `render`의 펌프를 기다렸는지, 그 작업의 `cx.notify()`가 그리지 않았는지(아래 "Log panel의 첫 답")는
  가르지 않았고, 이 타이머는 두 경우를 함께 덮는다.
  `init`에서 건 100 ms 타이머(`MENU_LOOK`)가 메뉴가 열린 동안 버스를 펌프해 답이 `render`를 기다리지 않게 하고,
  작업이 답을 처리하며 세운 표시를 보면 그린다. 열린 메뉴도 표시도 없으면 아무것도 하지 않아 창을 다시 그리지
  않는다. Herdr가 타이머를 거절하면 답은 다음 `render`의 펌프와 작업 자신의 notify에 맡긴다. 닫힐 때 타이머를
  취소한다.
- **편집기 키는 코드의 `cx.bind_keys`로 편집기 문맥에만 묶는다**(`editor-keys.js` `editorKeys`). 파일 보기의 루트가
  키 문맥 `WorkbenchEditor`를 두고, 찾기 키와 창 플랫폼의 저장 키(macOS `cmd-s`, Windows·Linux
  `ctrl-s`: `saveKey`)를 `WorkbenchEditor`와 `WorkbenchEditor > Input`에 묶어 루트의 `on_action`이 받는다.
  편집기의 `Input` 문맥이 키를 먼저 가져가므로 그보다 나중에 묶은 같은 문맥의 바인딩이어야 이긴다. 키맵은 앱의
  것이라 모듈을 불러올 때마다 한 번 묶는다. `keys.json` `mod:workbench`를 쓰지 않는 까닭은 그 구역이 Commit
  메시지 칸, Git 탭, Files panel에도 걸리기 때문이다. 루트는 받은 동작을 `keyStep`대로 처리하고 넘기지 않는다
  (`cx.propagate()` 없음). 아무 요소도 받지 않은 동작은 Herdr가 같은 이름의 앱 명령으로 실행하려다 "unknown
  command" 알림을 띄우기 때문이다(`herdr-mod-platform.md`). 그래서 찾기 막대가 닫힌 Esc는 팝업이면 팝업을
  닫고(호스트의 `escape`) 편집기 pane이면 아무 일도 하지 않으며, 찾을 것이 없는 cmd-F와 저장할 것이 없거나
  편집하지 않는 보기의 저장 키도 아무 일도 하지 않는다.
- **찾기 키는 저장 키의 수정키를 따른다**(`editor-keys.js` `FIND_KEYS`). macOS는 찾기 `cmd-f`, 바꾸기 `cmd-r`, 다음
  `cmd-g`와 `f3`, 이전 `shift-f3`, 닫기 `escape`이고, Windows·Linux는 `ctrl-f`, `ctrl-r`, `f3`, `shift-f3`, `escape`다.
  Windows·Linux의 `cmd`는 Windows 키라서다. 막대의 ↑ ↓ × 도움말은 같은 표의 첫 키를 이름으로 보인다(`findKeyLabels`).
  `cmd-shift-g`(이전 결과)는 묶지 않는다: `workbench` 레이아웃의 Git panel 키이고, 편집기 문맥의 바인딩은 레이아웃
  키를 이겨(`herdr-mod-platform.md`) 사람이 가장 오래 머무는 편집기 안에서 Git panel을 열 수 없게 된다. 이전 결과는
  `shift-f3`, Shift+Enter, ↑로 간다. 막대가 닫힌 채 다음·이전 키를 누르면 마지막 찾기 글로 막대를 열고 한 걸음 가며,
  키보드는 편집기에 남는다. 마지막 찾기 글이 없으면 찾기 키와 같다. 바꾸기 키는 편집하는 보기(`features.edit`)에서만
  바꾸기 줄을 열고(`keyStep` `open-replace`), 렌더링과 파일 팝업에서는 찾기 줄만 연다.
- **찾기 규칙은 core 하나다**(`core/domain/find-query.js`). 편집기, 렌더링, 줄 세 표면이 같은 `queryOf`와
  `matchesFrom`으로 맞춤을 센다. 따로 두면 한 표면만 정규식이나 대소문자를 다르게 읽는 식으로 갈라진다. 플래그는 늘
  `g`·`u`, 정규식이면 `m`(줄마다 `^`·`$`), 대/소문자 일치가 꺼지면 `i`다. 단어 선택지는 `\b` 대신 결과 앞뒤 글자를
  `[\p{L}\p{N}_]`로 본다: JS의 `\b`와 `\w`는 `u` 플래그에서도 아스키 낱말만 알아 한글 낱말을 가르지 못한다.
  결과의 첫 글자와 그 앞 글자가 모두 단어 글자이거나, 끝 글자와 그 뒤 글자가 모두 단어 글자면 더 긴 낱말에서 잘라 낸
  결과로 보고 건너뛴다. 그래서 빈칸이나 문장 부호로 시작하거나 끝나는 결과는 그 끝에서 걸리지 않는다(`x.y`의 `.`).
  빈 글에 맞는 정규식은 모든 자리에 맞으므로 찾지 않고 `vague`, 컴파일하지 못하는 식은 `SyntaxError` 종류로만 가려
  `invalid`다. 길이 0인 맞춤은 건너뛴다. 정규식 문법은 JavaScript의 것이다. 바꿀 글은 정규식이 꺼지면 그대로 넣고,
  켜지면 `$1`~`$99`, `$<name>`, `$&`, `$$`, `\n`, `\t`, `\\`, `\l`·`\u`·`\L`·`\U`·`\E`를 읽는다(`replacementOf`).
  바꾸기 칸은 한 줄 입력이라 `\n` 없이는 줄바꿈을 넣을 길이 없다. 렌더링은 TextView마다의 보이는 글을 따로 찾는다
  (`find-turns.js`에 글 배열로 넘기고, 차례 시간과 상한은 함께 쓴다). 결과 자리는 그 글들을 줄바꿈으로 이은 글의
  자리다(`rendered-find.js` `renderedMatches`). highlight가 TextView 하나 안에서만 칠하기 때문이고, 이은 글을 한 번에
  찾으면 앞보기가 다음 블록을 읽고 블록을 넘는 결과가 뒤의 결과를 삼킨다. 그래서 `^`·`$`·단어도 TextView 끝에서
  멈춘다.
- **찾기는 타이머 차례로 나누고, 끊긴 차례를 감시한다**(`find-turns.js`). 한 차례는 `TURN_MS`(20 ms)다: `render`가
  같은 스레드를 쓰고 50 ms에서 끊기므로 그 절반 아래다. 첫 차례는 입력의 처리기 안에서 돌고 나머지는 0 ms 타이머로
  간다. 새 입력은 앞 찾기를 버린다. 결과는 `MATCH_LIMIT`(10,000)까지 센다. `exec` 한 번은 나눌 수 없어 되돌아가기가
  터지는 식은 그 단계가 약 0.5초에서 끊기고 그 자리에서 멈춘다(`catch`·`finally`도 돌지 않는다). 그래서 차례마다
  먼저 `WATCH_MS`(1,000 ms) 감시 타이머를 걸고 차례가 끝나면 취소한다. 끊긴 단계 앞에 건 타이머는 울리므로
  (`herdr-mod-platform.md`), 감시가 울리면 그 찾기를 `slow`("검색이 너무 오래 걸립니다")로 멈춘다. 끊긴 식의 열쇠(식,
  플래그, 단어 선택지)는 호스트의 찾기 기억(`slow`)에 모으고, 그 호스트가 사는 동안 어느 막대도 같은 열쇠를 다시
  돌리지 않는다: 고친 뒤의 다시 세기, 막대를 닫았다 연 찾기, 찾기 글을 바꿨다 되돌린 찾기, 다른 탭의 찾기와 다시
  세기 모두다. 돌릴 때마다 모든 mod가 0.5초씩 멈추고, 지우는 사건(다른 식의 찾기)을 두면 그 사건이 어느 탭에서 오는지까지
  따져야 한다. 다른 찾기 글이나 선택지는 다른 열쇠라 돈다. 기억은 최근 `SLOW_KEPT`(32)개까지다. 감시가 오지 않는
  경우를 위해, 열린 차례가 남은 채로 온 다음 찾기도 같이 본다. 처음 한 번의 멈춤은 막지 못한다(7절). 지난 찾기의
  결과는 원문, 찾기 글, 선택지 셋이 그 찾기 때와 같을 때만 다시 쓴다(`foundHolds`). 호스트가 다음 차례의 타이머를
  거절한 찾기는 결과, 칠, 지금 결과, 눈금을 남기지 않아(개수는 그때까지 센 것) 다음 입력이 다시 찾는다. 렌더링에서는
  거절을 그 문서의 끝 상태(결과 없음)로 적어, 그리기가 같은 찾기를 다시 시작해 동기 재귀가 되지 않게 한다.
- **바꾸기는 치기와 같은 길로 간다**(`file-view.js` `put`). `set_selected_range` 뒤 `replace` 한 번이라 되돌리기도
  한 번이고, 편집기의 change가 수정 표시, 초안, 미리보기 탭 고정, 마크다운 다시 그리기를 한다. 색 있는 편집기의
  `replace`는 토막이 작아도 편집기 전체를 다시 칠해 100 KB에서 0.5초를 넘을 수 있고, 그 뒤의 JS는 같은 단계에서 끊길
  수 있다(`herdr-mod-platform.md`). 그래서 `replace`를 단계의 맨 나중에 두고, change가 오지 않았을 때 편집으로
  받아들이기와 다시 찾기는 그 앞에 걸어 둔 0 ms 타이머가 한다. 호스트가 그 타이머를 거절하면 바꾸지 않는다: `replace`
  뒤에서 끊기면 편집을 받아들일 길도, 깃발을 내릴 길도 없기 때문이고, 다음 누름이 다시 한다. 바꾸기 한 번은 선택이
  결과 하나와 꼭 같을 때만 바꾸고 다음 결과로 가며, 아니면 바꾸지 않고 다음 결과로만 간다. 넣기 직전에 지금 글이 찾기
  시작 때의 글과 다르면(change가 아직 오지 않은 편집) 바꾸지 않고 다시 센다. 센 결과(`MATCH_LIMIT`) 뒤의 선택은
  결과여도 바꾸지 않고 다음 결과(처음)로만 간다: 결과인지 보려면 그 자리에서 식을 다시 돌려야 하고, 느린 식은 맞지
  않는 자리에서도 뒤의 글까지 돌아 그 한 번이 모든 mod를 멈춘다(7절). 바꾸기 줄은 보기가 편집할 때(`features.edit`)만
  보인다(`replaceShown`): `readonly` 편집기도 `replace`로 글이 바뀌므로 편집기의 readonly에 기대지 않는다.
- **모두 바꾸기는 토막 하나다**(`find-query.js` `replaceAllSpan`). 상한 없이 끝까지 찾은 뒤 첫 결과의 시작부터
  마지막 결과의 끝까지 한 토막을 한 번에 바꾼다. 토막 글 만들기도 찾기와 같은 감시받는 차례에서 나눠 한다
  (`spanPieces`): 긴 글을 만드는 바꿀 글은 그것만으로 단계를 넘길 수 있다. 거기서 끊기면 `slow`로 멈추고 아무것도 바꾸지
  않으며, 같은 바꿀 글은 다시 만들지 않지만 그 식의 세기는 그대로 돈다. 그 바꿀 글은 친 그대로(`replacementText`)
  열쇠에 둔다: 읽은 토큰을 직렬화하면 수십만 자 바꿀 글에서 감시를 걸기 전에 그만큼 더 멈춘다. `replace` 한 번의 값이 토막 크기와 상관없이 편집기 전체 다시
  칠하기라, 결과마다 부르면 결과 수만큼 멈춘다. cmd+Z 한 번에 모두 돌아오고, 묻지 않는다. 찾는 동안 글이 바뀌었으면
  (찾기 시작 때의 글과 넣기 직전의 글이 다르면) 결과 자리가 옛 글의 것이라 아무것도 바꾸지 않고 다시 센다. 알림은
  없다(7절).
- **찾기 막대의 기억은 막대를 여는 사본이 쥔다**(`file-view.js` `newFindMemory`). 찾기 글, 바꿀 글, 선택지를 편집기
  pane은 사본이 사는 동안 그 pane의 모든 파일 탭이 함께, 파일 팝업은 열린 동안(링크로 옮겨 간 파일 포함) 기억한다.
  막대가 닫혀도 남아야 다음·이전 키가 마지막 찾기 글로 걸을 수 있다. 앱 홈에 쓰지 않아 다시 켜면 처음부터다.
  막대는 열 때 기억의 값을 복사해 시작하고(`find.options`, `find.replacement`), 열린 동안은 제 값만 읽는다. 막대에서
  바꾼 값은 기억에 적어 다음에 여는 막대가 이어받지만, 다른 탭에 이미 열린 막대는 따라오지 않는다. 열린 막대끼리
  나누면 다른 탭이 이 막대의 진행 중 찾기를 바꿔, 시작할 때와 다른 선택지로 바꾸거나(이전 결과에 없는 묶음을 새
  정규식 설정으로 읽어 빈 글로 바꾸는 것까지) 보이는 개수와 다른 수를 바꾼다. 그 경우를 하나씩 막는 대신 나눔을 끊었다.
- **줄 보기의 찾기**(`code-rows.js`). 줄이 보이는 글(`source`: 20,000줄·400,000자에서 잘렸으면 그 앞까지)에서 찾는다.
  결과는 줄 위에 같은 글을 투명한 글자색으로 깐 층 하나씩으로 칠해, 칠이 그 글자가 그려지는 자리에 온다. 칸은 탭을
  펼친 열로 센다(`expandTabs`와 같은 규칙). 한 번 그릴 때의 칠은 `FIND_PAINTS`(600)까지이고 그리는 줄이 나눠 쓴다:
  한 글자 찾기가 빽빽한 줄에서 칠을 수천 개 만들면 `render` 50 ms를 넘는다. 개수·눈금·지금 결과는 그 상한과 상관없다.
  아스키 밖 글자가 있는 줄은 색 조각을 겹치지 못하고 나란히 그려(`painted`) 글자가 칸보다 조금씩 오른쪽에 있으므로 칠이
  몇 칸 어긋날 수 있다. 결과의 열은 줄마다 `show`에서 한 번 적어 둔 탭 자리(`tabStops`)에서 찾아 세므로, 긴 한 줄의 긴
  결과도 보이는 칸만큼의 값만 든다. 줄의 결과는 보이는 왼쪽 열을 원문 자리로 바꿔(`offsetAt`) 그와 겹치는 첫 결과부터
  본다: 화면 왼쪽 밖에 결과가 수천 개인 줄도 그 값이 들지 않는다. 지금 결과의 줄은 표시하고 가운데로, 옆으로도
  굴린다(`leftFor`). 찾기의 줄 표시(`findMark`)와 아직 하지 않은 스크롤 예약(`aimByFind`)은 링크로 옮긴 줄의
  표시(`lineMark`)와 따로 두어, 막대를 닫으면 찾기 것만 지운다(`clearFound`). 그리는 표시는 찾기 것이 있으면 그것,
  없으면 링크 것이다. 내용을 다시 읽어 줄이 새로
  생기면 막대가 닫힌다(`setContent`). 큰 미리보기에서 바꾸기 키는 탭을 고정해 줄을 편집기로 바꾸고, 미리 건 0 ms
  타이머에서 바꾸기 줄과 함께 막대를 연다(`replaceFromRows`): 편집기 만들기가 단계 한도를 넘으면 그 뒤의 JS가 끊기기
  때문이다. 찾기 글과 선택지는 줄 보기 막대의 것을 누를 때 적어 넘기고(막대가 닫혔으면 기억의 것), 지금 결과는 그
  찾기 글·선택지로 찾은 것이고 편집기의 같은 자리 글이 같을 때만 선택으로 넘긴다. 공유 기억을 그대로 쓰면 다른 탭이
  그사이 친 글이 들어온다.
- **줄 변경 계산은 core 하나다**(`core/domain/line-changes.js`). 변경 눈금, 다음·이전 변경, 줄 롤백, 그리고 디스크
  변경 뒤 커서를 옮기는 `file-edit.js` `carried`가 같은 `sameRuns`(Myers, 단계 상한 `DIFF_STEPS` 80,000)를 쓴다.
  따로 두면 표면마다 다른 줄을 바뀐 줄로 본다. `lineChanges(base, text)`는 범위 `{ kind, start, end, baseStart,
  baseEnd }`를 준다: `added`, `deleted`(`start === end`, 그 뒤 줄이 품는다), `modified`, `whitespace`(양쪽 줄을
  공백 없이 이으면 같다). 견주기 전 양쪽 줄 끝의 `\r` 하나를 뗀다: `core.autocrlf` 저장소에서 HEAD의 blob은 LF,
  작업 파일은 CRLF라 그대로 견주면 모든 줄이 바뀐다. 마지막 줄바꿈은 줄을 만들지 않는다. 그래서 줄 끝만, 또는
  마지막 줄바꿈만 바꾼 변경은 보이지 않는다(7절). 위아래의 같은 줄은 먼저 빼고 가운데만 diff하므로 긴 파일의 흔한
  변경은 상한에서 멀다. 상한을 넘으면 `null`이고 눈금을 그리지 않는다: 거친 표시는 틀린 줄을 가리킨다.
  `nextChange`·`prevChange`는 끝에서 `null`이라 넘어가지 않는다. `rollbackEdit`는 `[from, to]` 줄에 닿는 범위
  모두를 편집 하나 `{ from, to, text }`로 만들고, 넣는 base 줄의 줄 끝은 지금 글의 첫 줄 끝을 따른다: CRLF 글에
  LF base를 그대로 넣으면 줄 끝이 섞이고, 편집기는 `\r\n`을 바꾸지 않는다(`herdr-mod-platform.md`). 편집이 줄바꿈 없는
  마지막 줄에 닿으면 결과도 마지막 줄바꿈이 없다. 다만 결과의 마지막 줄이 빈 줄이면 줄바꿈을 남긴다: 줄바꿈 없는 빈
  마지막 줄은 줄이 아니다. 줄 끝에서 떼는 `\r`은 하나뿐이라, 끝에 `\r`이 글자로 붙은 줄(`x\r\r\n`)은 넣거나 남길 때
  그 `\r` 뒤에 줄 끝을 하나 더 둔다: LF 글에서도 그 줄은 `\r\n`으로 넣는다. 빈 글은 지킬 마지막 줄바꿈이 없어 base의
  것을 따른다. 편집기는 `\r\n` 가운데의 선택 경계를 `\r` 앞으로 옮기므로(`herdr-mod-platform.md`) 편집의 `from`·`to`는
  그 가운데에 두지 않는다: 그 자리면 `\r\n` 전체를 고르고 남을 쪽을 넣는 글에 다시 붙인다.
- **HEAD의 글은 상태로 가른다**(`core/app/head-file.js` `readHeadFile`). `text`, `none`(HEAD에 그 경로가 없음:
  새 파일, `git mv`의 새 이름, 폴더, 심볼릭 링크, submodule), `converted`(그 경로에 `ident`, `filter`(Git LFS 포함), `working-tree-encoding` 속성이
  있다. 작업 폴더의 `.gitattributes`와 HEAD가 가진 것(`check-attr --source`) 가운데 하나라도 주면 그렇다: 디스크의
  파일은 HEAD의 규칙으로 checkout됐을 수 있다. checkout이 blob과 다른 글을 쓰므로 blob은 견줄 base도 롤백할 글도 아니다. smudge 필터를 돌려 보는 길은
  네트워크나 다른 프로그램을 부를 수 있어 쓰지 않고, 이 컴퓨터에 드라이버가 없어도 속성이 있으면 `converted`다.
  `text`·`eol`은 줄 끝만 바꾸므로 `text`다), `binary`, `notUtf8`(U+FFFD가 있다: UTF-8이 아닌
  바이트가 그 표시로 바뀌어 HEAD의 바이트와 다를 수 있고, 표시 자체를 가진 파일과 가를 수 없다. 디스크 파일의
  `notUtf8`과 같은 규칙), `large`, `unfetched`(부분 클론이 아직 받지 않은 blob이나 그 위 폴더의 `.gitattributes`), `nocommit`, `outside`,
  `failed`는 호출자의 다음 동작이 다르므로 서로 다른 값이다. 먼저 `rev-parse HEAD`로 커밋을 읽고, 그 커밋의
  `ls-tree -z -l`로 항목과 그 위 폴더마다의 `.gitattributes`의 종류와 크기를 보고(`unfetched`는 여기서 끝난다: 커밋의 규칙을 물으면 git이 없는 규칙 파일을
  내려받고, 막으면 규칙이 없는 것처럼 답한다) `check-attr`로 세 속성을 본 뒤 blob만 `cat-file`로 읽는다: `HEAD:path`만 물으면 없는 경로를
  git의 말로만 가를 수 있고, 그 말은 사람의 언어로 번역돼 나온다. 저장소 밖도 같은 까닭으로 `ASK_IN_C`로 가른다.
  상한보다 훨씬 큰 blob은 읽지 않고 크기로 `large`다. `--source`를 모르는 git(2.40 앞)은 사용법 오류(129)로 끝나므로
  작업 폴더의 규칙만으로 가른다. 이름이 `unset`인 필터는 `check-attr`이 끈 필터와 같게 적어, 그 값일 때만 pathspec
  `attr:filter=unset`으로 한 번 더 묻는다. `ls-tree`와 `cat-file`은 `GIT_NO_LAZY_FETCH`로 부른다: 배경 읽기가
  네트워크를 쓰거나 저장소에 쓰지 않게. `ls-tree`가 준 이름은 깊이와 `.gitattributes`인지만 견준다: 글자 그대로 물었으므로 그것으로
  파일이 가려지고, macOS의 git은 낱자로 나눠 적은 이름(NFD)을 합쳐서 돌려준다.
- **HEAD 감시는 저장소마다 하나이고 폴더 감시를 더하지 않는다**(`adapters/out/head-watch.js`). 편집기 pane에는
  HEAD가 바뀌었다는 신호가 없다: bus "changed"는 Workbench 자신의 쓰기 뒤에만 오고, 파일이 있는 폴더의 감시는
  `.git`을 보지 않는다. 모든 mod를 합쳐 기다릴 수 있는 폴더는 64개라 감시를 하나 더 걸지 않고, `rev-parse HEAD`를
  그 저장소의 파일을 열 때, bus "changed" 때, 그 저장소의 눈금이 보이는 동안 10초(`POLL`, VCS widget과 같은 주기)마다
  읽는다. 커밋 id가 바뀌면 듣는 쪽마다 알리고, 그 파일의 HEAD 글을 다시 읽는다. 대가로 터미널의 커밋은 최대 10초
  늦게 보인다. 감시는 사본 하나가 쥔다(`makeHeadWatches`): 사본끼리 모듈 변수로 아무것도 넘기지 않는다(3절
  "사본과 상태"). 다른 기계의 space는 `makeGit(exec, on)`으로 같은 길을 가고, 10초 읽기는 `exec` 하나다.
  bus "changed"가 저장소 root를 가지면 그 root의 감시만(기계는 이벤트에 없어 모든 기계의 같은 root) 읽고, root가
  없으면(놓친 이벤트) 모두 읽는다: 한 저장소의 스테이징이 다른 저장소의 숨은 탭까지 git을 부르지 않게. 커밋이 바뀌면
  그 저장소의 탭이 모두 HEAD 글을 함께 읽으므로, pane은 기계마다 실행기 하나를 탭들에 나눠 준다(`editor-pane.js`
  `gitOf`): 탭마다 새 실행기면 `PARALLEL` 줄을 서지 않아 Herdr의 `exec` 한도에서 거절되고, 기다릴 자기 실행도
  없다(3절). HEAD가 옮긴 뒤 HEAD 글 읽기가 실패하면 `retry()`로 듣는 쪽이 아는 커밋을 지워, 다음에 되는 HEAD 읽기가
  같은 커밋을 말해도 다시 알린다: 감시는 커밋이 바뀐 것만 알리므로 그러지 않으면 다음 커밋까지 눈금이 없다. 거꾸로
  HEAD 글을 읽을 때마다(줄 롤백의 `current`, 디스크 다시 읽기의 `reread`처럼 감시 밖에서 읽은 것도) 그 커밋을
  `know(hash)`로 듣는 쪽에 알린다: 감시가 마지막에 본 커밋으로 HEAD가 돌아오면 그러지 않고는 알리지 않아, 눈금이
  다른 커밋에 머문다. Herdr가 HEAD 글을 다시 읽는 작업을 거절해도 `retry()`로 다음 HEAD 읽기에 맡기고, 진행 중이던
  읽기는 버리지 않는다(`change-track.js` `readAgain`). 저장소 찾기(`rev-parse --show-toplevel`)가 git 실패로 끝나거나 Herdr가 그 작업(`cx.spawn`)을
  한도로 거절하면 "저장소 밖"과 달리 보기가 보이는 동안 10초(`POLL`)마다 다시 찾는다. 입력마다 다시 찾지는 않는다.
  다시 찾기도 아래 감시의 그려짐 규칙을 따른다: pane의 감시 묶음이 주는 `pace`(`head-watch.js`)가 같은 판정(`due`·
  `owe`)으로 타이머를 걸어, 가려진 pane은 원격 git을 부르지 않다가 다시 그려지면 한 번 찾는다.
  "보인다"는 활성 탭이고 그 몸이 눈금을 그리는 표면(코드 보기, 원문, 줄 보기)일 때다(`file-view.js` `aimChanges`):
  마크다운·svg 렌더링은 원문 편집기를 쥐고 있어도 눈금을 그리지 않으므로 git을 처음부터 부르지 않고(원문을 처음 보일
  때 저장소와 HEAD 글을 읽는다), 원문에서 렌더링으로 바꾸면 10초 읽기를 멈춘다. 원문을 보일 때마다 다시 센다: 렌더링의
  체크박스는 `change` 없이 원문 글을 바꾼다. 파일이 지워지거나 읽을 수 없어 안내 화면이 되어도 멈춘다. 활성 탭은 pane 안의 것이라 pane이 다른 Herdr 탭 뒤에 가려져도 그대로다. 그래서 감시도 "가려진 탭은
  읽지 않는다"와 같은 꼴을 따른다: pane의 `render`가 `drawn(cx)`로 그려졌다고 알리고, 마지막 타이머 뒤 그려지지
  않은 감시의 타이머는 읽지 않고 멈춘다. 다시 그려지면 0 ms 타이머에서 한 번 읽고 타이머가 다시 돈다. Herdr가 다음
  타이머를 거절해도 읽기를 빚진 것으로 두어, 다음 그리기에서 한 번 읽고 타이머를 다시 건다. 타이머의
  읽기는 `cx.notify()`로 끝나, 보이는 pane은 다음 타이머 전에 다시 그려진다. 감시와 눈금의 타이머·작업은 모두 그것을
  원하는 호출의 cx로 건다(Herdr 안내: cx는 제 콜백 안에서만 쓴다). bus의 poke는 사본마다 bus를
  받는 작업(`main.js` `withBus`)이 pane의 `event`에 넘기는 그 작업의 cx로 한다. 그 작업은 사본이 사는 동안 끝나지 않는
  작업이라, poke를 위해 사본마다 작업 자리(runtime 하나에 1,024개, 모든 mod가 함께 씀)를 하나 더 쥐지 않는다.
- **git이 디스크의 보통 파일로 아는 파일에만 눈금이 있다**(`file-git.js` `workTreeFile`). HEAD에는 보통 파일이고
  디스크에서 링크로 바뀐 파일은 편집기가 링크 대상의 글을 보이므로, HEAD 글과 견주면 상관없는 줄을 바꾼 줄로
  보이고 롤백은 대상 파일에 HEAD 글을 넣는다. `git diff-index`는 git이 추적하는 것을 말할 뿐 디스크의 경로를 직접
  보지 않는다: 인덱스에서 뺀 경로(`git rm --cached`)는 디스크에 무엇이 있든 모드 `000000`이고, `skip-worktree`·
  `assume-unchanged` 경로는 디스크를 보지 않아 링크여도 아무것도 나오지 않는다. 그래서 거꾸로 묻는다: `ls-files -v`
  표시가 `H`(인덱스에 있고 디스크를 본다)이고 HEAD 글을 읽은 커밋에 대한 `diff-index`가 그 경로를 작업 트리 쪽
  모드 `100644`·`100755`로 내거나 아예 내지 않을 때만 base를 둔다. 디스크에서 지운 파일도 여기서 빠진다. 가를 수
  없는 경우를 끄는 쪽으로 두는 것은 틀린 눈금은 보기의 문제지만 틀린 줄 롤백은 글을 망치기 때문이다. git을 두 번
  더 부르는 값은 HEAD 글을 읽을 때와 롤백 키에서만 든다. 디스크에서 다시 읽은 글이 바뀌었거나, 글이 같아도
  경로가 파일·링크·없음 사이에서 바뀌었으면(`file-view.js` `load`) HEAD 글과 종류를 다시 읽는다(`reread`). 링크인지는
  `file-probe.js`가 크기·시각과 함께 알린다: 파일을 옮기고 그 자리에 링크를 두면 크기도 시각도 같다. 지금 글이 편집
  상한(`EDIT_CHARS`)을 넘거나 NUL을 가지면 견주지 않는다: HEAD 쪽 상한만으로는 커진 작업 파일을 줄 배열로 나누는
  일이 Myers 상한보다 먼저 들고, NUL이 있는 글은 HEAD 쪽 바이너리처럼 되돌릴 줄이 아니다.
- **변경 눈금은 찾기 눈금 띠의 왼쪽 반에, 찾기 눈금보다 먼저 그린다**(`change-marks.js` `changeMarks`,
  `code-rows.js` `changeMark`, `change-colors.js`). 편집기에 줄 장식·gutter·보이는 줄 범위가 없어 그릴 곳은
  스크롤바 위의 절대 위치 상자뿐이다. 높이를 찾기와 같은 500 구간(`MARK_SLICES`)으로 나누고, 범위는 그 줄이 닿는
  구간을 모두 덮으며, 같은 종류로 그릴 이웃 구간은 눈금 하나로 잇는다. 그래서 눈금은 구간 수를 넘지 않고, 긴 범위는
  구간마다 하나가 아니라 긴 눈금 하나다. 한 구간에 여러 종류가 있으면 modified, added, whitespace, deleted 순서의
  첫 것으로 그린다. 삭제는 높이 0이고 그릴 때 최소 높이(2 px)를 받는다. 색은 `CHANGE_COLORS` 한 표(added `ansi2`,
  modified `ansi4`, deleted `muted`는 Git 화면의 파일 상태 색, whitespace `ansi3`)에서만 읽는다. 찾기 눈금이 뒤에
  그려져 만나는 곳에서 위에 온다. 마우스 처리를 달지 않아 누르기는 밑의 편집기가 받는다: 스크롤바가 보이는
  동안(휠로 스크롤한 직후)은 스크롤바가 받아 끌면 스크롤되고, 사라진 뒤에는 편집기의 다른 곳처럼 글이 선택된다.
- **세는 때는 입력이 멈춘 뒤다.** 편집기의 `change`는 바뀐 범위를 주지 않고, 조합 중인 한글은 `value()`에
  들어가도 `change`도 blur의 `change`도 오지 않는다(`herdr-mod-platform.md`). 그래서 입력이 300 ms 멈춘 뒤,
  편집기 blur, 디스크에서 다시 읽은 뒤, HEAD 글을 새로 받은 뒤에 글 전체로 다시 센다. `value()`는 400 KB에서도
  0~2 ms다. 큰 Preview tab의 줄 보기는 고칠 수 없어 디스크 글로 열 때와 HEAD가 바뀔 때만 센다. 글 전체로 세되
  줄 보기가 그리는 줄(`codeLines`의 줄·글자 상한)까지만 긋는다(`change-marks.js` `rangesWithin`): 그 밖의 범위는
  빼고 걸친 범위는 끝을 자른다. 편집기로 바뀌면(고정) 같은 `ChangeTrack`가 git을 다시 읽지 않고 편집기 글로 센다.
- **변경 키는 누를 때 지금 글로 다시 센다**(`file-view.js` `changesNow`). 다음·이전 변경(`ctrl-alt-shift-down`·
  `ctrl-alt-shift-up`, 모든 플랫폼)과 줄 롤백(macOS `cmd-alt-z`, Windows·Linux `ctrl-alt-z`)은 찾기 키와 같은 표
  (`editor-keys.js` `FIND_KEYS`)로 편집기 문맥에 묶는다. 찾기 막대의 입력칸도 같은 문맥이라 줄 롤백은 막대가 받아
  버린다(`file-view.js` `render`): 다른 칸에 입력하는 사이 파일의 줄이 바뀌지 않게. 300 ms 타이머를 기다리면 방금 친 줄을 건너뛰거나 옛 범위를
  되돌리므로, 키를 받으면 `value()`로 먼저 센다. 다음·이전은 캐럿 줄에서 `nextChange`·`prevChange`의 범위 첫 줄
  앞에 커서를 두고(마지막 줄 뒤 삭제는 글 끝), 없으면 그대로다. 줄바꿈 없는 마지막 줄의 끝은 그 줄이자 마지막 줄 뒤
  삭제의 자리라, 그 삭제가 있을 때 거기서 누른 이전 변경은 마지막 줄 다음 줄에서 센다: 마지막 줄 앞의 삭제에 양쪽으로
  닿는다. 줄 롤백은 선택의 첫 줄부터 끝 줄까지 닿는 범위를
  `rollbackEdit`로 한 편집에 담아 `set_selected_range` 뒤 `replace` 한 번이라 되돌리기 한 번으로 돌아온다. 선택이
  줄 맨 앞에서 끝나면 그 줄은 빼고 센다(줄 단위로 고른 선택이 다음 줄까지 되돌리지 않게). 편집하지 않는 보기, 팝업,
  눈금이 없는 파일, 편집기가 없는 줄 보기와 렌더링에서는 아무것도 하지 않는다.
- **줄 롤백은 넣기 전에 파일 종류와 변환 속성을 읽고, HEAD를 마지막에 읽는다**(`change-track.js` `current`). 눈금은 다음 HEAD 읽기까지 옛 커밋에
  견줘도 되지만, 롤백은 글을 바꾼다: 터미널에서 커밋한 직후 누르면 새 커밋에서는 깨끗한 줄을 옛 커밋의 글로 되돌린다.
  그래서 디스크의 파일 종류(`ls-files`, base 커밋에 대한 `diff-index`)와 변환 속성(`head-file.js` `checkoutConverts`,
  `readHeadFile`의 `converted`와 같은 판정)과 파일의 저장소를 먼저 읽고 `rev-parse HEAD`를 마지막에 읽는다. HEAD를 먼저 읽으면 뒤의
  읽기를 기다리는 사이 들어온 커밋을 못 보고 막 커밋한 줄을 옛 글로 덮는다. `.gitattributes`는 HEAD·바이트·모드가
  그대로여도 바뀔 수 있어 누를 때마다 다시 본다. HEAD가 base를 읽은 커밋이 아니거나, 보통 파일이 아니거나, 변환되는
  파일이면 base를 다시 읽고(변환되면 눈금이 꺼진다) 이번 키는 아무것도 하지 않는다. base는 한 기계의 것이라, space가 보이는 기계가 base를 읽은 기계(`on`)와
  다르거나 목록에 없으면 키를 받을 때(`changesNow`)와 HEAD를 읽은 뒤 모두 거절하고, 눈금이 그 기계를 따른다. 편집기의
  글도 한 기계의 것이다: 새 기계의 디스크 읽기가 끝날 때까지, 그리고 저장하지 않은 수정이 그 디스크의 글과 부딪쳐 남아 있는
  동안 편집기에는 앞 기계의 글이 있으므로, 글의 기계(`textOn`)가 보이는 기계와 같아질 때까지 눈금을 비우고 키를
  거절한다(`onTrack`). 읽은 글이 같아 편집기가 그대로여도 그때 다시
  센다(`load`). 읽는 동안 space가 다른 기계로 갔으면 그 답은 버리고 다시 읽는다: 그 기계의 글이 여기서 고치던 글과
  같으면 저장하지 않은 수정을 저장된 것으로 본다. 파일의 저장소를 다시 찾는 것은 파일의 폴더가 따로 저장소가 되었으면 바깥 저장소의 줄을 넣지
  않고 새 저장소에서 다시 따라가려는 것이다. 다시 읽은 base로 바로 넣지 않는 것은 사람이 보지 못한 눈금으로 글을 바꾸지 않으려는
  것이다. 읽는 동안 글·선택·편집기·base가 바뀌었어도 넣지 않는다. 넣을 때는 찾기 막대의 바꾸기(`put`)처럼 다음
  단계의 `edited` 타이머를 먼저 걸고, 거절되면 선택도 바꾸지 않는다: 편집기가 `replace`에 `change`를 주지 않으면
  그 타이머만이 편집을 저장할 수정으로 옮긴다.
- **편집기를 만든 단계에서는 세지 않는다**(`file-view.js` `showFilled`). 색 있는 큰 편집기를 만드는 일이 단계 한도를
  넘기면 그 뒤의 JS가 끊기므로(`herdr-mod-platform.md`), 커서 자리와 변경 세기를 함께 다음 단계의 타이머로 넘기고
  그 타이머는 편집기를 만들기 전에 건다. 타이머가 거절되면 그 단계에서 한다.
- **비용.** 줄 diff는 앱 엔진(`herdr-app check`)에서 1만 줄(약 448,000자) 글의 바뀐 줄 1·100개에 7·35 ms, 5,000개는
  상한에 걸려 46 ms 뒤 `null`이었다(부하 loadavg 12~14). 눈금은 구간 수까지라 변경 500개와 찾기 501개를 함께 그려도
  실제 창의 `render`가 5~9 ms였고, 렌더 예산 `change-rows` 장면이 같은 수를 잰다. 파일 하나가 HEAD 글을 쥐는 동안
  1 MiB 파일이면 힙 약 2 MB를 쓴다. 모든 mod가 힙 하나를 함께 쓰므로 탭을 닫거나 다른 파일로 바뀌면 놓는다.
- **`cmd-w`는 묶지 않는다.** `keys.json` `global`의 `cmd-w`(Herdr의 탭 닫기)는 `cx.bind_keys`에도
  `mod:` 구역에도 오지 않는다(`herdr-mod-platform.md`). 그래서 `cmd-w`는 편집기를 포함해 어디서나 Herdr 탭을
  닫는다. `editor` 열쇠가 있는 편집기 pane(mod가 Files·파일 팝업·링크로 연 pane)에서 이미 초안으로 쓴 저장하지
  않은 글은 초안 한도(UTF-16 단위 400,000, 이모지 하나는 둘. 초안 파일 1 MiB) 안이면 디스크에 남고, 닫힌 pane의
  파일을 그런 다른 편집기 pane에서 열면 '되살리기' 띠로 돌아온다. 닫힐 때의 마지막 쓰기는 Herdr가 주는 250 ms
  안에 끝나야 하므로 마지막 몇 초의 입력은 잃을 수 있다. 저절로 돌아오지는 않는다(아래). props에 `file`만 넣어 연
  pane은 열쇠가 없어(`editor-start.js` `editorKeyOf`) 초안을 쓰지도 찾지도 않는다. 파일 탭은 ×와 탭 오른쪽 클릭
  메뉴로 닫는다.
- **저장 안 한 글은 초안으로 남긴다**(`drafts.js`, `draft-store.js`). Herdr의 mod는 pane이나 Herdr 탭이 닫히는 것을
  묻거나 막을 수 없으므로, 치기를 멈추고 1초 뒤, 길어도 첫 입력 5초 뒤에 앱 홈 `data/workbench/drafts/`에 쓴다.
  저장, 저장 안 함, 디스크에서 다시 읽기가 지운다. UTF-16 단위 400,000(`DRAFT_CHARS`, 편집기 자신의 한도)을 넘는 글과, 초안
  파일이 `readTextFile`이 읽는 1 MiB(`DRAFT_BYTES`, 글을 감싼 기록까지)를 넘을 글은 쓰지 않고 머리줄 상태가 그렇다고
  말한다(`draftStatus`).
- **의심되면 남긴다.** pane은 자기가 확실히 아는 초안 파일만 지우고, 나머지는 30일 청소까지 디스크에 둔다. 대가로
  지우지 못한 초안이 드물게 다시 제안된다. 규칙은 이렇다.
  - 초안 파일 이름은 다시 쓰지 않는다: `<파일 열쇠>.<쓴 시각 ms>-<줄 id>-<순번>.json`(숨기면 `.hidden.json`). 줄
    id는 탭의 쓰기 줄(`DraftLine`)마다 만든 시각(ms)과 무작위 8자로 짓고, 한 번 불러온 mod 안에서는 만든 시각을
    앞선 줄보다 늘 크게 잡는다(`LineIds`). 그래서 같은 pane·파일의 두 줄이 겹치지 않고, 한 번 읽은 이름은 언제나
    그 쓰기 하나를 뜻한다. 가장 새 초안은 시각, 그다음 순번으로 가린다. 한 줄의 쓰기 시각은 시계가 뒤로 가도
    앞선 쓰기보다 작아지지 않아, 줄 안의 가장 새 초안은 순번이 가장 큰 것이다. pane 자신의 읽기는 표시·숨김
    초안을 합쳐 가장 새 것을 고르고(`ownDraftsOf`), 고아 제안만 숨김을 뺀다.
  - 지울 수 있는 이름(`knows`): 이 줄이 쓴 것, 탭에 보여 준 것, 디스크 글과 같아 "same"으로 본 것, 그리고 그
    셋과 같은 줄 id에서 순번이 작은 것. 쓰기마다 새 이름으로 쓴 뒤 아는 앞선 이름을 지우고, 지우지 못한 이름은 다음
    쓰기·버리기에서 다시 지운다.
  - 목록·읽기·지우기·이름 바꾸기는 "없음"과 "실패"를 가른다: 폴더가 확실히 없을 때만 없음이고, 들어가거나 나열할
    수 없는 폴더(권한 0111·0000)는 실패다(`GONE`, `ls`). 초안 읽기 실패는 초안 없음과 다르다(`draftStep`): 그 탭은
    원본 파일이 그대로여도 읽을 때마다 파일 전체를 다시 읽고 초안을 다시 본다(`probeFor`). 원본 파일을 읽지 못한
    읽기(원격 단절 포함)도 첫 찾기를 실패로 끝낸다. 쓰기는 새 이름이라 목록 없이 한다: 폴더 만들기, 쓰기, 목록,
    아는 이름 지우기 순이고, 목록이 실패하면 지우기만 미룬다. 초안 폴더 전체 목록(고아 찾기, 30일 청소)이 pane
    폴더 하나라도 들여다보지 못하면 다 본 것으로 치지 않는다(`PARTIAL`, `listedWhole`).
  - 보지 않은 탭은 pane이 시작할 때 한 번 나열한 자기 초안 폴더로 안다(`listDraftKeys`, `mayHoldDraft`). 초안이
    있거나, 나열이 실패했거나 아직 답이 없으면 저장하지 않은 탭으로 친다(`tabUnsaved`): 닫을 때 묻고, 미리보기 자리를
    내주지 않는다. 닫을 탭은 누른 순간에 정해지고 닫기 때 디스크를 다시 보지 않는다. 묻는 띠는 그 탭이 첫 초안
    읽기를 끝내기 전에는 취소만 받고(`answerable`), 읽어 보니 깨끗하면 묻지 않고 닫는다. 첫 찾기가 실패한 뒤의
    다시 찾기에서 깨끗해져도 같다(`lookTold`). 읽지 못했으면 저장·저장 안 함은 보이는 편집에만 적용되고, 읽지 못한
    초안은 남는다.
  - 닫기는 초안 지우기를 기다리지 않는다. 저장이 성공하면 탭을 바로 닫고 지우기는 뒤에서 한다. 저장 안 함도 아는
    이름 지우기를 맡기고 바로 닫는다. 지우기가 실패한 초안은 다음에 그 파일을 열 때 다시 나오고, 저장한 글과 같은
    초안이면 그 읽기에서 "same"으로 지워진다. 답한 뒤 다시 친 글이 있으면 닫지 않는다.
  - pane의 close 훅은 앞선 쓰기를 기다리지 않는다: 디스크에 닿았다고 확인되지 않은 편집이 있으면 그 줄의 다음
    순번으로 바로 쓰고 아무것도 지우지 않는다(`DraftLine` `last`, `lastWrite`). 그 줄에서 차례를 기다리던 단계와
    그 뒤에 맡긴 쓰기·버리기는 건너뛴다. 진행 중이던 앞선 쓰기는 순번이 작고 시각이 늦지 않아 그 위로 읽히지
    않고, 다음 실행의 쓰기가 같은 줄의 것으로 지운다. 마지막 쓰기를 건너뛰는 것은 지금 편집과 같은 글이 디스크에
    남아 있다고 확실할 때뿐이고, 줄에 쓰기나 버리기를 맡기는 순간 그 확인은 무효다(`Landed`).
  - 저장 중에 읽기 전 글로 되돌린 편집은 그 저장이 끝나고 디스크를 확인할 때까지 남는다: 그사이 같은 본문을 다시
    읽어도 지우지 않고(`diskRead`), 외부 수정으로 거절된 저장은 실제 디스크 글에 맞서 충돌로 남긴다(`overtaken`).
- **복원과 고아 초안.** 복원 목록은 읽기 실패와 빈 저장소를 갈라 실패면 덮어쓰지 않고
  (`readStored`), 쓰기가 성공한 뒤에만 마지막 값을 바꾼다(`keepRestore`). 초안과 탭 목록은 pane의 `editor` 열쇠 아래에 두어, 다시 켠 pane이 탭·보이던 탭·커서 줄(`localStorage`의
  `editor-tabs`)과 함께 되살린다. 이번 실행에 열린 pane의 열쇠는 `workbench.editors`에 적어, 닫힌 pane의 초안만
  같은 파일을 연 다른 pane이 띠로 내놓는다. 되살리기는 누른 순간 그 pane이 아직 닫혀 있고 내놓은 파일이 그대로일
  때만 옮기고(`orphanCheck`, `readOffered`), 자기 초안을 쓴 뒤 내놓은 이름과 같은 줄에서 순번이 같거나 작은 이름만
  지운다(`dropOffered`): 그사이 그 pane이 쓴 것은 다른 줄이거나 순번이 커서 남는다. 버리기는 같은 범위를 숨기고
  (`hideOffered`), 원래 pane은 숨긴 것도 제 초안으로 읽는다. 미리보기 탭이 수정을 가지면 다음 미리보기가 자리를
  빼앗지 않고 그 탭을 남긴다(`openPreview`의 `held`).
  30일 동안 쓰지 않은 초안은 mod를 불러올 때마다 지운다(번호만 붙은 `<파일 열쇠>.<n>.json` 꼴도). 청소를 맡은 pane이 먼저 닫히거나
  청소가 실패하거나 폴더를 다 보지 못하거나 타이머 예약이 거절되면(`SweepTurn` `take`·`settle`, 렌더는 이어 간다), 이미 열린 편집기 pane이든 새 pane이든 다음에 그리는 편집기 pane이 맡는다(`SweepTurn`: 편집기 pane은
  그릴 때마다 차례를 묻고, 닫히는 pane이 열린 pane 목록을 바꾸면 모든 mod가 다시 그린다). 새 탭으로 열기는 누른
  때의 수정을 넘기고, 그사이 더 친 글이 있으면 원래 탭에 그대로 둔다(`edit-handoff.js`).
- **옛 props는 한 곳에서 읽는다**(`editor-start.js` `paneStart`). `editor` 열쇠가 없던 때의 대화 옆 pane은 그 열기 id를,
  혼자인 탭은 props 전체를 열쇠로 삼고 그 파일을 남는 탭으로 연다. 레이아웃 블록(props가 없거나 `file`만 있음)은
  열쇠가 없어 탭도 초안도 남기지 않는다. 디스크 파일의 옛 `compare-file` 탭은 Git 화면으로 남아 읽기 전용이다.
  저장된 표식 이름 `viewerTab`은 그 탭들이 계속 읽히도록 새 탭에도 그대로 쓴다.
- **cmd-클릭의 판단은 `link-target.js`가, 열기는 `open-file.js`가 한다.** 링크 핸들러(`link.js`)는 Herdr에 묻기만
  한다. 누름은 하나씩 줄 세워 두 번의 빠른 누름이 `request.json`을 서로 덮지 않게 하고, 대화는 포커스된 pane이
  아니라 누른 pane(`source.pane`)이다. 보일 수 없는 것(없는 파일, 닿지 않는 기계, Windows 기계, 목록 밖의
  바이너리)은 Herdr의 열기로 넘긴다(pass). 받은 클릭을 잃지 않게 하려는 것이다([ADR 0007](adr/0007-cmd-click-through-a-link-handler.md)).
- **보여 줄 확장자는 `extensions.json` 하나가 정한다.** 목록 밖 파일은 첫 4096바이트가 텍스트(UTF-8, NUL 없음)일
  때만 색 없는 코드 보기로 연다([ADR 0011](adr/0011-unlisted-text-files-open-in-the-code-view.md)). 읽기 전에
  크기·시각·첫 바이트를 한 번에 살펴(`file-probe.js`) 한도(텍스트 1 MiB, 그림 20 MiB)를 넘는 파일은 읽지 않는다.
- **뷰어의 기계는 놓인 space에서 정한다.** 여는 쪽이 기계 접두사를 뗀 space id를 props에 넣고, 뷰어는
  `spaces()`에서 그 space를 찾는다. Herdr는 mod props를 기계 이름 없이 저장하고, 다른 Herdr 화면은 같은 기계를
  다른 이름으로 부를 수 있다([ADR 0006](adr/0006-remote-files-open-from-a-path-picker.md)). 파일 팝업의 props는
  저장되지 않으므로 대화 주소를 접두사째 둔다.
- **편집기 pane이 없는 탭의 클릭은 파일 팝업에 연다**([ADR 0010](adr/0010-cmd-click-opens-a-viewer-popup-without-a-side-viewer.md)).
  팝업은 읽기만 하고, 하나만 떠 있다(`workbench.popup`). 옆에 두기와 새 탭으로 열기가 파일을 편집기 pane으로 옮긴다.
  Files panel의 팝업도 같은 팝업이라, 읽기 전용 보기가 한 벌이다.
- **저장은 cmd+S나 저장으로만 하고, 편집을 시작한 글 위에만 쓴다.** 이 컴퓨터는 `writeTextFile(path, text, expected)`가
  비교와 쓰기를 한 번에 하고, 그 전에 쓸 수 없는 파일이면 멈춘다(`local-write.js`, `test -w`: `writeTextFile`도 444
  파일을 바꿔 놓는다). 그 확인이 답하지 못하면(`exec` 실패, 0·1이 아닌 종료) 쓰지 않고 머리줄이 그렇다고 알린다.
  다른 기계도 같다. Windows 창은 `sh`가 없을 수 있어 이 컴퓨터의 파일을 확인 없이 쓴다. 그사이 디스크가 바뀌었으면 쓰지 않고 머리줄이 다시 읽기와 덮어쓰기를 묻는다. 다른
  기계는 `cksum` 표식으로 견주고, 쓸 수 없는 파일이면 먼저 멈춘 뒤(`test -w`: `hc`는 쓸 수 없는 파일도 바꿔 놓는다)
  앱 홈 `data/workbench/remote-saves/`(700)의 사본을 `hc file write`로 넘긴다(`writeTextFile`에 `on`이 없고 `exec`에
  stdin이 없다, [플랫폼](herdr-mod-platform.md)). Herdr의 쓰기는 옆에 새 파일을 만들어 이름을 바꿔 덮으므로, 하드
  링크·소유자·확장 속성은 이어지지 않는다. 줄 끝과 BOM은 읽은 그대로 둔다.
- **뷰어의 순수 모듈은 문장을 `tr`로만 만든다.** `wordsOf(tr)`는 `tr`가 없으면 던진다: 영어로 물러나면 잊은 `tr`가
  한국어 시스템에서 조용히 영어로 남고, 던지면 그 길의 단위 테스트가 실패한다. `i18n.test.mjs`는 뷰어 모듈
  (`tools/viewer-modules.mjs`)에서 문장을 쓰는 함수의 호출마다 `tr`를 넘기는지 본다.
- **언어는 시작할 때 읽고, 모르면 다시 묻는다**(`askAgainAfter`: 1, 3, 10초 뒤, 그다음 15초마다). 읽은 값은
  Git 화면과 같은 `workbench.lang`에 써서 모든 사본이 함께 바뀐다.

### 언어

- **판정.** 창이 있는 컴퓨터의 첫 번째 선호 언어가 `ko`로 시작하면 한국어, 그 밖은 영어다
  (`i18n.js`의 `pickLang`). macOS는 `defaults read -g AppleLanguages`, Linux는 `LC_ALL`,
  `LC_MESSAGES`, `LANG` 가운데 처음 설정된 값을 읽는다. Windows는
  `powershell -NoProfile -Command "(Get-UICulture).Name"`의 출력(표시 언어, `ko-KR` 꼴)을 읽고,
  빈 출력은 모름(null)이다. space가 다른 기계여도 창의 컴퓨터를 읽는다. 플랫폼에 언어를 알려
  주는 API가 없어서 명령으로 읽는다. Windows의 판정은 실제 기기에서 확인하지 못했다.
- **모르는 것은 영어가 아니다.** 앱이 막 시작해 창 정보가 아직 없거나 명령이 실패하면
  `i18n.js`의 `systemLang`은 null을 돌려준다. 그때 사본은 쓰던 언어를 그대로 두고 1초, 3초,
  10초 뒤에 다시 묻는다. 이것을 영어로 확정하면 한국어 컴퓨터에서 앱을 켠 직후의 화면이
  영어로 굳는다.
- **처음 그리는 언어.** 사본은 `props.lang`이 있으면 그것으로 고정한다. 없으면 공유 값
  `workbench.lang`으로 시작하고(처음이면 영어), 시스템 언어를 다시 읽어 다르면 바꿔 다시 그린다.
  한 사본이 읽어 공유 값이 바뀌면 고정되지 않은 다른 사본도 다음 `render`에서 그 언어로
  따라간다. 창과 팝업 메뉴는 연 쪽의 언어를 `props.lang`으로 받아 첫 프레임부터 그 언어다.
  탭은 props가 저장되므로 언어를 넣지 않고 스스로 읽는다. 언어가 바뀌기 전에 미리 지은 글(받을 때 준비한
  읽기 실패, 호스트 실패를 바꾼 줄 등)은 화면의 `spoke`에서 다시 짓는다.
- **문구 표.** 화면의 글자는 모두 `t(key, args)`에서 나온다. 표는 영역별 `messages-<영역>.js`이고,
  각 파일이 `en`과 `ko`를 같은 키와 같은 자리표시자로 내보낸다. 없는 키는 키 자체를 보여 준다.
- **git 모듈의 `msg`.** git 모듈이 스스로 짓는 문장은 영어 `err`(건너뛴 경로는 `reason`)에
  `msg: { key, args }`를 함께 돌려준다. 화면은 `msg`가 있으면 자기 언어로 짓고, 없으면 받은 글을
  그대로 보인다. git 자신의 출력은 번역하지 않는다.
- 브랜치 이름, 경로, 해시, 커밋 메시지, 작성자 이름, 그리고 `HEAD`, `Diff`, `Git`은 번역하지
  않는다. 저장되거나 props로 오가는 값(날짜 프리셋 `"Last 24 hours"` 등)은 언어와 관계없이
  영어다. 쓰기 잠금은 도는 일을 메시지 키로 실어서 각 사본이 자기 언어로 짓는다.

## 5. 플랫폼의 제약이 설계에 준 것

Herdr는 mod를 QuickJS로 돌린다. JIT가 없고, 한 호출이 너무 오래 걸리면 Herdr가 끊는다
(`workbench did not load: interrupted`). 플랫폼의 사실은 [docs/herdr-mod-platform.md](herdr-mod-platform.md)
파일에 있다.

- **한 호출의 시간 한도.** 큰 일을 한 호출에 몰지 않는다. 점검 화면은 조회 속도를 잴 때
  `cx.timer.after(0, …)`로 단계를 나누고, 한 단계는 조회 16번까지, 4 ms가 지나면 다음 조회를
  시작하지 않는다. 아이콘 규칙을 꽂는 일은 `main.js`의 `init`에서 한 번 하고(`warmIcons`), 화면은
  보이는 행의 이름만 조회한다.
- **정규식.** QuickJS의 정규식은 캡처 그룹 255개를 넘으면 거부하고, 긴 선택지를 느리게 돈다.
  그래서 규칙을 하나의 큰 정규식으로 합치지 않고 규칙마다 자기 정규식을 필요할 때 만든다.
- **조회 표를 생성할 때 만드는 이유.** mod가 시작할 때 규칙의 패턴을 읽어 이름과 확장자를 뽑는
  일은 QuickJS에서 느려서, 느린 컴퓨터에서는 `init` 한 호출의 한도를 넘는다. 그래서 그 일은
  node에서 도는 생성기가 하고, mod는 결과를 받아 꽂기만 한다.
- **다시 불러오기의 비용.** mod 폴더의 파일을 저장하면 모든 사본이 다시 불려 오고, 그때마다 mod들이
  함께 쓰는 힙(256 MB)에서 약 23 MB가 앱을 다시 시작할 때까지 묶인다([플랫폼](herdr-mod-platform.md)).
  열 번쯤 쌓이면 모든 mod의 화면에 `Null"null"` 띠가 뜬다. 그래서 설치는 내용이 다른 파일만
  한꺼번에 쓴다(한꺼번에 쓴 파일들은 다시 불러오기 한 번이다).
- **순환을 쓰레기로 남기지 않는다.** Herdr의 JS 엔진은 순환 참조를 거두지 않아, 버려진 순환과 그것이
  붙잡은 것이 앱을 다시 시작할 때까지 남는다. 그래서 되풀이해 도는 코드는 순환을 만들지 않는다.
  재귀는 자기 자신을 부르는 지역 클로저가 아니라 필요한 것을 인자로 받는 모듈 함수로 쓴다
  (`tree.js`의 `walkRows`, `branch-order.js`의 `levelRows`, `files-tree.js`의 `walkOpen`,
  `view-vcs-ops.js`의 `openGroup`): 자기를 부르는 클로저는 자기가 만든 행 전체를 붙잡은 채 남는다.
  실행기는 자기를 붙잡는 `read`를 갖지 않고, 시계는 답을 쥐지 않는다(`git.js`).
- **닫히는 화면은 쥔 것을 놓는다**(`let-go.js`). 화면 객체는 앱에 건넨 핸들러와 서로 가리키므로 닫힌
  뒤에도 남는다. 그래서 닫히는 사본은 화면과 그 부품이 쥔 데이터를 같은 꼴의 빈 값으로 바꾼다
  (`main.js`의 `close`). 꼴을 남기는 것은 닫힌 직후 잠깐 더 도는 일이 기대한 꼴을 찾게 하려는 것이다.
  큰 저장소의 Log 탭 하나를 닫으면 그 탭이 쓰던 11 MB 가운데 7 MB쯤이 돌아오고, 화면의 껍데기와
  클로저가 붙잡은 것은 남는다. `letGo`는 평범한 객체를 한 단계만 비우고 클래스의 객체는 그대로 두므로,
  클로저 안이나 그보다 깊이 큰 값을 쥐는 화면은 자기 `close`에서 놓고 닫힌 뒤 답한 읽기를 버린다:
  Log panel의 편집 사실 기억과 Branch tree 행, VCS popup의 `made.heads`(큰 저장소의 태그로 닫을 때마다
  1.6 MB), Merge Revisions의 `file.state`(20,000줄 파일이면 3.7 MB), 두 패치 창의 `CheckedFiles`(9,000파일이면
  3.7 MB). 사본의 `props`도 닫을 때 놓는다(`main.js`). 편집기 pane은 `letGo`를 거치지 않는 사본이라 자기
  `close`에서 보기·편집기·맡겨 둔 카드 편집기를 한 곳에서 놓는다(`view-life.js` `releasePane`). 보기 팝업은 `letGo`를
  거치지만 보기의 마크다운 문서·코드 카드·이미지 사본은 팝업이나 보기를 `host`로 두지 않아 `letGo`가 닿지 않으므로,
  자기 `close`에서 보기를 닫힌 탭의 보기처럼 놓는다(`file-view.js` `dispose`). 닫힌 파일 탭의
  보기는 파싱 기억을 비우고 부품에 준 클로저(변경 눈금의 `ChangeTrack` `recount` 포함)를 끊으며, 폴더 감시와 줄 보기의 색칠을 멈춘다(`letGoView`). 모듈의 아이콘 기억
  (`icon-theme.js`)은 모듈이 사는 동안 남으므로 경로와 폴더 이름을 `ICON_MEMO_MAX`(2,048)개까지 쥐고 가장
  오래 찾지 않은 것부터 버린다. 테스트가 도는 bun과 node의 엔진은 순환을 거두므로 이 두 규칙은
  테스트로 지킬 수 없고 QuickJS에서 잰다.
- **호스트 작업 한도.** Herdr는 끝나지 않은 호스트 작업을 runtime 하나(모든 mod 공용)에 1,024개까지 받고,
  넘으면 `cx.sleep`, `cx.timer.after`, `exec`, `cx.spawn`이 곧바로 던진다([플랫폼](herdr-mod-platform.md)).
  기다리는 `watchFolder` 호출과 그것을 기다리는 작업도 하나씩이다. 그래서 쥐는 작업의 수는 사본마다 상수로 둔다:
  - git 호출의 시계는 사본마다 타이머 하나다(3절 "시계는 사본마다 타이머 하나다").
  - 폴더 감시는 그 폴더를 보일 때만 걸고, 떠나면 취소한다(3절 "떠난 폴더의 감시는 떠날 때 멈춘다").
  - 지나가기만 하는 폴더는 읽지 않는다(3절 "머문 폴더만 읽는다").
  그래도 다른 mod가 한도를 채울 수 있으므로, 거절이 화면을 영영 굳히지 않게 한다: 타이머나 작업을 위해 켠
  표시(`render`가 타이머에 넘긴 "옮김 처리 중", `loading`, 쓰기 잠금, 메뉴가 열림)는 거절되면 되돌린다.
  `render`가 타이머에 넘기는 일은 `later.js`의 `oneTimer`가 한 번에 하나씩 걸고, 거절된 타이머는 아무것도
  걸리지 않은 것으로 남겨 다음 `render`가 다시 건다(`render` 안에서 던지지도 않는다). 표시를 켠 뒤 띄우는 작업은
  `spawnOrUndo`로 띄워, 거절되면 표시를 되돌린 뒤 그 거절을 그대로 던진다. 버스의 `pump`도 거절된 타이머를
  걸린 것으로 치지 않는다: 치면 그 사본은 다시는 사건을 받지 못한다. `main.js`의 명령·사건 고리는 사건 하나가
  던져도 끝나지 않는다(요청이면 처리하지 못했다고 답한다). 감시 고리는 깨움의 읽기가 던지거나 두 번째 보기의
  타이머가 거절되어도 이어 간다. 화면의 `watch`는 감시를 띄울 작업이 거절되어도 던지지 않는다: 감시만
  빠지고, 같은 `refresh`에서 그 뒤에 오는 읽기(Log panel의 목록, Commit panel의 Stash 탭)는 그대로 하며,
  다음 읽기가 감시를 다시 건다. 잇달아 하는 읽기도 마찬가지다: Log panel의 부품들(Branch tree, Commit list,
  Commit details)과 My Commits의 이메일, Files panel의 찾기 목록과 폴더, 읽기가 끝난 뒤의 다시 읽기와
  다시 그리기는 `later.js`의 `each`로 부른다. 하나가 거절되면 그것만 빠지고 나머지는 하며, 그 거절은 위로 던지지
  않는다(다음 읽기나 주기 읽기가 다시 묻는다). 거절이 아닌 오류는 나머지를 다 부른 뒤 던진다. `later.test.mjs`가 소스에서 표시를 켜거나 쓰기 잠금을 잡은 바로 뒤에 맨
  `cx.timer.after`·`cx.spawn`이 오는 자리를 찾는다.
- **`render` 안에서 하지 않는 일.** `render`는 Herdr 데이터가 바뀔 때마다 창 전체로 다시 돈다.
  그 안에서 `cx.notify()`는 예외를 던지고 `cx.spawn`은 첫 부분을 그 자리에서 돈다. 그래서 읽기
  시작, 저장소 이동 처리, 입력 상자를 다시 만드는 일은 `cx.timer.after`로 미룬다. Commit panel은
  이동 가운데 화면 바꾸기만 `render`에서 한다(3절 "떠난 폴더의 화면 기억": 행을 만들지 않는다). 파싱, 트리,
  그래프, 라벨 맞추기는 데이터가 올 때 한 번 계산해 둔다.
- **Log panel의 첫 답은 패널 자신의 타이머로도 그린다.** 다시 불러온 직후, 읽기 작업 안의 `cx.notify()`가
  창을 다시 그리지 않아 Log panel이 로딩 스켈레톤에 남은 적이 있다([플랫폼](herdr-mod-platform.md)). `init`에서
  건 타이머 안의 notify는 그렸다. 그래서 스켈레톤을 끝내는 읽기(저장소 찾기, Branch tree, Commit list와 그
  미리보기)는 답이 왔다고 표시만 하고(`view-log.js` `redraw`), `init`에서 건 100 ms 타이머(`drawLanded`)가 그
  답을 그린다. 이 타이머는 첫 읽기가 다 그려지거나 `FIRST_LOOK`이 지나면 멈춘다. 다시 불러오지 않고 앱을 켠
  뒤에도 편집기 pane의 탭 메뉴 답이 그렇게 남아서, 그 답도 pane이 `init`에서 건 타이머가 그린다(위 "뷰어").
- **`render` 한 번의 시간 한도.** Herdr는 50 ms 남짓 걸린 `render`를 끊고 마지막으로 그린 화면 위에
  "This view could not be re-rendered … interrupted" 띠를 보인다([플랫폼](herdr-mod-platform.md)).
  QuickJS에서는 작은 객체 3만 개를 만드는 데만 그만큼 걸린다. 그래서 `render`가 하는 일은 저장소
  크기와 상관없이 보이는 행 수만큼이어야 한다. Log panel의 `frame`은 패널의 상태만 읽고 패널이
  어디인지(`location()`, 모든 space·탭·pane을 읽는다)는 묻지 않는다: 부품이 그림 한 번에 수십 번
  묻기 때문이다(`log-wait.test.mjs`가 한 그림의 `location()`을 센다). Branch tree의 행은 읽기, 거르기, 접기, 즐겨찾기,
  설정이 바뀔 때 만들고(`branch-order.js`의 `treeRows`), 태그 행은 그려질 때만 하나씩 만든다.
  `readTags`는 이름만 읽어 git의 출력을 한 번 나눈다. VCS widget 팝업은 행을 답, 찾기 글자, 접기,
  언어가 바뀔 때만 다시 만들고, 접힌 묶음은 개수만 센다. ref 32,056개(태그 30,300, 원격 브랜치
  1,557) 저장소에서 잰 값(QuickJS): 태그까지 모든 행을 객체로 만들면 155–183 ms, 태그 행을 빼면
  25–44 ms, 보이는 행 30개를 꺼내는 데는 1 ms 아래. 태그를 이름과 해시의 객체로 읽으면 105 ms,
  이름만 나누면 2–4 ms.
- **목록.** 가상 리스트는 행 안에 핸들러를 달 수 없어서, 체크박스·펼침·선택이 있는 목록은
  `WindowedList`가 보이는 행만 직접 그리고 휠과 스크롤 막대를 처리한다. 줄 높이가 그려 봐야
  아는 커밋 메시지만 `gpui-kit`의 `list`를 쓴다.
- **`exec`.** stdin과 env 옵션이 없다. 경로와 메시지는 인자로 넘기고, 변수는 `env VAR=… git …`로
  넘긴다. Rollback은 경로를 한 호출에 1,000개, 60,000바이트까지로 나눈다. 기본 시간 한도는
  30초이고, 커밋·푸시·merge·rebase·pull 단계는 10분, fetch와 stash는 5분까지 기다린다. 할 일 목록과
  커밋 메시지도 같은 이유로 환경 변수로 건넨다([ADR 0004](adr/0004-rewrite-through-one-rebase-plan.md)).
- **팝업의 높이.** `kind: "popup"` 오버레이는 mod가 그린 내용의 높이를 따르고, 그 안의 `size_full()`·
  `flex_1()`은 0이 된다. 그래서 목록이 든 팝업(VCS widget 팝업, VCS Operations popup)은 칸마다 높이를
  px로 준다.
- **알림의 버튼은 하나다.** `notify`는 동작 하나만 받는다. 그래서 편집 중단·충돌 알림에 "계속 · 중단"
  두 버튼을 달지 못하고, 어디서 잇는지를 문장으로 알린다.
- **전역 키가 먼저 받는다.** Herdr 전역 키(F2의 탭 이름 바꾸기 등)는 mod의 `on_key_down`보다 먼저
  가져간다. 그래서 Branch tree의 이름 변경은 메뉴로만 한다.
- **Esc는 Herdr의 동작이다.** 오버레이 위의 Esc는 Herdr의 `overlay.close` 동작이고, `on_key_down`보다
  먼저 와서 맨 위의 창이나 팝업을 통째로 닫는다. 키 처리기의 `stop_propagation`으로는 막지 못하고,
  키보드를 가진 요소(또는 그 바깥 요소)가 `on_action("overlay.close", …)`로 받아야 남는다. 그래서
  창·팝업 안에 그린 안쪽 부분(VCS widget 팝업의 브랜치 메뉴, 충돌 창과 Merge Revisions dialog의 질문
  카드, 커밋 리베이스 창의 질문과 메시지 고치기)이 열린 동안만 `ui.js`의 `takeEscape`로 그 동작을
  받아 안쪽만 닫는다. 키보드가 그 요소 안에 있어야 동작이 거기를 지나므로, 화면 바탕(focus handle을
  단 요소)에 달고, 마우스로 열 때도 키보드가 창 밖으로 가지 않게 한다. 창 자체의 Esc는 받지 않아
  지금처럼 닫힌다. 다만 닫기에 할 일이 있는 두 창은 바탕에서도 받는다: Merge Revisions dialog는
  편집 칸 밖의 Esc가 ×처럼 `leave()`(바뀐 결과를 남김)를 타고, 커밋 리베이스 창은 메시지를 고치는 중이
  아니면 Esc가 `shut()`(계획을 바꿨으면 리베이스 취소를 물음)을 탄다. `openMenu`의 메뉴는 따로 뜬
  팝업이라 Esc가 그 팝업만 닫는다.
  `ui-ids.test.mjs`가 질문 카드(`-question` id)나 `Popup`을 그리는 화면이 `takeEscape`를 쓰는지 본다.
- **메뉴 막대.** mod가 메뉴 막대에 항목을 넣는 API를 찾지 못했다. 그래서 git 메뉴는 VCS Operations
  popup이다. Herdr에는 메뉴 부품이 없고 mod가 그리는 팝업 메뉴(`view-menu.js`)는 하위 메뉴를 그리지
  않아서, 하위 메뉴는 두 번째 메뉴로 연다. VCS widget 팝업만 자기 안에 하위 메뉴를 그린다(4절). 파일 메뉴는
  하위 메뉴 대신 묶음을 펼쳐 한 줄씩 둔다.
- **휴지통 API가 없다.** mod에서 파일을 휴지통으로 옮기는 호출을 찾지 못했다. 그래서 macOS 15부터 있는
  `/usr/bin/trash -s <절대 경로>`를 `exec`로 돌린다(`trash.js`). `-s`는 하나라도 실패하면 오류로 끝낸다. 없는
  파일과 권한 없는 파일이 같은 종료 코드라 stderr의 `NSCocoaErrorDomain` 코드(`4`, `513`)로 가른다
  ([플랫폼](herdr-mod-platform.md)). `trash`가 없으면 `exec`가 시작하지 못해 `noTrash`다. 다른 머신, Linux 창,
  Windows 창에는 길이 없어 메뉴에서 뺀다. 테스트는 진짜 `trash`를 돌리지 않는다(사용자 휴지통을 더럽힌다).
- **파일 클립보드 API가 없다.** mod는 글 클립보드만 읽고 쓴다(`gpui-kit.d.ts`). 그래서 `/usr/bin/osascript -l
  JavaScript`로 `NSPasteboard`에 파일 URL을 쓰고 읽는다(`file-clipboard.js`). 실측에서 확인 창 없이 한 번에 약 0.1초였고,
  Finder와 양쪽으로 오갔다([플랫폼](herdr-mod-platform.md)). osascript는 macOS에만 있어 다른 머신, Linux 창,
  Windows 창에는 복사·붙여넣기를 메뉴에서 뺀다. `osascript`가 없으면 `exec`가 시작하지 못해 `noOsascript`다. 테스트는
  진짜 osascript를 돌리지 않는다(사용자가 복사해 둔 것을 덮는다).
- **편집기에 오른쪽 누름을 걸 수 없다.** `on_mouse_down`은 `div`·`h_flex`·`v_flex` 같은 요소에만 GPUI까지 닿고
  다른 부품에는 기록만 된다(`gpui-kit.d.ts`). 그래서 본문 메뉴는 편집기를 감싼 `div`에 건다(4절 "뷰어").
- **파일 작업은 `sh`로 한다.** 파일을 만들고 이름을 바꾸고 복사하는 mod API가 없어, 이 컴퓨터든 다른 머신이든
  `sh -c` 스크립트 하나로 한다. Windows 창의 이 컴퓨터에는 `sh`가 없어 새 파일·새 디렉터리·이름 변경·복제를 메뉴에서
  뺀다. Windows 창에서 연 다른 머신 space는 그 머신의 `sh`로 돌아 메뉴에 있다.
- **메뉴의 너비.** 팝업 오버레이의 너비는 열 때 정해지고 내용을 따라 늘지 않는다. 그래서 `openMenu`의
  width는 최소값이고, 가장 긴 라벨의 추정 너비에 맞춰 560px까지 넓혀 연다(`ui-size.js`의
  `menuWidth`). 글자 너비는 실제 글꼴로 재지 않고 넉넉하게 추정한다. Log 도구 줄에서 필터 단추를
  접을지도 같은 추정으로 정한다(`chipWidth`, 옆의 VCS widget은 `widgetWidth`): `render`가 단추
  이름과 값 몇 개의 폭을 더할 뿐이고, 그려 본 폭을 재서 다시 그리지 않는다. ⋯ 팝업의 최대 폭은
  `render`에서 `window.viewport_size()`로 창 폭을 읽어 정한다.
- **창의 테두리.** 모든 창은 Herdr 테두리 없이(`frame: "none"`) 열고 `dialogFrame`이 둥근 모서리,
  선, 그림자를 그린다. `openDialog`의 height는 상한이다. 양식 창은 내용 높이만큼 그려 가운데에
  놓이고, 목록을 채우는 창(충돌, 삭제된 브랜치, 커밋 리베이스, Merge Revisions, Restore, Push,
  Rollback, Smart, Create Patch, Apply Patch, Git Remotes)만 연 높이를 채운다(`ui-size.js`의 `dialogFills`).
  Herdr 테두리 안에서는 양식 아래에 빈 공간이 남기 때문이다. 오버레이는 연 뒤에 자라지 않으므로,
  양식 창은 준 높이에 git의 오류 글 자리 80px를 더해 연다(`ui-size.js`의 `dialogRoom`). 오류 글은
  60px까지 보이고 넘치면 스크롤한다. 카드는 내용 높이라 오류가 없을 때 그 자리는 보이지 않고,
  오류가 떠도 위의 줄이나 아래 단추를 가리지 않는다.
- **툴팁.** Herdr에는 떠 있는 툴팁을 숨기는 호출이 없다. 메뉴를 연 요소 위에 포인터가 머물러 있으면
  그 툴팁이 메뉴의 첫 항목을 가린다. 그래서 화면은 툴팁을 `ui.js`의 `tip()`으로만 달고
  (`ui-ids.test.mjs`가 직접 다는 자리를 막는다), 메뉴가 열려 있는 동안 `tip()`은 툴팁을 달지 않는다.
  공유 값 `workbench.menus`가 바뀌면 모든 사본이 다시 그려져 툴팁이 빠지고, 메뉴가 닫히면 돌아온다.
  Herdr는 툴팁을 포인터가 멈춘 때 한 번 만들고 요소가 같은 동안 그대로 둔다. 그래서 포인터가 머문 채
  글이 바뀌면(Amend 커밋 뒤 버튼 이름, Push 창의 브랜치) 옛 글이 남는다. 글이 바뀔 수 있는 자리는
  `tip(el, text, id)`에 요소의 id를 넘기고, `tip()`은 id 뒤에 글에서 만든 짧은 값을 붙인다. 글이
  바뀌면 다른 요소가 되어 떠 있던 툴팁이 빠지고, 포인터가 다시 멈추면 새 글로 뜬다.
- **명령.** `workbench.<명령>`은 보이는 모든 사본에 한꺼번에 가고 어느 사본을 뜻하는지 말할 수
  없다. 그래서 저장소를 바꾸는 명령은 `props.folder`로 연 사본이나
  `git config --local gittools.scripted true`인 저장소에서만 듣는다. Rollback을 실행하는 명령은
  없다.

## 6. 테스트

- **진짜 임시 저장소로 보는 git 모듈.** 테스트가 임시 폴더(`tempDir`, 아래 "임시 폴더는 남기지 않는다")에 저장소를 만들고 함수를 부른 뒤,
  저장소의 상태(커밋에 든 파일, 인덱스, 작업 트리, ref, 원격)를 git으로 다시 읽어 확인한다.
  어떤 git 명령을 불렀는지는 보지 않는다. 예외는 "옵션 없는 `--force`를 만들지 않는다"는
  규칙으로, 실행 인자를 기록해 확인한다. 푸시는 로컬 bare 저장소를 원격으로 쓴다.
  잡는 실패: 엉뚱한 파일이 커밋됨, 스테이징이 망가짐, Protected branch에 강제 푸시가 나감, 롤백이
  다른 파일을 건드림, 기록에 틀린 내용이 들어가거나 브랜치·태그에 섞임, Restore가 그사이 고친
  파일이나 스테이징을 덮음, Restore 뒤 `git status`가 Rollback 직전과 다름, 지운 브랜치가 다른
  커밋이나 추적으로 돌아옴, 지운 브랜치가 기록되지 않았는데 지워짐, 지운 커밋이 `git log --all`에
  보임, 필터가 틀린 커밋을 돌려줌, 지난 커밋 묶음의 파일이 틀림, Files panel의 git 표시·폴더
  읽기·찾기 목록이 틀리거나 읽기가 `.git` 아래를 고침.
  지운 브랜치의 보관은 `GIT_COMMITTER_DATE`를 넣어 29일·31일 전 기록을 만들고 git의 기본 정리를
  돌려 본다. Files panel의 폴더 읽기와 찾기 훑기는 테스트가 도는 컴퓨터의 `sh` 길만 테스트한다.
  파일 작업(`file-ops.test.mjs`)도 진짜 임시 폴더에서 돌리고 파일 시스템을 다시 읽어, 겹치는 이름(파일, 폴더,
  끊어진 링크)에서 아무것도 바뀌지 않는지, 대상이 폴더일 때 안으로 들어가지 않는지, 폴더 복제가 내용째 되는지,
  검사 뒤 새 경로에 링크를 놓는 명령 대역(PATH 앞의 `cp`·`mv`·`ln`·`mkdir`)에도 그 링크가 가리키는 파일·폴더가
  그대로인지, 하드 링크가 없는 디스크의 길(`ln -P`가 실패하는 대역)과 자기 임시 폴더가 남지 않는지,
  없는 원본·권한 없는 폴더의 이유를 본다. 편집기 탭의 git 표시 읽기(`file-git.test.mjs`)는 진짜 저장소에서 본다.
  휴지통(`trash.test.mjs`)은 가짜 `exec`로 인자(`-s`, 절대 경로)와 종료·stderr의 판독만 본다. 파일
  클립보드(`file-clipboard.test.mjs`)도 가짜 `exec`로 인자(스크립트와 경로 인자)·판독·다시 쓰기만 보고, 붙여넣기
  처리(`file-actions.test.mjs`)는 클립보드만 가짜로 두고 `copyInto`는 진짜 임시 폴더에서 돌린다. 링크를 거쳐 원본 안에
  닿는 대상의 거절은 `file-ops.test.mjs`가 진짜 링크로 본다.
- **git 동작의 테스트.** 같은 방식으로 저장소 상태(작업 트리, 인덱스, ref, reflog, stash, 상태 파일)를
  다시 읽는다. 테스트 파일은 맨 위에서 `GIT_CONFIG_GLOBAL=/dev/null`과 `GIT_CONFIG_NOSYSTEM=1`을 걸어
  사용자 설정을 받지 않고, `rebase.updateRefs`·`pull.rebase` 같은 경우는 저장소 설정으로 따로 켠다.
  "편집기를 띄우지 않는다"는 `core.editor`와 `GIT_EDITOR`를 실패하는 명령으로 둔 저장소에서 결과로
  본다. 동작 모듈과 충돌 모듈 테스트는 한국어 로캘과 `C` 로캘에서 같게 통과한다. 원격 쓰기 길은 이
  컴퓨터의 `sh`로 300 KB 글을 같은 바이트로 쓰는지 본다.
  잡는 실패: 진행 중 상태를 잘못 읽음, 끝났는데 멈춘 것으로 봄(또는 반대), 편집기를 기다리다 멈춤,
  로컬 변경 거절을 잘못 가름, 충돌 표시가 커밋됨, Abort가 시작 전으로 안 돌아감, Smart가 변경이나
  스테이징을 잃음, stash를 엉뚱한 번호로 지움, reset 모드가 틀림, 하드 전 기록 없이 지움, 3-way 적용이
  변경을 잃음, 다시 쌓기가 틀린 히스토리나 메시지를 냄(따옴표·줄바꿈·`$`가 든 메시지 포함), pull과
  업데이트가 틀린 위치로 감, 묻는 원격에서 기다림, 비교·패치·가져오기의 파일이 틀림, 새 워크트리가
  쓰이는 브랜치를 받음, 콘솔 기록이 빠지거나 섞임.
- **호스트 실패의 글**(`host-failure.test.mjs`, `shared-text.test.mjs`, `failure-words.test.mjs`). 본 꼴 그대로의
  글(기계 이름과 주소만 일반 값으로)로 각 꼴과 기계·이유를 읽고, git의 글, 줄 안에 인용된 글, 두 줄 글은 읽지
  않는지 본다. 실행기가 짓는 답 없음 글이 같은 모듈로 읽히는지는 `git.test.mjs`가 본다. 준비된 값은 영어·한국어로,
  여러 줄 가운데 그 줄만 바뀌는지, `text`·`inConsole`이 받은 그대로인지, 자격 증명이 든 이유가 두 언어에서 모두
  가려지는지 본다. `failure-words.test.mjs`는 `ui.js`를 가짜 Herdr 모듈로 불러 `failure`·`failureOf`·
  `readFailure`가 화면의 언어로 짓고 `reworded`가 다른 언어로 다시 짓는지 본다. 잡는 실패: 근거 없는 글을 기계 이름으로 읽음, 실행기의
  글과 읽는 꼴이 어긋나 답 없음이 영어로 남음, 화면의 언어를 넘기지 않음, 언어가 바뀐 뒤 옛 언어로 남음, ssh 이유의
  권한 낱말을 파일의 권한 실패로 읽음.
- **순수 계산.** 그래프 레인, 트리와 3상태 체크, 버스와 잠금 값, 레이아웃 변환, 아이콘 조회, 언어
  판정과 문구, Files panel의 보이는 줄·무시와 점 판정·찾기 순위·키 이동·누름(`files-tree.test.mjs`), 파일 메뉴 표의
  순서·구분선·빼기와 끄기, 처리가 없는 항목(`file-menus.test.mjs`), 고른 항목의 처리와 실패 이유(`file-actions.test.mjs`),
  이름 창과 휴지통 창의 판단(`file-name.test.mjs`, `file-trash.test.mjs`), 기록 표시·파일 패널에서 파일 선택 요청의
  판정(`log-path.test.mjs`, `files-reveal.test.mjs`), 본문 메뉴의 켜기와 잘라내기·붙여넣기 계산(`editor-clipboard.test.mjs`),
  파일 보기의 읽기 전용 판정·자르기·다시 읽기의 단계·머리줄 표시·키보드·저장 키(`file-edit.test.mjs`), 편집기 pane의 키 바인딩과 받은 동작의 처리(`editor-keys.test.mjs`), 코드 본문이 위 막대와 한 flex 열에 들어 남은 높이를 받는지(`code-body-height.test.mjs`), 미리보기의 줄이 편집기로 바뀔 때 커서가 연 줄이나 보이던 줄에 가는지(`rows-to-editor.test.mjs`), 파일 보기가 그리는 루트의 동작 처리기가 Esc로 찾기 막대와 팝업을 닫는지와 그리는 코드 본문이 flex 열 안에 드는지(`view-wiring.test.mjs`), 새 탭을 배치하는 동안 팝업이 받은 Esc가 Files 검색창에 키보드를 돌리지 않는지(`popup-esc.test.mjs`), 닫힌 보기 팝업이 `letGo` 뒤에 파일 글을 쥐지 않는지와 팝업 밖에 온 두 번 누름의 두 번째 누름이 팝업을 닫지 않는지(`popup-close.test.mjs`), 새 탭으로 넘긴 저장 안 한 글을 새 pane이 초안으로 읽는지와 편집기 pane의 탭 메뉴 답을 `init`의 타이머가 그리고 메뉴가 없을 때 그 타이머가 그리지 않는지(`new-tab-draft.test.mjs`), 저장 버튼 도움말이 창 플랫폼의 저장 키를 보이는지(`save-tip.test.mjs`), 탭 제목의 색(`tab-labels.test.mjs`), Diff popup과 파일 팝업의
  나가는 길(`diff-popup.test.mjs`), 병합
  덩어리와 두 충돌 창의 판단, 리베이스 계획과 편집 판정, Log panel의 메뉴 표와 여러 커밋 고르기, 그래프·
  표시 옵션의 기본값, 브랜치 순서, VCS Operations popup의 항목, 콘솔 기록의 꼴과 자르기(앞과 끝, 줄과 글자
  경계, 옛 기록), UI icon 대응
  (`ui-icons.test.mjs`는 모든 파일이 있는지와 `svg(icon(…))`를 쓰는 자리도 본다). `i18n.test.mjs`는 문구 표를 모두 찾아 두 언어의 키·자리표시자·빈 값을 대조하고,
  소스의 글자 그대로의 키가 표에 있는지 본다. `icon-theme.test.mjs`는 mod 안의 생성물을 읽는다.
  잡는 실패: 레인이 끊기거나 엉킴, 폴더 체크가 자식과 어긋남, 구조가 다른 `main`을 조용히 통과함,
  틀린 아이콘이나 없는 아이콘 파일, 두 언어의 키가 어긋남, 덩어리와 결과 글이 틀리거나 줄 끝이 바뀜,
  긴 출력의 기록이나 대화상자 글에서 git의 마지막 오류 줄이 빠짐,
  편집 판정이 켜지면 안 될 때 켜짐, 할 일 목록이 틀림, 정렬·선택이 틀림.
- **호스트 작업 한도.** 가짜 호스트의 타이머·감시·작업을 세어 본다. `clock.test.mjs`는 git 호출 수와 상관없이
  사본의 시계가 타이머를 많아야 하나 쥐고 답이 다 오면 0인지, 답 없는 읽기·쓰기가 여전히 35초·605초에 포기되는지,
  거절된 타이머와 닫힌 사본에서 어떻게 되는지 본다. `folder-watch.test.mjs`는 멈춘 감시가 기다리던 호출을 곧바로
  취소하는지, 50개 폴더를 지나도 감시가 하나인지, 깨움과 두 번째 보기를 보고, 소스에서 `watchFolder`를 직접
  부르거나 감시 손잡이를 버리는 화면, 폴더를 옮기는 코드(따라가지 않는 화면은 `close`)가 `unwatch`에 닿지
  않거나 `unwatch`가 `stop()`을 부르지 않는 화면을 찾는다. `later.test.mjs`는 `oneTimer`·`dwell`·`spawnOrUndo`가
  거절 뒤 아무것도 걸린 채 남기지 않는지, 옮기거나 타이머가 울린 뒤 `late()`가 남지 않는지, `grace`가 첫
  시작부터 세어 다시 시작해도 끝이 밀리지 않고 끝난 기다림의 타이머가 아무것도 부르지 않는지 보고, 소스의
  표시·잠금 뒤 맨 호출과 `main.js` 고리의 `try`를 본다.
  `bus.test.mjs`는 거절된 `pump` 뒤에도 사건이 오는지 본다.
  잡는 실패: git 호출마다 타이머가 남음, 떠난 폴더의 감시가 남음, 한 번의 거절로 패널이 폴더를 따라가지 않거나
  쓰기 잠금·"로드 중"이 풀리지 않음, 사본이 사건을 다시 받지 못함, 폴더가 없는 곳에서 `late()`가 굳어 헛
  읽기가 되풀이됨.
  화면 전체(main.js로 만든 Log·Commit·VCS widget·Files 사본)를 빠르게 옮기며 남은 작업을 세는 테스트는 없다.
  화면 모듈은 `gpui-kit`을 import해서 그대로는 bun이나 node가 불러오지 못하기 때문이다(아래 Log panel
  테스트의 가짜 모듈은 타이머와 작업을 돌리지 않는다).
  다만 `vcs-widget-start.test.mjs`는 VCS widget 모듈의 글을 그 import를 인자로 받는 함수로 바꿔 돌린다:
  불러올 수 있는 모듈은 진짜로, 나머지(`herdr`, `gpui-*`, `ui.js`, 대화상자)는 부르면 던지는 대역으로 준다.
  앱을 켤 때 폴더 없이 레이아웃 읽기가 끝나면 다음 `render`의 `catchUp`이 타이머에서 결론 내고 주기 읽기
  없이 다시 그리기를 청하는지 본다.
- **저절로 도는 읽기를 세는 네 화면.** `idle-reads.test.mjs`는 같은 가짜 모듈에 가짜 시계·폴더 감시·창을 더해,
  임시 저장소에서 진짜 git을 돌리며 화면이 스스로 다시 읽는 때와 다시 그리기를 청하는 때를 센다. gh를 부르는
  스크립트는 돌리지 않는다. 폴더를 한 번 옮기면 곧바로 읽고, 이어 옮기면 지나간 폴더는 읽지 않으며, 떠난
  폴더의 늦은 답을 버리는지도 네 화면에서 본다. Files panel이 처음 보는 폴더의 늦은 git 표시를 기다리지 않고
  그리는 것과, 그사이 연 메뉴도 여기서 본다.
- **가짜 Herdr 모듈로 그려 보는 Log panel.** `log-wait.test.mjs`는 bun의 모듈 플러그인으로
  `gpui-kit`·`gpui-base`·`herdr` 자리에 어떤 호출이든 받는 가짜를 넣고 진짜 Log panel을 만들어, 첫
  찾기의 답이 오기 전, git에 닿지 못한 찾기 뒤, 저장소가 아닌 폴더에서 그린다(Log tab도). 가짜 요소는
  받은 id·폭·처리기와 자식으로 붙은 요소를 적고, 검사는 `render`가 돌려준 요소에서 닿는 것만 읽는다.
  그 id로 세 칸과 스켈레톤, 흐린 필터 줄이 있는지, 기다리는 동안 두 필터 입력칸이 Input으로 그려지지
  않는지, Fetch 둘·Go to Hash·검색칸 토글이 클릭을 받지 않고 두 필터 줄이 누름을 막는 덮개 아래
  있는지(찾은 뒤에는 그 단추들이 클릭을 받는지) 본다. 옮길 때마다 저장소가 비는지와 `refresh`가 다시
  그리기를 요청하는지 센다: 다른 저장소, 이름이 앞만 같은 폴더, 다른 machine, 기억한 폴더, 커밋을 골라
  둔 `cd`는 요청하고, 고른 것 없이 보이는 저장소 안으로 가는 `cd`(Windows 경로 포함)는 요청하지
  않는다. 떠난 폴더의 기억이 그 폴더의 키로만 남는지, zoom 1.5에서 패널 폭이 나눈 값인지, 안쪽 600px
  칸에서 위젯의 최대 폭(`max_w`), 필터 줄의 최소 폭(`min_w`)과 단추 폭의 합이 칸에 들고 필터 줄의 최소
  폭이 검색칸의 최소 폭 이상인지(찾은 뒤에는 긴 브랜치 이름의 위젯과 함께), 좁은 칸에서 필터 단추가
  끝에서부터 ⋯ 뒤로 접히고 접힌 것이 ⋯ 팝업에 있는지(영어와 한국어 폭), 다 접은 뒤 검색칸의 입력 칸이
  40px을 지키며 토글과 모두 지우기가 차례로 ⋯ 팝업으로 가는지(300·280·260px), 접힌 단추의 팝업이 열린
  동안 ⋯ 팝업이 바깥 누름으로 닫히지 않고, 두 팝업이 함께 알린 누름에만 둘 다 닫히고 한쪽만 알린 누름은
  안쪽 팝업만 닫거나 아무것도 닫지 않는지, 값을 고르면 둘 다 닫히는지(가짜 `Popover`가 받은 열림
  상태, `overlay_closable`, 바깥 누름 처리기로), ⋯가 열린 채 사라졌다 돌아오면 닫혀 있는지, ⋯
  팝업이 창 폭(zoom 포함)을 넘지 않는지, VCS widget이 `main`이면 그 위젯 최대 폭이 아니라 글자 폭만
  빼고 접는지, 기다리는 동안 누른
  Collapse All이 그사이의 설정 변경을 지나 첫 트리에 남고 브랜치 폴더까지 접는지, 한 그림이
  `location()`을 패널과 위젯 몫으로 두 번 넘게 읽지 않는지(가짜 `spaces()`를 센다), Commit details가 커밋을
  고른 뒤 `GRACE` 안에는 앞 파일 줄을 클릭 없이 두거나(앞 내용이 없으면 트리를 비우고) 그 뒤 스켈레톤을
  그리는지, 이어 고른 커밋으로 다시 세지 않는지도 본다. 타이머와
  작업은 받기만 하고 돌리지 않아 git을 부르지 않는다. 한 장면만 임시 저장소에서 git을 돌린다: 위젯이 다른
  machine의 같은 경로를 따르는 Log panel에서 Branches…를 열고, 병합 충돌로 멈춘 저장소에서 위젯의 읽기를
  붙잡아 둔 채 팝업이 보인 Abort를 고르면 그 병합의 확인 창이 뜨는지, 그 고름을 위해 만든 위젯이 읽은 뒤
  감시를 걸지 않는지 본다. 쓰기가 가는 저장소도 본다(쓰기 잠금을 청한 root와 연 대화상자로): 위젯의
  브랜치 메뉴를 연 뒤 위젯이 다른 저장소를 따르면 고른 것이 아무 일도 하지 않는지, 기억한 /repo/sub로
  돌아온 Log panel(다른 저장소에서 오며 꺼냄, /repo에서 오며 그대로 둠)에서 찾기가 답하기 전의 메뉴
  checkout, Fetch, VCS Operations popup의 항목, 쓰는 명령이 쓰거나 열지 않는지, 찾기가 /repo를 찾으면 쓰고
  /repo/sub를 따로 찾으면 그 전에 연 메뉴의 고르기가 쓰지 않는지. 포커스가 옮겨졌는데 화면이 아직 받지
  않은 동안 Fetch·명령·위젯의 ≫·Skip·■가 쓰지 않는지, /repo에서 그린 도구 줄 단추와 별을 /repo/sub를
  따로 찾은 뒤 눌러도 쓰지 않는지, VCS Operations popup을 /a에서 열고 /b를 찾은 뒤 고른 Fetch와 Patch ▸
  Apply Patch…가 아무 일도 하지 않는지, 기억한 화면에서 받은 명령이 스크립트 허용 설정을 읽는 사이
  같은 저장소를 다시 찾아도 쓰지 않는지, /a에서 연 Branch tree 메뉴의 Tracked Branch ▸를 /b를 찾은 뒤
  고르면 메뉴가 열리지 않는지, /repo에서 그린 Branch tree 줄의 우클릭과 별, /a에서 그린 위젯의 ≫·■,
  /a에서 연 팝업의 Rollback…이 옮긴 뒤 아무 일도 하지 않는지, 포커스가 잠깐 옮겨진 사이 버린 찾기의
  답 뒤 주기 읽기가 저장소를 다시 찾아 Fetch가 도는지. 위젯은 임시 저장소에서 읽는다: 기억을 꺼낸
  위젯의 ≫·Skip이 읽기 전에는 쓰지 않고 ■은 묻지 않는지, git이 바깥 저장소를 다시 답해도 읽기의 나머지
  전에는 그대로인지, 병합이 진행 중인데 팝업이 보인 리베이스의 ■에 예를 하거나 충돌을 푼 뒤 ≫·Skip을
  누르면 병합이 남는지, ■이 묻는 동안 그 폴더가 독립 저장소가
  되면 뒤늦은 예가 쓰지 않는지. peek 장면은 Commit panel, Files panel, VCS widget 블록도 만든다: 가짜
  `focused()`가 레이아웃 밖 터미널을 알리는 동안 네 화면이 그 터미널의 폴더로 옮기지 않고, 10초 읽기와
  `changed`(Commit panel은 다른 worktree의 것까지)가 작업을 하나도 시작하지 않으며 1초 타이머를 하나만
  거는지, 닫힌 뒤 그 타이머가 멈추고 읽기를 시작하는지 본다. Stash tab이 목록만 따로 읽으려 해도 peek
  밑에서는 시작하지 않고, 닫힌 뒤 타이머보다 먼저 오면 0 ms 타이머에서 Commit panel의 `refresh`가 도는지,
  저장소를 찾는 중인 Log panel이 peek 밑의 `changed`로 찾기를 시작하지 않다가 닫힌 뒤 찾는지, 위젯을 그리는
  Log panel에 닫힌 직후 온 `changed`가 확인을 한 번만(위젯 읽기와 함께) 하는지, 그때 누른 Refresh가 찾기와
  위젯 읽기를 하는지, 미룬 첫 살핌이 닫힐 때 패널이 가려졌으면 읽지 않는지, 함께 미룬 첫 살핌과 확인이
  목록을 한 번만 읽고(저장소를 잃었으면 확인이 다시 찾고) 찾기와 함께 미룬 확인의 위젯 읽기가 빠지지
  않는지, Commit list의 다음 묶음과 다른 화면의 옵션에 따른 목록 읽기가 peek 밑에서 시작하지 않는지, 진행
  중인 Commit panel 읽기의 Stash 단계와 Branches… 팝업용 위젯은 peek 밑에서도 읽는지, peek 밑에 온 다른
  화면의 옵션을 곧바로 받고 닫힌 뒤 목록을 읽는지(함께 미룬 첫 살핌과는 목록을 한 번, 찾기와는 확인만 하지
  않는 찾기 뒤 한 번, 닫힌 뒤 누른 옵션은 받은 옵션 위에, 타이머가 모두 거절돼도 마지막 옵션으로, 목록
  읽기가 거절돼도 나머지는), peek 밑의 첫 살핌이 가는 읽기를 버리지 않고 닫힌 뒤에도 답이 없으면 한 번 다시
  읽는지(Commit panel, 위젯 블록), 닫힌 뒤 읽는 위젯에 온 `changed`를 주인이 맡는지, 타이머가 모두 거절된
  고정 Log 탭이 확인에서 미룬 찾기를 하는지, Files panel이 닫힌 뒤 맡은 폴더를 곧바로 그리는지, 저장소 밖에 고정된 Log
  탭이 타이머를 걸지 않는지, 기억한 자리가 없는 space에서 peek 밑에 시작한 Files panel이 폴더 없이
  기다리다 닫힌 뒤 1초 타이머로 space 폴더를 맡아 곧바로 읽는지도 본다. 태그 때문에 느린 저장소의 다시 읽기는
  목록만 만들어 진짜 git의 답을 시계에 맞춰 놓아 주며 본다: 조건 하나씩을 어긋나게 해 태그 없는 읽기를 하지
  않거나 답을 버리는지, 답의 순서와 전체 읽기 실패 뒤의 행·이름표·고른 커밋. 모양과 색은 보지 않는다.
  잡는 실패: 저장소 없이 그리다 던짐, 부품이 저장소 없이 빈 요소를 돌려 칸이 나중에 생김, 만든 요소를
  트리에 붙이지 않음, 옮긴 폴더에 떠난 저장소의 커밋이 남음, 옮긴 뒤 찾기 전에 저장소가 남아 쓰기가
  떠난 저장소로 감, 흐린 필터가 키나 누름을 받음, 기다리는 동안 저장소에 기대는 단추가 클릭을 받음,
  좁은 칸에서 단추가 밀려 잘림(위젯 때문에도), 좁은 칸에서 위젯이 검색칸 자리까지 가져감, 좁은 칸에서
  필터 단추가 잘려 보이지도 눌리지도 않음, 좁은 칸에서 검색칸 입력 칸이 0이 되거나 토글이 ⋯ 위로
  넘침, ⋯ 팝업이 안쪽 팝업을 누르는 순간 닫히거나 ⋯ 안의 `x`를 누르는 순간 함께 닫힘, ⋯가 누르지
  않았는데 열린 채 돌아옴, 좁은 창에서 ⋯ 팝업 끝이 잘림, 위젯 옆에서 들어가는 단추가 접힘, 기다리는
  동안 접은 것이 설정 변경이나 첫 트리에서 풀림, zoom에서 패널 폭이 틀림, `frame`이 `location()`을
  읽어 큰 창에서 `render`가 끊김, Branches… 팝업의 Abort·Continue·Skip이 위젯이 읽기 전이라 아무 일 없이
  닫힘, Branches…를 열 때마다 멈추지 않는 감시가 쌓임, 기억한 화면이나 메뉴를 연 뒤 옮긴 화면의 쓰기가
  다른 저장소로 감, peek 밑에서 화면이 그 터미널의 폴더로 옮기거나 읽음, peek이 닫힌 뒤 미룬 읽기를 하지 않음,
  닫힌 뒤 먼저 온 부분 읽기가 패널의 미룬 읽기를 지움, 닫힌 직후 한 이벤트가 확인을 두 번 함, 미룬 확인을
  찾기로 합치며 위젯 읽기를 빠뜨림, peek 밑에서 다시 시작한 사본이 peek의 폴더를 따름.
- **가짜 Herdr 모듈로 그려 보는 Push dialog.** `push-shown.test.mjs`는 Log panel 테스트처럼 가짜 모듈을
  넣되 `exec`는 진짜로 두어, 추적 브랜치의 원격이 비밀번호 든 URL이나 쿼리에 토큰 든 URL(`?private_token=`)인
  임시 저장소에서 Push dialog가 계획을
  읽게 하고(영어·한국어) 그린다. git의 글이 URL을 담은 계획 오류도 넣어 본다. Push할 수 있는 계획(원격이
  그 URL)도 그 저장소의 커밋으로 만들어 넣고, 추적하지 않는 브랜치로, git push가 도는 동안으로도 그린다. 그린
  요소의 글과 툴팁 어디에도 비밀번호가 없고 호스트는 보이는지, ▾ 메뉴의 Force Push 툴팁이 될 글도 그런지,
  켜진 Push 툴팁(`pushTo`)과 아래 안내(`willTrack`, `pushingTo`)가 가린 URL로 그려지는지, 계획은 URL을 받은
  그대로 두는지 본다. 끝으로 pre-push 훅이 토큰 URL로 시작하는 100만 자 한 줄을 찍고 거절하는 Push를 Commit
  panel 쪽(`servePush`)으로 돌려, 답·`push-failed` 이벤트·띠가 토큰을 가리는지, 이벤트의 글이 답의 글 그대로인지,
  그사이 다른 저장소로 옮긴 패널의 띠에 저장소 이름이 붙는지, 그 단계가 읽는 양이 줄의 6배 아래인지 본다.
  git은 호출자의 git 설정을 빼고 돌린다. 잡는 실패: 대상 줄·계획 오류·버튼 툴팁·안내 줄 가운데 한 곳이 원문을
  그림, 가리려고 계획 값을 바꿔 Push 직전의 견주기가 어긋남, 이벤트나 이름 붙은 띠가 긴 글을 다시 자르거나 셈.
- **가짜 Herdr 모듈로 그려 보는 Git Remotes.** `remotes-shown.test.mjs`는 같은 방식으로, 원격 넷(사용자 부분에
  비밀번호 든 https, 비밀번호 든 ssh, 쿼리에 토큰 든 https, 경로에 작은따옴표가 들고 쿼리에 토큰 든 https)을 둔 임시 저장소에서 Git Remotes를 읽고(영어·한국어)
  그린다. 그린 글 어디에도 비밀이 없고 각 URL이 콘솔처럼 가린 꼴(ssh는 로그인 이름이 남음)로 한 번씩 보이는지,
  원격마다 연 원격 정의 창의 URL 칸이 원문인지 본다. 잡는 실패: 표가 원문을 그림, URL 안의 작은따옴표를 git 인용의
  끝으로 읽어 그 뒤 토큰을 남김, 가리려고 칸의 값까지 바꿔 편집이 가린 URL을 다시 씀.
- **가짜 Herdr 모듈로 돌려 보는 PR의 New Worktree dialog.** `worktree-pr-scene.test.mjs`는 로컬 bare 원격을 둔 임시
  저장소에서 창과 여는 사본을 대역 버스로 잇고 가져오기와 만들기를 진짜 git으로 돌린다. 가져오는 동안과 실패한 뒤
  Create가 아무것도 보내지 않는지, 이름을 바꾸거나 New branch를 끄면 upstream 안내와 upstream이 함께 사라지는지, 로컬
  브랜치가 옮겨지지 않는지, 닫힌 창에 온 답이 아무것도 바꾸지 않는지, 원격의 주소가 바뀌면 가져오지 않는지, Herdr가 작업을 거절하면 가져오는 중이
  풀리는지 본다. 원격은 github.com 주소이고, git이 부르는 ssh를 로컬 저장소로 잇는다. 못 잡는 것: 모양, 진짜 원격의 인증.
- **변경 눈금.** `line-changes.test.mjs`(node:test)는 손으로 쓴 작은 글에서 종류 넷, CRLF와 LF가 같음, 공백만
  바뀐 줄, 상한의 `null`, 끝에서 멈추는 다음·이전, CRLF 글의 롤백이 CRLF로 남음을 보고, 고정 시드의 글 2,000쌍에서 롤백 결과를
  `lineChanges`의 정의와 대조한다. `head-file.test.mjs`는
  `tempDir`의 실제 저장소로 상태마다와 autocrlf, HEAD에만 있는 속성, 낱자로 나눠 적은 이름, 받지 않은 blob을 받지 않음을, `head-watch.test.mjs`는 가짜 타이머와 git으로 저장소마다 하나인
  감시, 보이고 그려지는 동안만 도는 주기(그려지지 않은 사본은 읽지 않고 다시 그려지면 한 번 읽음, 거절된 다음 타이머는 다음 그리기에서), 겹친 읽기,
  `retry`와 `pokeRoot`, 콜백이 끝난 cx를 쓰지 않음(가짜 cx가 끝난 뒤 쓰이면 기록)을 본다. `new-tab-draft.test.mjs`는
  bus의 poke가 `event`가 받은 cx로 가는지 본다. `file-git.test.mjs`는 실제 저장소로
  디스크의 링크(스테이징 여부)를 본다. `change-wiring.test.mjs`는 가짜 git으로 롤백 전 HEAD 다시 읽기, 그사이 바뀐
  글·선택, 거절된 타이머와 작업, 링크, 다시 찾기(그려지지 않은 pane에서는 멈춤), 실패한 HEAD 글 다시 읽기, 상한 넘은 글,
  다른 기계로 바뀐 뒤 읽기가 끝나기 전의 키, 따로 저장소가 된 폴더, 찾기 입력칸의 롤백 키를 보고, 디스크의 실제 파일로
  글이 같은 링크와 지운 파일을 본다. `change-marks.test.mjs`는 구간 묶기·우선 순서·삭제의 자리를 본다.
  눈금이 스크롤바 위에 보이는지, 끌기가 되는지, 키가 편집기에 오는지는 실제 창에서만 본다(RECIPE Done when).
- **앱에서 눈으로만 볼 수 있는 것.** 그려진 모양과 색, 클릭·키·창의 동작, 창과 패널 사이의 요청,
  원격 space, 큰 저장소의 체감 속도, 한국어 문장이 자연스러운지. 이것들에는 자동 테스트가 없어서
  바꿀 때마다 사람이 다시 본다. 확인 절차는 RECIPE의 "Done when"에 있다.

**훅 안에서 돌려도 자기 저장소에만:** 프로그램을 띄우는 테스트(`node:child_process`를 import하거나 `Bun.spawn`을
부르는 것)는 모두 다른 무엇보다 먼저 `tools/test-env.mjs`를 import한다. 이 파일은 git 훅이 건 채 도는 변수 가운데
테스트 자신의 저장소에서 git이 하는 일을 바꾸는 것을 테스트 프로세스의 환경에서 지운다:
- 저장소를 가리키는 것: `git rev-parse --local-env-vars`가 꼽는 변수(`GIT_DIR`, `GIT_INDEX_FILE`,
  `GIT_WORK_TREE`, `GIT_OBJECT_DIRECTORY` 등)와 `GIT_QUARANTINE_PATH`. 물려받은 테스트는 임시 저장소 대신 훅의
  저장소와 인덱스를 읽고 쓴다. `GIT_QUARANTINE_PATH`는 수신 훅(pre-receive)이 받은 객체를 격리해 둔 채 도는
  동안 걸리고, 걸려 있으면 git이 어느 저장소의 ref 갱신도 거절한다(git-receive-pack의 QUARANTINE ENVIRONMENT).
- 커밋에 남는 것: `GIT_AUTHOR_NAME`·`GIT_AUTHOR_EMAIL`·`GIT_AUTHOR_DATE`(git commit이 자기 훅에 건다),
  `GIT_COMMITTER_*` 셋, `GIT_REFLOG_ACTION`(git pull이 건다). 물려받은 테스트의 커밋은 훅의 작성자와 날짜로
  만들어져, 작성자를 보는 테스트가 실패한다.
- 편집기: `GIT_EDITOR`(git commit, pull, rebase가 `:`나 `true`로 건다), `GIT_SEQUENCE_EDITOR`(rebase가 건다).
  물려받으면 테스트가 기대한 편집기가 아무 일도 하지 않는다.
테스트가 git을 부르는 길(env 없는 `execFile`, `process.env`를 복사한 env, mod의 git 실행기)이 여럿이라 부르는
자리마다 env를 넘기지 않고 테스트 자신의 환경에서 뺀다. 테스트가 import 뒤에 스스로 거는 값(임시
`GIT_INDEX_FILE`, 고정한 `GIT_COMMITTER_DATE`, `GIT_EDITOR=false`)은 그대로 걸린다. 받는 쪽 훅만 보는
`GIT_PUSH_OPTION_*`, 같은 git을 가리키는 `GIT_EXEC_PATH`는 테스트의 git을 바꾸지 않아 남긴다.
`tools/test-env.test.mjs`는 커밋하는 작은 테스트를 이 import와 함께, 없이 세 환경에서 돌린다: 미끼 저장소를
`GIT_DIR`·`GIT_INDEX_FILE`·`GIT_WORK_TREE`로 건 환경(없으면 미끼에 커밋), 수신 훅의 격리 환경(없으면 커밋이
거절됨), 고정한 날짜로 커밋하는 진짜 pre-commit 훅(없으면 훅의 작성자와 날짜). 함께면 셋 다 테스트 자신의
저장소에 자기 작성자와 날짜로 커밋한다. 그리고 프로그램을 띄우는 `*.test.mjs`마다 첫 import가 이 파일인지
본다(작은따옴표 import, `import("child_process")`, `Bun.spawn`도 센다).

**임시 폴더는 남기지 않는다:** 테스트와 도구는 임시 폴더를 `tools/temp-dir.mjs`의 `tempDir(prefix)`로만 만든다.
`os.tmpdir()` 아래에 `mkdtempSync`로 만들고, 프로세스가 끝날 때(정상 종료, `process.exit`, 던진 단언, 처리 안 된
거부, SIGINT·SIGTERM·SIGHUP) 지운다. 테스트 끝에서만 지우는 폴더는 단언이 실패해 멈추면 남기 때문이다. 테스트가
권한을 뺀 폴더(chmod 000·500)도 권한을 열고 지운다. 지우지 못하면 그 경로를 stderr에 적고 exit 1로 끝낸다.
SIGKILL은 막지 못한다. 돌려주는 경로는 `mkdtempSync`의 것 그대로라, 실경로가 필요한 테스트는 `realpathSync`로
감싼다(macOS의 `/var`는 `/private/var`의 링크). 만든 임시 폴더 안(`${base}/x-`)에 다시 `mkdtempSync`로 만드는
것은 함께 지워져 괜찮다. `tools/temp-dir.test.mjs`는 테스트를 돌린 런타임과, PATH에 있으면 다른 쪽(bun·node)에서
자식 프로세스가 닫힌 폴더를 든 임시 폴더를 만든 뒤 정상 종료·`process.exit`·실패한 단언·처리 안 된 거부·SIGTERM으로
끝나도 폴더가 없어지고 종료 코드와 신호가 그대로인지 보고, 저장소의 `.mjs`가 `os.tmpdir()`에 `mkdtemp`를 직접
부르지 않는지 본다.

**전체 오프라인 검사:** `bun tools/check.mjs`가 한 번에 돌린다. 저장소의 `*.test.mjs`(`node_modules/`, `icons/` 밖: 루트의
`layout.test.mjs`·`install.test.mjs`, `mods/workbench`의 것 각각, Launcher의 `pick-main.test.mjs`, `tools/`의
`gen-icon-theme.test.mjs`·`mod-folders.test.mjs`·`docs.test.mjs`·`test-env.test.mjs`·`temp-dir.test.mjs`)를 이 스크립트를 돌린 런타임으로
하나씩 돌려 모두 exit 0이고, 저마다 자기만의 빈 `TMPDIR`에 아무것도 남기지 않으며(남기면 그 파일을 실패로 두고 남은
항목을 적은 뒤 치운다), `mods/` 아래 mod 폴더마다 `herdr-app check`가 통과하고, 렌더 예산
(`tools/render-budget.mjs`)이 통과한다(그 명령이 없으면 두 Herdr 단계를 skip으로 적는다). `bun run check`는 그 앞에 린트
(`bun run lint`)를 돌린다. 테스트는 node 내장 모듈(`node:assert/strict` 등)만 쓰므로 bun과 node 어느
쪽으로도 돈다. `log-wait.test.mjs`, `idle-reads.test.mjs`, `ui-serve.test.mjs`, `console-view.test.mjs`, `diff-nav-scene.test.mjs`, `diff-list-scene.test.mjs`, `read-marks-scene.test.mjs`, `push-shown.test.mjs`, `remotes-shown.test.mjs`, `ui-menus.test.mjs`와 PR button과 PR popup의 `pr-popup-scene.test.mjs`, New Worktree dialog의 `worktree-pr-scene.test.mjs`, Status bar의 네 장면(`status-bar-scene.test.mjs`, `system-popup-scene.test.mjs`, `status-settings-scene.test.mjs`, `agent-popup-scene.test.mjs`)만 bun의 모듈 플러그인을 써서 node에서는 `skip: …`을 찍고 건너뛴다. CI(macOS)는 `bun run check`로 린트와 전체 검사를 돌린 뒤, 설치 쪽 테스트(`layout.test.mjs`,
`install.test.mjs`)를 node로 한 번 더 돌린다. 사용자는 bun 없이 node로 설치하기 때문이다.

**느린 엔진의 예산:** `icon-theme.test.mjs`가 테스트를 돌린 런타임과 상관없이 JIT를 끈 node
(`node --jitless`)로 규칙을 꽂는 시간을 재서, 규칙을 힌트 아래에 꽂기만 하는 단순한 순회의 8배
안인지 본다. bun은 `--jitless`를 받고도 JIT를 끄지 않기 때문이다. node가 PATH에 없거나 PATH의
`node`가 bun이면(node 없는 컴퓨터에서 `bun run`이 그렇게 놓는다) 이 측정만 `skip: …`을 찍고
건너뛴다. 시작할 때 규칙마다 하는 계산이 다시 늘어나면 여기서 걸린다. 처음 보는 이름 하나가
돌리는 정규식의 수(평균 4, 최대 16 이하)도 같은 파일이 센다.

**생성물 재현 검사:** `ICON_THEME_SOURCE=<폴더> bun tools/gen-icon-theme.test.mjs`가 임시 폴더에
테마를 다시 만들어 커밋된 생성물과 바이트 단위로 비교한다. 변수가 없으면 `skip: …`과 `ok`만
찍는다.

## 7. 알려진 한계

- 읽음 표시는 한 경로에 하나다. 인덱스에서 뺐지만 남아 있는 파일은 삭제와 추적하지 않는 파일로 두 번 보이는데, 나중에
  표시한 쪽만 표시가 남는다.
- 추적하지 않는, 폴더를 가리키는 심볼릭 링크는 읽음으로 표시할 수 없다. `git diff --no-index`가 링크 대신 그 폴더를 읽는다.
- 판을 읽는 데 오래 걸린 저장소에서는 읽은 뒤 바뀐 파일이 그 시간의 아홉 배까지 늦게 알려진다.
- 한글을 입력하는 동안 `v` 자리의 키가 어떤 이름으로 오는지 Herdr 문서에 없어 `v`와 `ㅍ`을 함께 받는다. 실제 창에서
  확인하지 않았다.
- Status bar는 `workbench` 레이아웃에만 있다([ADR 0013](adr/0013-status-bar-lives-in-the-workbench-mod-and-layout.md)). System Section은 macOS에서만 읽고, 다른 OS의
  Status bar는 Agent Section, Git Section과 설정 단추만 그린다. Agent Section을 macOS가 아닌 Herdr 창에서 돌려 보지는 않았다.
- 보이지 않던 창이 다시 보인 첫 1초 남짓은 그동안 바뀐 것이 네 화면에 아직 없다(3절 "창이 보이지 않으면 저절로 도는
  읽기를 쉰다").
- Git Section과 VCS widget(macOS의 블록, 다른 OS의 Log panel 툴바)은 같은 저장소를 각자 읽어, 둘이 함께 보이는 동안
  같은 git 읽기가 `POLL`마다 두 번 돈다. Herdr가 동시에 돌리는 `exec` 16개를 Git 화면과 나눠 쓰는데, 그 한도 근처에서
  잰 적은 없다.
- 첫 Status bar 사본은 설정 파일을 읽기 전에 git을 한 번 돌릴 수 있다(4절 "끈 항목은 읽지 않는다"). gh는 그 전에 돌리지
  않는다.
- Settings popup의 이유 줄은 팝업이 그릴 때의 `latestGitStates`다. 열린 동안 Status bar가 새로 읽어도 팝업이 다시
  그려지기 전에는 바뀌지 않는다. 사본이 여럿이면 마지막으로 그린 사본의 것이다.
- 풀 리퀘스트 항목은 github.com만 GitHub으로 친다(GitHub Enterprise는 `notGithub`). 브랜치가 추적하는 원격의 저장소에만
  물어, 포크에서 원래 저장소로 연 풀 리퀘스트는 찾지 못한다. check run은 앞의 100개(첫 쪽)만 읽고, 그보다
  많으면 그 안에 실패가 없는 한 모두 통과했어도 모름이다. Windows 창은
  `sh`가 없어 gh를 돌리지 못해 failed다(실제 Windows에서는 확인하지 않았다). 다른 계정의 토큰은 그 gh 프로세스의 환경에
  있어, 다른 프로세스의 환경을 읽을 수 있는 같은 사용자의 프로그램은 볼 수 있다. GitHub이 SAML SSO 등으로 주는 403의
  실제 헤더는 보지 않았고, 레이트 한도가 아닌 403은 거절로 친다.
- Agent Section의 값은 에이전트가 남기는 기록과 내부 캐시에서 읽는다([ADR 0014](adr/0014-agent-values-come-from-records-and-caches.md)). 그래서
  Claude Code나 Codex가 기록의 모양이나 캐시 키를 바꾸면 그 항목이 failed나 none이 된다. 구독 한도는 Claude Code가 캐시를
  고친 때의 값이고, 흐림 기준(30분)보다 드물게 고쳐 자주 흐리게 보인다.
- 다른 기계의 Active session은 Claude Code만 읽어 모델·컨텍스트·캐시·버전을 보이고, 그 밖의 에이전트는 이름과 아이콘만 보인다.
  기록 읽기 표에 없는 에이전트도 어느 기계에서든 이름과 아이콘만 보인다. 계정 폴더 선택은 이 컴퓨터에만 적용되고,
  Usage index는 이 컴퓨터의 기록만 센다.
- omp는 기본 에이전트 폴더(`~/.omp/agent`)만 읽는다: `--profile`로 고른 다른 프로필은 이유를 보이고 읽지 않으며,
  `OMP_PROFILE`로 고른 프로필과 환경 변수로 옮긴 폴더는 알아보지 못한다. 확장이 등록한 플래그는 값을 받지 않는 것으로 읽는다(omp `flagConsumesValue`와 같다). `--plan` 뒤의
  `--no-session`은 값일 수도 있지만 기록을 끈 것으로 읽어, 기록이 있어도 보이지 않을 수 있다. 표준 입력이 터미널이 아닌 omp의 메모는 찾지 않고,
  `lsof`가 그 입력을 말하지 않으면 앞 세션이 보일 수 있다. omp의 메모에는 프로세스가 적혀 있지 않다:
  일시 정지(`ctrl-z`)한 omp A를 두고 같은 터미널·폴더에서 B가 돌고 끝난 뒤 `fg`로 A를 되살리면, omp는 메모를 다시 쓰지
  않아 A가 메모를 다시 쓸 때까지 Agent Section과 This session이 B의 세션을 보인다. omp가 세션마다 쥐는 소유 잠금(macOS는
  `~/.omp/run/session-owners/<세션 id>.lock`의 `flock`, Linux는 추상 소켓)으로 주인을 가릴 수는 있지만 플랫폼마다 방법이
  달라 쓰지 않는다. omp의 메모 이름(`pts-N`)은 omp 소스의
  규칙대로 정했고 실제 Linux에서 돌려 보지는 않았다. omp는 이 컴퓨터에서만, Windows가 아닐 때만 읽고, Today·Accounts에는 들지
  않는다. 컨텍스트는 omp가 화면에 더하는 마지막 응답 뒤 메시지의 어림만큼 작을 수 있고,
  트리에서 다른 갈래로 옮겨 간 뒤에는 파일의 마지막 응답 기준이라 에이전트 화면과 다를 수 있다.
- OpenCode 세션은 추정이다. 기록에 터미널도 프로세스도 없어 폴더와 시각으로 고르고, 같은 폴더에 OpenCode가 둘 이상 돌면 고르지
  않는다. 같은 폴더에 쓰고 bar가 그 터미널을 처음 읽기 전에 끝난 OpenCode의 세션, 두 읽기 사이에 같은 폴더에서 시작해 쓰고 끝난
  OpenCode의 세션은 가려낼 수 없어 고를 수 있다. TUI가 옮겨 간 세션은 거기에 쓰기 전엔 옛 세션이 보인다. 고른 뒤 같은 폴더에서
  이웃을 본 pid는 이웃이 끝난 뒤에도 고른 세션에 머물러, TUI가 새로 연 세션을 따라가지 않는다. `--continue`의 첫 읽기가 붐빈 폴더에서 이뤄지면 이어 받은 세션 대신 이웃이
  떠난 뒤 바뀐 세션만 고른다. `--server`·`run --worktree`와 `run --archived`의 새 세션(이름 붙은 세션·fork 원본 없음)은 읽지 않는다.
  `lsof`의 `LC_ALL=C.UTF-8`은 macOS에서만 확인했다: 그 로캘이 없는 시스템에서는 ASCII 밖 이름의 폴더가 맞지 않아 세션을 찾지 못한다. 폴더는 `lsof`가 준 실제 경로와 `directory`를 그대로
  비교해, OpenCode가 심볼릭 링크 경로를 적는 경우(예: `/tmp`)는 실제 OpenCode로 확인하지 않았다. 데이터베이스는 기본 자리만
  읽는다: `OPENCODE_DB`, `XDG_DATA_HOME`, `OPENCODE_CHANNEL`·`OPENCODE_DISABLE_CHANNEL_DB`로 옮긴 데이터베이스는 따라가지 않는다.
  OpenCode는 이 컴퓨터에서만, Windows가 아닐 때만 읽고, Today·Accounts에는 들지 않는다. 표의 키는 Herdr 프로그램 키가 `opencode`라고
  보고 정했고(없으면 `app`으로 찾음), 실제 Herdr에서 확인하지 않았다.
- Pi 기록은 추정이다. OpenCode와 같은 한계(같은 폴더에 Pi가 둘이면 고르지 않음, 처음 읽기 전이나 두 읽기 사이에 쓰고 끝난 Pi의
  기록은 가려내지 못함)에 더해, 같은 세션 폴더 이름을 쓰는 다른 폴더가 더 자주 쓰면 이 폴더 기록이 가장 새 8개 밖으로 밀려
  찾지 못하고, `/resume`으로 연 기록은 Pi가 거기에 쓰기 전에는 보이지 않는다. Pi는 시작할 때 `process.title`로 macOS의 `ps`가 보이는
  인자를 지운다. Herdr가 주는 `argv`도 그렇게 지워지는지는 실제 Pi로 확인하지 않았고, 지워지면 `--no-session`·`--session`을 보지
  못해 추정으로 돌아간다. `PI_CODING_AGENT_DIR`, `PI_CODING_AGENT_SESSION_DIR`, 설정의 `sessionDir`은 mod가 Pi의 환경과 설정을 보지
  않아 따라가지 않는다. 다른 폴더 기록의 id는 풀지 않는다(Pi는 그 기록을 이 폴더로 fork하고, 그 새 기록은 추정으로 찾는다). id
  앞부분에 맞는 기록이 여럿이면 Pi가 그 기록에 쓸 때까지 고르지 않는다. 이름 붙은 id를 찾을 때까지는 읽을
  때마다 세션 폴더의 머리줄을 모두 읽는다. 요약 없는 `/tree`는 항목을 쓰지 않고 갈래를 옮겨, 다음 항목이 쓰일 때까지 앞 갈래의
  컨텍스트를 보인다. 초 단위만 주는 `stat`에서는 기준 시각과 같은 초에 쓴 기록을 다시 쓰일 때까지 고르지 않는다. GNU `stat`은 가짜
  명령으로만 시험했다.
  Pi는 이 컴퓨터에서만, Windows가 아닐 때만 읽고, Today·Accounts에는 들지 않는다.
- This session은 Codex 세션의 하위 에이전트 rollout을 읽지 않아 하위 에이전트 몫을 세지 않는다. Codex rollout의 캐시 쓰기
  (`cache_write_input_tokens`)가 `input_tokens`에 든다는 것은 이 컴퓨터의 rollout에서 값이 모두 0이라 확인하지 못했다.
- Codex 프로세스가 세션 rollout(`source` "cli") 두 개를 함께 열어 두면 Codex Active session은 빈칸이다. 실제 codex 프로세스가
  `/new` 뒤 옛 rollout을 닫는지는 확인하지 않았다.
- Usage index의 중복 키는 53비트 해시라, 두 응답이 같은 해시를 가지면 하나가 빠진다(백만 요청에서 어느 둘이 겹칠 확률 약
  1/18,000). 한 응답이 두 기록에 서로 다른 usage로 복사되면 먼저 읽은 쪽을 센다. Claude Code fork가 복사한 줄과 Codex
  fork가 부모의 `token_count`를 새 rollout에 복사하는지는 확인하지 않았다(복사한다면 Codex는 두 번 셀 수 있다).
- System popup은 Status bar와 모듈을 함께 쓰는 것(`latestKept`)으로 새 읽기를 받는다. 사본끼리 모듈을 함께 쓰지 않는
  경우에는 연 순간의 값만 보이고 65초 뒤 흐려진다. 그런 경우가 실제로 생기는지는 확인하지 않았다(`hand-over.js`가
  말하는 경우와 같다).
- Files panel에서 처음 보는 폴더의 git 표시가 100 ms보다 늦으면, 표시가 올 때까지 바뀐 파일도 색과 글자가 없고
  무시된 파일도 흐리지 않다. 그사이 연 파일 팝업에는 닫을 때까지 Show Diff가 없고, 그사이 연 메뉴에는
  저장소 밖이거나 바뀌지 않은 파일이어도 Show Diff와 Show History가 꺼진 채 남는다.
- Files panel의 휴지통으로 이동은 macOS 15 이상, macOS 창, 이 컴퓨터의 space에서만 된다. 다른 머신 space, Linux 창,
  Windows 창에서는 Files panel에서 지울 길이 없다. Windows 창의 이 컴퓨터에는 새 파일·새 디렉터리·이름 변경·복제가 없다.
- Files panel의 복사·붙여넣기는 macOS 창, 이 컴퓨터의 space에서만 된다(`osascript`). 복사는 한 줄씩이다. Herdr 앱의
  `exec`로 `osascript`를 돌릴 때 macOS 권한 창이 뜨는지는 확인하지 않았다(터미널에서는 뜨지 않았다). 쓰기가 첫 파일만
  남기는 원인은 모르고, 다시 읽기와 한 번의 다시 쓰기로 덮는다.
- 이름 변경, 복제, 붙여넣기는 검사 뒤 새 경로에 놓인 것을 따라가 쓰지 않는다. 그런 것을 따라갈 수 있는 두 대체 길은
  다른 계정이 대상 폴더를 바꿀 수 있으면 아무것도 바꾸지 않고 `failed`(이유 문장)로 끝난다. 판단은 `file-ops.js`
  `sharing`이 `ls -ldn <폴더>/.`의 소유자·권한 비트로 한다. (1) 하드 링크가 없는 디스크(exFAT 등, 그리고 `ln`에
  `-P`가 없는 기계)에서 파일의 복제·붙여넣기는 `set -C`로 만든 빈 파일을 확인한 뒤 `cat`으로 쓰므로, 그사이 다른
  계정이 그 파일을 지우고 링크를 놓으면 따라 쓴다. 그래서 대상 폴더가 내 것이고 그룹·기타 쓰기 비트가 없을 때, 또는
  sticky 비트가 있고 내 것이나 root 것일 때만 한다. sticky 폴더에서는 항목의 주인, 폴더의 주인, root만 그 파일을
  지우거나 바꿀 수 있다. (2) 이름 변경이 `mv`로 가는 경우(폴더, 하드 링크를 못 만드는 파일) GNU·uutils·macOS·BSD가
  아닌 `mv`(busybox 등)는 `-T`·`-h` 없이 돌아 그사이 새 이름에 놓인 폴더 링크 안으로 옮기므로, 대상 폴더가 내 것이고
  그룹·기타 쓰기 비트가 없을 때만 한다. sticky 비트는 남이 새 항목을 만드는 것을 막지 않고 새 이름은 아직 누구
  것도 아니라 이 길을 막지 못한다. ACL은 `ls`가 `+`로 표시할 때만 거절 이유로 본다: macOS `ls`는 확장 속성이 있으면
  `@`를 대신 보이고 busybox `ls`는 둘 다 보이지 않아, 그런 ACL이 주는 쓰기 권한은 놓친다. root는 막지 않는다. `-T`·`-h`가
  있어도 그사이 놓인 파일·링크는 이름 변경이 그 자리를 차지하고(따라가지는 않음), macOS에서 그사이 놓인 진짜 폴더면
  그 안으로 옮겨져 `failed`가 된다. 복제·붙여넣기에서 그사이 진짜 폴더가 놓이면 사본의 두 번째 이름이 그 폴더 안에
  남고 `exists`가 된다. 새 디렉터리(`mkdir`)는 틈이 없고, 새 파일의 `set -C`가 셸마다 `O_EXCL`로 여는지는
  확인하지 않았다. busybox에서는 돌려 보지 않았다(`mv --version`이 실패하고 `uname`이 Linux인 대역으로만 확인).
- 복제·붙여넣기가 만든 폴더의 확인(`file-ops.js` `enter`)은 디렉터리 항목 번호에 기대며, 가정이 셋 남는다. (1) 같은
  대상 폴더에 있던 사용자 자신의 빈 0700 폴더를 다른 계정이 새 이름 자리로 옮겨 놓으면 확인을 통과해 사본으로
  채워진다(그 계정은 이미 그 폴더를 옮기거나 지울 수 있다). (2) 대상 폴더 바로 안에 마운트된, 사용자 것인 빈 0700
  디스크의 루트가 만든 직후 읽은 번호와 우연히 같으면 통과한다. (3) 한 폴더의 번호는 경로로 읽든 `.`으로 읽든 같다고
  본다. APFS와 Linux tmpfs에서 확인했고 exFAT·SMB·NFS에서는 확인하지 않았다. 다르면 복사가 `failed`로 멈출 뿐
  잘못된 곳에 쓰지는 않는다.
- 파일 작업은 새 경로의 마지막 이름만 따라가지 않고, 그 위쪽 폴더는 경로대로 따라간다. 원본이나 대상 경로의 위쪽
  폴더를 다른 사용자 계정이 소유하거나 그 폴더를 담은 폴더에 그 계정이 쓸 수 있으면, 그 계정은 작업 전에 그 폴더를
  링크로 바꿔칠 수 있고 작업은 링크가 가리키는 곳에서 일어난다. 바꿔치기는 실행 전에 일어나므로 스크립트가 시작할
  때 폴더를 고정해도 막지 못하고, `sh`에는 폴더를 핸들로 붙잡고 그 안에서 링크를 따라가지 않고 여는 길이 없다. 경로
  위쪽 폴더의 소유자를 보고 거절하면 함께 쓰는 폴더의 정상 작업까지 막으므로 보지 않는다. 편집기 저장과 휴지통 이동도
  같다.
- 파일 메뉴는 줄 하나에만 작용한다(여러 파일 고르기 없음). 이름 변경·휴지통 이동은 열린 편집기 탭을 따라가지 않아, 그
  탭은 옛 경로에서 디스크에서 지워진 파일처럼 남는다. 되돌리기는 없다.
- 본문 메뉴의 잘라내기·복사는 글 전체(`value()`, 최대 UTF-16 단위 400,000)를 받아 자른다. 고를 때만 부른다. 붙여넣기는
  받은 글을 그대로 넣어, `\r\n` 파일에 `\n` 글을 붙이면 줄 끝이 섞인다.
- 본문 붙여넣기는 Finder가 복사한 파일들만 있는 클립보드에서도 켜지고, `read_from_clipboard()`가 준 글을 그대로
  넣는다. 실제 창에서 두 절대 경로가 구분자 없이 이어져 들어갔다(첫 경로 뒤만 보았다). 그 호출은 글 하나만 주고
  그 글이 파일 URL에서 왔는지 알릴 형식 정보가 없어(`gpui-kit.d.ts`) 경로마다 줄을 나눌 수 없다. 경로 사이의
  경계도 글에서 알아낼 수 없다: `/a/b/c/d`는 경로 둘로도 하나로도 읽힌다.

- 태그 때문에 느린 저장소에서 Commit list를 다시 읽을 때, 먼저 보이는 목록에는 태그에만 달린 커밋이 없고 지우거나
  옮긴 태그의 이름표가 옛 자리에 있다가 전체 읽기가 오면 맞춰진다. 그사이 내려 본 사람에게는 화면에 든 행 사이로
  그런 커밋이 끼어들 수 있지만 맨 위 행은 그대로다. 태그에만 달린 커밋을 새로 받아 온 직후라면 먼저 보인 목록의
  끝쪽에서 고른 커밋이 첫 묶음 밖으로 밀려 고름에서 빠질 수 있고, 먼저 보인 새 커밋을 고른 채 전체 읽기가 오기 전에
  폴더를 떠나면 돌아왔을 때 그 고름이 없다. 이런 저장소는 다시 읽을 때마다 태그 없는 `git log`와 HEAD
  확인이 한 번씩 더 돈다.
- Commit list의 다시 읽기가 보이는 곳까지만 읽는 것은 같은 보기에서 No Merges와 Collapse Linear Branches가
  꺼져 있을 때뿐이다. 그 밖(No Merges, Collapse, 다른 브랜치 한정·필터·옵션으로 바꾼 직후)에는 목록을 읽었던
  깊이까지 읽는다. 고른 커밋, anchor, 그리던 행이 꽉 찬 첫 답에 없으면 그 깊이까지 한 번 더 읽어, 첫 답만큼
  더 읽는다. 이력에서 사라진 커밋(amend, 브랜치 삭제)도 아래로 밀린 것과 가리지 못해 그렇다(4절 "Log의 읽기와
  필터").
- 다시 읽은 뒤 놓은 행은 내려가면 다음 묶음으로 다시 읽는다. 그래서 End 키는 다시 읽은 만큼의 끝으로 가고,
  아래 묶음을 다시 볼 때마다 git log 한 번씩이 든다.
- 다음 묶음은 `--skip`으로 이어 읽어, 그 사이 이력이 바뀌었는데 ref 확인(10초 확인이나 폴더 감시가 깨운
  확인)이 아직이면 바뀐 이력의 묶음이 붙는다. 위에 커밋이 생겼으면 경계의 커밋이 두 번 보이고, 위에서 커밋이
  빠졌으면 하나를 건너뛴다. 다음 ref 확인이 목록을 처음부터 다시 읽어 바로잡는다. 짧게 다시 읽은 목록에서는
  이 경계가 내려 본 깊이가 아니라 보이는 곳 아래의 묶음 끝(보통 1,000번째 행)에 온다.
- Diff popup을 옆에 두거나 새 탭으로 옮기면 새 사본이라 diff를 다시 읽고 스크롤과 가로 위치가 처음으로
  돌아간다. 파일 팝업에서 옮긴 파일은 편집기 pane에서 맨 위부터 열린다.
- Diff popup의 파일 이동은 연 순간의 목록을 따른다. 그 뒤 생긴 파일은 다시 열어야 들어오고, 2,000개로 자른
  목록은 자른 끝에서 멈춘다. 떠난 파일의 읽기 둘이 모두 답하지 않으면 새 파일은 하나를 러너의 시계가 포기할
  때까지 기다린다. 옮길 때마다 버스에 사건이 하나씩 쌓여, 숨어 있던 사본이 그사이 8개보다 많이 놓치면 다시
  보일 때 한 번 더 읽는다.
- `diff-*` 명령은 보이는 Diff 사본 모두에 가므로, 팝업 뒤에 보이는 Diff pane도 함께 움직인다. 키는 포커스된
  것만 움직인다.
- 찾기: 되돌아가기가 터지는 정규식은 한 번의 `exec`가 약 0.5초 동안 모든 mod를 멈춘 뒤에야 `slow`로 멈춘다(4절
  "찾기는 타이머 차례로 나누고"). 편집기 글자는 칠할 수 없어(`EditorState`에 장식 호출이 없다) 편집기에서는 지금
  결과의 선택과 눈금뿐이다. 센 결과 10,000개 뒤의 선택은 바꾸기 한 번이 바꾸지 않고 처음 결과로 옮긴다. 수십만 자
  바꿀 글은 누를 때 감시를 걸기 전에 한 번에 읽어 창이 잠깐 멈춘다. 렌더링은 TextView를 넘는 결과를 찾지 않는다. 줄 보기는 잘린 글의 보이는 데까지만 세어,
  바꾸기 키로 편집기에 넘어가면 전체를 다시 세어 개수가 늘 수 있다. 줄 보기의 칠은 한 번 그릴 때 600개까지이고, 아스키
  밖 글자가 있는 줄에서는 몇 칸 어긋날 수 있다. 아스키 밖 글자가 보이는 색 있는 줄은 색 조각마다 요소를 하나씩 만들어
  (`painted`), 그런 줄이 화면을 채우면 찾기 없이도 한 번 그리기가 22~31 ms였고 찾기를 켜면 27~49 ms였다(줄마다 조각
  77개인 78줄, 1,600×1,720, herdr-app 0.1.21 `check`, 8번씩). 렌더 예산의 `tab-rows`가 색 없이 찾기의 칠만 재는 까닭이다. 색 있는 편집기의 바꾸기 한 번과 모두 바꾸기는 100 KB에서 약 0.6~0.8초
  창을 멈춘다. 모두 바꾸기는 찾는 동안 글이 바뀌면 알리지 않고 바꾸지 않는다.
- 편집기 pane이나 그 Herdr 탭을 닫거나 Herdr를 끝낼 때는 묻지 않는다. Herdr에 닫기를 막는 API가 없다. 저장
  안 한 글은 초안을 쓰는 pane(`editor` 열쇠가 있는 pane)이면 초안에서 돌아오지만, 마지막 초안 쓰기 뒤 1~5초의
  입력은 잃을 수 있고 UTF-16 단위 400,000이나 초안 1 MiB를 넘는 글은 초안이 없어 잃는다(머리줄 상태가 미리
  알린다). props에 `file`만 넣어 연 pane의 글도 초안이 없어 잃는다. 다른 기계로 저장하는 중에 닫으면, 사본을 쓴 뒤 `hc`를 돌릴 `sh`가 시작하기 전의 짧은 틈에는
  저장되지 않는다(사본은 10분 뒤의 저장이 지운다).
- 저장은 파일을 같은 권한의 새 파일로 바꾼다(Herdr의 쓰기). 하드 링크는 옛 글로 남고 소유자·확장 속성은
  이어지지 않는다. 다른 기계에서 읽을 수 없는 파일은 지워진 것으로 보인다(Herdr의 원격 읽기).
- 다른 기계의 저장은 그곳에서 다시 읽어 비교한 뒤 `hc`로 쓴다. 그 사이에 바뀐 것은 덮어쓴다.
  뷰어는 Windows 창에 POSIX 도구(`sh`, `mkdir`)가 없으면 Linux 기계의 파일을 저장하지 못하고(그곳에 쓰기 전에
  로컬 임시 폴더에서 실패), 그림을 옮겨 오지 못하며, 새 탭에 저장 안 된 수정을 넘기지 못한다. 로컬 `sleep`이
  없으면 `link.js`의 대기가 바로 끝나 다른 기계의 마크다운 클릭이 옆 편집기 pane 대신 팝업으로 열린다. 활성 WSL
  배포판에 `powershell` 없이 `powershell.exe`만 있으면 Windows 표시 언어를 읽지 못해 영어(또는 전 언어)로 남고
  다시 묻는다. Restore dialog와 Interactive Rebase dialog의 Diff는 dialog 위 dialog가 뜨는지 확인하지 않아
  팝업이 아니라 탭으로 열린다.
- Git 탭과 옆에 둔 Diff는 `git-tools.tabs`에 자기를 기록하기 전까지 뷰어로 읽힌다(`pane-family.js`). 그사이
  cmd-o, 파일 열기, `>_`가 그 pane을 뷰어로 고를 수 있으나 닫거나 덮어쓰지는 않는다. 한 탭에 이 mod의 새
  pane이 둘 이상 생기면 Keep Beside는 기록하지 않아 그 Diff는 계속 뷰어로 읽힌다. `panes()`가 새 pane을
  보이기까지의 시간은 실창에서 재지 않았다.

- 답하지 않는 git 호출의 상한은 시계를 실행기에 건네는 곳에만 있다. 모든 화면과 Commit panel이 대신
  돌리는 작업은 시계를 건네고, Files panel의 읽기(`files-data.js`, 화면 밖 모듈 함수)만 건네지 않아 그런
  호출을 끝없이 기다린다. 답이 왜 사라지는지(약속이 안 풀리는지, 기다리던 작업이 버려지는지)는 가르지 않았다.
  다른 레이아웃에서 돌아온 사본이 첫 그리기 전에 부른 호출은 시계도 울리지 않아 이 상한이 닿지 않는다
  ([플랫폼](herdr-mod-platform.md)). 그래서 열리자마자 읽는 패널(Log panel, Commit panel, VCS widget 블록,
  Files panel)은 첫 읽기를 타이머(`cx.timer.after(0)`)에서 시작해 그 틈을 피한다. Log panel, Commit panel,
  VCS widget 블록은 6초(`FIRST_LOOK`) 뒤에도 끝나지 않은 첫 읽기를
  한 번 다시 하는 안전망을 두어, 타이머에서 시작한 읽기마저 답을 잃는 다른 계기가 있으면 그때 6초쯤 빈다.
  시계도 `FIRST_LOOK`도 없는 Files panel은 그런 계기에 폴더 읽기의 답이 올 때까지 스켈레톤이다(git의 답만
  없으면 표시 없는 폴더다). Log panel과 VCS widget
  블록은 `init`의 첫 읽기 타이머와 `render`의 `catchUp`이 둘 다 0 ms 타이머를 걸고, 같은 지연의 두 타이머가
  어느 순서로 울릴지는 정해져 있지 않다. 그래서 둘 다 울릴 때 폴더를 이미 맡았는지 다시 보아, 어느 쪽이 먼저
  울려도 두 번 읽지 않는다. Commit panel의 `render`는 첫 이동에서 읽지 않는다. Files panel은 `init`에서 폴더를
  맡아, 첫 그리기 전에 포커스가 옮겨 가지 않았으면 `render`가 타이머를 걸지 않는다. 옮겨 갔으면 첫 읽기 타이머가
  그 이동을 먼저 맡을 수 있고 그때 `render`의 타이머는 할 일이 없으므로, 첫 읽기 타이머가 다시 그린다.
  `first-reads.test.mjs`가 소스에서 `init`에서 읽는(`refresh`나 `this.load`를 부르는) 패널이 타이머의 콜백
  안에서만 읽고 그중 하나가 0 ms인지 본다(타이머 호출의 인자 자리에서 부른 읽기는 곧바로 읽는 것으로 친다).
  peek이 닫히거나 창이 다시 보인 뒤 도는 `peekHold`·`awayHold`의 콜백(둘째 인자)도 나중에 도는 것으로 친다. 다른
  이름의 읽기와 부품이 자기 `init`에서 띄우는 읽기는 보지 않는다. 한 누름이 다른 팝업을
  닫으며 VCS widget 팝업을 여는 경우도 같은 틈이라, 이 팝업은 첫 읽기를 타이머(`cx.timer.after(0)`)에서
  시작하고 6초 뒤에도 한 번도 읽지 못했으면 한 번 다시 읽는다. 자기 팝업이 열린 채 위젯을 누르면 팝업을
  닫기만 하고 새로 열지 않는다(`popup-press.js`). 팝업의 답이 그 누름보다 먼저 위젯에 닿을 수 있어, 답이
  온 뒤 200ms(`SAME_PRESS`) 안의 누름도 닫는 누름으로 본다.
- `openSpaceTab`으로 여는 탭(Compare tab들, 리비전의 저장소, History, Update Info tab)은 같은 종류의 옛 탭을
  닫으며 열려, `init`이 곧바로 띄운 첫 읽기가 같은 틈에 걸린다([플랫폼](herdr-mod-platform.md)). 그래서 이
  화면들은 첫 읽기를 타이머(`cx.timer.after(0)`)에서 시작하고, 6초 뒤에도 한 번도 읽지 못했으면 한 번 다시
  읽는다(`FIRST_LOOK`). 읽는 중 표시는 `readTurns`라 답 없는 읽기가 새로고침을 막지 않고, 늦게 온 옛 답은
  먼저 보인 새 답을 덮지 않는다. 새로고침이 없는 리비전의 저장소 탭은 트리를 한 번 보이면 뒤에 온 답을
  버려, 사람이 연 폴더를 다시 접지 않는다. `first-reads.test.mjs`가 소스에서 `init`의 `this.load(`가 모두
  타이머 안에 있는지, `cx.timer.after(0)`과 `FIRST_LOOK` 타이머가 읽는지, `readTurns`로 읽기 순번을 받는지
  본다. 동작 자체는 node로 잡을
  이음매가 없어 실제 창에서 확인한다. 타이머에서 시작한 첫 읽기마저 답을 잃는 다른 계기가 있으면 그 탭은
  6초쯤 스켈레톤이다.
- 다시 불러온 직후 읽기 작업 안의 `cx.notify()`가 그리지 않는 일은 Log panel에서만 보았고 Log panel만
  자기 타이머로 첫 답을 그린다(5절). Commit panel, VCS widget, 탭과 팝업은 아직 작업 안에서만 notify하므로,
  같은 일이 나면 다른 일로 창이 다시 그려질 때까지 스켈레톤에 남을 수 있다.
- 호스트 작업 한도(5절)에 닿아 읽기 차례(`readTurns`)를 연 뒤의 작업이 거절되면, 그 읽기는 `STUCK`(80초,
  Conflicts dialog는 6초)이 지날 때까지 "읽는 중"으로 남고 그동안의 새로고침은 그 끝을 기다린다. Log panel의
  저장소 찾기와 주기 읽기, Commit panel, VCS widget, Stash tab, 비교·기록·리비전·Update Info 탭, Push dialog가
  그렇다. 표시를 되돌리지 않고 남긴 것은 그 시간이 지나면 풀리기 때문이다. 대화상자는 거절된 요청을 "결과는
  패널에 보인다"로 끝낸다(`askOwner`): 패널이 그 요청을 받았는지는 대화상자가 알 수 없다.
- 지운 worktree에서 연 탭(Diff tab, Compare tab, History, Update Info tab, 리비전의 저장소)과 대화상자는 그 뒤의
  읽기가 실패하면 "git을 시작하지 못했습니다: git이 설치되어 있지 않거나 폴더가 없습니다."를 보인다. Herdr의
  글("`herdr.exec`: cannot run git: No such file or directory (os error 2)")로는 git이 없는 것과 폴더가 없는 것을
  가를 수 없어서다. 없는 폴더를 안내로 바꾸는 것은 따라가는 폴더를 읽는 Log panel, Commit panel, Files panel뿐이다.
- 숨은 패널(Log panel, 다른 쪽이 보이는 Commit panel·Files panel)은 보이던 폴더의 감시를 그대로 쥔다. 사본마다
  하나라 늘지 않아서다. 폴더를 떠날 때만 멈춘다.
- 폴더에서 시작한 읽기는 그 폴더를 떠나도 끝까지 돈다. 500 ms보다 오래 멈췄다 옮긴 폴더는 곧바로 읽으므로,
  거기서 바로 떠나면 보이지 않을 읽기가 한 번 돈다. 실행기의 줄에서 아직 시작하지 않은
  읽기도 버리지 않는다: 실행기는 쓰기와 함께 쓰이고(쓰기는 떠나도 해야 한다) 꺼낸 기억이 같은 실행기를 다시 쓰므로,
  버리려면 줄에 읽기·쓰기를 가르고 버린 답을 모든 부품이 실패가 아닌 "지난 것"으로 받아야 한다.
- 폴더를 500 ms 안에 이어서 옮기면 마지막 옮김 뒤 500 ms 동안은 기억한 화면(또는 스켈레톤)만 보이고
  새로고침도 그 끝까지 미뤄진다. 기억한
  화면의 Commit panel에서 그사이 누른 커밋은 기억한 목록과 Included로 그 폴더의 저장소에 쓴다(옮긴 직후의
  읽기가 끝나기 전에 누를 때와 같다). Log panel과 VCS widget은 그동안과 저장소 찾기가 답할 때까지
  쓰기 단추·메뉴·명령이 켜진 채 아무 일도 하지 않는다(알림 없이). 찾기가 git에 닿지 못하면(원격
  machine이 끊김 등) 기억한 화면이 그대로 보이고, 쓰기는 다음 찾기가 답할 때까지 아무 일도 하지 않는다.
  git이 아예 답하지 않으면 그 읽기를 놓는 `STUCK`(80초)까지 Refresh 단추만 돈다.
- Log panel은 폴더를 옮긴 첫 그림을 떠난 저장소로 그린다. 옮김은 그 그림의 `render`가 건 0 ms 타이머의
  `refresh`가 받기 때문이다(떠난 폴더의 감시와 읽기를 멈추는 일이라 `render`에서 못 한다). 그 타이머는 그
  그림을 그린 차례에 걸려, 사람이 그 그림을 보고 누를 때는 이미 저장소를 비웠다. 보이는 저장소 안의
  `cd`는 고른 커밋이 없으면 다시 그리지 않아, 창은 찾기가 답할 때까지 그 저장소의 마지막 그림을
  둔다(그사이 다른 일로 그려지면 칸별 스켈레톤). submodule로 `cd`해도 그때는 찾기가 답할 때까지 보이는
  것이 바깥 저장소의 행이다. 커밋을 골라 두었으면 기억한 화면이 없는 어느 `cd`든 고른 커밋을 풀며 곧바로
  칸별 스켈레톤이 된다. 그 그림 위의 Log panel 쓰기 단추와 메뉴는 저장소가 없을 때처럼 아무것도 쓰지
  않는다.

- git이 셸을 찾지 못하는 자리에서는 Log panel이 태그의 이름이 바뀐 것을 다음 ref 변화나 Refresh까지 보지
  못할 수 있다. 그때 대신 읽는 목록의 태그는 이름 순서의 짧은 해시뿐이라(Log의 읽기와 필터), 두 읽기 사이에
  태그 하나를 같은 커밋에 다른 이름으로 다시 만들고 옛 이름을 지워 이웃 태그 사이 자리가 그대로면 상태가
  같다. 추가·삭제·이동은 놓치지 않는다.

- 다시 불러오기와 닫힌 화면의 껍데기는 힙을 돌려주지 않는다(5절). 다시 불러올 때는 옛 사본의 `close`가
  불리지 않아 비울 기회가 없다. 그래서 오래 켜 둔 앱은 설치를 거듭하거나 큰
  저장소의 탭을 여닫을수록 힙이 줄고, 풀려면 앱을 다시 시작해야 한다.

- Restore는 그사이 다른 내용을 스테이징한 경로와 충돌 중이던 경로의 스테이징을 되살리지 않는다
  (파일은 되살리고 결과에 알린다). 스테이징을 담기 전의 기록과 커밋 없는 저장소의 기록은 파일만
  되살린다.
- `Intent:` 줄을 싣기 전의 꼴인 기록은 `git add -N`으로 알리기만 한 파일을 빈 파일의 스테이징으로
  담고 있어 가를 수 없다. 그런 기록에서는 Restore 뒤 빈 내용이 스테이징된 파일(`AM`)로 돌아오고,
  경로 없는 `git commit`이 빈 파일을 커밋한다. Rollback 때 디스크에 없는 intent-to-add 파일도
  `diff-files`가 삭제로 보여 가르지 못한다.
- submodule(gitlink) 경로를 Rollback하면 인덱스만 HEAD로 돌아가고 submodule의 체크아웃은
  그대로다. 그래서 Restore는 그 경로를 "롤백한 뒤에 변경되었습니다"로 건너뛰고, 스테이징했던
  gitlink는 되살아나지 않는다. 그 이유 문장도 실제와 맞지 않는다.
- Restore의 인덱스 쓰기가 중간에 실패하면 앞 묶음에서 쓴 스테이징은 남는다. 결과는 쓰지 못한
  경로와 git의 글을 알린다. 남은 `index.lock`은 파일을 쓰기 전에 Restore 전체를 멈추므로, 이
  결과는 파일을 쓴 뒤 다른 git이 인덱스를 잡은 경우에만 생긴다.
- Restore의 "그사이 바뀐 것"은 시작할 때의 디스크다. 확인과 쓰기 사이(파일 몇 개면 수십~100 ms)에
  다른 프로그램이 같은 파일을 고치면 그 내용이 덮일 수 있다. 확인과 쓰기를 한 번에 하는 git
  호출이 없다. Rollback의 확인과 쓰기 사이에도 같은 종류의 틈이 있다.
- Herdr 앱 홈을 다른 컴퓨터로 복사하거나 동기화하면 두 앱의 사본 식별자가 같아질 수 있다. 그런
  두 앱이 같은 순간에 같은 저장소를 롤백하면 기록이 섞일 수 있다.
- 가장 최근 Rollback snapshot과 그 두 번째 부모는 `git log --all`처럼 모든 ref를 보는 명령에
  커밋으로 보인다. `git log --all --decorate`에는 HEAD 역사의 뿌리 커밋에
  `refs/git-tools/deleted-branches` 장식이 붙는다(새 커밋이 보이지는 않는다).
- 지운 브랜치는 약 30일(git의 reflog 정리 기본값) 동안만 남고 mod가 늘리지 않는다. 목록은 최근
  50개까지다. 기록은 그 저장소(그 기계의 그 클론)에만 있다: `push --all`과 clone은 옮기지 않고,
  `push --mirror`는 ref만 옮기고 reflog는 옮기지 않는다.
- 지운 브랜치의 reflog가 가리키는 커밋 객체가 사라진 저장소(손상)에서는 목록 전체가 git의 오류가
  될 수 있다.
- 터미널이 worktree 안에 있는지는 Herdr가 알려 주는 폴더 문자열로만 가린다. 링크로 닿은 폴더
  (`/private/tmp` 대신 `/tmp`)는 안으로 보지 않고, Herdr가 아직 새 폴더를 모르는 셸은 옛 폴더로 본다.
  두 번째 쓰기 잠금의 키는 git이 적어 둔 worktree 경로라, 같은 폴더를 링크로 연 화면은 다른 잠금을 쓴다.
- 쓰기 잠금은 이 mod 안에서만 막는다. 다른 git 클라이언트·훅이 같은 worktree를 같은 순간에 바꾸는 경우는
  막지 않는다. 분리 직전에 그 브랜치에 들어온 커밋은 분리를 멈추지만(`branches.worktreeNewCommits`), 다음은
  막지 않는다:
  - 확인한 뒤 쓰기 전에 그 worktree의 폴더가 같은 브랜치의 다른 clone으로 바뀌면 그 clone의 HEAD를 뗀다.
  - 다른 클라이언트가 같은 커밋에서 먼저 HEAD를 떼고 mod의 분리도 답이 사라지면, 누가 뗐는지 알 수 없어
    분리된 것으로 보고 브랜치를 지운다.
  - 분리 뒤 지우기 전에 다른 클라이언트가 그 브랜치를 지우면 성공으로 알리지만 이 mod가 기록한 것이 없어
    Restore 알림은 바뀌지 않는다.
  - 첫 트랜잭션 뒤 다른 worktree가 원래 브랜치 이름을 바꾸면, 되돌리기가 HEAD를 없는 브랜치 이름에 다시
    걸어 그 worktree의 `HEAD`가 커밋을 가리키지 않는데도 아무것도 바뀌지 않았다고 알린다.
  - 되돌리기가 HEAD를 브랜치로 되돌린 뒤 `refs/git-tools/detaching/<name>` 지우기가 두 번 다 실패하면 그 실패를
    알리지 않고(`branches.worktreeNewCommits` 또는 분리 실패), 남은 ref 때문에 다음 분리가
    "reference already exists"로 거절된다.
  - 브랜치를 기록한 뒤 지우기 전에 그 브랜치에 커밋이 들어오면 브랜치는 남지만(`branches.detachedNotDeleted`)
    옛 커밋의 삭제 기록도 남아 Deleted Branches에 보인다.
  - 분리 뒤 지우기 전에 다른 클라이언트가 그 브랜치를 다른 worktree에 체크아웃하면 `update-ref -d`는
    `branch -D`와 달리 거부하지 않아, 그 worktree는 커밋 없는 브랜치에 남는다.
- 이 사본의 worktree를 포함해 어느 worktree든 분리된 HEAD에서 그 브랜치를 rebase·bisect하는
  중이면 그 브랜치는 현재 브랜치도 아니고(HEAD가 분리됨) `%(worktreepath)`도 비어 체크아웃으로
  보이지 않는다. 그 브랜치는 기록된 뒤 git이 지우기를 거부하고 기록은 남는다.
- 분리의 첫 두 트랜잭션 사이(같은 git 프로세스 안, 마이크로초)에 다른 클라이언트가 HEAD를 바꾸면 그
  브랜치가 떼어진다. git이 그 사이에 멈추면 HEAD가 `refs/git-tools/detaching/<name>`에 남고, mod는 그것을
  보면 브랜치로 되돌린다. 진행 중인 `am`은 거부하지 않는다(`readOperation`이 보지 않는다): 그 Continue는
  분리된 HEAD에 커밋한다.
  목록에서는 같은 이름·같은 해시로 빠지지만, 그 브랜치가 움직이면 "같은 이름의 브랜치가 현재 다른 커밋을 가리킵니다"로 지운 적 없는 브랜치가 보인다.
- 기록이 중간에 실패하고 ref를 되돌리기도 실패하면 ref는 비켜 선 커밋에 남아, 다음 Delete가 ref를
  다시 옮길 때까지 `git log --all`에 보인다. `deleted …` 항목을 쓴 뒤 되돌아오는 이동만 실패하면
  지우지 않은 브랜치의 항목이 reflog에 남아 위와 같이 보일 수 있다.
- 여러 개 되살리기에서 `.remote`는 썼는데 `.merge`만 실패하면 `branch.<이름>.remote`만 남는다(한 개
  되살리기도 같다).
- 언어를 mod 안에서 바꾸는 방법이 없다.
- Windows에서는 실제 기기로 확인하지 못했다. 언어 판정(PowerShell을 PATH로 찾는지, 출력의 꼴과
  인코딩, 5초 안에 답하는지, 표시 언어와 지역 형식이 다른 기기에서 어느 쪽을 바라는지), Files
  panel의 폴더 읽기와 찾기 훑기(PowerShell, 폴더 링크를 따라가는지), 권한 없는 폴더의 오류, Copy
  Path의 구분자가 모두 미확인이다.
- Files panel의 찾기 목록을 다시 읽는 주기는 마지막 목록이 들어온 때부터 잰다. 10초 타이머와
  겹치면 실제 간격은 10~20초가 될 수 있다.
- 저장소 안의 찾기 목록은 git이 추적 파일 전체와 새 파일 전체를 각각 한 번에 내고 그 뒤
  20,000개에서 자른다. 한 출력은 경로마다 경로 길이에 1바이트를 더한 크기라, 경로가 평균 60바이트면
  추적 파일(또는 새 파일)이 약 14만 개를 넘을 때 `exec`의 출력 한도(8 MiB)를 넘는다. 그때나 한
  호출의 시간 한도를 넘을 때 목록을 읽지 못할 수 있다(한도를 넘은 `exec`의 동작은 확인하지 않았다).
  저장소 밖 큰 폴더를 훑는 시간은 재 보지 않았다.
- 새로고침이 읽은 폴더는 새로고침의 결과가 이긴다. 새로고침이 도는 사이 같은 폴더를 닫았다 다시
  펼쳐 더 새로 읽었으면 다음 새로고침까지 한 번 옛 항목이 보인다.
- Git 버튼과 VCS widget·PR button 블록은 macOS에만 있다. 다른 OS에서는 `cmd-shift-g`와 Commit panel의 Git Log
  버튼으로 Log panel을 열고, VCS widget과 PR button은 Commit list 툴바 왼쪽 끝에 있다. 그 PR button은 Log panel이
  보이는 동안만 읽는다. PR popup은 space의 터미널이나 에이전트가 있거나 VCS widget이 따라가는 저장소에서만, 브랜치 이름이 같을 때만 워크트리를 찾고, `sh`가 없는
  Windows 기계에서는 찾지 못한다. 버튼은 탭 바 밖의 블록이어서 Changes 버튼과의 사이에 탭 바의 오른쪽 여백 12px와 두 블록이 끼어, 탭 바 안의
  두 버튼처럼 붙어 있지 않다.
- Log tab에서 Commit list가 약 280px보다 좁으면 필터 단추와 검색칸 토글, 모두 지우기를 다 ⋯ 뒤로 접어도
  검색칸의 입력 칸이 40px보다 좁아진다. 도구 단추는 접지 않는다.
- User 필터에서 고른 이름은 대소문자까지 같은 작성자만 건다. 다만 Match Case를 끈 검색이나 직접
  친 글자가 함께 걸린 동안에는 대소문자만 다른 작성자(`bob`과 `Bob`)도 걸린다.
- 영어 시스템과 Windows·Linux에서는 화면을 확인하지 못했다. 한국어 macOS에서만 확인했다.
- 원격 space에서 Last commit group은 화면으로 확인하지 못했다.
- Commit은 체크한 경로를 한 호출로 넘기므로, 아주 많은 파일을 체크하면 시스템의 인자 길이 한도에
  걸릴 수 있다.
- 비밀번호, passphrase, GPG PIN 입력 창이 없다. `exec`에 입력을 넘길 길이 없고, 받으려면 비밀번호가
  디스크 파일을 거치는 도우미가 필요하기 때문이다. 입력을 요구하는 원격에서는 푸시, fetch, pull,
  업데이트, 태그 푸시가 기다리지 않고 바로 실패하고 credential helper나 SSH agent를 설정하라는 안내를
  git 글 앞에 붙인다. 판정은 `git-remote.js`의 `cannotReach` 한 곳이다: push는 종료 코드 128(원격에
  닿거나 읽지 못함)만, fetch는 실패 전부. 원격이나 훅이 거절한 push(종료 코드 1)는 git 글만 보인다.
- 메뉴 막대가 없다. git 메뉴는 VCS Operations popup(`cmd-shift-v`)이다. `cmd-shift-v`는 Commit
  panel이나 Log panel이 보일 때만 열린다.
- 알림에는 버튼을 하나만 달 수 있다. 리베이스가 편집 중단에서 멈춘 알림에는 "계속 · 중단" 버튼이
  없고, VCS widget이나 Commit panel에서 잇거나 중단한다.
- Branch tree의 F2는 Herdr 전역 키(탭 이름 바꾸기)가 먼저 가져가므로 쓰지 않는다. 브랜치 이름은
  우클릭 메뉴의 "이름 변경…"으로 바꾼다.
- Branch tree와 Commit list의 팝업 메뉴에는 하위 메뉴가 없다. 현재 브랜치의 추적된 브랜치와 VCS
  widget 팝업의 태그 푸시는 두 번째 메뉴로 열린다.
- VCS widget 팝업의 별은 보이기만 한다. 즐겨찾기는 Branch tree에서 바꾼다. 위젯은 360px에서 긴 브랜치
  이름을 줄인다. 위젯 블록이 내용 너비를 따르는 `layout.resize`와 팝업 안 하위 메뉴(오버레이 밖까지
  그려지는지, 그 위의 클릭이 팝업 밖 클릭으로 닫히지 않는지)는 Herdr 동작에 기댄다.
- squash·fixup에서 멈춘 뒤 메시지를 고치고 바로 뒤에 squash가 또 있으면, 마지막 메시지가 그 뒤 커밋의
  메시지까지 대신한다.
- edit으로 멈춘 뒤 그 위에 커밋을 더 만들고 Continue에서 메시지를 고치면, 고친 메시지는 적용되지 않는다.
- 아주 많은 파일을 나눠 적용하는 패치는 뒤 부분이 거절되면 앞 부분이 적용된 채 남는다.
- Apply Patch dialog에는 파일을 고르는 창이 없다(플랫폼에 파일 선택 API가 없고 폴더 선택만 있다). 경로를
  입력하거나 📁로 폴더를 고르고, 📁는 이 컴퓨터의 space에서만 보인다. 1 MiB보다 큰 패치 파일은
  "패치가 1 MiB보다 큽니다"로 거절한다.
- Create Patch dialog와 Apply Patch dialog에는 변경 목록 칸, Diff 칸, "클립보드에서 즉시 패치 분석 및 적용"이 없다.
- 패치 파일 설정 창의 "응답 없음" 문구는 주인을 늘 Log panel이라고 부른다(Commit panel이 주인일 때도).
- Workbench 탭이 자기 창을 기록하지 못하면(Herdr가 창 id를 주지 않고, 탭이 열릴 때 포커스가 그 탭에
  없을 때) 그 탭에 포커스가 있어도 패널은 space 폴더를 따른다. 포커스를 다시 주면 그때 기록한다.
- Merge Revisions dialog의 가운데 칸은 줄 색이 있는 편집기가 아니다. 결과를 직접 고치려면 "결과
  직접 편집"으로 색 없는 편집기 모드로 바꾸고, 다시 눌러 그림으로 돌아온다. 열린 동안 다른 쓰기를
  받아 다시 읽지 않는다.
- Conflicts dialog의 덮어쓰기 확인은 고치지 않은 파일에서도 한 번 더 뜰 수 있다(잃는 쪽은 없다).
- 멈춘 Smart operation이 남긴 stash는 Commit panel의 새로고침이 되돌린다. Commit panel이 닫혀 있으면
  그때까지 미뤄진다.
- 픽스업·다음으로 스쿼시의 커밋은 됐는데 다시 쌓기가 그 뒤에 실패하면 `fixup!` 커밋이 남는다.
  Commit panel이 다른 저장소를 보고 있으면 대상 커밋을 받지 않고 아무 일도 일어나지 않는다.
- 리베이스… 창에는 `--interactive`가 없다(커밋 리베이스 창을 쓴다). `--update-refs`는 git 2.38부터라
  하한(2.37)의 git에서는 git의 오류로 실패한다.
- 여러 커밋을 고른 Commit details에서 파일의 Diff는 그 파일을 고친 가장 새 커밋의 변경이다.
- Stash tab의 Diff 표시는 stash 전체가 아니라 파일 하나의 Diff tab이다.
- 작업 트리 비교는 추적하는 파일만 본다. 추적하지 않는 새 파일은 목록에 없다. 교체된 비교 탭은
  옛 자리가 아니라 새 자리에 열린다.
- 떨어진 여러 커밋의 패치는 사이의 고르지 않은 커밋도 담는다.
- 새 워크트리의 위치는 전체 경로만 받는다(`~`와 상대 경로는 거절). 새 space가 열리지 않아도 따로
  알리지 않고, space를 열지 못해도 setup은 돈다: `run("space.new")`는 열렸다는 답을 주지 않아 확인할 수 없다. 홈 폴더를 `/c/Users/me`처럼 `/`로 답하는 Windows 기계(다른 기계의 홈은 `sh`의 `$HOME`으로
  읽는다)는 Unix로 보여 설정의 드라이브 경로를 기본 위치로 제안하지 않는다(쳐 넣은 드라이브 경로는 받는다).
  Unix 기계에서 친 `C:/…`는 git이 상대 경로로 읽어 저장소 안에 worktree를 만들고, space는 그 폴더로 열린다.
- 새 워크트리의 setup은 `plugins.json`만 읽고 플러그인 매니페스트(`herdr-plugin.toml`)는 읽지 않는다.
  Herdr 터미널판은 이벤트마다 등록 목록을 읽은 뒤 각 항목의 `manifest_path`를 다시 파싱해 훅을 정하지만
  (Herdr `src/app/api/plugins/runtime.rs` `run_plugin_event_hooks` → `mod.rs` `refresh_installed_plugins`
  → `src/persist/plugin_registry.rs` `reload_manifests`), 그 결과를 `plugins.json`에 다시 쓰지 않는다.
  `plugins.json`은 등록 목록이 바뀔 때(link, unlink, 켜고 끄기: `plugin_registry.rs` `update`)만 쓰인다.
  그래서 연결(link)한 플러그인의 매니페스트를 고친 뒤 다시 연결하지 않았으면 여기서는 옛 명령·옛
  플랫폼으로 돌 수 있고, 매니페스트 파일이 없어진 플러그인도 돈다(Herdr는 건너뛴다). mod에 TOML
  파서를 두지 않으려고 이렇게 둔다. 또 Herdr 서버가 없어 `HERDR_SOCKET_PATH`·`HERDR_ENV`·
  `HERDR_BIN_PATH`·`HERDR_PLUGIN_CONTEXT_JSON`·작업공간·탭·pane id와 봉투의 `workspace`를 주지 않으므로,
  이것에 기대는 플러그인은 터미널판과 다르게 동작할 수 있다.
- 새 워크트리의 setup은 space를 연 뒤 뒤에서 돌므로, 새 space에서 바로 띄운 에이전트가 setup보다 먼저
  시작할 수 있다(Herdr 터미널판도 같다). setup의 `exec`는 시한이 지나면 그 명령만 끝내고, 명령이 띄운
  자식이 출력을 쥐고 있으면 그 `exec`가 끝나지 않을 수 있다. 그때 그 훅의 알림만 늦거나 오지 않고, 창·space·
  다른 훅과 그 알림은 막지 않는다. 설정 폴더가 아직 없으면 만들지 않는다(Herdr의 옛 폴더 이관을 막지 않으려고).
  명령의 첫 인자에 `=`가 있으면 `env`가 그것을 변수로 읽는다.
- Git console은 쓰기 흐름 안에서 `READ` 없이 부르는 읽기도 기록한다. 쓰기 명령마다 기록 파일(최대
  512 KiB)을 다시 쓰고 창을 다시 그리므로, 명령이 많은 동작(Rollback 등)은 한 번에 십수 번 다시 그린다.
- "콘솔에서 보기"는 글로 맞춘다. 띠가 git의 오류를 담지 않은 우리 문장만 보이면 콘솔에 기록이 있어도
  링크가 없고, 읽기의 실패라도 최근 실패 20개에서 기억한 첫 줄을 담으면(같은 exec 실패, 같은 진행 문구 등)
  링크가 있다. 모듈 코드를 사본들이 함께 쓰지 않는 Herdr 빌드에서는 대화상자와 다른 Commit panel이 받은
  띠에서 링크가 빠진다(3절 "사본과 상태"). 콘솔은 그 기록이 아니라 끝을 보인다. 날짜 줄의 "오늘"은 다시 그릴 때 바뀌므로, 자정을 넘긴 뒤
  아무것도 다시 그리지 않으면 잠시 어제 날짜를 "오늘"로 보인다.
- 커밋 리베이스 창의 F2(수정)는 Herdr 전역 키가 먼저 가져갈 수 있다(확인하지 않았다). 셀 더블클릭으로도
  고친다.
- 히스토리 편집의 Smart dialog는 리베이스의 이름("Git 리베이스 문제", "스마트 리베이스")을 쓴다.
- Windows와 Linux에서는 git 동작의 화면(VCS widget의 Log panel 자리, 원격 쓰기 길 포함)을 확인하지
  않았다.
- diff는 통합 보기뿐이다. Commit panel은 이름 변경을 감지하지 않아서, 이름이 바뀐 작업 파일은
  삭제된 파일과 추가된 파일로 따로 보이고 추가된 쪽의 diff는 파일 전체다.
- Diff 화면의 구문 색은 hunk 첫머리부터 읽으므로, hunk가 여러 줄 주석이나 문자열 한가운데서
  시작하면 그 hunk의 앞 줄은 코드로 잘못 칠해진다. HTML 계열(`.vue`, `.svelte` 등)의 `<script>`·
  `<style>` 본문 안에서 시작하는 hunk는 여는 태그를 보지 못해 HTML 글로 읽으므로 거의 단색이다.
  CSS 계열만은 깊이 0에서 `;`로 끝나는 선언 줄(`color: red;`)을 만나면 규칙 안에서 시작한 것으로
  고쳐 읽는다. SCSS 맵 항목(`xs: 0,`)과 `$`·`@` 변수는 이 추정에 들지 않는다.
- Diff 화면은 JSX·TSX 태그 사이 글을 코드로 읽는다. 그래서 글 속 아포스트로피(`<b>don't</b>`)는
  문자열을 열어 그 줄 끝까지, `:`·`,`·`(` 같은 글자 뒤의 `/`(`<p>Price: /month</p>`)는 정규식을
  열어 같은 줄의 다음 `/`까지 문자열색이 된다. `}`와 태그의 `>` 뒤 `/`는 정규식으로 보지 않는다.
  태그 사이 글과 코드를 가르려면 JSX 문법을 따로 읽어야 한다. `<`나 `}` 바로 뒤의 정규식
  (`a < /x/.test(s)`)은 색이 없다.
- Diff 화면은 `.h`를 C++로 읽어, C 코드의 `new`·`class` 같은 이름이 키워드색이 될 수 있다.
  `<script>`·`<style>` 본문이 Sass·Stylus·템플릿처럼 JS·JSON·CSS가 아닌 언어면 단색이다.
- Diff 화면에서 보이는 칸에 ASCII가 아닌 글자(한글, 한자, 이모지 등)가 있고 그 뒤에 다른 색 조각이
  오는 줄(`t("저장");`)은 색 조각을 나란히 그려서, 조각 경계마다 약 0.65 px씩 오른쪽으로 밀린다
  (조각 11개쯤에 한 칸).
- 편집기 pane과 Revision file tab의 편집기는 편집기 문법 묶음에 없는 언어를 가까운 문법으로 칠하므로, 그 언어에만 있는
  키워드는 색이 없다. 가까운 문법이 없는 형식(Vim script, Nix, Pug, Stylus, AsciiDoc, CSV,
  `yarn.lock` 등)은 색 없이 보인다. Sass 들여쓰기 문법(`.sass`)은 편집기 스스로 Haml 문법으로
  칠한다. CSS 문법은 중괄호 없는 이 문법에 색을 하나도 내지 않아서 빌리지 않는다.
- 원격 space는 폴더 감시가 안 되어 10초 타이머로만 새로 읽는다. 저장소는 한 번에 하나다.
- 다른 worktree의 git 폴더는 저장소 루트 밖에 있어 감시되지 않는다. 그런 worktree에서 터미널로
  커밋하면 작업 파일의 Diff tab은 다음 10초 읽기에 따라온다.
- 변경 눈금은 줄 끝(CRLF/LF)만, 또는 마지막 줄바꿈만 바뀐 것을 보이지 않는다(줄 끝을 맞춰 견준다). HEAD에 없는 파일(새
  파일, 이름을 바꾼 파일의 새 이름, 심볼릭 링크, submodule), 디스크에서 심볼릭 링크인 파일, 바이너리, HEAD 글이나 지금 글이 편집 상한을 넘는 파일, 커밋 없는 저장소, 저장소
  밖 파일, 줄 diff가 상한을 넘는 변경에는 눈금이 없다. 줄이 접히는 원문에서는 눈금이 실제 줄과 어긋나고(찾기 눈금과
  같다), 찾기 눈금이 있는 구간에서는 변경 눈금이 밑에 가린다. Workbench 밖의 커밋은 최대 10초 늦게 보이고, 포커스를
  둔 채 조합 중인 한글은 다음 입력이나 blur 때 센다.
