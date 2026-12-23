// The words of the editor pane and its file views (editor-pane.js, file-view.js): the line
// over a body drawn otherwise than in full, the tab and body menus, the question before a close
// and the band that offers another pane's draft back. Keys start with "editor.". The tab menu's
// items it shares with the Files panel's row menu use that menu's words (file-menus.js).

export const en = {
  "editor.rows.note": "Large file preview: shown without the editor",
  "editor.rows.words": "Very long words: previewed without the editor",
  "editor.rows.edit": "Edit",
  "editor.plain.note": "Large file: shown without colors",
  "editor.plain.words": "Very long words: shown without colors",
  "editor.plain.colors": "Turn on colors",
  "editor.popup.diff": "Show Diff",
  "editor.menu.close": "Close Tab",
  "editor.menu.closeOthers": "Close Other Tabs",
  "editor.menu.closeAll": "Close All Tabs",
  "editor.menu.closeLeft": "Close Tabs to the Left",
  "editor.menu.closeRight": "Close Tabs to the Right",
  "editor.menu.keepOpen": "Keep Tab Open",
  "editor.menu.revealInFiles": "Select File in Files Panel",
  "editor.body.cut": "Cut",
  "editor.body.copy": "Copy",
  "editor.body.paste": "Paste",
  "editor.ask.text": "Save the changes to {name} before closing?",
  "editor.ask.save": "Save",
  "editor.ask.discard": "Don't Save",
  "editor.ask.cancel": "Cancel",
  "editor.orphan.text": "Unsaved draft from {time}",
  "editor.orphan.restore": "Restore",
  "editor.orphan.discard": "Discard",
  // The Revision file tab of a file on disk (view-file.js).
  "editor.fileTab.readOnly": "Read only",
  "editor.fileTab.open": "Open in Editor",
  // The header's status about a tab's draft (drafts.js draftStatus).
  "editor.draft.unkept": "Unsaved changes not kept as a draft",
  "editor.orphan.live": "Not restored: the draft's pane is open",
  "editor.orphan.gone": "Not restored: the draft changed since it was offered",
  "editor.orphan.failed": "Not restored: couldn't read the draft again",
};

export const ko = {
  "editor.rows.note": "큰 파일 미리보기: 편집기 없이 보입니다",
  "editor.rows.words": "아주 긴 낱말이 있어 편집기 없이 미리 봅니다",
  "editor.rows.edit": "편집",
  "editor.plain.note": "큰 파일: 색 없이 보입니다",
  "editor.plain.words": "아주 긴 낱말이 있어 색 없이 표시합니다",
  "editor.plain.colors": "색 켜기",
  "editor.popup.diff": "Diff 표시",
  "editor.menu.close": "탭 닫기",
  "editor.menu.closeOthers": "다른 탭 닫기",
  "editor.menu.closeAll": "모든 탭 닫기",
  "editor.menu.closeLeft": "왼쪽 탭 닫기",
  "editor.menu.closeRight": "오른쪽 탭 닫기",
  "editor.menu.keepOpen": "탭을 열린 상태로 유지",
  "editor.menu.revealInFiles": "파일 패널에서 파일 선택",
  "editor.body.cut": "잘라내기",
  "editor.body.copy": "복사",
  "editor.body.paste": "붙여넣기",
  "editor.ask.text": "닫기 전에 {name}의 변경 사항을 저장하시겠습니까?",
  "editor.ask.save": "저장",
  "editor.ask.discard": "저장 안 함",
  "editor.ask.cancel": "취소",
  "editor.orphan.text": "저장 안 한 초안({time})",
  "editor.orphan.restore": "되살리기",
  "editor.orphan.discard": "버리기",
  // The Revision file tab of a file on disk (view-file.js).
  "editor.fileTab.readOnly": "읽기 전용",
  "editor.fileTab.open": "편집기에서 열기",
  // The header's status about a tab's draft (drafts.js draftStatus).
  "editor.draft.unkept": "초안을 남기지 못함",
  "editor.orphan.live": "되살리지 않음: 초안의 pane이 열려 있음",
  "editor.orphan.gone": "되살리기 안내 후 초안이 바뀌어 되살리지 않음",
  "editor.orphan.failed": "되살리지 않음: 초안을 다시 읽지 못함",
};
