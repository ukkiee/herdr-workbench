// The words of the find bar (find-bar.js, find.js), which cmd-F opens under the header of
// the code view and the sources. Keys start with "find.".
// The tooltips' {key} is the platform's key (editor-keys.js findKeyLabels).
// The side viewer's sentences are plain strings (i18n.test.mjs), so English "1 result" has its
// own key, find.one.

export const en = {
  "find.placeholder": "Search",
  "find.none": "0 results",
  "find.one": "1 result",
  "find.count": "{count} results",
  "find.at": "{at}/{count}",
  "find.matchCase": "Match Case",
  "find.words": "Words",
  "find.regex": "Regex",
  "find.invalid": "Bad pattern",
  "find.vague": "Vague pattern",
  "find.slow": "Pattern takes too long",
  "find.malformed": "Malformed replacement string",
  "find.replacePlaceholder": "Replace",
  "find.replace": "Replace",
  "find.replaceAll": "Replace All",
  "find.previous": "Previous Occurrence ({key})",
  "find.next": "Next Occurrence ({key})",
  "find.close": "Close ({key})",
};

export const ko = {
  "find.placeholder": "검색",
  "find.none": "결과 0개",
  "find.one": "결과 1개",
  "find.count": "결과 {count}개",
  "find.at": "{at}/{count}",
  "find.matchCase": "대/소문자 일치",
  "find.words": "단어",
  "find.regex": "정규식",
  "find.invalid": "잘못된 패턴",
  "find.vague": "모호한 패턴",
  "find.slow": "검색이 너무 오래 걸립니다",
  "find.malformed": "형식이 잘못된 대체 문자열",
  "find.replacePlaceholder": "바꾸기",
  "find.replace": "바꾸기",
  "find.replaceAll": "모두 바꾸기",
  "find.previous": "이전 찾은 항목 ({key})",
  "find.next": "다음 찾은 항목 ({key})",
  "find.close": "닫기 ({key})",
};
