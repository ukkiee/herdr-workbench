---
status: accepted
---

# Status bar는 workbench mod 안에 있고 workbench 레이아웃에만 뜬다

Status bar는 `workbench` mod의 화면(view `status-bar`)이고, 설치가 `workbench` 레이아웃을 만들 때(`layout.mjs`의 `toMainGit`) 블록으로 함께 넣는다. `main`의 루트를 새 루트 column `status-root`로 감싸고 그 아래에 26px 블록 `status-bar`를 두어, 줄이 사이드바 아래까지 창 폭 전체를 차지한다. Herdr의 `main`과 다른 개인 레이아웃에는 넣지 않는다. 항목을 보이고 끄는 설정만은 레이아웃과 상관없이 앱 전체에 하나다(앱 홈 `workbench/settings.json`).

설치는 `workbench` 레이아웃을 매번 `main`의 지금 모습에서 다시 만들고, 옛 파일에서는 `cloned_from`과 `link_handlers`만 옮긴다([ADR 0001](0001-clone-main-layout.md)). 그래서 레이아웃을 만드는 코드 밖에서 넣은 블록은 다음 설치 때 빠진다. Git 버튼과 VCS widget도 같은 까닭으로 `toMainGit`이 넣는 같은 mod의 블록이다. 같은 mod 안이면 Status bar가 Git 화면의 git 읽기, 문구 표, 시계, 아이콘을 그대로 쓴다.

## Considered Options

- **mod가 `layout.set`으로 지금 레이아웃에 스스로 끼워 넣기.** `workbench` 레이아웃에 넣은 것은 다음 설치가 지운다. 다른 레이아웃에는 들어갈 입구가 없다: `mod.open:workbench`는 Path picker가 쓰고, `<mod>.<명령>`은 보이는 사본에만 가서([플랫폼](../herdr-mod-platform.md)) Workbench 블록이 없는 레이아웃에는 받을 사본이 없다. Herdr가 싣는 레이아웃(`main` 등)은 `layout.set`으로 구조를 받지 않아 복제본을 만들어야 하고, 복제본은 Herdr 업데이트를 받지 못한다. README가 약속한 "Herdr의 레이아웃은 그대로 둔다"도 깨진다. 그래서 택하지 않았다.
- **별도 mod.** 다른 mod는 `workbench`의 모듈을 import할 수 없어 git 읽기, 문구 표와 언어 판정, 시계, 아이콘을 두 벌로 지켜야 한다. 설치와 Launcher가 mod를 알아보는 표식(Mark)도 세 번째 mod로 넓혀야 하고, 블록이 없는 mod는 갤러리가 따라 복사하지 않아(Launcher처럼) 손으로 옮겨야 한다. 블록을 `toMainGit` 밖에서 넣으면 재설치로 빠지는 것도 같아서 택하지 않았다.

## Consequences

- `main`이나 다른 레이아웃으로 바꾸면 Status bar가 없다. 돌아오면 다시 그린다.
- 루트를 감쌀 때 Herdr가 루트에서만 읽는 키(`titlebar`, `traffic_lights`, `options`, `link_handlers`, `cloned_from`, `theme`·`terminal_padding` 같은 모습)는 새 루트로 옮기고, 옛 루트는 id `root`와 어느 노드나 가질 수 있는 키(`layout.mjs`의 `NODE_KEYS`)를 지킨다. 노드 id는 모두 그대로라 Herdr가 id로 저장한 크기와 보임 상태(`layouts/.state/`)가 이어진다. Herdr 0.1.21은 이렇게 감싼 레이아웃을 받는다([플랫폼](../herdr-mod-platform.md)).
- 블록은 창의 버튼과 겹치지 않으므로 모든 OS에, 갤러리용 `layouts/workbench.json`에도 넣는다. Status bar 전에 만든 `workbench` 레이아웃은 설치를 다시 돌리면 줄을 얻는다.
- Status bar의 읽기는 같은 mod의 Git 화면과 Herdr의 `exec` 동시 실행 한도(16개)를 나눠 쓴다. 그래서 System Section의 네 명령은 `exec` 한 번으로 묶는다.
- 보이기·끄기 설정은 레이아웃의 `options`에 두지 않는다. 거기 두면 설치가 레이아웃을 다시 만들 때 옮기지 않아 사라진다.
