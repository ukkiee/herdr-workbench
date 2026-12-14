// The find bar under the header of the code view and the sources. It only draws: the input
// states, what it shows and where its clicks go come from the file view (file-view.js findBar).
//
// bar: {
//   input,        the query's input state, which holds the keyboard while the bar is open
//   label,        the count (find.js findLabel)
//   onPrevious, onNext, onClose: (cx) => void
//   keys,         { previous, next, close }: the keys the ↑, ↓ and × tooltips name
//                 (editor-keys.js findKeyLabels)
//   options,      optional { matchCase, words, regex }, each a boolean: the three option
//                 buttons, drawn on or off. Without it the bar has no option buttons.
//   onOption,     (name, cx) => void, name one of FIND_OPTIONS: an option button was pressed.
//                 Needed with options.
//   error,        optional, one of FIND_ERRORS or null: its words take the count's place and
//                 the input it is about gets the error color
//   replace,      optional { input, onReplace, onReplaceAll }: a second row with the
//                 replacement's input (newReplaceInput) and the Replace and Replace All
//                 buttons, each (cx) => void. Without it the bar is one row.
// }
// tr: the viewer's translator for the words and the buttons' tooltips (i18n.js)
//
// A bar value outside these throws: it is the caller's mistake, and a bar drawn from it would
// hide an option's state or an error.
import { div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState } from "gpui-base";

// The option buttons, in the bar's order. The names are queryOf's options
// (core/domain/find-query.js); find-bar-rows.test.mjs fails when the two lists part.
const OPTIONS = [
  { name: "matchCase", id: "side-viewer-find-match-case", letter: "Cc", tip: "find.matchCase" },
  { name: "words", id: "side-viewer-find-words", letter: "W", tip: "find.words" },
  { name: "regex", id: "side-viewer-find-regex", letter: ".*", tip: "find.regex" },
];

export const FIND_OPTIONS = OPTIONS.map((option) => option.name);

// What each error says, and the input it is about: invalid and vague come from queryOf, slow
// from a search that was stopped, malformed from replacementOf.
const ERRORS = {
  invalid: { words: "find.invalid", input: "query" },
  vague: { words: "find.vague", input: "query" },
  slow: { words: "find.slow", input: "query" },
  malformed: { words: "find.malformed", input: "replacement" },
};

export const FIND_ERRORS = Object.keys(ERRORS);

// The replacement's input, holding `value`: Enter replaces the current match, as the Replace
// button does.
export function newReplaceInput(tr, onReplace, value = "") {
  if (typeof onReplace !== "function") throw new TypeError("newReplaceInput needs onReplace");
  const input = InputState.new({ placeholder: tr("find.replacePlaceholder"), value });
  input.on("submit", (_event, cx) => onReplace(cx));
  return input;
}

export function renderFindBar(t, bar, tr) {
  const { input, label, onPrevious, onNext, onClose, keys, options, onOption, error = null, replace } = bar;
  const said = errorOf(error);
  const tips = keysOf(keys);
  const shownOptions = options === undefined ? null : optionsOf(options, onOption);
  const replaceRow = replace === undefined ? null : replaceOf(replace);
  const status = said ? tr(said.words) : label;
  const query = h_flex().h(36).flex_none().px(12).gap(6).items_center()
    .child(renderInput(t, input, said?.input === "query"))
    .child(div().flex_none().min_w(56).text_right().text_size(11).text_color(said ? t.ansi1 : t.dim).child(status))
    .when(Boolean(shownOptions), (el) => el.children(OPTIONS.map((option) => renderOption(t, option, shownOptions[option.name], onOption, tr))))
    .child(renderKey(t, "side-viewer-find-previous", "↑", tr("find.previous", { key: tips.previous }), onPrevious))
    .child(renderKey(t, "side-viewer-find-next", "↓", tr("find.next", { key: tips.next }), onNext))
    .child(renderKey(t, "side-viewer-find-close", "×", tr("find.close", { key: tips.close }), onClose));
  if (!replaceRow) return query.border_b(1).border_color(t.border);
  return v_flex().flex_none().border_b(1).border_color(t.border)
    .child(query)
    .child(h_flex().h(36).flex_none().px(12).gap(6).items_center()
      .child(renderInput(t, replaceRow.input, said?.input === "replacement"))
      .child(renderTextButton(t, "side-viewer-find-replace", tr("find.replace"), replaceRow.onReplace))
      .child(renderTextButton(t, "side-viewer-find-replace-all", tr("find.replaceAll"), replaceRow.onReplaceAll)));
}

function keysOf(keys) {
  for (const name of ["previous", "next", "close"]) {
    if (typeof keys?.[name] !== "string" || !keys[name]) throw new Error(`find bar: key ${name} ${JSON.stringify(keys?.[name])}`);
  }
  return keys;
}

function errorOf(error) {
  if (error === null) return null;
  if (!FIND_ERRORS.includes(error)) throw new Error(`find bar: error ${JSON.stringify(error)}`);
  return ERRORS[error];
}

function optionsOf(options, onOption) {
  for (const name of FIND_OPTIONS) {
    if (typeof options?.[name] !== "boolean") throw new Error(`find bar: option ${name} ${JSON.stringify(options?.[name])}`);
  }
  if (typeof onOption !== "function") throw new Error("find bar: options without onOption");
  return options;
}

function replaceOf(replace) {
  if (!replace?.input) throw new Error("find bar: replace without its input");
  for (const name of ["onReplace", "onReplaceAll"]) {
    if (typeof replace[name] !== "function") throw new Error(`find bar: replace without ${name}`);
  }
  return replace;
}

function renderInput(t, input, failed) {
  return h_flex().flex_1().min_w(0).h(26).px(8).items_center().rounded(5)
    .border_1().border_color(failed ? t.ansi1 : t.accent ?? t.border).bg(t.background)
    .child(Input.new(input).flex_1().h_full().text_size(12.5).text_color(t.foreground));
}

// An option drawn on (filled, its letters in the foreground) or off (dim letters on nothing).
function renderOption(t, option, on, onOption, tr) {
  const button = div().id(option.id).flex_none().h(24).min_w(24).px(4).rounded(4).border_1()
    .flex().items_center().justify_center().text_size(12).cursor_pointer()
    .tooltip(tr(option.tip)).on_click((_event, cx) => onOption(option.name, cx));
  if (on) return button.border_color(t.accent ?? t.border).bg(t.selected ?? t.hover).text_color(t.foreground).child(option.letter);
  return button.border_color(t.background).text_color(t.muted).hover((s) => s.bg(t.hover)).child(option.letter);
}

// A button drawn as a letter, the size of the header's.
function renderKey(t, id, letter, tip, onClick) {
  return div().id(id).flex_none().size(24).rounded(4)
    .flex().items_center().justify_center().text_size(14).text_color(t.muted).cursor_pointer()
    .hover((s) => s.bg(t.hover)).tooltip(tip).on_click((_event, cx) => onClick(cx))
    .child(letter);
}

// A button that says what it does, as the header's Save.
function renderTextButton(t, id, label, onClick) {
  return h_flex().id(id).flex_none().h(24).px(8).items_center().rounded(4)
    .border(1).border_color(t.border).text_size(12).cursor_pointer()
    .hover((s) => s.bg(t.hover)).on_click((_event, cx) => onClick(cx))
    .child(label);
}
