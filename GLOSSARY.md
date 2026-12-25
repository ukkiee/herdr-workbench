# Workbench

Herdr 데스크톱 앱 안에서 변경을 커밋하고 기록을 살펴보는 Git 화면들과, 에이전트 대화에 나온 파일을 대화 옆에서 보여 주고 고치는 편집기 pane을 한 mod(`workbench`)에 담은 Workbench의 용어다. 화면 이름은 코드와 RECIPE.md가 쓰는 영어 이름이고, 괄호 안은 한국어 화면에 보이는 말이다.

## Language

### 화면

**Commit panel**:
작업 트리의 변경을 골라 커밋하는 사이드 패널. 우상단 Changes 버튼이 연다.
_Avoid_: Changes 창, 변경 창, 커밋 뷰

**Git panel**:
시트(작업 영역과 사이드 패널을 담은 카드) 아래의 별도 카드로, Log panel과 Git console을 탭 두 개로 두는 자리. 머리의 탭 줄로 둘 가운데 하나를 앞에 내고, Git button이 통째로 보이고 숨긴다.
_Avoid_: 하단 창, 아래 패널, Log 창(Log panel과 헷갈림)

**Log panel**:
브랜치와 커밋 기록을 보여 주는 패널. Git panel이 있는 레이아웃에서는 그 첫 탭이다.
_Avoid_: Git 창, 히스토리, 로그 뷰

**Git button**:
탭 바의 Changes 버튼 오른쪽에서 Git panel을 보이고 숨기는 버튼. Commit panel 툴바의 Git Log 버튼과는 다른 것이다.
_Avoid_: 로그 버튼, Git 탭

**Files panel**:
포커스된 폴더를 트리로 보여 주는 사이드 패널. 파일을 누르면 포커스된 pane의 탭에 있는 Editor pane의 Preview tab에, 없으면 File popup에 열리고, 두 번 누르거나 Cmd 클릭하면 남는 File tab으로 열린다. 우상단 Files 버튼이 연다.
_Avoid_: 파일 창, 탐색기, 파일 트리

**File popup**(파일 팝업):
창 위에 파일 하나를 읽기 전용으로 띄우는 팝업. 포커스된 pane의 탭에 Editor pane이 없을 때 Files panel의 누름, cmd-클릭, Path picker가 연다. 편집기를 쓰지 않아 글을 고르거나 고칠 수 없고, Find bar는 찾기 줄만 연다. Keep Beside(옆에 두기)와 Open in New Tab(새 탭으로 열기)이 파일을 Editor pane으로 옮기고, git 표시가 있는 파일이면 Show Diff가 그 Diff popup을 연다.
_Avoid_: 미리보기, 빠른 보기, 뷰어 팝업(Viewer popup)

**Revision file tab**:
파일 하나를 읽기 전용으로 보여 주는 Git 화면의 탭. Commit details의 Open Repository Version이 커밋의 파일을 짧은 해시를 붙여 연다. Herdr가 예전부터 간직한 디스크 파일의 탭도 이 화면으로 열리며, 머리줄의 Open in Editor(편집기에서 열기)가 그 파일을 Editor pane에 연다.
_Avoid_: File tab(Editor pane의 File tab과 다르다), 리비전 탭

**Deleted Branches dialog**:
저장소에 기록된 지운 브랜치를 골라 되살리는 창.
_Avoid_: 휴지통, 삭제 기록 창

**Restore dialog**:
Rollback snapshot을 골라 파일을 되살리는 창.
_Avoid_: 히스토리 창, 복구 창

**Diff tab**:
파일 하나의 차이를 보여 주는 space의 탭. Diff popup의 Open in New Tab이 열고, 대화상자에서 연 Diff는 곧바로 이 탭으로 열린다.
_Avoid_: diff 창, 비교 뷰

**Diff popup**:
파일을 더블클릭하거나 Show Diff를 누르면 창 위에 뜨는 Diff. 머리줄의 Keep Beside(옆에 두기)가 열 때 포커스가 있던 pane 오른쪽의 pane으로, Open in New Tab(새 탭으로 열기)이 Diff tab으로 옮기고, ×와 Esc와 바깥 클릭이 닫는다. 목록에서 열면 Next File과 Previous File이 그 목록의 파일로 옮긴다.
_Avoid_: diff 창, 미리보기 창, 빠른 보기

**Change** (Diff):
Diff에서 이어진 추가·삭제 줄 한 덩어리. Next Change와 Previous Change가 옮겨 다니는 단위이고, `@@` 하나에 여럿일 수 있다. 지금 있는 변경은 왼쪽 띠로 표시한다.
_Avoid_: hunk(`@@` 하나를 가리킨다), 차이

**Push dialog**:
푸시될 커밋을 보여 주고 푸시를 확정하는 창.
_Avoid_: 푸시 확인 창

**Rollback dialog**:
되돌릴 파일을 확정하는 창.
_Avoid_: 되돌리기 확인

**VCS widget**:
현재 브랜치와 Operation in progress를 보여 주고, 누르면 브랜치 목록과 브랜치 동작을 여는 블록.
_Avoid_: 브랜치 위젯, 브랜치 팝업

**PR button**(PR 버튼):
모든 저장소와 gh에 로그인한 모든 계정에서 내 차례인 풀 리퀘스트의 수를 보이고, 누르면 PR popup을 여는 버튼. macOS에서는 VCS widget과 Git button 사이의 블록, 다른 OS에서는 Commit list 툴바의 VCS widget 오른쪽에 있다. 지금 브랜치의 풀 리퀘스트 하나를 보이는 Status bar의 Pull request item과 다른 것이다.
_Avoid_: PR 위젯, PR 배지, 리뷰 버튼

**PR popup**(PR 팝업):
PR button 바로 아래에 뜨는 폭 620 팝업. 열린 풀 리퀘스트를 내 차례, 기다리는 중, 초안, 팀 묶음, 팀 요청, 봇으로 나누어 하나를 한 번씩만 보인다(`pr-list.js`). 버튼 사본이 읽은 것을 그리고 스스로 읽지 않는다. 브랜치가 어느 워크트리에 있으면 줄에 "현재 브랜치"나 그 폴더 이름을 보이고, 거기 에이전트가 있으면 이름 오른쪽에 가장 급한 상태의 점을 둔다.
_Avoid_: PR 창, 인박스

**Blockers view**(막힌 이유 화면):
PR popup의 줄 메뉴 "막힌 이유 보기"가 목록 자리에 여는 화면. 내 풀 리퀘스트 하나의 실패한 검사와 남은 대화를 보이고, 펼친 검사는 주석과 로그의 끝부분까지 보이며, 고른 것을 에이전트에게 줄 글로 복사한다. 자동으로 보내지는 않는다.
_Avoid_: 상세 팝업, 리뷰 화면

**Team group**(팀 묶음):
PR popup에서 내 팀 하나 앞으로 온 요청의 묶음. 조직과 slug로 가르고 "디자인 팀"처럼 팀 이름으로 보인다. 어느 팀의 것인지 모르는 요청은 팀 묶음이 아니라 "팀 요청"(Team requests) 묶음에 있다.
_Avoid_: 팀 카테고리, 팀 섹션

**Go to Work**(작업으로 이동):
PR popup의 줄에서 그 풀 리퀘스트의 브랜치가 체크아웃된 워크트리로 가는 동작. 그 워크트리에 들어가 있는 터미널로 포커스를 옮기고, 없으면 그 폴더에 새 space를 연다. 현재 브랜치의 줄에는 없다.
_Avoid_: 체크아웃, 브랜치 전환

**Open as Worktree**(워크트리로 열기…):
어느 워크트리에도 없는 풀 리퀘스트의 브랜치로 New Worktree dialog를 여는, PR popup 줄 메뉴의 항목.
_Avoid_: PR 체크아웃

**VCS Operations popup**:
자주 쓰는 git 동작을 한곳에 모아 단축키로 여는 팝업.
_Avoid_: Git 메뉴, 빠른 메뉴

**Conflicts dialog**:
Conflict 파일 목록을 보여 주고, 파일마다 한쪽 변경을 받아들이거나 Merge Revisions dialog를 여는 창.
_Avoid_: 충돌 해결 창

**Merge Revisions dialog**:
Conflict 파일 하나를 내 쪽, 결과, 상대 쪽 세 칸으로 보며 결과를 만드는 창.
_Avoid_: 병합 도구, mergetool, 3-way 편집기

**Stash tab**:
Commit panel 머리에서 커밋 탭과 나란히 있는 탭. Stash 목록을 보여 주고 고른 Stash를 Unstash한다. Stash가 하나라도 있을 때만 보인다.
_Avoid_: 스태시 창, 스태시 목록 창

**Git console**:
이 mod가 실행한 git 명령과 그 출력을 보여 주는 화면. Git panel이 있는 레이아웃에서는 Git panel의 탭, 다른 레이아웃에서는 space의 탭이다.
_Avoid_: 출력 창, 로그(Log panel과 헷갈림)

**Smart dialog**:
로컬 변경이 git 동작을 막을 때 막는 파일을 보이고, Smart operation으로 할지 그만둘지(체크아웃이면 강제로 할지도) 고르는 창.
_Avoid_: 충돌 창(Conflicts dialog와 헷갈림), 경고 창

**Update Info tab**:
Pull이나 프로젝트 업데이트로 들어온 커밋과 파일을 보여 주는 space의 탭.
_Avoid_: 업데이트 로그, 변경 기록

**Compare tab**:
두 브랜치, 브랜치나 커밋과 작업 트리, 두 커밋의 차이를 보여 주는 space의 탭. 종류마다 하나만 열리고 다시 열면 내용이 바뀐다.
_Avoid_: diff 창, Diff tab(파일 하나의 차이)

**Create Patch dialog**:
로컬 변경에서 파일을 골라 패치로 만드는 창. 확인하면 패치 파일 설정 창이 이어 열린다.
_Avoid_: 패치 내보내기 창

**Apply Patch dialog**:
파일이나 클립보드의 패치가 바꾸는 파일을 보이고, 체크한 파일만 작업 트리에 적용하는 창.
_Avoid_: 패치 가져오기 창

**Git Remotes dialog**:
저장소의 원격을 이름과 URL 표로 보이고 추가, 편집, 제거하는 창.
_Avoid_: 원격 설정 창

**Progress bar**:
그 저장소에서 git 쓰기가 도는 동안 Commit panel과 Log panel 아래에 동작 이름과 함께 좌우로 오가는 막대.
_Avoid_: 스피너(버튼 안의 도는 표시), 진행률

**Skeleton**:
읽는 동안 읽어 올 데이터가 들어갈 자리에만 그리는, 진짜 행과 같은 모양의 흐린 행. 도구 줄, 필터, 칸 틀, 단추 같은 고정 UI는 처음부터 진짜로 그리고, 칸이 나뉜 화면은 칸마다 그 안에만 그린다. 목록은 칸 높이만큼 채운다.
_Avoid_: 로딩 스피너, 자리 표시자, 로드 중 화면

### 커밋 창의 개념

**Changes**:
git이 추적하는 파일 가운데 HEAD와 다른 파일의 그룹.
_Avoid_: 수정 목록, staged, unstaged

**Unversioned Files**:
git이 추적하지 않고 무시하지도 않는 파일의 그룹.
_Avoid_: untracked, 새 파일

**Included**:
체크박스가 켜져 다음 커밋에 들어갈 파일의 상태. git의 스테이징 상태와 무관하다.
_Avoid_: staged, 선택됨

**Read** (읽음):
아직 커밋하지 않은 파일의 지금 내용을 사람이 읽었다고 표시한 상태. 표시할 때 화면에 보인 Diff의 두 쪽 내용과 파일 모드에 붙고, 이 컴퓨터에만 남는다. 다음 커밋에 넣는 Included와 무관하다.
_Avoid_: viewed, 확인함, 검토 완료

**Changed since read** (읽은 뒤 바뀜):
읽음으로 표시한 뒤 HEAD 쪽 내용, 작업 파일의 내용, 파일 모드 가운데 하나라도 달라진 파일의 상태. 읽은 내용으로 돌아오면 다시 Read이고, 읽은 내용이 커밋되면 표시가 없어진다.
_Avoid_: 안 읽음(표시한 적이 없는 파일), modified

**Rollback**:
추적 파일의 커밋하지 않은 변경을 버리고 HEAD의 내용으로 되돌리는 동작. 커밋을 거꾸로 하는 Revert Commit, 브랜치를 옮기는 Reset과 다르다.
_Avoid_: revert, discard, reset

**Amend**:
새 커밋을 만드는 대신 마지막 커밋을 고쳐 쓰는 커밋 방식.

**Last commit group**:
Amend가 켜진 동안 Commit panel 맨 아래에 보이는, 마지막 커밋에 든 파일의 그룹.
_Avoid_: 지난 커밋 목록, amend 파일

**Rollback snapshot**:
Rollback 직전에, 되돌릴 파일들의 그때 상태와 스테이징을 저장소 안에 남긴 기록. 사용자가 넣는 Stash와 달리 Rollback이 스스로 남기고 stash 목록에 보이지 않는다.
_Avoid_: 백업, stash, Local History, 히스토리

**Restore**:
Rollback snapshot의 파일이나 지운 브랜치를 사라지기 직전 상태로 되살리는 동작.
_Avoid_: undo, revert, 복구, 되돌리기(Rollback과 헷갈린다)

### 로그 창의 개념

**Branch tree**:
HEAD, Local, Remote, Tags 그룹으로 브랜치와 태그를 보여 주는 로그 창의 왼쪽 영역.

**Commit list**:
커밋을 그래프와 함께 한 줄씩 보여 주는 로그 창의 가운데 영역.

**Commit details**:
선택한 커밋의 변경 파일과 메시지·작성자·해시를 보여 주는 로그 창의 오른쪽 영역.

**Ref label**:
커밋 줄 오른쪽에 붙는 브랜치·태그 이름표.
_Avoid_: 배지, 태그

**Protected branch**:
강제 푸시를 허용하지 않는 브랜치. `main`과 `master`다.

### git 동작

**Stash**:
커밋하지 않은 변경을 git의 stash 목록에 넣어 두고 작업 트리를 비우는 동작, 또는 그렇게 넣어 둔 묶음 하나.
_Avoid_: shelve, 임시 저장, Rollback snapshot

**Unstash**:
stash 하나를 작업 트리에 다시 적용하는 동작. Apply는 목록에 남기고 Pop은 목록에서 지운다.
_Avoid_: Restore, 복원

**Merge**:
다른 브랜치의 커밋을 현재 브랜치에 합치는 동작.

**Rebase**:
현재 브랜치의 커밋을 다른 커밋 위로 옮겨 다시 쌓는 동작.

**Interactive rebase**:
고른 커밋부터 현재까지의 커밋을 순서 바꾸기, 합치기(Squash), 버리기(Drop), 메시지 고치기로 다시 쌓는 Rebase.

**Pull**:
원격 브랜치를 가져와 현재 브랜치에 Merge나 Rebase로 반영하는 동작. 가져오기만 하는 Fetch와 다르다.

**Cherry-Pick**:
다른 커밋의 변경을 현재 브랜치에 새 커밋으로 적용하는 동작.

**Revert Commit**:
고른 커밋의 변경을 거꾸로 적용하는 새 커밋을 만드는 동작. 기록은 지우지 않는다.
_Avoid_: Rollback, 되돌리기

**Reset**:
현재 브랜치를 고른 커밋으로 옮기는 동작. 모드(Soft, Mixed, Hard, Keep)가 작업 트리와 스테이징을 어떻게 할지 정한다.
_Avoid_: Rollback, Revert Commit

**Undo Commit**:
현재 브랜치의 마지막 커밋을 지우고 그 변경을 커밋하지 않은 변경으로 되돌리는 동작.

**Conflict**:
Merge, Rebase, Pull, Cherry-Pick, Revert Commit, Unstash가 두 쪽의 변경을 저절로 합치지 못한 파일.
_Avoid_: 충돌 상태

**Smart operation**:
로컬 변경이 git 동작을 막을 때, 변경을 Stash로 치워 두고 동작을 한 뒤 Unstash하는 실행 방식.
_Avoid_: autostash

**Favorite branch**:
목록에서 현재 브랜치 다음으로(VCS widget 팝업에서는 현재 브랜치보다 위로) 올려 보이게 표시한 브랜치. main과 master는 처음부터 Favorite branch다.
_Avoid_: 고정 브랜치, 북마크

**Operation in progress**:
Merge, Rebase, Cherry-Pick, Revert Commit이 Conflict 등으로 멈춰 Continue나 Abort를 기다리는 저장소의 상태.
_Avoid_: 충돌 상태, 멈춤

**Rebase plan**:
지난 커밋 고치기(메시지 편집, 삭제, 스쿼시, 픽스업, Interactive rebase 등)가 다시 쌓을 커밋마다의 동작과 순서. 모든 고치기가 이것 하나로 Rebase를 돌린다.
_Avoid_: todo 파일, 편집 목록

### Status bar

**Status bar**:
`workbench` 레이아웃 맨 아래에 창 폭 전체(사이드바 아래까지)로 놓이는 26px 줄. 왼쪽에 Agent Section과 Git Section, 오른쪽에 System Section의 Status item을 놓고, 오른쪽 끝의 설정 단추가 Settings popup을 연다. `workbench` 레이아웃에만 있다([ADR 0013](docs/adr/0013-status-bar-lives-in-the-workbench-mod-and-layout.md)).
_Avoid_: 상태 표시줄, 하단 바, 툴바

**Status item**(상태 항목):
Status bar에 놓이는 값 하나(CPU, 메모리 등). 항목 표(`status-items.js`)의 한 줄이 id, Section, 처음 보임을 정하고, 보이기·끄기는 Settings popup에서 고른다. 화면에 그릴 때는 shown(값), none(숨김), failed(이유와 앞서 읽은 값), stale(오래된 값과 경과 시간) 가운데 하나다.
_Avoid_: 위젯, 칩, 세그먼트

**Section**(구역):
Status item의 묶음. Agent(에이전트), Git, System(시스템) 셋이고, 아이콘 색이 Section마다 다르다. Status bar가 그리고 Settings popup이 나열하는 것은 읽기가 있는 Section이고(`status-read.js`의 `DRAWN_SECTIONS`), 지금은 셋 다다. Git Section은 Branch, Ahead and behind, Operation in progress, Pull request 넷이고, 앞의 셋은 Status bar가 품은 VCS widget의 읽기를 보인다(`status-git.js`).
_Avoid_: 그룹, 영역

**System popup**(이 Mac):
Status bar의 System 항목을 누르면 그 항목 바로 위에 뜨는 폭 620 팝업. 머리줄에 이 Mac의 메모리 크기, 그 아래 System item마다 한 줄을 놓는다. 줄 왼쪽은 지금 값이고, 오른쪽은 CPU·메모리면 최근 읽기의 막대그래프, 메모리 압력이면 스왑 사용량, 디스크면 남은 용량이다. 스스로 읽지 않고 Status bar가 읽은 값을 그린다. Esc, 바깥 누름, 같은 항목을 다시 누르면 닫힌다.
_Avoid_: 시스템 창, 상세 팝업

**Settings popup**(Status bar 설정):
Status bar의 설정 단추나 Status bar의 우클릭이 여는 620×430 팝업. Status bar가 그리는 Section의 Status item마다 체크박스를 Section마다 한 단으로 두고, 누르는 대로 모든 Status bar에 곧바로 반영한다. 고른 것은 레이아웃마다가 아니라 앱 전체에 하나다(앱 홈 `workbench/settings.json`의 `statusItems`). 그 아래에 Account folder 목록을 둔다.
_Avoid_: 환경설정, Settings(Herdr의 설정 창과 헷갈림)

**Pull request item**(풀 리퀘스트 항목):
Git Section의 Status item 하나(id `pr`). Git Section이 보이는 브랜치의 GitHub 풀 리퀘스트를 이 컴퓨터의 `gh`로 읽어 번호, 상태 색 아이콘, Check badge를 보이고, 누르면 브라우저에서 연다(`status-pr.js`). 여러 저장소의 풀 리퀘스트를 세는 PR button과 다른 것이다. 보일 것이 없으면 숨고, 숨은 이유(`PR_REASONS`)를 Settings popup의 그 줄 아래 Reason line으로 보인다.
_Avoid_: PR 칩, PR 배지

**Check badge**(검사 배지):
Pull request item의 번호 뒤에 붙는 아이콘 하나. 풀 리퀘스트 head 커밋의 check run과 commit status를 합친 결과(`ciOf`: pass, fail, pending, none)를 저마다의 아이콘과 색으로 보인다. 검사를 읽지 못하면 붙지 않는다.
_Avoid_: CI 배지, 상태 배지

**Reason line**(이유 줄):
Settings popup에서 켜 두었는데 숨은 Status item의 줄 아래에 붙는 이유(`statusItems`의 `why`), 두 줄까지. 지금은 Pull request item만 있고, Status bar가 마지막으로 그린 Git Section의 상태(`latestGitStates`)에서 온다.
_Avoid_: 경고 줄, 도움말

**Active session**:
Agent Section이 따르는 에이전트 하나. 포커스된 pane의 에이전트이고, 에이전트가 아닌 pane에 있는 동안은 같은 space에서 마지막으로 포커스한 에이전트다. 그 에이전트의 pane이 닫히거나 다른 space로 옮겨 가면 없다. Herdr는 포커스 기록을 두지 않아 Status bar가 그릴 때마다 space별로 기억한다(`active-session.js`). Herdr가 알리는 에이전트는 모두 따르고, 읽는지는 Agent reader table이 정한다: Claude Code는 어느 기계의 space든, Codex·omp·OpenCode는 이 컴퓨터의 space만 읽는다.
_Avoid_: 현재 세션, 포커스된 에이전트(pane이 아니어도 남으므로)

**Agent reader table**(기록 읽기 표):
기록을 읽는 에이전트마다 한 항목을 두는 표(`agent-readers.js`의 `AGENT_READERS`). Herdr 프로그램 표의 키(`Program.key`)로 찾고, 없으면 에이전트가 알린 이름(`AgentInfo.app`)으로 찾는다. 종류 판정, 계정 폴더(계정 폴더 없이 읽는 omp는 에이전트 폴더와 터미널에서, Pi는 세션 폴더에서, OpenCode는 데이터베이스에서 폴더와 시각으로 기록을 찾는 방법), 다른 기계에서 읽는지, 한도의 자리, This session 요약, 화면의 에이전트 이름이 모두 여기서 나온다. 표에 없는 에이전트는 따르되 읽지 않는다: model 항목에 Herdr의 이름과 아이콘만 보인다.
_Avoid_: 에이전트 목록, 지원 에이전트(Herdr가 아는 에이전트 목록과 헷갈림)

**Account folder**(계정 폴더):
에이전트가 계정 하나의 기록을 두는 폴더. 홈의 `.claude*`·`.codex*`(Agent reader table의 `folder`) 가운데 기록(`sessions/`, Claude Code는 `projects/`도)이 든 것을 스스로 찾고, Settings popup에서 빼거나 더한 것을 따른다(앱 홈 `workbench/settings.json`의 `accountFolders`, 이 컴퓨터에만). 링크로 같은 폴더는 실제 경로로 하나로 친다. Active session의 기록 찾기와 Usage index가 같은 목록을 쓴다(`agent-accounts.js`).
_Avoid_: 프로필, 설정 폴더, config dir

**Agent popup**:
Agent 항목을 누르면 그 위에 뜨는 560×470 팝업. 머리줄에 에이전트 아이콘, 모델과 effort, 에이전트와 버전, 세션의 토큰과 금액을 두고, 이 세션(This session), 오늘(Today), 계정(Accounts) 세 탭을 둔다. 탭의 값은 node 도우미가 읽어 요약만 돌려준다. node가 없으면 세 탭이 모두 꺼진다.
_Avoid_: 사용량 창, 에이전트 창

**New tokens**(새 토큰):
이 세션 탭에서 세션이 새로 보낸 토큰: 캐시 밖 입력, 캐시 쓰기, 출력의 합(`agent-popup-model.js` `FRESH_KINDS`). 캐시 읽기는 같은 컨텍스트를 요청마다 다시 세는 것이라 빼고 옆에 따로 둔다.
_Avoid_: 총 토큰(캐시 읽기를 품은 합과 헷갈림)

**Node helper**(node 도우미):
mod가 쥐기에 너무 큰 기록을 읽어 JSON 한 줄의 요약만 돌려주는 스크립트. `sh -c`가 `node`를 찾아 `node -e`로 돌리며, 설치하거나 남기는 파일이 없다. 기계마다 한 번에 하나, 사본의 시계로 상한, 출력 크기 상한을 둔다(`node-helper.js`). 이 세션 탭의 세션 도우미(`session-helper.js`)와 Usage index의 색인 도우미(`usage-index.js`)가 있다.
_Avoid_: 데몬, 백그라운드 프로세스(상주하지 않음)

**Usage index**(사용량 색인):
이 컴퓨터의 모든 계정 폴더 기록에서 세션·현지 날짜별 토큰과 정가 환산 금액, 에이전트·현지 날짜·모델별 토큰을 모은 파일(앱 홈 `workbench/usage-index.json`). 에이전트가 기록을 지워도 합계가 남는다. 색인 도우미가 파일마다 어디까지 읽었는지 저장하며 이어 읽고, 응답은 `message.id`+`requestId`의 해시로 한 번만 센다. 오늘·계정 탭이 읽는다.
_Avoid_: 캐시, 사용량 DB

**Unassigned**(미분류):
계정 폴더를 정할 수 없는 세션. Claude Code는 `session-env/<세션 id>`를 가진 계정 폴더가 없거나 둘 이상일 때, Codex는 rollout에 계정 id가 없을 때다. 한도가 없어 계정 탭에 카드가 없고, 토큰은 계정 탭의 모델별 합계와 오늘 탭에 센다. Codex 계정 id가 어느 계정 폴더의 `auth.json`과도 맞지 않으면 Unassigned가 아니라 Another account다.
_Avoid_: 알 수 없음, 기타

**Another account**(다른 계정):
rollout의 Codex 계정 id가 어느 계정 폴더의 `auth.json`과도 맞지 않는 계정. 폴더가 없어 한도를 따로 읽지 않고, 기록에 실린 한도로 계정 탭에 카드가 보인다. 마지막 기록이 가장 긴 한도 창(`OTHER_CARD_MS`)보다 오래되면 값이 모두 초기화된 뒤라 카드를 그리지 않는다. 토큰은 계정 탭의 모델별 합계와 오늘 탭에 그대로 센다.
_Avoid_: 외부 계정, 알 수 없는 계정

**Unknown model**(모델 미상):
Usage index가 모델을 모르는 토큰. 모델을 적지 않은 기록(Codex rollout에서 모델을 적은 첫 줄 전: 첫 `turn_context`, 하위 에이전트 rollout이면 그보다 먼저 쓰는 `thread_settings_applied` 이벤트, 그리고 모델을 적지 않은 `turn_context` 뒤)과, 모델 없이 센 몫(색인이 모델별로 세기 전, 또는 옛 Workbench가 센 몫) 중 기록에서 모델을 찾지 못한 몫(아직 다시 읽지 않았거나, 그 뒤 지워졌거나 바뀌었거나, 이 node가 읽지 못하는 기록)이다. 계정 탭의 모델별 합계에서 에이전트마다 한 줄이다.
_Avoid_: 기타 모델(그 밖의 모델은 30일 동안 쓰지 않은 모델과, 가장 많이 쓴 `MODEL_ROWS`개 밖의 모델, 요약이 도우미 출력 상한을 넘을 때 그 안에서 적게 쓴 모델을 모은 줄이다)

### 모습

**Icon theme**:
파일과 폴더의 이름에 맞춰 고르는 색 아이콘 묶음. Atom Material Icons에서 가져온다.
_Avoid_: 아이콘 팩, 파일 타입 아이콘

**UI icon**:
버튼과 메뉴 항목에 붙는 동작 아이콘. Icon theme과 저자는 같지만 파일 이름이 아니라 동작에 맞춰 고른다.
_Avoid_: 툴바 아이콘

### 파일 보기

**Editor pane**(편집기 pane):
파일을 File tab으로 열어 보여 주고 고치는 pane. 대화 오른쪽에 열리거나 Herdr 탭 하나를 혼자 차지하며, Herdr 탭마다 하나를 쓴다. 마크다운, 코드·텍스트, 이미지 세 가지 View를 가진다.
_Avoid_: 사이드 뷰어(Side viewer), 뷰어 탭(Viewer tab), 편집기 창

**File tab**(파일 탭):
Editor pane 안에서 파일 하나를 맡는 탭. 탭 줄에 이름과 ×가 있고, 저장하지 않은 수정이 있으면 점이 붙는다. 수정이 있는 탭을 닫으면 pane 안의 띠가 저장할지 묻는다.
_Avoid_: 편집기 탭, 문서 탭, Herdr 탭(Herdr의 탭과 다르다)

**Preview tab**(미리보기 탭):
한 번 누름, cmd-클릭, Path picker, 마크다운 링크로 연 파일을 보여 주는 File tab. pane마다 많아야 하나이고 이름이 한 단계 흐린 색에 기울어지며, 그렇게 연 다음 파일이 이 자리를 차지한다. 글을 치거나, 제목을 두 번 누르거나, 메뉴의 "탭을 열린 상태로 유지"를 고르면 남는 탭이 된다. 남는 탭을 코드에서는 pinned(고정)라 부르지만 화면 글에는 "고정"을 쓰지 않는다.
_Avoid_: 임시 탭, 고정 탭(화면 글에서)

**Draft**(초안):
File tab의 저장하지 않은 글을 앱 홈의 `data/workbench/drafts/`에 적어 둔 것. 치기를 멈추고 1초, 길어도 5초 뒤에 쓰고, 저장하거나 버리면 지운다. pane은 자기가 확실히 아는 초안만 지우고, 나머지는 30일 청소까지 남긴다. 다시 켠 pane이 되살리고, 닫힌 pane의 초안은 같은 파일을 연 File tab이 띠로 되살리기를 묻는다.
_Avoid_: 자동 저장, 백업, 임시 파일

**Link handler**(링크 핸들러):
Herdr가 터미널 경로의 cmd-클릭을 넘겨주는 mod의 입구(`link.js`). 보여 줄 수 있는 파일이면 클릭한 대화의 탭에 있는 Editor pane의 Preview tab에, 그 탭에 Editor pane이 없으면 File popup에 열고, 아니면 클릭을 Herdr에 돌려준다.
_Avoid_: 라우터, 클릭 훅, 오프너

**Default app**(기본 앱):
시스템이 그 파일을 열 때 쓰는 앱(macOS `open`, Linux `xdg-open`). Link handler가 돌려준 이 컴퓨터의 클릭과 머리줄의 "기본 앱으로 열기"가 이 앱으로 간다. 그 길이 없는 플랫폼에서는 버튼이 없다.
_Avoid_: 원래 앱, 외부 앱

**View**(보기):
Editor pane과 File popup이 파일 종류에 따라 고르는 표시 방식. 마크다운 보기, 코드 보기, 이미지 보기가 있다.
_Avoid_: 모드, 렌더러

**Source view**(원문 보기):
마크다운이나 svg 파일을 그려진 모습 대신 원문으로 보여 주는 상태. 코드 보기와 함께 Editor pane에서 파일을 고칠 수 있는 곳이다.
_Avoid_: 소스 모드, 편집 모드

**Find bar**(찾기 막대):
코드 보기, 원문 보기, 마크다운 렌더링, 편집기 없이 줄로 그린 코드와 원문(File popup과 큰 파일의 Preview tab)에서 cmd+F로 머리줄 아래에 여는 막대. 찾기 줄은 찾을 글, 결과 수, 선택지(대/소문자 일치, 단어, 정규식), 이전·다음·닫기 단추다. 편집하는 보기에서 cmd+R로 열면 그 아래에 바꾸기 줄(바꿀 글, 바꾸기, 모두 바꾸기)이 붙는다. 지금 결과를 편집기에서는 선택하고, 렌더링과 줄에서는 다른 색으로 칠하며, 몇 번째 결과인지 보여 준다. 찾기 글, 바꿀 글, 선택지는 열 때 Editor pane(File popup은 그 팝업)의 기억에서 이어받고, 막대에서 바꾸면 기억에 적어 다음에 여는 막대가 이어받는다. 다른 탭에 이미 열린 막대는 따라오지 않는다. 한 번 끊긴 식은 그 기억이 사는 동안 같은 선택지로 다시 돌리지 않는다.
_Avoid_: 검색창, 서치바, 찾기 창

**Find marks**(찾기 눈금):
Find bar가 코드 보기, 원문 보기, 줄로 그린 코드 위에 열려 있을 때 오른쪽 가장자리에 긋는 가는 줄. 높이를 500 구간으로 나눠 결과가 있는 구간마다 하나를 긋고, 한 구간의 결과들은 그 눈금 하나를 함께 쓴다. 지금 결과의 눈금은 색이 다르고 더 굵다. 편집기 글자는 칠할 수 없어서, 편집기에서는 지금 결과를 선택하는 것 말고는 눈금이 결과의 위치를 보여 준다. 같은 띠의 왼쪽 반에는 Change marks가 있고, 찾기 눈금이 그 위에 그려진다.
_Avoid_: 미니맵, 스크롤 마커

**Change marks**(변경 눈금):
마지막 커밋(HEAD) 이후 바뀐 줄을 Find marks와 같은 오른쪽 띠의 왼쪽 반에 긋는 색 막대. Editor pane의 코드 보기와 원문 보기는 저장하지 않은 입력까지, 큰 파일의 Preview tab이 줄로 그린 코드는 디스크의 글로 센다. 더한 줄, 바꾼 줄, 공백만 바꾼 줄, 지운 줄(그 다음 줄 자리의 짧은 눈금)이 색으로 갈린다. 높이를 Find marks와 같은 500 구간으로 나누고, 이어진 바뀐 줄은 긴 막대 하나다. 누를 수 없고, 줄 사이는 다음 변경·이전 변경 키로 옮긴다. File popup, 마크다운 렌더링, Revision file tab, Diff tab에는 없다.
_Avoid_: 변경 표시줄, 거터 마커, diff 표시

**Code block**(코드 블록):
마크다운 문서 안에서 백틱 세 개로 감싼 코드. Editor pane과 File popup은 이를 언어 이름, 복사 버튼과 함께 카드로 그리며, 카드 안 글자는 고칠 수 없다.
_Avoid_: 코드 박스, 스니펫

**Path picker**(경로 고르기 창):
`cmd-o`로 여는 팝업. 대화에 나온 파일 경로 중 하나를 골라 Editor pane이나 File popup에 여는 곳이며(줄 번호는 뗀다), 파일 이름만 있는 경로나 화면 위로 지나간 경로처럼 cmd-클릭이 닿지 않는 경로의 입구다.
_Avoid_: 피커, 파일 선택기, 팔레트

**Shell pane**(셸 pane):
Code block의 `>_`가 Editor pane 아래에 여는 zsh 터미널 pane. 명령은 Enter 없이 이 pane의 입력 칸에 들어간다.
_Avoid_: 셸 창, 터미널 패널, 실행 pane

**Prepare line**(준비 줄):
Shell pane의 zsh에 넣기 키 위젯을 가르치고, 그 zsh의 키맵을 키맵 파일에 남기고, 이번 명령을 입력 칸에 넣는 한 줄. Shell pane을 처음 열 때 보내고, 그 안의 zsh가 바뀌었거나 앞 명령을 가져가지 않았으면 다시 보낸다.
_Avoid_: 초기화 줄, 설치 줄, 가르치는 줄

**Sent conversation**(보낸 대화):
한 탭에서 마지막으로 cmd-클릭이나 Path picker로 Editor pane에 파일을 보낸 대화 pane. Editor pane은 탭마다 하나를 기억해, Shell pane의 시작 폴더와 Editor pane에 포커스가 있을 때 Path picker가 읽을 대화로 쓴다.
_Avoid_: 현재 대화, 활성 대화, 마지막 대화

### 기계와 space

**Machine**(기계):
Herdr가 space를 두는 컴퓨터. 이 컴퓨터이거나 Herdr에 연결한 다른 컴퓨터이며, 화면들은 자기가 놓인 space의 기계에서 git을 돌리고 파일을 읽고 쓴다.
_Avoid_: 머신, 호스트, 서버

**Remote space**(원격 space):
이 컴퓨터가 아닌 기계에 있는 space.
_Avoid_: 원격 공간, 원격 탭, SSH 공간

### 배치

**Workbench layout**:
Herdr의 `main` 레이아웃(예전 설치가 남긴 `git-tools` 레이아웃이 있으면 그것)을 처음 한 번 복제해 Commit panel, Files panel, Git panel, Git button, PR button, Status bar 자리를 넣은 레이아웃. 이름은 `workbench`이고, 설치할 때마다 `main`의 지금 모습에서 다시 만든다.
_Avoid_: git-tools layout(예전 설치의 레이아웃)

**Peek**:
사이드바에서 하위 에이전트를 누르거나 터미널 주소를 Cmd-클릭하면 Herdr가 창 위에 띄워 그 터미널을 보이는 dialog. 열린 동안 포커스를 따르는 화면은 보던 저장소를 그대로 두고 읽기를 미룬다.
_Avoid_: 오버레이(다른 dialog와 popup까지 뜻함), 미리보기

**Installed name**:
Herdr가 이 mod를 부르는 이름. 앱 홈 `mods/` 아래 mod 폴더의 이름으로 보통 `workbench`이고, 갤러리나 설치기가 이미 있는 `workbench`를 피해 `workbench-2`처럼 다른 이름으로 넣을 수 있다. 화면이 Herdr에 건네는 mod 이름, 경로, 공유 값 키(세 Kept key 빼고)가 모두 이 이름을 따른다.
_Avoid_: mod id, 패키지 이름

**Kept name**:
설치 이름과 상관없이 남는 이름 `git-tools`(`mod-name.js`의 `KEPT`). 저장소에 남기는 것(`refs/git-tools/…`, 임시 인덱스, `gittools.*` 설정)과 Kept key가 이 이름을 쓴다.
_Avoid_: 옛 이름, 호환 이름

**Kept key**:
모든 설치본이 함께 읽고 쓰는 공유 값 세 개, `git-tools.lock`(쓰기 잠금), `git-tools.tabs`(탭 기록), `git-tools.bus`의 저장소 변경 알림. 다른 이름으로 설치된 사본끼리도 같은 저장소에 동시에 쓰지 않고 서로의 변경을 듣게 한다.
_Avoid_: 전역 키, common key(코드의 함수 이름 `commonKey`는 그대로)

**Launcher**:
`cmd-k`가 여는 두 번째 mod `workbench-commit`. 자기 화면 없이, 표식(mark)으로 설치된 Workbench mod를 찾아 그 Commit panel을 열고 곧바로 닫힌다.
_Avoid_: 커밋 mod, 단축키 mod

**Mark**:
설치기와 Launcher가 이름 대신 mod를 알아보는 표식. 그 mod만 가진 파일 하나와 그 안의 한 줄이다(`pick-main.js`의 `MAIN_MARK`, `LAUNCHER_MARK`). 갤러리는 폴더 이름을 바꿔도 파일 안은 바꾸지 않는다.
_Avoid_: 서명, 지문
