# Workbench에 기여하기

[English](CONTRIBUTING.md) | **한국어**

버그 신고, 아이디어, 풀 리퀘스트를 환영합니다. 이슈와 풀 리퀘스트는 영어나 한국어로
쓰면 됩니다.

- 보안 문제는 공개 이슈에 올리지 마세요. 비공개로 신고하는 방법은
  [SECURITY.ko.md](SECURITY.ko.md) 파일에 있습니다.
- 참여하는 모든 사람은 [행동 강령](CODE_OF_CONDUCT.ko.md)을 따릅니다.

## 시작하기 전에

- **큰 변경은 이슈로 시작합니다.** 새 화면, 새 git 동작, 새로 보여 줄 파일 종류, 동작 방식의
  변경이라면 먼저 기능 요청을 열어, 코드를 쓰기 전에 생각을 맞춥니다. 작은 수정은 바로 풀
  리퀘스트로 보내도 됩니다.
- **풀 리퀘스트는 작게** 합니다. 변경 하나와 그 테스트, 문서를 담습니다.

## 준비

필요한 것:

- mod를 써 볼 [Herdr](https://herdr.dev) 데스크톱 앱(0.1.19 이상)과 `PATH`의 `herdr-app`
- `install.mjs`를 돌리는 `node`
- `git` 2.37 이상
- 테스트와 린트를 돌리는 `bun`

그다음 클론에서 `bun install`을 한 번 실행합니다. 저장소의 유일한 의존성(개발용)인
oxlint를 설치합니다.

## 코드 구성

- **mod 둘, 순수 JS입니다.** `mods/` 아래의 `workbench`(Git 화면과 사이드 뷰어)와
  `workbench-commit`(`cmd-k`가 여는 런처)이고, 의존성도 빌드 단계도 없습니다. mod 파일은 Herdr가
  불러오는 형식인 `.js`이고, 스크립트와 테스트는 `.mjs`입니다. Herdr는 mod를 QuickJS로 돌리는데,
  QuickJS에는 bun과 node에 있는 것 일부가 없습니다. 그래서 린트가 두 mod의 `.js` 파일에서
  `setTimeout`, `setInterval`, `Intl`, `navigator`, `process` 전역과 `Promise.race`를 막습니다.
  테스트는 bun이나 node에서 돌아 이 제한 밖입니다.
- **포트와 어댑터 구조입니다.** `mods/workbench/`에서 `core/`(`domain/`, `app/`, `ports/`,
  `i18n/`)에 git 로직과 뷰어의 판단, `adapters/in/`에 화면(`panels/`, `tabs/`, `dialogs/`,
  `viewer/`, `picker/`, `shared/`, 화면 쪽 순수 계산 `logic/`), `adapters/out/`에 git 실행기,
  파일 접근, 여는 요청, 셸 pane과 그 밖의 입출력이 있고, `main.js`, `link.js`, `mod.json`,
  `extensions.json`, `icons/`는 mod 루트에 둡니다. import는 `adapters/in` → `core` ←
  `adapters/out` 방향으로만 갑니다. `core/`가 `herdr`, `gpui-*`, `adapters/`를 import하거나,
  루트 파일을 import하거나, import가 순환하면 린트가 실패합니다. 화면은 out 어댑터를 바로
  import해도 되고, `adapters/in/logic/`에서는 `shared-text.js`와 `vcs-ops.js`만 그렇게 합니다.
- **런처**는 모듈을 자기 루트에 두고, 테스트는 모듈 옆에 둡니다.
- **린트가 보지 못하는 폴더 규칙**은 `tools/mod-folders.test.mjs` 파일이 봅니다. 허용된
  폴더 밖의 모듈, 모듈 옆에 있지 않은 테스트, 파일을 가리키지 않는 상대 import가 있으면
  실패합니다. 새 폴더는 두 곳에 함께 더합니다. `.oxlintrc.json` 파일에 그 폴더의
  override를, 그 테스트의 폴더 목록에 그 폴더를.
- **Git 화면은 `ui.js` `notify(n, t)`로 알립니다.** 오류 띠처럼 git 글의 URL 자격 증명을 가리고,
  생략 줄을 화면의 언어로 씁니다. mod에서 `ui.js`, 편집기 pane의 `adapters/in/viewer/` 파일들, `link.js`,
  `adapters/out/shell-pane.js` 말고 다른 파일이 Herdr의 `notify`를 import하면 린트가, `t` 없이
  부르면 `failure-fields.test.mjs`가 실패합니다.
- **판단은 git 모듈과 순수 모듈**(`core/`, `adapters/in/logic/`)에 둡니다. 화면의 모양과
  동작에는 자동 테스트가 없기 때문입니다(Git 화면 모듈을 돌리는 테스트 넷은 정해진 몇 장면만
  봅니다: 하나는 Log panel을 그리고 peek 밑에서 포커스를 따르는 다른 패널도 시작해 보고, 하나는
  VCS widget을 시작하고, 하나는 Git console을 돌리고, 하나는 Push dialog를 그립니다).
- **mod 코드를 쓰기 전에** Herdr 앱 홈(`~/.config/herdr-app`)의 `AGENTS.md`, Herdr의 mod
  작성 안내를 읽으세요.

더 자세한 것은 문서에 있습니다.

- [`docs/design.md`](docs/design.md)(한국어): mod의 구조, 규칙과 그 이유, 테스트 경계,
  알려진 한계
- [`docs/herdr-mod-platform.md`](docs/herdr-mod-platform.md)(한국어): 설계가 기대는 Herdr mod
  플랫폼의 관측된 한계
- [`docs/adr/`](docs/adr)(한국어): 되돌리기 어려운 결정
- [`RECIPE.md`](RECIPE.md)(영어): 빌드가 하는 일(화면별), 폴더 규칙, 조심할 것, 앱에서 할
  확인("Done when")
- [`GLOSSARY.md`](GLOSSARY.md)(한국어, 영어 용어 포함): 이 프로젝트의 용어. 코드와 문서에서
  이 용어를 씁니다.
- [`docs/samples/`](docs/samples): 뷰어를 손으로 확인할 때 쓰는 마크다운과 코드 견본

## 테스트와 검사

- `bun run lint`: `.oxlintrc.json` 규칙으로 도는 oxlint. 경고도 실패로 칩니다.
- `bun tools/check.mjs`: 저장소의 모든 `*.test.mjs`를 돌린 뒤 `mods/`의 모든 mod에
  `herdr-app check`를, 그다음 렌더 예산(`tools/render-budget.mjs`)을 돌립니다. 렌더 예산은 긴
  문서를 그리는 데 Herdr가 `render()` 하나에 허용하는 50 ms에 가까워지면 실패합니다.
  `herdr-app`이 `PATH`에 없으면 Herdr 단계는 건너뛰었다고 적습니다.
- `bun run check`: 린트 뒤에 `bun tools/check.mjs`. 푸시하기 전에 돌리세요.
- 테스트는 모듈 옆에 있습니다. `x.js` 옆의 `x.test.mjs`입니다. 테스트는 두 가지이고,
  `tools/check.mjs`가 각각 맞는 방법으로 돌립니다.
  - `node:test`를 import하는 테스트는 그 API만 써서 `bun test`와 `node --test` 둘 다로 돕니다.
    하나만 돌리려면 `bun test ./<파일>.test.mjs`나 `node --test <파일>.test.mjs`. 그냥
    `bun <파일>.test.mjs`로는 테스트 실행기 밖이라 멈춥니다.
  - 그 밖의 테스트는 스크립트입니다. `bun <파일>.test.mjs`로 돌립니다.
- git 로직은 `exec`를 인자로 받습니다. 그 테스트는 진짜 임시 저장소에서 로직을 돌린 뒤 저장소의
  상태(커밋에 든 파일, 인덱스, 작업 트리, ref, 원격)를 git으로 다시 읽어 확인하고, 어떤 git
  명령을 불렀는지는 보지 않습니다. 예외는 옵션 없는 `--force`를 만들지 않는다는 규칙으로, 그
  테스트는 실행 인자를 기록해 확인합니다.
- 프로그램을 띄우는 테스트(`node:child_process`를 import하거나 `Bun.spawn`을 부르는 것)는 다른
  무엇보다 먼저 `tools/test-env.mjs`를 import합니다. 이 파일이 git 훅이 거는 변수(`GIT_DIR`,
  `GIT_INDEX_FILE`, `GIT_QUARANTINE_PATH`, `GIT_AUTHOR_NAME`, `GIT_EDITOR` 등)를 테스트의
  환경에서 빼므로, 훅 안에서 돌린 테스트도 자기 임시 저장소에만 쓰고 자기 작성자로 커밋합니다.
  그러지 않은 테스트는 `tools/test-env.test.mjs`가 실패시킵니다.
- 테스트는 임시 폴더를 `tools/temp-dir.mjs`의 `tempDir(prefix)`로 만듭니다. 이 함수는 프로세스가
  어떻게 끝나든(실패한 단언 포함) 그 폴더를 지우고, 테스트가 `chmod`로 닫은 폴더도 열고 지웁니다.
  `tools/check.mjs`는 테스트 파일마다 빈 `TMPDIR`을 따로 주고 무언가 남긴 파일을 실패시키며,
  `tools/temp-dir.test.mjs`는 `tmpdir()`에 `mkdtemp`를 직접 부르는 스크립트를 실패시킵니다.
- CI는 `main`에 푸시할 때마다, 그리고 풀 리퀘스트마다 macOS에서 `bun install --frozen-lockfile`과
  `bun run check`를 돌린 뒤 `node layout.test.mjs`와 `node --test install.test.mjs`를 돌립니다.
  사용자는 `node`로 설치하므로 설치 쪽은 node에서도 통과해야 합니다. CI에는 Herdr 앱이 없어서
  `herdr-app check`와 렌더 예산은 건너뛰었다고 나옵니다. 이 둘은 로컬에서 돌리세요.

## Herdr에서 확인하기

화면의 모양과 동작에는 자동 테스트가 없으니 바꾼 것을 앱에서 직접 봅니다. 무엇을 볼지는
[RECIPE.md](RECIPE.md)의 "Done when"에 있고, 열어 볼 문서는 [`docs/samples/`](docs/samples)에
있습니다.

1. Herdr가 켜진 채로 클론에서 `node install.mjs`를 실행합니다. Herdr 버전을 확인하고, 두 mod에
   `herdr-app check`를 돌리고, 설치된 것과 다른 파일을 테스트는 빼고 복사하고, `workbench`
   레이아웃을 다시 만들어 그 레이아웃으로 바꿉니다. 앱 홈의 `mods/workbench`에서 클론의 mod에
   없는 파일은 지우므로, 고치는 일은 그 폴더가 아니라 클론에서 하세요. 고칠 때마다 다시
   실행하세요. 앱 홈의 `mods/workbench`가 심볼릭 링크이면 아무것도 바꾸지 않고 멈춥니다.
   복사본을 설치하려면 링크를 지우세요.
2. cmd-클릭은 `workbench` 같은 개인 레이아웃에서만 mod에 닿습니다. Herdr가 함께 주는
   레이아웃(`main`, `terminals`, `win98`)은 먼저 복제해야 합니다.
   `herdr-app do layout.clone --name <이름>`이 `<이름>-copy`를 만들고 그 레이아웃으로 바꿉니다.
3. `herdr-app check mods/workbench`와 `herdr-app check mods/workbench-commit`은 Herdr의
   스크립트 엔진으로 mod를 불러, node가 잡지 못하는 것(`herdr`나 `gpui-*`에 없는 export, 잘못된
   `mod.json`)을 알려 줍니다. `herdr-app status`는 창이 보이는 것과 `errors`를 보여 줍니다.
4. 파일을 바꾸는 설치마다 mod가 다시 불려 오고, 다시 불러오기가 쥔 메모리는 Herdr를 다시
   시작할 때까지 남습니다([`docs/design.md`](docs/design.md) 5절). 화면에 `Null"null"` 띠가
   보이면 Herdr를 다시 시작하세요.

Herdr 갤러리가 복사하는 레이아웃 `layouts/workbench.json`은 생성물입니다. Herdr를 업데이트한
뒤에는 자기 `main` 레이아웃으로 다시 만듭니다(`$HERDR_APP_HOME`을 정했다면 그 안의 것):

```sh
node layout.mjs --portable ~/.config/herdr-app/layouts/main.json layouts/workbench.json
```

`layout.test.mjs`는 앱 홈에 `main` 레이아웃이 있을 때만 이 파일과 비교하고(CI에는 없어서
건너뜁니다), 다르면 실패합니다. 레이아웃을 바꾸지 않는 풀 리퀘스트에서 내 Herdr 버전이 파일의
`cloned_from` 버전과 달라 실패하면, 그 풀 리퀘스트에서 파일을 다시 만들지 말고 풀 리퀘스트에
그렇게 적어 주세요. 관리자가 따로 맞춥니다.

## 문서 맞추기

mod가 하는 일이 바뀌면 같은 풀 리퀘스트에서 문서도 바꿉니다.

- **README.md와 README.ko.md 둘 다.** 두 파일의 절 개수가 다르거나, 같은 자리 절의 숫자가
  서로 다르면 `tools/docs.test.mjs`가 실패합니다.
- **RECIPE.md.** 같은 테스트가 모듈의 export, 공유 상태 키처럼 RECIPE가 코드에서 옮겨 적은
  사실을 확인합니다.
- **GLOSSARY.md**: 새 용어가 생겼을 때.
- **docs/design.md**: 구조나 규칙이 바뀌었을 때.
- **docs/adr/**: 되돌리기 어려운 결정을 했을 때.

## 풀 리퀘스트

- 풀 리퀘스트 양식을 채워 주세요. 무엇을 왜 바꿨는지, 어떻게 확인했는지, 화면이 바뀌었다면
  스크린샷.
- 커밋 제목은 기록의 꼴을 따릅니다. 종류, 쌍점, 그 커밋이 하는 일 순서이고, 영어나 한국어로
  씁니다. 예: `fix: …`. 쓰는 종류는 `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`(CI·도구)이고,
  `fix(git): …`처럼 종류 뒤에 범위를 붙여도 됩니다.
