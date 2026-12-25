# Herdr mod 플랫폼 한계

출처는 Herdr 앱 홈(`~/.config/herdr-app`)의 `AGENTS.md`, `herdr.d.ts`, `gpui-kit.d.ts`(gpui-shell 0.7.1), 내장 mod 코드, `herdr-app commands`, Herdr 앱의 공개 소스다.
표기: **[문서]** 문서·타입이 명시, **[코드]** 내장 mod가 실제로 씀, **[소스]** 앱 소스에서 읽음(실행해 보지 않음), **[타입만]** 타입 선언만 있고 내장 사용 예 없음(런타임 미검증), **[실험]** 직접 실행해 관측, **[미확인]** 찾지 못함.

## 배치

- 내장 레이아웃과 내장 mod는 읽기 전용이고 시작할 때마다 통째로 교체된다. 고치면 다음 시작에 `<name>-edited`로 밀려난다. [문서]
- 구조를 바꾸려면 `layout.clone`, 코드를 바꾸려면 `mod.clone`. 복제본은 업데이트되지 않는다. [문서]
- Herdr는 함께 주는 mod마다 파일의 지문을 앱 홈의 `installed.json`에 적는다(레이아웃은 `layout:<이름>`). 더 주지 않는 mod는 이 기록에서 빼고, 그 폴더가 준 그대로면 지운다. 사람이 고친 폴더는 남는다. [소스] 그래서 설치 스크립트가 이 기록으로 Herdr의 mod와 다른 mod를 가른다(`install.mjs`의 `othersMod`).
- 레이아웃 맨 위의 `link_handlers`는 터미널 링크의 Ctrl/Cmd-클릭을 받을 mod와 그 순서다. Herdr는 `mod.json`에 링크 규칙이 있는 mod를 처음 볼 때 보이던 개인 레이아웃의 이 목록에 더하고, `seen.json`에 `links:<mod>`로 기억한다. 그 뒤로는 목록에서 빠져도 어느 레이아웃에도 다시 넣지 않는다. 내장 레이아웃에는 넣지 않는다. [문서/소스] 그래서 설치 스크립트가 `workbench` 레이아웃을 다시 만들 때 옛 파일의 목록을 옮긴다(`layout.mjs`의 `carryOver`).
- **갤러리는 이름이 겹치면 새 것의 이름을 바꿔 넣는다.** 앱 홈 `AGENTS.md`의 갤러리 절차는 덮어쓰지 말고 새 것의 파일·폴더 이름, 레이아웃의 `mod` 이름, mod 코드의 `mods/<name>/` 경로를 바꾸라고 한다. mod 코드의 다른 글자(이름을 담은 상수 등)는 말하지 않는다. `mod.clone`도 복제본 코드의 `mods/<name>/` 경로와 자기를 여는 오버레이 이름만 바꾼다. [문서]
- `mod.json`의 `"place": "bottom" | "right"`는 내장 `main`에 자동 도킹되지 않는다. 실행 중에도 재시작 뒤에도. [실험]
- `main`의 뼈대(Herdr 0.1.19 이상): `root(row) = [sidebar, work(column) = [tabs, work-body(row) = [sheet-left-margin, sheet(row) = [main, panel], sheet-right-margin], work-bottom]]`. `sheet`는 작업 영역과 사이드 패널을 담는 둥근 카드(`background`, `corners`, 1px `divider`)이고, 여백 노드 셋이 그 둘레 8px를 맡는다. 상태 줄은 없다. `panel` > `panel-body`(stack) > `files`, `changes` 블록이고, 둘은 `props: {bare: true}`로 테두리·둥근 모서리 없이 시트의 바탕 위에 그려진다. `work`와 `work-body`는 `resizable: false`라 그 안에 직접 넣은 블록은 경계 드래그가 안 된다. 루트 `options.pane_gaps.set`은 `sheet`, `main`, `panel`을 id로 패치한다. [코드]
- 우상단 Files/Changes 버튼은 내장 `sheet-tabs` mod가 46px 행의 아래쪽 35px 띠에 그리고, 레이아웃 노드 id(`files`, `changes`)를 `layout.select` + `layout.show`로 연다. 보일 버튼은 `shared("workspace.panels")`가 정한다. [코드]
- 같은 mod를 레이아웃에 여러 번 넣고 `props`로 역할을 가를 수 있다. [코드]
- mod를 탭(`tab.new {mod, props}`), pane(`pane.split {direction, mod, props}`), 오버레이(`openOverlay({mod, kind: "dialog" | "popup" | "window", props})`)로 열 수 있다. [문서]
- `kind: "popup"` 오버레이는 mod가 그린 내용의 높이를 따른다. 그 안의 `size_full()`·`flex_1()`은 0이 되어, 높이를 px로 주지 않은 목록은 검색 줄 높이로만 열리고 항목이 보이지 않았다. [실험] `height: 330`으로 연 팝업을 `size_full()` 카드로 그렸을 때도 카드가 내용 높이에서 끝나, 같은 꼴로 `h(430)`을 준 팝업보다 아래가 약 60px 짧았다. [관찰: herdr-app 0.1.21, macOS, zoom 0.9, 실행 중인 앱]
- **팝업의 `at`은 창 px 그대로 쓰이고, `width`·`height`는 zoom을 곱해 그려진다.** 형식 파일은 `at`을 "Window-relative pixels", 크기를 px라고만 적는다. [문서] zoom 0.9, 창 1800×1025에서 `at.x` 917, `width` 620으로 연 팝업이 x 917에서 시작해 556px(620×0.9 = 558) 폭으로 그려졌고, `height` 430으로 연 팝업은 `at.y`에서 약 387px(430×0.9) 아래에서 끝났다(2~3px 안). 마우스 이벤트의 `position`·`local_position`·`bounds`도 같은 창 px였다: 그것으로 셈한 항목 오른쪽 끝(`at.x` + 620)이 그림에서 잰 항목 오른쪽 끝과 맞았다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 누른 요소에 팝업의 오른쪽·아래 끝을 맞출 때는 크기에 `settings().zoom`을 곱해 뺀다(`ui-size.js` `pressAbove`). 0.9 밖의 zoom에서 같은지는 [미확인].
- 팝업 오버레이 안에서 받은 마우스 이벤트의 `e.position`을 다음 오버레이의 위치로 넘기면, 그 오버레이가 창 오른쪽 아래 구석에 붙었다. 위치를 주지 않으면 포인터 자리(Herdr의 기본값)에 뜬다. [실험] 좌표가 어떻게 어긋나는지(배율인지, 기준점이 두 번 더해지는지)는 [미확인].
- 그 포인터 자리는 Herdr가 마지막으로 본 자리다. 창을 누르면 바뀌었지만, 팝업 오버레이 안의 클릭은 그 자리를 바꾸지 않았다(팝업 항목으로 연 다음 팝업은 그 전에 창을 누른 자리에 떴다). 창 아래 끝을 넘는 팝업은 위로 당겨져 떴다. [실험] 왜 팝업 안의 클릭이 그 자리를 바꾸지 않는지는 [미확인]. 창 크기를 읽는 API가 없어(`window()`에 크기가 없다) 창 가운데 자리를 mod가 계산할 수 없다. [문서]
- 팝업 오버레이 안에 두 번째 오버레이를 놓을 좌표를 얻을 수 없어서, 팝업 안의 하위 메뉴는 `gpui-base`의 `Popup`을 그 줄에 붙여 그린다. 그 내용이 팝업 오버레이 밖까지 그려지는지, 그 위를 누를 때 Herdr의 "팝업 밖 클릭 닫기"가 먼저 처리되는지는 [미확인]. 그래서 메뉴 항목은 손을 뗄 때가 아니라 누를 때 고른다.
- 레이아웃 블록 안 요소에서 받은 마우스 이벤트의 `position - local_position`(요소의 왼쪽 위)과 요소 높이로 그 요소 바로 아래에 팝업을 놓는다. Herdr가 창 오른쪽을 넘는 팝업을 안으로 당겨 주는지는 [미확인]이라 블록 오른쪽 끝으로 직접 제한한다.
- 팝업 오버레이의 너비는 열 때 준 값이고 내용을 따라 늘지 않는다. 라벨 길이에 맞춰 열 때 너비를 정한다. [관측]
- `openOverlay`의 `frame: "none"`으로 연 dialog는 Herdr 테두리 없이 mod가 그린 카드만 보인다. 바깥이 투명하고 창을 어둡게 하는 효과가 그대로인지, 내용 높이 카드 안의 `size_full()`이 내용만큼으로 풀리는지는 [미확인].
- `run("layout.resize", { id, px })`로 mod가 자기 레이아웃 블록의 너비를 바꾼다. 블록 안에서 `on_size_change`가 잘 오는지, 탭 줄이 자연스럽게 줄어드는지는 [미확인].
- `window_drag` 블록에서 `on_size_change`를 단 요소를 누르면 창이 끌리지 않았다. 그 요소의 `id`만 빼서는 그대로였고, `on_size_change`를 빼자 끌렸다. 그래서 VCS widget 띠의 바탕에는 크기 감시를 달지 않고, 블록 너비는 `layout.resize`로 준 값을 쓴다. [실험]
- 툴팁을 숨기는 호출이 없다. 요소에 `.tooltip()`을 달지 않고 다시 그리면 빠진다. 떠 있던 툴팁이 그 자리에서 바로 사라지는지는 [미확인].
- 고르는 창: 폴더는 `pickFolder({ prompt })`, 파일은 `pickFiles({ prompt, multiple })`(고른 절대 경로들, 취소면 `null`). 둘 다 이 컴퓨터만이다. [문서: herdr-app 0.1.20 `herdr.d.ts`]
- 텍스트 칸의 `submit` 사건은 키 수식을 싣는다(`secondary`: Cmd/Ctrl). 그래서 칸 안의 ⌘↩는 칸의 `submit`으로 받는다. 창 루트의 `on_key_down`에는 편집기에 포커스가 있을 때 오지 않는다. [문서] 실제로 오는지는 [미확인].
- 창 header mod는 `props().pane`으로 자기 pane id를 받는다. 탭 안 mod가 받는지는 문서에 없어 [미확인]이다. `tab.new` 바로 뒤의 `panes()`에 새 pane이 보이는지도 [미확인]. [문서]
- 탭 정보(`TabInfo`)에는 그 탭을 연 mod의 props가 없다. 같은 종류의 탭을 찾으려면 탭 이름으로 찾아야 한다. [문서]
- **mod pane에는 폴더와 브랜치가 없다.** `panes()`의 mod pane에는 `pane`, `mod`, `tab`, `title`, `name`, `focused`, `zoomed`만 있고, mod pane이 자기 폴더를 알릴 명령이나 props도 없다(`tab.new`의 `folder`는 터미널 탭에만 쓰인다). [문서] `spaces()`의 `branch`는 그 space의 보이는 탭에서 포커스된 pane(없으면 첫 pane)의 터미널에서만 읽는다. `pane.split {mod}`는 새 pane에 포커스를 주고, `tab.new {mod}`는 mod pane 하나뿐인 탭을 보인다. [소스] 그래서 옆에 둔 Diff pane에 포커스가 있거나 Workbench 탭이 보이는 동안 `branch`가 `null`이고, 이 값을 읽는 mod(개인 레이아웃에 쓸 수 있는 Herdr의 `workspace-status` 등)는 그동안 브랜치를 빼고 그린다. Herdr 기본 mod로 연 탭에서도 같았다. [실험: herdr-app 0.1.18, macOS] `main`에는 상태 줄이 없다. [코드]
- space의 마지막 탭을 닫으면 space가 닫힌다고 보고, 탭을 바꿔 열 때는 새 탭을 먼저 열고 옛 탭을 닫는다. [미확인]
- `space.new {folder, machine, name}`으로 mod가 다른 기계의 폴더에도 새 space를 연다. [문서]
- **stack의 `header`는 구조체다**: `{content, height, position?, reveal?}`. 문자열 `"tabs"`는 `expected struct Header`로 거절된다. `{"content": "tabs"}`는 자식의 차례 번호("1", "2")만 그리고 노드의 `title`은 쓰지 않는다. [실험: herdr-app 0.1.18, macOS]
- **mod header는 사본 하나다.** stack 크기 안에 stack 폭으로 그려지고, props는 레이아웃에 적은 것뿐이다(앞에 있는 자식 같은 값은 오지 않아 `layout()`으로 읽는다). stack을 숨기면 함께 숨는다. [실험]
- `layout()`은 stack의 `active`와 `header`를 준다. `hidden: false`는 키가 없다. 알 수 없는 노드 필드(`"zzz": 1`)는 거절되지 않고, `title` 같은 필드는 `layout()`에 그대로 실려 온다. [실험]
- mod가 부른 `layout.select`는 다음 그리기의 `layout()`에 보인다. 같은 호출 안에서 다시 읽으면 옛 값이다. [실험]
- **저장된 상태는 노드 id로 붙는다.** `layouts/.state/<이름>.json`의 크기·숨김은 id로 기억돼, 같은 id의 블록을 stack으로 바꿔도 `size`·`hidden`이 이어진다. mod가 부른 `layout.show`·`resize`·`toggle`도 같이 저장되고, 파일의 값과 같아지면 그 항목이 빠진다. [실험]
- **레이아웃 파일의 거절은 앱 홈의 `layout.error`에 남는다.** 내용은 `layouts/<이름>.json was not applied: <이유>` 한 줄이고, `herdr-app status`의 `errors`가 이 파일을 그대로 싣는다. `layouts/<이름>.error`는 생기지 않는다. 레이아웃이 적용되면 Herdr가 지운다. 레이아웃은 `layout.switch` 안에서 읽으므로 명령이 돌아올 때 이미 적혀 있고, 명령 자체는 `ok: true`다. [실험: herdr-app 0.1.18] [소스: 0.1.4부터 같은 파일·같은 문구]
- **적용된 레이아웃에도 같은 꼴의 줄이 생긴다: look 문제.** 전환은 레이아웃을 읽은 다음 look(사람의 `settings.json`과 그것이 고른 테마)을 검사하고, 잘못된 것이 있으면 `; `로 이어 같은 `layouts/<이름>.json was not applied: …`로 쓴다. 레이아웃은 이미 적용된 뒤다. 꼴은 여섯 가지다: `theme "<이름>" is not one of …`, `themes/<이름>.json: …`, `colors.<키>: "<값>" is not #rrggbb or #rrggbbaa`, `minimum_contrast … is outside 1..21`, `font_weight… … is outside 100..900`, `font_size … is outside 6..72`. 깨진 테마 파일의 줄에는 serde의 `at line N column M` 꼬리가 붙어, 그 꼬리로는 레이아웃 거절과 가를 수 없다. 같은 전환에 레이아웃 거절과 look 문제가 함께 있으면 look 줄이 거절을 덮어쓴다. 설정을 고쳐도 줄은 다음 전환까지 남는다. 검사하는 look은 레이아웃 자신의 look(루트의 `theme`, `colors`, `font_size` 등)을 사람의 설정 위에 얹은 것이라, 레이아웃의 값도 같은 줄을 만든다. 값은 Rust의 `{:?}`로 인용된다(안의 `"`는 `\"`). [실험: herdr-app 0.1.18, `colors` 값으로 재현, 설정을 되돌린 뒤에도 남고 `layout.switch`로 사라짐] [소스: 0.1.18 `window.rs` `switch_layout`·`apply_look`, `settings.rs` `problems`·`Settings::compose`]
- stack `header`의 `{"content": {"mod", "props"}}`(mod header)는 공개 태그 가운데 가장 옛 0.1.4부터 같은 꼴로 받고 그린다. [소스]
- **레이아웃 파일을 다시 쓴 직후 시작한 사본의 `init`에서 `layout()`이 바로 전 트리일 수 있다.** 판단은 `init`에서 읽어 두지 않고 쓸 때마다 읽는다. [실험]
- macOS 화면이 잠겨 있어도 창은 새로 그려지고 `herdr-app shot`이 새 그림을 준다. [실험]
- **stack의 뒤 자식이 앞으로 와도 그 사본의 그리기가 그것을 알아채지 못했다.** Log panel이 render에서 `layout()`으로 앞에 왔는지 보고 밀린 읽기를 하게 두었더니, `layout.select`로 앞으로 온 뒤 읽기는 다음 10초 타이머 때에야 돌았다(세 번 재어 7~12초 안에 읽기 없음, 또는 10초 뒤). render가 불리지 않는 것인지, 불릴 때 `layout()`이 아직 옛 값인지는 [미확인]. 그래서 뒤에 있는 사본은 밀린 것이 있을 때 타이머로 `layout()`을 본다. [실험: herdr-app 0.1.18, macOS]
- 사본 여럿이 함께 시작하는 동안 `cx.timer.after`가 예정보다 0.4~2.8초 늦게 불렸다. 화면 잠금 탓인지는 가르지 않았다. [관측]
- **macOS 화면이 잠긴 동안에는 감시·`exec`·타이머가 몇 초씩 몰려서 온다.** 터미널에서 커밋한 뒤 git 폴더 감시의 결과와 `exec`의 답이 따로따로 오지 않고 3~4초 간격의 묶음으로 왔고, `cx.timer.every(10000)`은 10~16초 간격으로 울렸다. 그래서 앞에 보이는 Log panel이 커밋을 0.5~8.4초 뒤에야 다시 읽었다(6번). 같은 앱에서 화면이 풀린 뒤에는 감시가 0.03~0.32초에 깨고 `git log`가 0.23~0.93초에 돌았다(재로드 직후 6번, 새로 켠 뒤 6번). 그래서 늦음은 풀린 화면에서 잰다. [실험: herdr-app 0.1.18, macOS]
- **루트를 column으로 감싼 레이아웃도 받는다.** 레이아웃의 루트(row)를 새 루트 column의 첫 자식으로 넣고 그 아래에 26px mod 블록을 두자, `layout.switch`는 `ok: true`였고 `herdr-app status`의 `errors`에도 앱 홈의 `layout.error`에도 레이아웃 줄이 없었으며, 블록은 사이드바 아래까지 창 전체 폭으로 그려졌다. 루트 전용 속성(`options`, `titlebar`, `traffic_lights`, `terminal_padding`, `link_handlers`, `cloned_from`)은 새 루트로 옮기고, 옛 루트에는 `background`를 남겼다. `herdr-app shot`의 그림은 바꾸기 전후 모두 4000×2220(창 2000×1110의 두 배)이라 `"titlebar": "none"`은 그대로 들었다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] macOS 신호등 단추가 `traffic_lights` 자리에 그대로 그려지는지는 [미확인]: `shot`에는 시스템 단추가 그려지지 않고, 화면이 잠겨 있어 창을 캡처하지 못했다.
- **다른 레이아웃에 갔다 돌아오면 저장된 보이기가 빠질 수 있다.** 바꾸기 전에는 열려 있던 사이드 패널(레이아웃 파일의 기본값은 `hidden: true`)이 돌아온 뒤 닫혀 있었다. 그때 `layouts/.state/<이름>.json`이 다시 쓰여 `panel`에는 `hidden` 키가 없었고, 같은 파일의 다른 블록(`git-log`)의 `"hidden": false`는 남았다. `layout.show`로 다시 열렸다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 한 번 본 것이고, 왜 그 블록만 빠졌는지는 [미확인].

## UI 부품

- `gpui-base`의 `Button`, `Checkbox`, `Input`은 스타일이 없다. 전부 직접 그린다. [문서]
- Tree, Diff 뷰어, 드롭다운 메뉴 컴포넌트가 없다. [관측: export 목록]
- `v_virtual_list`는 렌더러 안에 핸들러를 달 수 없다. 행당 좌클릭 하나(key만)와 우클릭 하나뿐이다. 체크박스·펼침·선택이 같이 있는 행은 수동 윈도잉(보이는 구간만 그림 + `on_scroll_wheel` + 직접 그린 thumb)으로 만든다. [문서] dialog 안에서는 `v_virtual_list`가 그려지지 않을 수 있다(직접 확인하지 않았다).
- 여러 줄 입력: `TextareaState` + `Textarea`. [코드]
- 커스텀 페인팅: `PathBuilder` + `window.paint_path`. `fill()`은 내장 사용 예가 있고 `stroke()`는 [타입만]. `canvas` 요소는 없다.
- `Editor`는 구문 강조·줄 번호·읽기 전용이 되지만 줄 배경·데코레이션 옵션이 없다. 색칠한 diff는 행을 직접 그려야 하고 구문 강조를 잃는다. [관측: `EditorState` 옵션]
- **`EditorState`는 받은 글을 그대로 돌려준다.** `value()`는 `set_value`나 `new({ value })`로 준 글의 `\r\n`, 홀로 선 `\r`, 마지막 줄 끝(있든 없든), 맨 앞 BOM, NUL, U+2028을 바꾸지 않았다. 읽기 전용 상태에서도 `set_value`는 된다. [실험: herdr-app 0.1.20, `herdr-app check`] [문서: 읽기 전용의 `set_value`] 사람이 `\r\n` 글에서 Enter를 누를 때 무엇이 들어가는지는 [미확인](`check`로는 입력을 낼 수 없다).
- **`set_selected_range`는 UTF-16 자리를 받고, 글 밖이면 던진다.** `{ start: 길이, end: 길이 }`(글 끝)와 빈 글의 0은 된다. 길이를 넘으면 `token range is outside the document or empty`로 던진다. `\r\n`의 가운데 자리는 `\r` 앞으로 당겨졌다. [실험: herdr-app 0.1.20, `herdr-app check`] 편집기를 스크롤하는 API는 없다(`EditorState`에 스크롤 메서드도, 보기 자리를 읽는 메서드도 없다). [문서] `set_selected_range`는 보기를 고른 범위의 시작이 보일 만큼만 움직이고(위로 벗어나면 그 줄이 맨 위, 아래로 벗어나면 맨 아래), 그릴 때도 고르기가 바뀌었을 때만 커서를 따라간다. [소스: herdr-app 0.1.20, vendor gpui-kit `scroll_to`·`layout_cursors`] 그래서 커서를 글 끝에 둔 뒤 한 프레임 뒤 어느 줄로 올리면 그 줄이 편집기 맨 위에 온다. [관측: 화면, herdr-app 0.1.20] 맨 위 줄부터 고른 토막을 `replace`로 바꾼 뒤 같은 프레임에 커서를 보기 안 자리에 두면 보기는 그대로였다. [관측: 화면, herdr-app 0.1.20]
- **`set_value`는 커서를 0에, 보기를 맨 위로 돌리고, 되돌리기 기록을 지우며, `change`를 내지 않는다.** [소스: herdr-app 0.1.20, vendor gpui-kit `set_value`] [실험: 그 뒤 `selected_range()`가 `{ start: 0, end: 0 }`] 바뀐 토막만 넣으려면 `set_selected_range`로 고르고 `replace(text)`를 부른다. 읽기 전용에서도 되고, `\r\n`을 그대로 두고, `)` 같은 닫는 글자도 건너뛰지 않고 넣으며, 서로게이트 쌍과 결합 문자가 든 토막도 맞게 바꾼다. 커서는 넣은 글 끝에 온다. [실험: herdr-app 0.1.20, `herdr-app check`] 이것은 되돌리기 한 번이 된다. [문서]
- **`on("change")`는 사람의 입력에 오고, 바뀐 범위는 싣지 않는다.** [문서] 붙여넣기 1번, cmd+Z 1번, 글자마다 1번 왔고, `set_value`에는 100 KB·400 KB 모두 오지 않았다. **조합 중인 한글 글자는 `value()`에 이미 들어 있는데 `change`가 오지 않고, 편집기에서 키보드를 빼도(blur) 오지 않으며, 다음 입력의 `change`에 함께 온다.** blur 때 조합이 확정됐는지는 [미확인]. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 변경 눈금은 `change` 뒤 타이머에 더해 편집기 blur에서도 글 전체를 다시 센다.
- **`value()`는 큰 글에서도 싸다.** 색 있는 JS 편집기에서 100 KB·400 KB 모두 0~1 ms(5번씩)였고, 입력 직후 `change` 처리기 안에서 0~2 ms였다. `Date.now()`가 1 ms 단위라 그 아래는 가르지 못한다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- 클릭(`on_click`)과 누름(`on_mouse_down`) 사건은 `click_count`(두 번 누름의 두 번째는 2)와 `modifiers.platform`(macOS의 Cmd, 다른 OS의 Ctrl)을 싣는다. 키 사건의 `keystroke`는 모든 OS에서 플랫폼 키를 `cmd`로 쓴다(`"cmd-s"`). [문서] `on_key_down`은 그 요소나 그 안의 무엇이 키보드를 쥔 동안 오므로, 편집기를 감싼 요소가 `cmd-s`를 받는다. [문서] 편집기가 그 키를 먼저 쓰고 멈추는지는 [미확인: 화면]. 팝업의 `on_mouse_down_out`에서 `stop_propagation`하면 Herdr의 "바깥 클릭 닫기"가 막히는지는 [미확인: 화면].
- **나란히 둔 텍스트 요소는 경계마다 오른쪽으로 밀린다.** 고정폭 글꼴의 한 줄을 색이 다른 `div` 텍스트 여러 개로 나눠 `h_flex`에 이어 붙이면, 요소 경계마다 약 0.65 px(논리 px, 0.62~0.70)씩 오른쪽으로 밀렸다. 같은 글자를 텍스트 하나로 그린 줄과 견주어 조각 6개 줄은 끝에서 4~4.5 px, 49개 줄은 32 px, 64개 줄은 35 px(5칸쯤)였고, 같은 색이 이어지는 구간에서는 늘지 않았다. 같은 줄을 색마다 텍스트 하나로 만들어(다른 색 글자는 공백) `absolute`로 같은 자리에 겹치면 0 px였다. [실험: herdr-app 0.1.18, macOS, zoom 1] 요소마다 너비가 픽셀 단위로 올림되는 것으로 보이나 소스로 확인하지 않았다. [미확인] 한 텍스트 안에서 글자 범위마다 색을 주는 API는 없다(`TextView`의 `highlight_range`는 Markdown의 배경만). [문서] 그래서 Diff tab은 색마다 텍스트 하나를 겹쳐 그린다(design.md).
- `Checkbox`, `h_resizable`/`v_resizable`, `Popover`, `Select`는 [타입만].
- UI 아이콘 세트가 없다. Lucide 스타일 SVG(`viewBox 0 0 24 24`, `stroke="currentColor"`, `stroke-width="1.5"`)를 mod 폴더에 직접 둔다. [코드]
- 우클릭: `.on_mouse_down("right", …)` + popup 오버레이. [코드]
- `overflow_y_scrollbar()`는 요소를 감싼다. `max_h(...)`만 주면 안쪽 영역이 내용만큼 커지고 바깥이 잘라서, 휠로 스크롤되지 않고 막대도 안 보인다(Branch 필터 팝업과 오류 띠에서 재현). 높이를 px로 주거나, `max_h(...).overflow_y_scroll()`(감싸지 않는 쪽)에 `Scrollbar.vertical(id)`를 겹치면 스크롤된다. [실험] 내장 `changes` mod의 주석도 같은 감싸기를 말한다. [코드]
- `Popover` 안의 요소도 휠 입력(`on_scroll_wheel`, 스크롤 영역)과 키 입력(`on_key_down`, 포커스가 그 안의 `Input`에 있을 때 위·아래 화살표 포함)을 받는다. [실험]
- `image("mods/<name>/x.svg")`는 색이 든 SVG를 그 색대로 그린다(Atom Material Icons의 16×16 아이콘으로 확인). 이미지를 회색으로 바꾸는 필터는 없어서, 꺼진 모양은 같은 모양을 `svg()`로 한 색에 칠해 그린다. [관측: export 목록]
- 앱 내부 drag & drop은 없다(외부 파일 드롭만). [문서]
- 키보드: `mod.json`에 `"focusable": true`가 없는 mod에는 Herdr가 키보드를 넘겨주지 않고 `focus` 명령도 보내지 않는다. 이 mod는 `focusable`이라, `pane.go`로 보이는 사본에 키보드를 넘기며 `"focus"` 명령을 보내고, 사본 위의 팝업이 닫힐 때도 `"focus"`를 보낸다. [문서/코드: `view-files.js` 주석] 레이아웃 블록을 보이기만 하는 것(`layout.show`)은 키보드를 넘기지 않는다. [코드: `ui.js` `openCommitPanel` 주석] 패널은 `cx.focus_handle()`을 `track_focus`로 달고, 줄을 누를 때 스스로 `focus()`해야 `on_key_down`을 받는다. 키 이름은 키 바인딩 철자(`up`, `enter`, `escape`, `space`)다. [문서/코드] Space가 `"space"`로 오는 것은 dialog에서 확인했다. [실험] 안쪽 `Input`에 포커스가 있을 때의 키가 바깥 요소의 `on_key_down`까지 올라오는지는 `Popover` 안에서만 확인했다(위). [미확인: 패널] 팝업 메뉴가 닫히면 Herdr의 `"focus"`를 기다리지 않고 메뉴가 답하자마자 다시 `focus()`한다. [코드]

## `herdr` API

- **탭이나 pane이 닫히는 것을 묻거나 막는 API가 없다.** 화면의 `close(cx)`는 닫힌 뒤 정리할 시간(250 ms 안)일 뿐 닫기를 되돌리지 못하고, 닫기 전에 오는 사건도 없다. [문서] 그래서 저장 안 된 편집은 탭과 함께 사라진다.
- `writeTextFile(path, text, expected)`는 이 컴퓨터에만 쓴다(`on`이 없다). `readTextFile`은 `{ on }`으로 다른 기계의 파일도 읽는다. [문서] 다른 기계에 쓰려면 `hc file write --on <machine> <path>`가 stdin으로 받은 글을 그 파일로 쓴다(없는 폴더는 만든다). [문서: hc 0.1.23 `--help`] 권한이 444인 파일도 그대로 덮어쓰고 권한은 444로 남았다. [실험: hc 0.1.23, macOS, 이 컴퓨터의 파일] 그래서 File tab은 `hc`에 넘기기 전에 그곳에서 쓸 수 있는지 본다.
- **`writeTextFile`도 파일을 바꿔 놓는다.** 읽어서 `expected`와 맞춘 뒤, `expected`가 `null`이면 `create_new`로 새로 만들고, 아니면 대상(링크를 따라간 실제 파일) 옆에 `.herdr-app-write-<나노초>` 임시 파일을 `create_new`로 만들어 대상의 권한을 입히고 쓴 다음, 다시 한 번 맞춰 보고 이름을 바꿔 덮는다. 그래서 파일의 쓰기 권한은 쓰기를 막지 못하고(444 파일도 바뀌며 444로 남는다), inode가 바뀌어 하드 링크는 옛 글로 남고, 소유자와 확장 속성은 이어지지 않는다. 쓸 수 없는 폴더(555)에서는 임시 파일을 못 만들어 `Permission denied (os error 13)`으로 거절한다. 없는 폴더는 만든다. [소스: herdr-app 0.1.20 `src/mod_files.rs` `write`] 그래서 편집기 pane의 저장은 이 컴퓨터에서도 다른 기계에서도 먼저 `sh`의 `test -w`로 보고, 쓸 수 없는 파일이거나 그 확인이 답하지 못하면 쓰지 않는다(`local-write.js`, `file-access.js`, `machine.js` `NOT_WRITABLE`·`writableOf`).
- `exec(command, args?, { cwd?, on?, timeout? })`: stdin·스트리밍·env 옵션이 없다. 출력 8 MiB, timeout 기본 30초·최대 10분. `on`으로 원격 기계에서 실행. [문서] 따라서 자격 증명·GPG 프롬프트를 받을 수 없고, 환경 변수는 `env VAR=… git …`로 넘긴다.
- **없는 폴더를 `cwd`로 준 `exec`는 프로그램을 시작하지 못하고, 거절하는 글은 폴더가 아니라 프로그램을 댄다:**
  `git`이면 `` `herdr.exec`: cannot run git: No such file or directory (os error 2)``, `env`면 `cannot run env: …`.
  [실험: herdr-app 0.1.18, macOS] 설치되지 않은 프로그램도 시작 단계의 같은 오류(os error 2)라 이 글로는 둘을 가를
  수 없어 보인다. [짐작: 없는 프로그램은 대 보지 않았다] herdr-core의 `hc exec --cwd <없는 폴더>`는 글이 달라
  `cannot start folder <폴더>: …`로 폴더를 댄다. [실험: hc 0.1.23, macOS]
- **`/usr/bin/trash -s`는 없는 파일과 옮길 권한이 없는 파일 모두 5로 끝나, 이유는 stderr 첫 줄로만 가른다.** 그 줄은
  `<시각> trash[<pid>] # Error attempting to move <경로> to the trash folder, Error Domain=NSCocoaErrorDomain Code=<n> "<설명>" UserInfo={… 안쪽 Error Domain=NSOSStatusErrorDomain …}`
  꼴이고, 없는 파일은 `Code=4`(안쪽 `-43`), 쓸 수 없는 폴더(500) 안의 파일은 `Code=513`(안쪽 `-5000`)이었다. 둘째 줄은
  `Terminating due to errors.`이고, 권한이 없던 파일은 그대로 남았다. [실험: macOS 27.0] 그래서 Move to Trash는 이 코드로
  `missing`·`denied`를 가르고, 다른 코드는 따옴표 안 설명만 보인다(`trash.js`).
- **macOS 클립보드의 파일은 `osascript -l JavaScript`의 `NSPasteboard`로 확인 창 없이 쓰고 읽는다.** 쓰기는
  `generalPasteboard`의 `clearContents` 뒤 `writeObjects`(`NSURL.fileURLWithPath` 배열), 읽기는
  `readObjectsForClassesOptions`(`NSURL`, `NSPasteboardURLReadingFileURLsOnlyKey` 참)이고, 한 번에 0.09~0.10초(osascript
  시작 포함)였다. 공백·한글 이름의 경로가 그대로 나왔고, 앞뒤의 창 목록이 같아 확인 창은 뜨지 않았다. 이렇게 쓴 두 파일은
  Finder 폴더 창에서 cmd+V하면 복사되고(원본은 남음), Finder에서 고른 파일을 cmd+C하면 같은 읽기로 그 경로가 나온다.
  Finder의 복사는 파일 이름 글도 함께 넣어 `pbpaste`가 이름을 내지만, 파일 URL만 쓴 클립보드에서는 `pbpaste`가 빈 글을
  내고 0으로 끝난다. [실험: macOS 26.5] 쓰기 열일곱 번 중 두 번은 `writeObjects`가 참을 돌려주고도 클립보드에 첫 파일
  하나만 남았고(그때 Finder 붙여넣기도 그 하나만 복사), 이유는 [미확인]이다. 그래서 쓴 뒤 다시 읽어 쓴 경로 목록과
  견준다(다시 읽은 경로는 NFD로 오니 NFC로 맞춰서). 이 실험은 herdr-core 터미널에서 돌렸다. Herdr 앱 mod의 `exec`로 쓰고
  읽고 Finder와 오갈 때도 확인 창은 뜨지 않았다. [실험: herdr-app 0.1.21, macOS 26.5, 실행 중인 앱]
- **닿지 않는 기계에서는 API 이름 뒤에 기계 이름이 두 번 든 글로 거절한다.** `on`의 기계에 닿지 못한 `exec`는
  `` `herdr.exec`: <기계> is unreachable: cannot reach <기계>: ssh: connect to host <주소> port 22: Operation timed out ``로
  거절했다. [관찰: 오류 띠에 보인 글] hc도 같은 글을 쓴다: `hc exec --on <닿지 않는 기계> -- true`는 5로 끝나며 stderr에
  `{"error":{"hint":"hc machine ls shows when it comes back","kind":"unavailable","message":"<기계> is unreachable: cannot reach <기계>: ssh: connect to host <주소> port 22: Operation timed out"}}`를
  냈고, `hc machine ls`는 그 기계를 `"state":"unreachable"`, `"why":"cannot reach <기계>: ssh: …"`로 보였다. 없는 기계 이름은
  4로 끝나고 `kind`가 `machine_unknown`이다. [실험: hc 0.1.23, macOS] 이유가 빠진 꼴이 있는지, `readTextFile`의 `on`이
  같은 글로 거절하는지는 [미확인]. 그래서 Workbench는 이 꼴만 읽어 화면의 언어로 바꾸고(`host-failure.js`, design.md
  "호스트 실패"), API 이름이 없는 hc의 글은 `cannot reach <기계>:`까지 있을 때만 받는다.
- **동시에 도는 `exec`에는 한도가 있다.** 넘으면 아무것도 실행하지 않고 곧바로 `'herdr.exec': 16 execs are running already`로 거절한다. 문구는 herdr-core(`hc`)의 exec 처리에서 나온다. 앱을 다시 켠 직후 원격 space를 보는 창에서 패널들이 한꺼번에 읽을 때 한 번 보였고, 다음 새로고침에는 사라졌다. [관찰] 한도가 기계마다인지, 앱 연결마다인지, mod마다인지는 가르지 않았다.
- **`terminals()`에는 foreground pid가 있다. 다른 기계의 터미널도 그렇다.** 원소의 키는 32개로, `pid`(터미널이 띄운 셸)와 `foreground`(`{ argv, cwd, name, pid }`, 지금 앞에서 도는 프로그램)가 있다. 터미널 29개(이 컴퓨터 9개, 다른 기계 셋(Linux 하나, macOS 둘) 20개)가 모두 `foreground.pid`를 가졌고, Claude Code 터미널은 `foreground.name`이 `claude`였다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] `focused()`(`space`, `tab`, `pane`, `terminal`, `shown`, `agent`, `cwd`, `selection`)와 `agents()`(주소·pane·space·tab·상태·`app`·`program` 등 16개)에는 pid가 없다. 그래서 에이전트의 프로세스는 `focused().terminal`이나 `agents()[i].address`로 `terminals()`의 원소를 찾아 `foreground.pid`로 안다.
- **다른 기계 pane의 `panes()[i].branch`도 채워진다.** 다른 기계 셋의 터미널 pane 14개 중 `branch`가 있는 10개는 그 기계에서 `git branch --show-current`로 읽은 값과 같았고, git 저장소가 아닌 폴더 3개는 `null`이었다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **mod의 `exec`로 `hc`를 부를 수 있다.** mod에서 `sh -c 'echo "$PATH"; command -v hc'`는 `~/.local/bin`이 든 PATH와 `~/.local/bin/hc`를 돌려줬고, `exec("hc", ["get", "<기계>/<터미널>", "--json"])`과 절대 경로로 부른 것 모두 0으로 끝나 `pid`·`foreground`가 든 JSON을 줬다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 이 컴퓨터의 터미널 주소로 부르는 것과, 다른 설치에서도 PATH에 `hc`가 있는지는 [미확인].
- mod 안 `exec({ on })`의 왕복 지연은 [미확인]이다. 화면이 잠긴 동안에는 `exec`가 몰려서 오므로(위 "화면이 잠긴 동안" 항목), 풀린 화면의 실행 중인 앱에서 잰다.
- **끝나지 않은 호스트 작업은 runtime 하나에 1,024개까지다.** `herdr-app check`로 `init`에서 각각 1,100번 부르면
  `cx.sleep`, `cx.timer.after`, `exec`, `cx.spawn` 모두 1,024번까지 받고 1,025번째부터 곧바로 던졌다. 문구는 차례로
  `cx.sleep(ms) exceeded the per-runtime outstanding host task limit of 1024`, `cx.timer.after(ms, fn) exceeded …`,
  `a HostModule's async function exceeded …`(exec), `cx.spawn(fn) exceeded …`다. 한도는 runtime 하나라 모든 mod가
  함께 쓴다. 기다리는 `watchFolder` 호출도 하나로 센다(1,024번 받은 뒤 `cx.timer.after`가 던졌다).
  `cx.timer.after`가 돌려준 작업의 `cancel()`은 그 자리를 곧바로 돌려줬다(1,024개를 걸고 모두 취소한 뒤 다시
  1,024개를 받았다). 몸이 곧바로 끝나는 `cx.spawn`도 곧바로 돌려줬다. `watchFolder`의 `cancel()`은 같은 호출
  안에서는 자리를 돌려주지 않았다(취소한 뒤 `cx.timer.after`가 0번 받았다): 돌려받은 약속이 풀리는 다음
  차례에 돌려주는 것으로 보이나 `herdr-app check`는 비동기 이어짐을 돌리지 않아 재지 못했다. [실험: herdr-app
  0.1.16, macOS] `cx.sleep`은 취소할 수 없어 끝날 때까지 자리를 쥔다. [문서] `cx.timer.every`가 자리를 쥐는지는
  재지 않았다. [미확인] 그래서 Workbench는 사본마다 git 시계 타이머를 하나만 쥐고, 떠난 폴더의 감시를 취소하고,
  거절되어도 화면이 굳지 않게 한다(design.md 5절 "호스트 작업 한도").
- **`exec`의 답이 오지 않을 때가 있다.** 화면이 git 호출 하나의 답을 timeout(30초)을 훨씬 넘겨 몇 분씩 기다렸는데,
  그동안 그 명령의 프로세스는 이 컴퓨터에도 대상 기계에도 없었다. 다른 기계의 space를 새로 만든 직후 처음 열 때,
  그리고 창·탭이 열리자마자 한 첫 읽기에서 보였고 늘 재현되지는 않는다. [관찰] 이 경우들에서 약속이 풀리지 않은
  것인지, 그 약속을 기다리던 작업이 버려진 것인지는 가르지 않았다. 그래서 Workbench는 사본의 시계로 기다림에 상한을
  두고(`cx.timer.after`), "읽는 중" 표시가 다음 읽기를 영원히 막지 않게 한다(design.md).
- **앱을 켠 직후에는 `spaces()`가 비어 있다.** Herdr가 이 컴퓨터의 레이아웃을 다 읽기 전에는 `spaces()`가 `[]`,
  `focused()`가 `null`이고 사이드바는 "Loading…"을 보인다. 그동안 `machines()`는 `[]`였다가 이 컴퓨터 하나
  (`{ name: null, layout: "loading" }`)가 되고, 읽기가 끝나 `"ready"`가 될 때 이 컴퓨터의 space가 함께 온다. 다른
  기계는 자기 레이아웃을 따로 읽어 `"loading"`이 더 길고(닿지 않는 기계는 `"unavailable"`), 그 기계의 space는 그
  읽기가 끝날 때 온다. 앱을 연 뒤 mod 사본이 약 1.0초에 시작했고, 이 컴퓨터는 1.3~1.6초, 다른 기계는 1.7~2.3초 사이에
  `"ready"`가 됐다(약 0.3초 간격으로 잼). [실험: herdr-app 0.1.18, macOS] `layout`은 첫 읽기가 실패해도 끝나면
  `"loading"`을 벗는다. [문서] 그래서 VCS widget은 이 사이의 "폴더 없음"을 답으로 받지 않는다(design.md).
- **다른 레이아웃에서 돌아온 사본의 첫 호출은 풀리지 않는다.** `layout.switch`로 돌아와 새로 시작한 사본에서,
  `init`이 시작한 작업이 첫 그리기 전에(마이크로태스크 하나 뒤) 부른 `exec`와 `cx.sleep`은 답도 거절도 없었다.
  약속에 직접 단 `.then`도 불리지 않았고 그 작업은 계속 돌았다. `init` 안에서 곧바로 부른 호출과 타이머에서 부른
  호출은 답했고, 다시 불러온 사본에는 이 틈이 없었다. [실험] 팝업이 열린 채 그 팝업을 연 요소를 다시 눌러, 한
  누름이 옛 팝업을 닫고 새 팝업을 열 때도 새 팝업의 첫 호출이 똑같이 풀리지 않았다. Esc로 닫은 뒤 새로 연 팝업은
  답했다. [실험] 한 명령 안에서 같은 mod의 탭 하나를 닫고 새 탭을 열 때도, 닫고 여는 순서와 상관없이, 새 탭
  사본에서 `init`이 `cx.spawn`으로 띄운 첫 읽기 작업의 `exec`와 `cx.sleep`이 48초 넘게 답도 거절도 없었다. 옛
  사본의 mod 쪽 `close` 코드를 건너뛰어도 같았고, 옛 탭을 닫지 않으면 답했다. 같은 사본이 타이머에서 부른
  `exec`는 답했고, `init`에서 `cx.timer.after(0)`로 시작한 첫 읽기도 답했다. [실험: herdr-app 0.1.16, macOS]
  레이아웃 왕복에서도 같았다: Log panel, Commit panel, VCS widget 블록이 첫 읽기를 `init`에서 곧바로 띄우면
  왕복 세 번 모두 6초 동안 비었고(6초 뒤 다시 읽기에서 채워짐), `init`의 `cx.timer.after(0)`에서 시작하자 왕복
  여섯 번 모두 약 2초 안에 채워졌다. [실험: herdr-app 0.1.18, macOS] 시계도 같은 틈에서 울리지 않아 위의 상한이
  닿지 않는다. 그래서 레이아웃의 패널(Log panel, Commit panel, VCS widget 블록, Files panel), 옛 탭을 닫으며
  열리는 탭 화면, VCS widget 팝업, Diff 화면은 첫 읽기를 타이머에서 시작하고, 그중 Files panel을 뺀 화면은
  몇 초 뒤에도 끝나지 않은 첫 읽기를 한 번 다시 한다(`FIRST_LOOK`). Console 탭, 파일 비교의 파일 화면, 다이얼로그는 `init`에서 곧바로 읽는다.
- **다시 불러온 직후, 작업 안의 `cx.notify()`가 그리지 않을 때가 있다.** mod 파일을 저장해 다시 불러온 직후의
  Log panel 사본에서, `init`이 띄운 작업이 git의 답을 받고 그 안에서 다시 띄운 작업(Branch tree·Commit list
  읽기)이 부른 `cx.notify()`는 `render`를 부르지 않았다. 그 작업이 건 `cx.timer.after`는 불렸지만 그 안의
  notify도, 1초 뒤 같은 작업의 notify도 그리지 않았다. `init`에서 건 타이머 안의 notify는 4~9 ms 만에 그렸고,
  `init`이 띄운 작업 자신의 notify도 그렸다. 다른 일로 창이 다시 그려지면(블록 폭을 바꾼 `layout.resize`, mod
  명령) 그 화면이 그려졌고, 그 전까지는 100초 넘게 그대로였다. 다시 불러올 때마다 VCS widget 블록이 4 px로
  줄었다 넓어지던 동안은 그 다시 그리기에 가려 보이지 않았다. [실험: herdr-app 0.1.16, macOS] `AsyncContext`의
  notify는 작업을 깨운 쪽과 상관없이 작업의 주인을 다시 그린다는 설명과 다르다. [문서] 왜 그런지(작업의 주인이
  다른 사본으로 잡히는지 등)는 가르지 않았다. 앱을 새로 켠 직후에는 창이 계속 다시 그려져 이 일이 보이지 않았다.
  [관찰] 다시 불러오지 않고 앱을 켠 뒤에도 비슷한 것이 보였다: 편집기 pane 탭의 오른쪽 클릭 메뉴에서 "탭을 열린
  상태로 유지"를 고르고 1초 뒤 탭 줄 그림이 고르기 전과 같았고(제목이 흐린 채), 입력 없이 5초 뒤에는 바뀌어
  있었다. 그래도 다음 Files 누름은 새 탭으로 더해져, 고름은 탭 상태에 들어가 있었다. [관측: herdr-app 0.1.21,
  macOS] 잰 것은 그것뿐이다. 답이 작업에 늦게 닿았을 수도(버스 펌프가 다음 `render`를 기다림), 작업이 답을 받고
  부른 `cx.notify()`가 그리지 않았을 수도 있다. 답이 닿은 때, notify를 부른 때, 5초 안에 다시 그린 것은 재지
  않았다.
- `readTextFile`(1 MiB, 원격 가능), `writeTextFile`(로컬 전용). [문서] `readTextFile`은 일반 파일만 읽는다. 이 컴퓨터에서는 없는 파일에 `null`을 돌려주고, 폴더·FIFO처럼 일반 파일이 아닌 것에는 `Not a regular file`을 던진다. 다른 기계에서는 `test -f`와 `head -c`로 읽어서, 일반 파일이 아니거나 읽지 못하면 모두 없는 파일처럼 `null`이다. 1 MiB를 넘으면 두 쪽 다 `Text file exceeds 1 MiB`를 던진다. [소스]
- `watchFolder(dir)`: 로컬 전용. macOS에서는 `.git` 아래 변경도 온다. 읽기 명령이 인덱스를 건드리면 새로고침이 다음 새로고침을 부르므로 `--no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false`를 붙인다. [코드: 내장 `changes`] 돌려받은 약속은 그 폴더가 다음에 바뀔 때 풀리고, 그 폴더를 더는 보이지 않으면 `cancel()`로 끝낸다(`[]`로 풀린다). 사본이 닫히면 Herdr가 취소한다. 모든 mod를 합쳐 동시에 기다릴 수 있는 폴더는 64개이고, 넘으면 거절한다(쉬는 감시를 거둘 수 있어 감시를 시작할 때 한 번 읽는다). [문서] 감시는 폴더(실제 경로)마다 OS 감시 하나를 모든 호출이 함께 쓰고, 변경을 150 ms씩 묶어 그 순간 기다리던 호출 모두에 같은 묶음을 준다. 기다리는 호출이 없으면 모아 두었다가 다음에 부른 호출 하나에 곧바로 다 준다. 그래서 호출이 하나면 다음 호출 전에 온 변경도 잃지 않지만, 한 폴더를 여럿이 볼 때 묶음이 온 순간 기다리지 않던 호출은 그 묶음을 받지 못한다. 답을 받기 전에 취소된 호출이 마지막이었으면 그 폴더의 감시가 내려가고 모아 둔 변경도 버려진다. [소스: 0.1.18 `files.rs`] Workbench에서는 Log panel과 VCS widget이 같은 git 폴더를 보는데, 탐침으로 본 커밋 18번에서 Log panel은 ref가 바뀐 묶음을 매번 받았다. [실험]
- 타이머: `cx.timer.every` / `cx.timer.after`. `setTimeout` 없음. [문서]
- `window()?.visible`: 창이 화면에 나오고 있는지. macOS에서는 최소화, 숨김, 다른 창에 다 덮임, 다른 Space, 잠든 화면일 때 거짓이고, Windows에서는 최소화와 숨김일 때다. Linux는 창 관리자에 따라 다 덮여도 참일 수 있다. 창이 없으면(`herdr-app check`) `window()`가 null이다. 거짓인 동안에도 타이머는 돌아서, 타이머 안에서 보고 쉰다. [문서]
- **`localStorage`는 mod 이름과 props가 같은 사본들이 함께 쓴다.** 저장 파일은 앱 홈의 `data/<mod>/` 아래에 있다. props가 `null`이면 `store.json`, 아니면 props JSON 문자열의 해시로 `store-<16진>.json`이다. 살아 있는 사본끼리는 캐시와 쓰기 줄 하나를 함께 쓰고, 한 사본이 쓴 값을 다른 사본이 다음 `getItem`에서 본다. [문서/소스] 그래서 props `null`과 `{}`는 다른 저장소이고, 같은 값이라도 키 순서가 다르면 다른 저장소다(props의 키 순서가 문자열에 남는다). [소스] 순서가 남는 것은 Herdr가 쓰는 `serde_json`이 넣은 순서를 지키는 `preserve_order`로 빌드되기 때문이다(gpui 의존성이 그 기능을 켠다). [소스: herdr-app 0.1.21 `mods.rs` `mod_store_path`, gpui의 `Cargo.toml`] **herdr-core는 pane·탭의 props를 키 이름순으로 정렬해 보관하고, 재시작 뒤 사본은 그 정렬된 props를 받는다.** `{ file, viewerTab, editor, space }` 순서로 연 탭이 재시작 뒤 `{ editor, file, space, viewerTab }`로 돌아와 새 `store-<16진>.json`을 만들었고, 첫 실행의 저장 파일은 그대로 남았다. 대화 옆 pane(`{ file, space, conversation, id, editor }`)도 같았다. [실험: herdr-app 0.1.21, macOS] 그래서 `herdr-app do tab.new`로 손으로 연 Log·Commit 탭이 재시작 뒤에도 같은 저장소(열 폭, Group By, 사본 식별자)를 쓰려면 props 키를 이름순으로 적는다(예: `{"folder":"/r","view":"log"}`). 레이아웃 블록의 props는 herdr-core의 pane·탭 기록에 없고 레이아웃 파일에서 온다. [관측] 대문자나 ASCII 밖 글자가 든 키를 herdr-core가 어떤 순서로 두는지는 [미확인]. 그래서 Workbench는 만드는 pane·탭의 props를 처음부터 키 정렬로 넘긴다(`docs/design.md`의 `localStorage`). 오버레이로 연 사본은 Herdr가 props에 그 오버레이의 `overlay` id를 넣으므로, 같은 props로 연 다른 오버레이와 함께 쓰지 않는다. [소스] link handler(`link.js`)는 props가 `null`인 사본과 함께 쓴다. [문서] `setItem`은 캐시를 바꾸고 쓰기를 예약할 뿐, 같은 저장소를 쓰는 다른 사본을 다시 그리지 않는다. [소스]
- 상태: `shared`/`setShared`(모든 mod 공유, 설정하면 창 전체 재렌더). [문서] 공유 값은 앱의 `shared.json`에 저장되어 남는다. 그래서 큰 글(병합 결과 파일 전체 등)을 실으면 다음 값으로 바뀔 때까지 저장된 상태가 무거워진다. 큰 글은 임시 파일로 넘기고 공유 값에는 경로만 싣는다. [관측] `setShared`는 `render` 안에서 부를 수 없어 timer에서 부른다. 사본이 닫힐 때(`close`) 부른 `setShared`가 앱 종료 때도 실행되는지는 [미확인].
- mod 명령: `<mod>.<command>`는 문자열만 전달되고 **보이는 복사본에만** 간다. [문서] 키는 `keys.json`의 `global` 또는 `mod:<name>`.
- **mod는 자기 이름을 받지 못한다.** `herdr` 모듈의 export 48개에도 `props()`에도 이름이 없고, `import.meta`는 빈 객체다(`import.meta.url`이 `undefined`). 대신 `Error`의 `stack`에 그것을 만든 모듈 파일의 절대 경로가 실린다: 모듈 맨 위에서 만든 것은 `    at <anonymous> (<mod 폴더>/core/ports/mod-name.js?v=1:48:24)` 꼴로, 경로 뒤에 `?v=<n>`과 줄·칸이 붙는다. 경로의 공백·괄호·한글도 그대로 실렸다. 그래서 Workbench는 mod 폴더 이름, 곧 Herdr가 그 mod를 부르는 이름을 거기서 읽는다(`mod-name.js`). [실험: herdr-app 0.1.18, macOS, `herdr-app check`] 실행 중인 앱에서도 같았다: 갤러리 꼴로 `<이름>-2` 폴더에 넣고 레이아웃의 `content.mod`를 바꾼 사본이 메뉴와 VCS Operations popup을 그 이름으로 열고(`herdr-app status`의 `overlays`가 `<이름>-2`), Git panel 탭 줄에 자기 두 자식을 그리고, Git Console을 그 콘솔 탭으로 열었다. 이름을 글자로 박은 빌드는 같은 자리에서 메뉴를 먼저 깔린 이름으로 열고 탭 줄이 비었다. [실험: herdr-app 0.1.18, macOS] Windows에서 경로가 어떤 꼴로 실리는지는 [미확인]. 스택의 경로는 링크를 푼 실제 경로다: `mods/workbench-2`가 `real/other-name`으로 가는 링크면 `…/real/other-name/…`이 실려 이름이 `other-name`으로 읽히고, mod 폴더 위의 폴더가 링크일 때는 경로가 풀려도 mod 폴더 이름은 그대로다. 그래서 링크로 깐 mod는 링크가 가리키는 폴더가 링크와 같은 이름이어야 한다. [실험: herdr-app 0.1.18, macOS, `herdr-app check`] 실행 중인 앱에서는 [미확인].
- 파일을 에디터로 여는 앱 명령은 없다. [관측: `herdr-app commands`]
- `notify`는 알림을 눌렀을 때 실행할 `action`을 하나만 받는다. "계속 · 중단"처럼 둘 가운데 고르게 할 수 없다. [문서]
- mod가 메뉴 막대에 항목을 넣는 API는 찾지 못했다. [미확인]
- 전역 키가 mod보다 먼저 받는다. Log panel에 포커스가 있어도 F2는 Herdr의 탭 이름 바꾸기(`tab.rename`)로 가고, mod의 `on_key_down`에 오지 않았다. [실험]
- **Tab은 팝업의 `on_key_down`에 오지 않는다.** Agent popup의 같은 처리기에 ←/→는 왔고 Tab은 오지 않았다. [관찰: macOS, 실행 중인 앱] 앱 실행 파일에 창 루트(`ShellRoot`)의 키로 보이는 `tab`, `shift-tab`과 동작 이름 `shell_root::Tab`, `shell_root::TabPrev`가 나란히 있다. [관측: 실행 파일 문자열] 창이 포커스를 옮기는 키로 먼저 받는 것으로 본다. [짐작] 레이아웃 블록인 패널에서도 그런지는 [미확인: 화면].
- **오버레이 위의 Esc는 Herdr의 `overlay.close` 동작이다.** 문서는 "Esc closes the top dialog or popup"까지만 말한다. [문서] 앱 실행 파일의 기본 키 바인딩 문자열에 `escape`, `overlay.close`, `Overlay`(바인딩 문맥으로 보인다)가 나란히 있다. [관측: 실행 파일 문자열] 내장 설정 화면(`frame/settings`)은 글꼴 목록이 열린 동안 `on_action("overlay.close", …)`에서 `stop_propagation()`해 목록만 닫고, 내장 `win98` 메뉴는 Esc가 "앱의 것이라 우리 키 처리기보다 먼저 오버레이를 닫는다"고 적고 더 안쪽 문맥의 자체 바인딩(`cx.bind_keys` + `key_context` + `on_action`)으로 먼저 받는다. [코드] 키 바인딩의 동작이 `on_key_down`보다 먼저 가므로 키 처리기의 `stop_propagation`으로는 막지 못한다. [짐작: GPUI의 키 처리 순서] 팝업 안의 메뉴에서 ←는 mod의 처리기에 왔는데 Esc는 팝업째 닫혔고, 창 위에 그린 카드에서 Enter는 왔는데 Esc는 창째 닫혔다. [관찰] 반면 커밋 리베이스 창의 바탕에서는 Esc가 `on_key_down`에 와서 질문을 띄웠다는 관찰도 있다. [관찰] 어떤 때 동작이 먼저 오지 않는지, Workbench의 `on_action("overlay.close")`(`ui.js` `takeEscape`)로 창이 실제로 남는지는 [미확인].
- mod 명령 키(`keys.json`의 `<mod>.<command>`)는 보이는 사본 모두에 간다. 하나만 반응하게 하려면 사본들이 같은 규칙으로 스스로 고른다. [문서/코드]
- `writeTextFile(path, text, expected)`는 파일이 아직 `expected`와 같을 때만 쓴다(`null`은 새 파일). 그사이 다른 사본이 쓴 파일을 덮지 않으려면 거절 뒤 다시 읽어 합친다. [문서]
- **사이드바에서 하위 에이전트를 누르면 Herdr의 peek이 열린다.** Herdr의 사이드바(`sheet-side`, `agents`)는 pane이 없는 터미널(`hc run`으로 시작한 하위 에이전트)을 누르면 `terminal.peek`을, pane이 있으면 `pane.focus`를 부른다. [코드] `terminal.peek`은 창 너비·높이의 0.8인 dialog를 열고(나머지는 어두워지고 바깥 클릭이 닫는다), 그 안은 34px의 `peek` mod 줄과 그 터미널 블록이다. 터미널 주소를 Cmd-클릭해도 같은 것이 열린다. dialog는 열 때 키보드를 그 터미널에 준다. 그동안 `focused()`는 `pane`이 `null`이고 `terminal`·`cwd`가 그 터미널의 것이다: 레이아웃 터미널 블록을 눌렀을 때와 같은 꼴이다. 닫히면 밑의 pane으로 돌아온다. [문서/소스: herdr-app 0.1.20 `window.rs` `peek_terminal`·`open_overlay`·`publish`] 그래서 포커스된 폴더를 따르는 mod는 그대로 두면 가려진 채 그 터미널의 폴더로 옮겨 간다. overlay의 터미널을 `focused()`에 싣는 것은 그 터미널 자신이 키보드를 가진 동안뿐이다(`render`가 터미널의 포커스로 `window_terminal`을 정한다). [소스: herdr-app 0.1.20 `window.rs`] 그래서 peek 안의 터미널 찾기(Cmd-F) 입력처럼 다른 것이 키보드를 가져가면 dialog가 떠 있어도 밑의 pane을 알린다. [짐작: 찾기 입력이 키보드를 가져간다고 보고] 실제 창에서 잰 것은 [미확인].
- **mod는 열린 overlay를 알 수 없다.** `herdr` 모듈에는 overlay 목록이 없고, mod는 제가 연 것의 id(`openOverlay`의 반환, `props().overlay`)만 안다. `herdr-app status`의 `overlays`는 레이아웃을 담은 overlay를 `"layout"`, mod 하나를 연 것을 그 mod 이름으로 보인다. [문서/소스: herdr-app 0.1.20] 다른 mod나 Herdr가 연 dialog를 mod가 알아챌 길은 `focused()`가 overlay 안의 터미널을 알릴 때뿐이다. 그것도 peek과 window를 가르지 못한다: mod가 `openOverlay`에 `layout`을 주어 연 window의 터미널이 키보드를 잡아도 `focused()`는 레이아웃 터미널 블록과 같은 꼴로 알린다. [문서] Herdr가 함께 주는 mod 가운데 터미널을 담은 window를 여는 것은 없다. [관측: herdr-app 0.1.20의 기본 mod]
- **pane 없이 알리는 레이아웃 블록은 보이는 블록뿐이고, `layout()`은 옵션을 뺀 트리다.** 키보드를 잡은 레이아웃 터미널 블록을 `focused()`가 pane 없이 알리는 것은 그것이 보이는 블록일 때다: 숨긴(`hidden`) 노드는 아무것도 보이지 않고, stack은 `active`인 자식(그것이 숨겨졌거나 없으면 숨기지 않은 첫 자식)만, row·column은 모든 자식을 보인다. 떠 있는(`floating`) 블록은 거기 들지 않아, 떠 있는 터미널에 키보드가 가도 `focused()`는 모델 pane을 알린다. [소스: herdr-app 0.1.20 `window.rs` `terminal_block`, `layout.rs` `visible_blocks`·`active_child`] Herdr는 이것을 옵션을 적용한 트리로 판정하지만, `layout()`은 쓴 그대로의 레이아웃에 클릭만 더한 것이고 레이아웃을 바꾸는 옵션은 적용하지 않는다. [문서] 그래서 옵션이 보이게 한 블록이 `layout()`에는 숨긴 것으로 나올 수 있다.
- **시스템 언어를 알려 주는 API는 없다.** `herdr.d.ts`에 언어·로캘 항목이 없고 [문서], mod 안에서 `Intl`은 정의돼 있지 않으며 `navigator`가 없고 `process.env.LANG`은 비어 있다. `toLocaleDateString()`은 로캘 없이 `02/05/1971` 꼴을 낸다. 대신 `exec`로 읽을 수 있다: macOS에서 `defaults read -g AppleLanguages`가 `("ko-KR")`를, `sh -c 'echo $LANG'`이 `ko_KR.UTF-8`을 돌려줬다. [실험: 설치된 사본에 임시 코드를 넣어 실행] `herdr-app check`는 `exec`를 실제로 실행하지 않는다(같은 코드가 check에서는 아무것도 남기지 않았다). [실험]

## 뷰어가 기대는 것

- **cmd-클릭은 링크 핸들러로만 받는다.** Herdr 0.1.17부터, 루트 `"link_handlers"`가 그 mod를 부르는 레이아웃에서만 온다. Herdr는 링크 규칙이 있는 mod를 처음 보면 개인 레이아웃의 목록에 넣는다. Herdr가 주는 레이아웃(`main`, `terminals`, `win98`)은 읽기 전용이라 먼저 복제해야 한다. 목록에서 뺀 mod는 손으로 다시 넣는다. [문서/관찰]
- **파일 이름만 있는 경로는 핸들러에 오지 않는다**(`RECIPE.md`, `c.json:3`): Herdr 자신의 파일 미리보기가 열린다. 그래서 경로 고르기 창이 그런 경로를 보인다. 끝에 조사가 붙은 경로(`/tmp/notes/plan.md에서`)는 다른 경로처럼 오고, `linkFile`이 경로 고르기 창의 `pathOf`로 조사를 뗀다. [관찰: Herdr 0.1.20]
- **`link.path`는 Herdr가 푼 이 컴퓨터의 경로에만 있다.** 원격 경로, 풀지 못한 경로, UTF-8이 아닌 경로는 `link.path` 없이 `link.raw`로 오므로 핸들러가 `source.cwd`와 그 기계의 홈으로 풀고 그곳에서 확인한다. 없는 경로와 폴더, `pdf`도 오므로 목록에 없는 경로마다 그 기계에서 살펴본다(probe). [관찰]
- **링크 핸들러에는 view가 없다.** 잠잘 `cx`가 없어 50 ms 기다림은 이 컴퓨터의 `exec("sleep", ["0.05"])`이고, Herdr는 30초 안에 답하기를 기다린다. [관찰]
- **`<mod>.<명령>`은 보이는 사본에만 가고 누가 받았는지 말하지 않는다.** 그래서 뷰어는 `writeTextFile(path, text, null)`(새 파일만)로 `answer-<id>`를 만들어 답하고, `open-beside.js`는 뷰어 팝업을 열기 전에 그 이름을 스스로 차지해 늦게 깬 뷰어가 같은 파일을 받지 못하게 한다. [문서/코드]
- **mod는 JSON을 import할 수 없고 `import.meta.url`도 없다.** 뷰어는 실행 중에 `appHome()` 아래 `mods/<설치 이름>/extensions.json`을 읽는다(`mod-name.js`의 `ASSETS`). [문서]
- **`fs/promises`에 `stat`이 없다.** 크기, 바뀐 시각, 첫 4096바이트는 읽기 전에 `exec("sh", …)` 한 번으로 얻는다(`file-probe.js`). [문서]
- **`EditorState`는 그리는 중에 만들 수 없다**("cannot run during render"). 편집기는 코드 블록 카드의 것까지 읽기 뒤나 이벤트 안에서 만들고, 색은 만들 때 정해진다. `TextView.markdown`은 새 글을 그리려면 새 요소 id가 있어야 한다. [관찰]
- **Herdr 0.1.18은 50 ms를 넘긴 `render()`를 멈추고**(이벤트 처리기와 작업은 500 ms) 마지막 그림을 "This view could not be re-rendered" 아래에 둔다. 22 KB 문서 하나를 `render()` 한 번에 파싱까지 그리면 `herdr-app check`에서 14~22 ms였고, 세 배 문서는 매번 멈췄다. 그래서 마크다운은 약 4000자 조각마다 따로 그리는 중첩 view로 나누고(`markdown-chunks.js`, `markdown-document.js`), 파싱은 `render()` 밖에서 한 번 한다. [관찰/측정]
- **중첩 view는 뷰어 자신의 `init`에서 이어진 호출(이벤트 처리기와 작업)에서만 만들고 놓을 수 있다**(Herdr 0.1.18). `render()`가 깨운 일에서 만든 것은 마운트할 때 거절된다("this Entity has been released and can no longer be mounted"). 조각 안의 누름은 조각의 호출이라, 링크·할 일 상자·`>_`의 일은 문서에 남기고 조각이 `<이름>.click`을 보내 기다리는 일이 있는 사본이 자기 `cx`로 돌린다. [관찰]
- **그림은 앱 홈 아래의 사본으로 그린다.** Herdr가 그림을 그곳에서만 그린다는 보고를 따른다. 첫 바이트가 그림인 파일만 복사한다. [보고, 미확인]
- **`watchFolder`는 macOS에서 하위 폴더도 알리고 실제 경로(`/tmp` 대신 `/private/tmp`)로 알린다.** 그래서 경로 끝으로 맞춘다. 홈 폴더나 `/`를 감시하면 그 아래 모든 변경이 오므로, 거기 있는 파일은 15초 확인에 맡긴다. [관찰]
- **cmd+S**: `"focusable": true`, 루트의 `track_focus` 손잡이와 `on_key_down`이 있으면 루트나 안쪽 편집기 어느 쪽이 키보드를 가져도 `"cmd-s"`가 오고 편집기는 `s`를 받지 않는다. Herdr의 키와 메뉴는 cmd+S를 쓰지 않는다. [관찰]
- **cmd+F는 다르다.** 코드 편집기(키 문맥 `Input`)가 루트의 `on_key_down`에서 `cmd-f`를 가져가고, `keys.json`의 `mod:workbench` 바인딩도 `nextCommand()`에 오지 않는다. 문맥 `<루트 문맥> > Input`의 `cx.bind_keys`는 편집기의 바인딩을 이기고 동작이 루트의 `on_action`까지 올라온다. Herdr는 팝업에서 Esc를 `on_key_down`보다 먼저 받아 닫으므로 찾기 막대의 Esc도 바인딩이다. 키맵은 앱의 것이라 Herdr가 끝날 때까지 남는다. [관찰: 다른 루트 문맥 이름] 시험 mod의 루트 문맥에 같은 방식으로 묶은 cmd-F, cmd-R, cmd-G, shift-cmd-G, F3, shift-F3, Esc는 키보드가 편집기에 있을 때도 루트에 있을 때도 루트의 `on_action`에 왔고, 편집기에 글자가 들어가지 않았다. cmd-F는 Herdr 메뉴의 터미널 찾기 키인데도 macOS 메뉴 막대가 가져가지 않았다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **편집기 문맥의 `cx.bind_keys`는 레이아웃 키를 이긴다.** `keys.json` 레이아웃 구역(`layout:<이름>`)에 `cmd-shift-g`가 묶여 있어도, 편집기 문맥에 묶은 `cmd-shift-g`가 키보드가 편집기나 루트에 있는 동안 그 키를 가져갔고 레이아웃 동작은 일어나지 않았다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 Workbench는 `workbench` 레이아웃의 Git panel 키인 `cmd-shift-g`를 편집기에 묶지 않는다(`editor-keys.js`).
- **ctrl-alt-shift-down, ctrl-alt-shift-up, cmd-alt-z도 편집기 문맥의 `cx.bind_keys`로 루트의 `on_action`에 온다.** 시험 mod의 루트 문맥과 그 `> Input`에 묶은 세 키가, 키보드가 편집기에 있을 때와 루트에 있을 때 모두(3/3씩) 루트의 `on_action`에 왔다. 편집기 글은 그대로였고(`change` 0), 루트의 `on_key_down`에는 오지 않았으며, macOS나 Herdr가 먼저 가져간 키는 없었다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **`cx.bind_keys`로 묶은 동작을 아무 요소도 받지 않으면(받은 처리기가 `cx.propagate()`한 경우 포함) Herdr가 그 동작 이름을 앱 명령으로 실행하려다 알림을 띄운다.** 알림 글은 "`<동작>` failed: unknown command "`<동작>`": see `herdr-app commands`; a mod's are <mod>.<command> and need the mod loaded"이다. 팝업 안에서 Esc 바인딩을 넘기면 팝업이 닫히지 않고 알림만 떴고(Herdr의 `overlay.close`도 `on_key_down`도 받지 않았다), 편집기 pane에서는 누를 때마다 알림이 하나씩 쌓였다. 저장 키를 넘겼을 때도 같은 알림이 떴고 편집기에 글자는 들어가지 않았다. 그래서 동작을 받은 처리기는 할 일이 없어도 넘기지 않는다. [관찰: macOS, 실행 중인 앱]
- **cmd+W는 `keys.json` `global`에 묶여 있으면 mod에 오지 않는다.** 편집기 안, pane 루트(받은 뒤 `cx.propagate()`하는 경우 포함) 어디서도 루트 문맥과 그 `> Input` 문맥에 묶은 `cx.bind_keys` 동작과 루트의 `on_key_down`이 0번 받았고, `keys.json` `mod:<이름>` 구역에 넣은 `cmd-w`도 `nextCommand()`에 0번 왔다. 매번 Herdr 탭이 닫혔다. 같은 `mod:` 구역의 `cmd-e`는 왔다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 앱 키맵이라면 더 좁은 `mod:` 구역이 `global`을 이겨야 하므로(앱 홈 `AGENTS.md` 키 절), macOS 메뉴 막대가 `keys.json`의 키를 보이고 같은 명령을 실행하면서 먼저 가져가는 것으로 본다. [짐작] `keys.json`에 하위 문맥 구역(`mod:<이름> > Input`) 표기는 없다. [문서] Herdr가 묶지 않은 `cmd-s`는 루트 문맥의 `> Input`에 묶은 `cx.bind_keys`로 편집기보다 먼저 받고, 편집기에 `s`도 들어가지 않는다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **편집기 본문의 오른쪽 누름은 감싼 `div`의 `on_mouse_down("right")`까지 오고, 편집기는 자기 메뉴를 띄우지 않는다.** 본문 어디를 눌러도 Workbench의 잘라내기·복사·붙여넣기 메뉴만 떴다. 편집기는 오른쪽 누름에도 커서를 누른 줄로 옮기고 선택을 놓는다(줄 번호 강조가 그 줄로 간다). 그래서 메뉴는 `pressWatch`가 누르기 전에 읽은 선택을 그 안을 눌렀을 때만 쓰고, 밖을 눌렀으면 누른 뒤의 커서에 작용한다(`editor-clipboard.js` `pressRange`). 고른 단어 위를 누르면 선택이 남고, 복사는 macOS 클립보드에 그 글을 넣고, 잘라내기는 지운 뒤 cmd+Z 한 번에 글과 선택이 돌아오고, 붙여넣기는 탭에 편집 표시를 남기며 디스크 파일은 그대로다. [실험: herdr-app 0.1.21, macOS 26.5, 실행 중인 앱] 메뉴를 고르지 않고 Esc로 닫으면 편집기가 키보드를 잃었다(커서가 안 보이고 shift+→가 선택을 만들지 않음). 항목을 고른 뒤 `editor.focus()`를 부르면 돌아왔다. [실험: 같음] 팝업이 닫힐 때 Herdr가 보내는 `"focus"`가 편집기가 아니라 화면 루트로 가기 때문으로 보여, 본문 메뉴는 답이 오면 고르지 않았어도 그 편집기에 포커스를 돌려준다(`editor-pane.js`). [짐작]
- **macOS 클립보드에 파일만 있어도 `cx.read_from_clipboard()`는 글을 돌려준다.** 파일 URL 둘만 쓴 클립보드에서 본문 메뉴의 붙여넣기가 켜졌고, 고르면 두 절대 경로가 구분자 없이 이어져 들어갔다(`…/a file.txt/…`). [실험: herdr-app 0.1.21, macOS 26.5, 실행 중인 앱]
- **창의 UI 글꼴이 기울임을 그리지 못할 수 있다.** 한 창에서 `.italic()`을 준 탭 제목이 똑바로 그려졌고, 같은 창의 마크다운 렌더링에서 굵게와 기울임도 보통 글과 구분되지 않았다. 그래서 미리보기 탭은 기울임에 더해 한 단계 흐린 색으로 가른다(`tab-labels.js` `tabTitleColor`). 어떤 글꼴이나 설정에서 그런지는 [미확인]. [관찰: macOS, 실행 중인 앱]
- **스크롤 위치를 정하는 호출이 없다.** `ScrollHandle.scroll_to_item(i)`은 스크롤 영역의 i번째 직계 자식을 가장 적게 굴려 보일 뿐이다. 그래서 찾기 막대는 view만큼 높고 결과에 가운데를 맞춘 보이지 않는 상자를 두고 그것을 보인다(`rendered-find.js`의 `anchorOf`). `on_size_change`가 주는 값은 창 픽셀이라 `settings().zoom`으로 나눈다. [관찰]
- **스크롤바 위의 절대 위치 눈금은 끌기를 막지 않는다.** 편집기를 감싼 `relative` 상자에 `right(3).w(3).h(2)` 500개와 `right(0).w(6).h(2)` 501개를 그리자 `render`가 5~9 ms(끄면 0~1 ms, 12번)였다. 6 px 눈금이 스크롤바 손잡이의 오른쪽 약 2 px를 덮었지만, 덮인 자리에서 시작한 끌기도 스크롤됐다. 나중에 그린 눈금이 위에 와서, 6 px 눈금이 채운 구간의 3 px 눈금은 보이지 않았다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **줄이 접히면 줄 비율로 놓은 눈금이 실제 줄과 어긋난다.** 2,000줄 가운데 앞 1,000줄이 편집기 폭에서 3행씩 접힌 글에서, 1,001번째 줄을 가리키는 50% 눈금에 손잡이 가운데를 맞추자 보인 줄은 666~673번째였다(약 335줄, 파일 줄 수의 17%). 스크롤바는 접힌 행으로 센다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **`herdr-app check`는 파일 없이 빈 공유 상태로 한 번 그린다.** 그래서 영어 `No file to open.`만 보고, 비동기 일도 끝내지 않는다. 읽기나 누름 뒤의 화면은 check로 볼 수 없다. [관찰]
- **편집기가 아는 언어 이름은 `markdown`(`md`) 말고 문서에 없다.** 모르는 이름은 오류 없이 색 없이 그린다. Herdr 0.1.18 바이너리에는 JavaScript 문법(`source.js`)만 있고 TypeScript는 없어, `ts`·`tsx`·`mts`·`cts`와 JSX는 JavaScript 문법을 쓴다. [관찰]

뷰어의 원격 기계와 경로 고르기 창, 한계와 가정의 나머지는 [RECIPE.md](../RECIPE.md) 파일의 Watch out "Side viewer, path picker and link handler"에 있다.

## 렌더와 도구

- `render`는 `cx.notify()`와 Herdr 라이브 데이터 변화마다 다시 돌고, 다시 그리기는 창 전체다. 파싱·정렬·그래프 계산은 캐시한다. [문서]
- **라이브 값이 바뀌면 그 값을 읽은 사본만 `render`가 다시 돈다.** Herdr는 `focused()`·`panes()`·`spaces()` 같은 값이 바뀌면 사본마다 적어 둔 읽음을 보고, 바뀐 값을 읽은 사본에만 `render`를 다시 부른다(`refresh_mods_matching`, `snapshot_changed`). [소스: herdr-app 0.1.20] 그래서 `focused()`를 읽지 않는 화면(Diff tab)은 포커스가 바뀌어도 다시 그려지지 않는다. 읽음을 `render` 안에서만 적는지, 타이머 안의 읽기도 적는지는 [미확인].
- **`render` 한 번은 50 ms 남짓에서 끊긴다.** 시간만 보내는 `render`를 `herdr-app check`로 돌리면 45 ms는 통과하고 55 ms는 `interrupted`로 실패했다. 창에서는 끊긴 사본이 마지막으로 그린 화면 위에 "This view could not be re-rendered; showing the last version that worked / interrupted" 띠가 뜬다(Herdr 기본 `tabs` mod도 탭 81개에서 같은 띠를 냈다). `init`은 500 ms를 통과하고 2,000 ms에서 끊겼다. [실험: herdr-app 0.1.15, macOS]
- **mod는 QuickJS로 돈다(JIT 없음).** 같은 컴퓨터에서 단순 반복 200만 번이 111 ms, 작은 객체 3만 개(템플릿 문자열 포함) 만들기가 89 ms였다. node보다 수십 배 느리므로 node로 잰 시간으로 한도를 가늠하지 않는다. [실험]
- **네이티브 문자열 찾기도 빠르지 않다.** 1 MB 글에서 없는 50자 줄을 `includes`로 40번 찾는 데 140–149 ms, 5 MB에서 784–816 ms였다(1 MB에 한 번 약 3.6 ms). `indexOf`로 `://`나 `@`를 찾는 것은 5 MB에 몇 ms다. 정규식을 긴 글 전체에 돌리면 자리마다 시도해 1 MB에 수십~100 ms가 든다. [실험: herdr-app 0.1.16, `herdr-app check`의 init]
- **자리마다 시도하는 정규식은 긴 낱말에서 제곱으로 든다.** `(?<![A-Za-z])[A-Za-z][A-Za-z0-9+.-]*:\/\/` 꼴은 숫자 뒤 영문자마다 다시 시작해 낱말 끝까지 읽는다. 16진수 낱말 뒤에 URL 하나가 있는 줄에서 1,000자 5 ms, 4,000자 97 ms, 8,000자 313 ms였고 16,000자는 init에서 `interrupted`로 끊겼다. `indexOf("://")`로 찾고 스킴을 거꾸로 한 번 읽으면 100만 자에 10–21 ms였다. 네이티브 찾기도 찾는 곳마다 앞을 다시 읽으면 같다: `://`마다 `lastIndexOf("@")`로 앞의 `@`를 찾으면 그 `@`(없으면 글 처음)까지 읽어, 자격 증명 없는 URL(`a://b `)이 되풀이되고 끝에 `@`가 있는 줄에서 20,000자 198 ms, 40,000자는 끊겼다. 찾는 구간을 그 URL의 사용자 부분으로 묶고 다음 `@`를 한 번 찾아 두면 100,000자에 12 ms였다. [실험: herdr-app 0.1.18, `herdr-app check`의 init]
- `herdr-app check`는 `init` 뒤 첫 `render` 전에 비동기 이어짐(`await` 뒤, `cx.timer.after(0)`)을 돌리지 않는다. 그래서 timer 한 번의 한도는 재지 못했다. [실험] `init`에서 `cx.spawn`한 작업이 `writeTextFile`·`readTextFile`을 차례로 기다려도 첫 호출 뒤로는 돌지 않았다(결과를 적는 파일이 생기지 않았고, check는 `a reload stranded script tasks` 경고를 남긴다). 그래서 파일 읽기·쓰기의 결과는 check로 잴 수 없어 Herdr 소스로 확인했다. [실험: herdr-app 0.1.20]
- **`cx.spawn` 작업의 한 단계(`await`와 다음 `await` 사이)는 0.45~0.5초에서 끊긴다.** 실행 중인 앱의 탭에서 쟀다: `await` 뒤 시간만 보내는 단계가 350·400·450 ms는 끝났고 500·600 ms는 `interrupted`로 끊겼다. 끊긴 작업은 그 자리에서 멈추고 화면은 살아 있다. 시간만 보내다 끊긴 뒤에는 같은 사본에서 이어 돌린 측정이 돌지 않았고, 정규식 안에서 끊긴 뒤에는 돌았다. 자격 증명이 줄마다 있는 글을 정규식으로 통째 가리는 일은 1 MB에 약 350 ms로 끝났고 2 MB에서 끊겼다. 그래서 받은 글이 몇 MB일 수 있는 일은 길이에 비례하는 일을 단계마다 0.5초 안으로 나누거나, 먼저 잘라 길이를 정한다. [실험: herdr-app 0.1.18, macOS]
- **실제 창에서 구문 색은 JS 1 KB에 약 5.1 ms, 마크다운은 약 2.6 ms다.** 편집기(`EditorState.new`)로 칠한 JS는 15 KB 96, 30 KB 172, 50 KB 277, 100 KB 526, 200 KB 1,048 ms, 마크다운은 50 KB 150, 200 KB 539 ms였고, 언어 없이 만든 200 KB는 24 ms였다(5번의 중앙값, 단계마다 가장 긴 타이머 틈, 풀린 화면). `set_value`는 새로 만들기와 같은 비용이다. `render` 안(`Editor.new(state)`)은 0~1 ms이고, 첫 그리기에서 같은 크기의 멈춤이 한 번 더 온다. 그래서 편집기로 파일을 처음 보이면 멈춤이 두 번이다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] `herdr-app check`로 잰 값은 1 KB에 약 6.5 ms(200 KB 약 1,220 ms)로, 실제 창이 그 0.8배쯤이다. Workbench의 크기 문턱(`views.js` `PREVIEW_BYTES`·`COLOR_BYTES`)은 실제 창 값으로 정한다. 첫 그리기에서 무엇을 다시 하는지는 [미확인].
- **끊기지 않는 긴 낱말이 JavaScript 구문 색을 크게 늦춘다.** 줄 길이는 상관없다: 한 줄 80자와 10만 자가 모두 100 KB에 470~660 ms였고, 압축된 라이브러리 14개(30~92 KB)는 200~1,240 ms였다. 낱말은 영문자·밑줄·`$`·한글이 이어진 글이고(숫자만으로는 느려지지 않고 `-`·`/`·`+`는 끊는다), 낱말 하나에 길이의 제곱으로 들다가 1,000자쯤에서 멈춘다: 300자 14 ms, 500자 39 ms, 1,000자 170 ms, 3,000자 190 ms. 그래서 1,000자 낱말 100줄은 100 KB인데 약 17초로 셈한다. HTML의 `<script>` 안도 같다(1,000자 4줄에 695 ms). YAML과 Rust는 1,000자에 25~50 ms, 재어 본 나머지 언어 15개는 1,000자 4줄에 5 ms 안쪽이었다. [실험: herdr-app 0.1.21, `herdr-app check`] 실행 중인 앱에서도 300자 줄 1,000개를 `set_value`하는 데 14,235 ms가 걸렸고, 그동안 앱이 응답하지 않아 `herdr-app status`도 실패했다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 Workbench는 긴 낱말을 같은 시간이 드는 보통 코드의 크기로 쳐서 색칠 한도에 넣는다(`views.js` `colorBytesOf`).
- **`cx.spawn` 단계 한도는 네이티브 호출 하나를 끊지 않았다.** 크기·언어 아홉 조건을 다섯 바퀴 돌며 `EditorState.new`를 `cx.spawn` 작업 안에서 모두 45번 불렀고 한 번도 끊기지 않았다. 그중 1초를 넘긴 JS 200 KB 조건은 5번(1,016~1,032 ms)이다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 한도는 JS 실행에 걸리는 것으로 본다. [짐작] **그러나 한도를 넘긴 네이티브 호출 뒤에 이어지는 JS는 같은 단계에서 끊겼다.** 누름 처리(`on_click`) 한 번 안에서 색 있는 JS 190,893 B로 `EditorState.new`를 부르자 약 0.7초가 걸렸고, 바로 뒤의 짧은 줄(로그 한 줄)은 돌았지만 이어서 그 편집기의 글을 읽고 줄을 세는 일은 돌지 않았고 그 뒤에 걸려던 타이머도 걸리지 않았다. `herdr-app status`의 `errors`는 비어 있었다. 같은 일을 `cx.timer.after(0)`의 다음 단계로 넘기자 돌았다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 오래 걸리는 네이티브 호출은 단계의 맨 나중에 두고, 그 결과를 쓰는 일은 다음 단계로 넘긴다(Workbench: `file-view.js` `showFilled`, 찾기 막대의 바꾸기 `put`).
- **편집기의 `replace`는 작은 토막도 편집기 전체를 다시 칠하는 값이 든다.** 색 있는 JS 편집기에서 1 KB 토막을 바꾸는 데 15 KB 79~102 ms, 50 KB 308~383 ms, 100 KB 555~681 ms였고, 글 전체를 바꾸는 데는 15 KB 81~108 ms, 50 KB 301~361 ms, 100 KB 611~806 ms였다. 언어 없는 400 KB 편집기의 전체 `replace`는 3~6 ms였다(각 3번). 네이티브 호출이라 0.5초를 넘어도 끊기지 않았고, cmd+Z 한 번에 `replace` 하나가 통째로 돌아왔다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 모두 바꾸기는 결과마다 부르지 않고 첫 결과부터 마지막 결과까지 한 토막을 한 번에 바꾼다(`find-query.js` `replaceAllSpan`).
- **`readonly: true` 편집기도 `replace`로 글이 바뀐다.** 문서는 `set_value`만 readonly에서도 된다고 적는다. [실험: herdr-app 0.1.21] 그래서 Workbench는 편집기의 readonly가 아니라 보기가 편집하는지(`features.edit`)로 바꾸기 줄을 감춘다(`file-view.js` `replaceShown`).
- **끊긴 단계보다 먼저 건 타이머는 울린다.** 정규식 안에서 끊긴 단계의 앞에 건 `cx.timer.after(1000)`이 1,549 ms에(549 ms 늦게) 울렸고, 정규식 뒤의 줄은 돌지 않았다. 끊긴 단계 안에서 그 뒤에 걸려던 타이머는 걸리지 않는다(위). [실험: herdr-app 0.1.21, macOS, 실행 중인 앱] 그래서 찾기는 차례마다 감시 타이머를 먼저 걸고, 그것이 울리면 그 차례가 끊긴 것으로 본다(`find-turns.js`).
- **되돌아가기가 터지는 정규식은 한 번의 `exec`로 단계 한도에 걸린다.** 1 MB 글에서 `/e/giu` 10,000개는 10 ms, `/\w+/gu`를 끝까지(144,339개) 돌리면 167 ms였다. `(a+)+$`는 a n개 뒤에 `!`를 붙인 글(맞지 않아 끝까지 되돌아간다)에서 18개 25 ms, 20개 113 ms, 22개 373 ms였고 24개에서 끊겼다. `(\s*)*x`는 공백 1,000개부터 끊겼고, `/\w*y/gu`는 낱말 2,000자 43 ms, 8,000자에서 끊겼다. 끊긴 뒤에도 같은 사본의 다음 타이머는 돌았다. `exec` 한 번은 나눌 수 없어, 찾기는 그런 식 한 번에 모든 mod가 약 0.5초 멈추는 것까지는 막지 못하고 같은 식을 다시 돌리지 않는 것만 한다. [실험: herdr-app 0.1.21, macOS, 실행 중인 앱]
- **u 플래그의 유니코드 속성 이스케이프가 된다.** `/^\p{L}$/u`는 한글 한 글자에 참, `/^\p{N}$/u`는 숫자에 참이었고, `/^[\p{L}\p{N}_]$/u`는 한글·숫자·밑줄에 참, 빈칸에 거짓이었다. `Date.now()`는 1 ms마다 바뀐다. [실험: herdr-app 0.1.21] 찾기의 단어 선택지가 이것으로 결과 앞뒤 글자를 본다(`find-query.js`).
- `herdr-app check`는 실행 중인 앱에 검사를 맡기는 것으로 보인다(무거운 mod를 검사해도 CLI 자신의 CPU 시간은 0.02초였다). 그래서 잰 시간에는 그때 앱이 얼마나 바쁜지가 섞인다. [관측]
- import는 `gpui-kit`, `gpui-base`, `herdr`, 같은 폴더의 `./x.js`뿐이다. 폴더 밖 import는 심볼릭 링크 포함 거부된다. [문서/코드]
- **모든 mod가 JS 힙 하나를 함께 쓰고, 한도는 256 MB다.** 한 mod가 힙을 다 채우면 다른 mod(Herdr 기본 사이드바와 탭 바 포함)의 화면도 다시 그리지 못하고, 마지막으로 그린 화면 위에 "This view could not be re-rendered; showing the last version that worked / `Null"null"`" 띠가 뜬다. 힙이 비면 다음 다시 그리기에서 사라진다. 이 띠는 `herdr-app status`의 `errors`에 남지 않아 `herdr-app shot`으로만 보인다. Workbench의 패널들이 큰 저장소(커밋 7만, ref 3만)를 보일 때 쓰는 양은 약 25 MB, Herdr 기본 mod만 있을 때는 2 MB쯤이다. [실험: herdr-app 0.1.16, macOS]
- **힙의 남은 양은 mod 안에서만 잴 수 있다.** `ArrayBuffer`를 1 MB씩 실패할 때까지 할당해 센 뒤 놓아주면 된다(5 MB 아래 차이는 잡음). Herdr 프로세스의 메모리(RSS)는 몇 분 사이에도 수백 MB를 오르내려 힙의 척도가 못 된다. `herdr-app check`는 따로 떨어진 빈 힙에서 돌아(254 MB가 남는다) 살아 있는 창의 힙을 재지 못한다. [실험]
- **순환 참조 쓰레기는 거두어지지 않는다.** 자기 자신을 가리키는 객체 20 MB어치를 만들고 버리면 남은 힙이 줄고(이 실험에서 35 MB) 돌아오지 않는다. 순환이 없는 같은 양은 바로 풀린다. 그래서 도달할 수 없게 된 순환은 앱을 다시 시작할 때까지 남는다: 자기 자신을 부르는 지역 클로저와 그것이 붙잡은 변수, 자기를 담은 객체를 붙잡은 클로저, 닫힌 사본의 화면 객체(자기 핸들러와 서로 가리킨다). 파일 9,000개가 바뀌는 pull 한 번에, 그런 클로저 하나가 Commit panel의 행을 붙잡아 20 MB가 남았다. [실험]
- **`Promise.race`에서 진 쪽이 대기 중이면 이긴 쪽의 값이 풀리지 않는다.** 35초짜리 타이머와 경쟁시킨 읽기의 답(2 MB)이 타이머가 끝날 때까지 남았다. node는 이긴 값을 바로 놓으므로, 이런 보유와 위의 순환은 node 테스트로 드러나지 않는다. [실험: 같은 코드를 QuickJS와 node에서]
- **다시 불러오기 1번은 힙 약 23 MB를 앱을 다시 시작할 때까지 묶는다**(Workbench의 패널들이 큰 저장소를 보일 때). 옛 모듈 코드와 옛 사본이 쥔 것이 남는다. 다시 불러올 때 옛 사본의 `close`는 불리지 않는다(탭이나 창이 닫힐 때는 불린다). 짧은 사이에 쓴 파일 여러 개(30개를 18 ms에)는 다시 불러오기 1번이다. [실험]
- **다시 불러올 때 옛 사본의 끝나지 않은 작업은 취소되고, 그 수를 앱 로그에 경고로 남긴다.** 문구는 `a reload stranded script tasks that will never settle (<수> <api>, …); re-register background work from init()`이다. [소스] 위의 "첫 호출이 풀리지 않음"을 볼 때 이 경고로 어느 호출이 남았는지 셀 수 있다. 경고가 어느 파일에 남는지는 [미확인]. Workbench를 설치(재로드)할 때마다 `1 a HostModule's async function, 1 cx.timer.every(ms, fn)`이 나왔고, 앱을 새로 켠 뒤 처음 설치할 때도 같았다. 수는 사본 하나의 `main.js`가 `init`에서 거는 `nextCommand()` 기다림과 `cx.timer.every` 한 쌍과 맞는다(어느 사본의 것인지는 [미확인]). 그 직후 새 사본의 Log panel은 3초 안에 git 폴더 감시를 다시 걸었고, 터미널 커밋을 1초 안에 읽었다. [실험: herdr-app 0.1.18, macOS]
- `herdr-app check <mod 폴더>`: 한 번 로드해 초기 묘사를 검사한다. 레이아웃 계산, 지연 행, 이후 async 상태는 보지 않는다. [문서]
- `herdr-app shot [file.png]`: 마지막 창 프레임을 PNG로 저장한다. [문서]
