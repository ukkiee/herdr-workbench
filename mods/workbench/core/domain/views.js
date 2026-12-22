// Which view a file gets, its syntax language, and what stops it being drawn. No Herdr
// imports, so it runs under `node --test`.

export const TEXT_LIMIT = 1024 * 1024;
export const IMAGE_LIMIT = 20 * 1024 * 1024;

// Extension to the code editor's language name. The editor draws a name it does not know
// as plain text, so a wrong guess here costs colors, never an error. TypeScript and JSX
// borrow JavaScript's colors because the editor has none of their own. md and markdown only
// color code blocks fenced as markdown (code-blocks.js): a markdown file gets the markdown view.
const LANGUAGES = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
  jscript: "javascript", javascript: "javascript", ts: "javascript", tsx: "javascript",
  mts: "javascript", cts: "javascript",
  json: "json", jsonc: "json", yaml: "yaml", yml: "yaml", toml: "toml",
  css: "css", scss: "scss",
  py: "python", go: "go", rs: "rust", rb: "ruby", rbw: "ruby",
  java: "java", jav: "java", kt: "kotlin", swift: "swift",
  c: "c", h: "c", cpp: "cpp", cp: "cpp", "c++": "cpp", cc: "cpp", cxx: "cpp",
  sh: "bash", zsh: "bash", sql: "sql", xml: "xml",
  html: "html", htm: "html", shtml: "html", shtm: "html",
  md: "markdown", markdown: "markdown",
};

// The view of a file with no listed extension whose first bytes read as text (textViewOf).
const plainText = () => ({ view: "code", language: null });

// A file's extension in lower case, or "" without one.
export function extensionOf(file) {
  const name = file.slice(file.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

// `groups` is extensions.json: the listed extensions by group. Returns
// { view: "markdown" | "image" | "code", language } or null for a file with no view.
// `language` is null when the code view should draw without colors.
export function viewOf(file, groups) {
  if (!file || !groups) return null;
  const extension = extensionOf(file);
  if (!extension) return null;
  for (const view of ["markdown", "image", "code"]) {
    if (!groups[view]?.includes(extension)) continue;
    return { view, language: view === "code" ? LANGUAGES[extension] ?? null : null };
  }
  return null;
}

// `groups` from extensions.json's text as readTextFile gives it. Null, a file that is not
// there, throws as a file that can't be read does: the installed mod is missing its list.
export function groupsOf(text) {
  if (typeof text !== "string") throw new Error("extensions.json is missing from the installed mod: run node install.mjs again");
  return JSON.parse(text);
}

// The view of a file viewOf finds none for, from its probe (file-probe.js readProbe): the code
// view without colors when the file's first bytes read as text, else null. Text is what the
// viewer can read, UTF-8 with no NUL byte. Only the probe's first bytes are looked at, so a
// character split at their end still counts when the file goes on past them.
export function textViewOf(probe) {
  if (!probe?.found || !probe.readable) return null;
  const head = probe.head ?? [];
  // No bytes for a file that has some: the probe could not look (no od on that machine).
  if (probe.bytes > 0 && head.length === 0) return null;
  return readsAsText(head, probe.bytes > head.length) ? plainText() : null;
}

// The view a file with unsaved edits is drawn in: its listed view, else the code view, since a
// file with no listed view is only edited after its first bytes read as text (textViewOf).
export function editedViewOf(file, groups) {
  return viewOf(file, groups) ?? plainText();
}

// What a UTF-8 lead byte allows for the next byte, as [low, high, sequence length]; null for a
// byte that cannot lead. The ranges rule out overlong forms, surrogates and code points past
// U+10FFFF, which a strict UTF-8 reader refuses.
function sequenceOf(lead) {
  if (lead >= 0xc2 && lead <= 0xdf) return [0x80, 0xbf, 2];
  if (lead === 0xe0) return [0xa0, 0xbf, 3];
  if (lead === 0xed) return [0x80, 0x9f, 3];
  if (lead >= 0xe1 && lead <= 0xef) return [0x80, 0xbf, 3];
  if (lead === 0xf0) return [0x90, 0xbf, 4];
  if (lead >= 0xf1 && lead <= 0xf3) return [0x80, 0xbf, 4];
  if (lead === 0xf4) return [0x80, 0x8f, 4];
  return null;
}

// Whether `bytes` are UTF-8 with no NUL. `cut`: the bytes stop before the file does, so a
// sequence they end in the middle of may go on past them.
function readsAsText(bytes, cut) {
  for (let i = 0; i < bytes.length; ) {
    const lead = bytes[i];
    if (lead === 0) return false;
    if (lead < 0x80) {
      i++;
      continue;
    }
    const sequence = sequenceOf(lead);
    if (!sequence) return false;
    const [low, high, length] = sequence;
    for (let k = 1; k < length; k++) {
      if (i + k === bytes.length) return cut;
      const byte = bytes[i + k];
      if (k === 1 ? byte < low || byte > high : (byte & 0xc0) !== 0x80) return false;
    }
    i += length;
  }
  return true;
}

// The content state an image is drawn in. "svg": a picture that also has its source, the
// file's text, to show and edit; only a file named .svg whose bytes are svg (`kind`, from
// image-copies.js) and small enough to read as text. "image": a picture alone. svgz is
// compressed, so it never has a source, whatever its bytes.
export function imageState(file, kind, bytes) {
  return kind === "svg" && extensionOf(file) === "svg" && bytes <= TEXT_LIMIT ? "svg" : "image";
}

// Whether a content state has the header's "rendering | source" switch: the views with a
// source behind what they draw.
export function switchable(state) {
  return state === "markdown" || state === "svg";
}

// Whether a content state has the header's "open in a new tab": drawn content only. A notice
// keeps its two actions, the default app and Finder. A file with unsaved edits always has
// a drawn state, since a notice gives way to their editor (editedContentOf).
export function opensInTab(state) {
  return state === "markdown" || state === "code" || state === "image" || state === "svg";
}

// Whether the body for a content state takes typing: the code view, and the markdown and
// svg views while they show the source (`raw`). Renderings, images and notices do not.
export function editable(state, raw) {
  return state === "code" || (switchable(state) && raw === true);
}

// The editor state options a content state gets once its text is read, or null for one
// drawn without an editor. Sources wrap long lines to the pane; code does not.
export function editorOf(state) {
  if (state === "markdown") return { soft_wrap: true, language: "markdown" };
  if (state === "svg") return { soft_wrap: true, language: "xml" };
  if (state === "code") return { soft_wrap: false };
  return null;
}

// Whether a rendering has nothing to draw, so it shows the empty notice in place of a
// document or picture. `text` is the text on screen, unsaved edits included: written text
// is drawn as soon as there is any.
export function rendersEmpty(text) {
  return !/\S/.test(text ?? "");
}

// Bytes of ASCII whitespace: tab, line feed, vertical tab, form feed, carriage return, space.
const isBlankByte = (byte) => byte === 0x20 || (byte >= 0x09 && byte <= 0x0d);

// Whether `file` is an svg with nothing written in it yet: named .svg, and empty or only
// whitespace. Its bytes are not an svg's (kindOf), but it still opens to its source, ready
// to be written in. Only a file that fits in the probe's first bytes can be known blank.
export function blankSvg(file, probe) {
  if (extensionOf(file ?? "") !== "svg" || !probe?.found || !probe.readable) return false;
  const head = probe.head ?? [];
  return probe.bytes === head.length && head.every(isBlankByte);
}

// An svg's content with source `text` and no picture of its own: a blank svg, or an edited
// one whose disk copy cannot be drawn. Its rendering draws the edits' preview, if any.
export function sourceOnlySvg(text) {
  return { state: "svg", text, path: null, size: null };
}

// Why a file is not drawn, as a notice state, or null when it can be read and drawn.
// `found` is the file's view (viewOf, else textViewOf), `probe` what readProbe (file-probe.js)
// gave. A file that is gone or cannot be read says so before it says it has no view. Only a
// picture without a source is stopped for being empty: an empty markdown, code or svg file
// opens in its view, ready to be written in.
export function blockerOf(found, probe, file) {
  if (!probe.found) return "missing";
  if (!probe.readable) return "unreadable";
  if (!found) return "unsupported";
  if (probe.bytes === 0 && found.view === "image" && !blankSvg(file, probe)) return "empty";
  if (probe.bytes > (found.view === "image" ? IMAGE_LIMIT : TEXT_LIMIT)) return "large";
  return null;
}

// The notices a file with unsaved edits can run into after it was drawn and edited. A file
// gets "unsupported" once it has no view for its bytes: a file of no listed extension whose
// first bytes no longer read as text (textViewOf), or an svg whose bytes are no longer svg.
const EDITED_OVER = new Set(["missing", "empty", "large", "unreadable", "unsupported"]);
// An edited svg can also come back without its source, as a picture alone, once it is past
// the text limit (imageState).
const EDITED_SVG_OVER = new Set(["image"]);

// What a read of `file` puts on screen while the file has unsaved edits that started from
// `disk`, and their editor is not up (the viewer came back from another file, or a viewer
// tab took the edits). A notice, or an svg's picture without its source, would hide the
// edits, so the file's view of `disk` comes up instead, and its editor shows the edits; the
// header's status says what happened to the file (edit-state.js). `found` is the view the edits
// were made in (editedViewOf). Anything else is the read's own `content`.
export function editedContentOf(file, content, found, disk) {
  if (!found || typeof disk !== "string") return content;
  const state = content?.state;
  if (!EDITED_OVER.has(state) && !(extensionOf(file) === "svg" && EDITED_SVG_OVER.has(state))) return content;
  if (found.view === "markdown") return { state: "markdown", text: disk };
  if (found.view === "code") return { state: "code", text: disk, language: found.language };
  // Only an svg's source can be edited. With no disk copy, it draws from the edits' preview.
  if (extensionOf(file) === "svg") return sourceOnlySvg(disk);
  return content;
}

// Whether a load shows "loading" first. Reading the shown file again (the file watch, the
// slow recheck) must not: the notice would flash over content that is most likely unchanged.
export function showsLoading(shownFile, file) {
  return shownFile !== file;
}

// Whether a load waits for the read under way instead of starting its own. `reading` is the
// file being read, or null. Starting again would throw the earlier read away, so a file
// written faster than it can be read would never get on screen. The caller reads once more
// when the read ends. A read of another file is simply left behind.
export function waitsForRead(reading, file) {
  return Boolean(file) && reading === file;
}

// What to remember of a probe so the next one can be compared with it, or null when it
// cannot be trusted yet. `now` is in seconds. The file's time is in whole seconds, so a
// file changed this second or the last could change again and look the same.
export function settledProbe(file, probe, now) {
  if (!probe?.found || !probe.readable) return null;
  if (now - probe.modified < 2) return null;
  return { file, bytes: probe.bytes, modified: probe.modified };
}

// Whether the file is as it was at the last read (`last` is what settledProbe gave), so its
// text need not be read again.
export function sameProbe(last, file, probe) {
  return Boolean(last && probe?.found && probe.readable)
    && last.file === file && last.bytes === probe.bytes && last.modified === probe.modified;
}

// What a finished read does to the content on screen:
// "keep": nothing changed, so nothing is redrawn and the scroll position stays.
// "retext": the code or the svg changed; its editor takes the new text and keeps its place
// (an svg also takes its new copy).
// "recolor": the same markdown under another theme (`theme` is a mark of the syntax colors);
// only its source's editor is made again, as an editor's colors are fixed when it is made.
// The rendering and its pictures stay.
// "replace": anything else. That includes code under another theme: its editor is the view.
export function refreshOf(shown, next) {
  if (shown.state !== next.state) return "replace";
  const look = shown.language === next.language && shown.theme === next.theme;
  const same = shown.text === next.text && look && shown.path === next.path
    && shown.size?.width === next.size?.width && shown.size?.height === next.size?.height;
  if (same) return "keep";
  if ((next.state === "code" || next.state === "svg") && shown.editor && look) return "retext";
  if (next.state === "markdown" && shown.editor && shown.text === next.text) return "recolor";
  return "replace";
}

// ---- the body of an editor pane's tab

// Coloring code takes about 5 ms per KB of JavaScript on the one script thread every mod
// shares (measured in a running Herdr window), once when the editor is made or takes a text
// and once more on its first draw. One stop of that thread should stay near 100 ms. A preview
// tab is opened often, a file after file, so its code is colored with the editor only up to
// PREVIEW_BYTES, a stop of about 96 ms; past that it is drawn as rows, colored a part per
// timer turn (code-rows.js). A pinned tab's editor goes without colors past COLOR_BYTES, a
// stop of about 526 ms.
export const PREVIEW_BYTES = 15 * 1024;
export const COLOR_BYTES = 100 * 1024;

// A long unbroken word costs JavaScript's coloring by the square of its length, up to
// WORD_CAP characters: 0.16 ms for 32 of them, as any code of that size, and about 160 ms for
// 1,000 (docs/herdr-mod-platform.md). A hundred lines of such words are less than COLOR_BYTES
// and hold the thread for some 15 seconds.
const LONG_WORD = /(?<![\w$\u0080-\uffff])[\w$\u0080-\uffff]{100,}/g;
const WORD_CAP = 1000, SAME_COST = 32;
const SCRIPT = /<script\b[^>]*>([\s\S]*?)(?:<\/script|$)/gi;

// The JavaScript in `text`: all of it, an HTML page's scripts, or null in another language.
function scriptOf(text, language) {
  if (language === "javascript" || language === "js") return text;
  return language === "html" ? Array.from(text.matchAll(SCRIPT), (one) => one[1]).join("\n") : null;
}

// The size of ordinary code that takes as long to color as `text`, `bytes` long on disk, in the
// editor's `language`: what a screen holds to its color limit. More than `bytes` only with long
// words in JavaScript, an HTML page's included: no other grammar is that slow in them. Text past
// `limit` isn't looked into.
export function colorBytesOf(text, bytes, language, limit = COLOR_BYTES) {
  const script = bytes > limit ? null : scriptOf(text ?? "", language);
  if (!script) return bytes;
  let more = 0;
  for (const [word] of script.matchAll(LONG_WORD)) more += Math.min(word.length, WORD_CAP) ** 2 / SAME_COST;
  return bytes + Math.round(more);
}

// The body a tab draws for content of `state` that is `bytes` long, by what it costs to color
// (colorBytesOf):
//   "editor"        the editor with the file's language (also the markdown and svg sources)
//   "rows"          code rows, no editor: the preview tab's code past PREVIEW_BYTES
//   "plain-editor"  the editor without a language: a pinned tab's code past COLOR_BYTES
//   null            a state drawn without an editor (an image, a notice)
// `preview`: whether the tab is the preview tab. Only code is held to the sizes: the
// sources are edited where they are rendered. A size that is not a whole number of 0 or more,
// or a preview that is not a boolean, throws.
export function bodyOf(state, bytes, preview) {
  if (!Number.isInteger(bytes) || bytes < 0) throw new Error(`bodyOf: bytes ${JSON.stringify(bytes)}`);
  if (typeof preview !== "boolean") throw new Error(`bodyOf: preview ${JSON.stringify(preview)}`);
  if (!editorOf(state)) return null;
  if (state !== "code") return "editor";
  if (preview && bytes > PREVIEW_BYTES) return "rows";
  if (!preview && bytes > COLOR_BYTES) return "plain-editor";
  return "editor";
}

// What an editor is made with that it can't change afterwards: an EditorState takes its
// language, colors, wrapping, font and readonly only when it is made. Two editors with the
// same look draw a text alike, so the preview tab's editor takes the next file's text with
// set_value instead of a new editor being made.
const LOOK = ["language", "theme", "wrap", "font", "readonly"];

// The look of the options EditorState.new is given (makeEditor): language and font null
// when not given, theme the syntax colors joined.
export function lookOf(options) {
  return {
    language: options.language ?? null,
    theme: Object.values(options.syntax ?? {}).join(" "),
    wrap: options.soft_wrap === true,
    font: options.font_family ?? null,
    readonly: options.readonly === true,
  };
}

// Whether an editor made with look `prev` can show a text meant for look `next` (lookOf).
// No editor (null) is reusable for nothing.
export function reusable(prev, next) {
  if (!prev || !next) return false;
  return LOOK.every((key) => prev[key] === next[key]);
}

// Which tabs' views a pane makes and drops when its tabs change: the active tab gets a view
// when it has none (a tab never shown has none, so tabs brought back after a restart make
// no editor until they are shown), and a view whose tab is gone is dropped. `pane` is the
// tabs (editor-tabs.js), `held` the ids that have a view. Returns { make: id or null, drop: [ids] }.
export function viewPlan(pane, held) {
  const ids = new Set(pane.tabs.map((tab) => tab.id));
  const make = pane.active !== null && ids.has(pane.active) && !held.includes(pane.active) ? pane.active : null;
  return { make, drop: held.filter((id) => !ids.has(id)) };
}
