// The words of the viewer's notifications (herdr notify): a code block the `>_` button could
// not put into the terminal (terminal-insert.js), a new viewer tab that could not be shown
// (viewer-tab.js), a link to another machine's file the viewer cannot show (links.js), and a
// viewer popup that could not be kept beside its conversation or that Herdr did not open
// (viewer-popup.js), a cmd-click that opened nothing (link-target.js passNotice), and a file or
// an address this computer's own apps did not open (system-open.js openFailedNotice).
// Keys start with "alerts.".

export const en = {
  "alerts.notInserted": "Not inserted into the terminal",
  "alerts.busy": "Another program ({program}) is running in the shell. Press again when it ends.",
  "alerts.insertFailed": "Couldn't insert into the terminal",
  "alerts.unprepared": "The shell didn't take the command (it was restarted, e.g. by exec zsh). If ;7~ is left in the input line, delete it and press again.",
  "alerts.unready": "The shell isn't ready for commands yet. Press again in a moment.",
  "alerts.noZsh": "There's no zsh on that machine, so it can't be inserted. Use the copy button and paste it.",
  "alerts.noZshHere": "There's no zsh on this computer, so it can't be inserted. Use the copy button and paste it.",
  "alerts.unreachable": "Can't reach the machine {machine}",
  "alerts.failed": "Couldn't open or find the shell pane.",
  "alerts.unplacedTitle": "Couldn't switch to the new tab",
  "alerts.unplacedBody": "The '{name}' tab was opened but couldn't be moved right after this tab or shown. Pick it from the tab bar.",
  "alerts.unshown": "Can't show this file",
  "alerts.besideFailedTitle": "Couldn't keep it beside",
  "alerts.besideFailedBody": "The conversation pane has closed, so there's nothing to open beside. The popup stays open.",
  "alerts.popupFailedTitle": "Couldn't open the file in a popup",
  "alerts.noPathTitle": "Couldn't read this as a path",
  "alerts.noPathBody": "A letter, digit, _ or / right after the extension makes it no path: {word}",
  "alerts.openFailedTitle": "Couldn't open the file",
  "alerts.noFolder": "The clicked terminal's folder or home isn't known, so this path can't be resolved: {path}",
  "alerts.otherHost": "It links to a file on another machine ({host}): {path}",
  "alerts.missing": "No such file",
  "alerts.missingOn": "No such file on {machine}",
  "alerts.revealFailedTitle": "Couldn't show the file in its folder",
  "alerts.addressFailedTitle": "Couldn't open the address",
  "alerts.openUnstarted": "{program} couldn't be started on this computer.",
  "alerts.openExited": "{program} ended with exit code {code}.",
  "alerts.openRefused": "The window didn't take this address.",
};

export const ko = {
  "alerts.notInserted": "터미널에 넣지 않았습니다",
  "alerts.busy": "셸에서 다른 프로그램({program})이 실행 중입니다. 끝난 뒤 다시 누르세요.",
  "alerts.insertFailed": "터미널에 넣지 못했습니다",
  "alerts.unprepared": "셸이 다시 시작돼서(exec zsh 등) 명령을 받지 않았습니다. 입력 칸에 ;7~가 남았다면 지우고 다시 누르세요.",
  "alerts.unready": "셸이 아직 명령을 받을 준비가 안 됐습니다. 잠시 뒤 다시 누르세요.",
  "alerts.noZsh": "그 기계에 zsh가 없어서 넣을 수 없습니다. 복사 버튼으로 복사해서 붙여 넣으세요.",
  "alerts.noZshHere": "이 컴퓨터에 zsh가 없어서 넣을 수 없습니다. 복사 버튼으로 복사해서 붙여 넣으세요.",
  "alerts.unreachable": "{machine} 기계에 연결할 수 없습니다.",
  "alerts.failed": "셸 pane을 열거나 찾지 못했습니다.",
  "alerts.unplacedTitle": "새 탭으로 넘어가지 못했습니다",
  "alerts.unplacedBody": "'{name}' 탭은 열었지만 지금 탭 바로 뒤로 옮기거나 보여 주지 못했습니다. 탭 막대에서 고르세요.",
  "alerts.unshown": "이 파일은 보여 줄 수 없습니다",
  "alerts.besideFailedTitle": "옆에 둘 수 없습니다",
  "alerts.besideFailedBody": "대화 pane이 닫혀서 그 옆에 열 수 없습니다. 팝업은 그대로 둡니다.",
  "alerts.popupFailedTitle": "파일을 팝업으로 열지 못했습니다",
  "alerts.noPathTitle": "경로로 읽지 못했습니다",
  "alerts.noPathBody": "확장자 뒤에 영문자, 숫자, _, /가 붙으면 경로로 보지 않습니다: {word}",
  "alerts.openFailedTitle": "파일을 열지 못했습니다",
  "alerts.noFolder": "클릭한 터미널의 작업 폴더나 홈 폴더를 알 수 없어 다음 경로를 찾을 수 없습니다: {path}",
  "alerts.otherHost": "다른 기계({host})의 파일 링크입니다: {path}",
  "alerts.missing": "파일이 없습니다",
  "alerts.missingOn": "{machine} 기계에 파일이 없습니다",
  "alerts.revealFailedTitle": "파일을 폴더에서 보여 주지 못했습니다",
  "alerts.addressFailedTitle": "주소를 열지 못했습니다",
  "alerts.openUnstarted": "이 컴퓨터에서 {program} 프로그램을 시작하지 못했습니다.",
  "alerts.openExited": "{program} 프로그램이 실패했습니다(종료 코드 {code}).",
  "alerts.openRefused": "이 창에서 해당 주소를 열 수 없습니다.",
};
