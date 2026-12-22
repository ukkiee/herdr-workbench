// node --test: which view a file gets, its syntax language, and what stops it being drawn.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { viewOf, groupsOf, textViewOf, editedViewOf, blockerOf, showsLoading, refreshOf, waitsForRead, settledProbe, sameProbe, editable, editorOf, imageState, switchable, editedContentOf, opensInTab, blankSvg, sourceOnlySvg, rendersEmpty, bodyOf, lookOf, reusable, viewPlan, PREVIEW_BYTES, COLOR_BYTES, colorBytesOf } from "./views.js";

import { readProbe, PROBE } from "../app/file-probe.js";
import { contentOf } from "./document.js";
import { noEdits, typed, diskRead, shownText, barOf } from "./edit-state.js";
import { translator } from "../i18n/i18n.js";

const groups = JSON.parse(readFileSync(new URL("../../extensions.json", import.meta.url), "utf8"));
const probe = (bytes) => ({ found: true, readable: true, bytes, modified: 1, head: [] });
// readProbe's answer for a readable file of `bytes` whose first bytes are `head`.
const probed = (head, bytes = head.length) => ({ found: true, readable: true, bytes, modified: 1, head });
const utf8 = (text) => [...new TextEncoder().encode(text)];
const PLAIN = { view: "code", language: null };

test("markdown extensions get the markdown view", () => {
  for (const name of ["plan.md", "PLAN.MARKDOWN", "page.mdx"]) {
    assert.equal(viewOf(`/work/${name}`, groups).view, "markdown", name);
  }
});

test("image extensions get the image view", () => {
  for (const ext of ["png", "jpg", "jpeg", "jpe", "gif", "webp", "svg", "svgz"]) {
    assert.equal(viewOf(`/work/shot.${ext}`, groups).view, "image", ext);
  }
  assert.equal(viewOf("/work/SHOT.PNG", groups).view, "image");
});

test("every other listed extension gets the code view", () => {
  for (const ext of groups.code) assert.equal(viewOf(`/work/file.${ext}`, groups).view, "code", ext);
  assert.equal(viewOf("/work/main.c++", groups).view, "code");
});

test("a file outside the listed extensions has no view", () => {
  assert.equal(viewOf("/work/report.pdf", groups), null);
  assert.equal(viewOf("/work/page.xhtml", groups), null);
  assert.equal(viewOf("/work/README", groups), null);
  assert.equal(viewOf("/work/notes.md/README", groups), null);
  assert.equal(viewOf("/work/plan.md", null), null);
});

test("code files get their editor language", () => {
  const language = (name) => viewOf(`/work/${name}`, groups).language;
  assert.equal(language("app.js"), "javascript");
  assert.equal(language("app.mjs"), "javascript");
  assert.equal(language("data.json"), "json");
  assert.equal(language("ci.yml"), "yaml");
  assert.equal(language("tool.py"), "python");
  assert.equal(language("main.rs"), "rust");
  assert.equal(language("main.go"), "go");
  assert.equal(language("run.sh"), "bash");
  assert.equal(language("util.h"), "c");
  assert.equal(language("util.cc"), "cpp");
  assert.equal(language("job.rbw"), "ruby");
});

test("html files, with the extensions macOS gives the same file type, open in the code view with HTML colors", () => {
  // macOS files html, htm, shtml and shtm under one type (public.html); all four are listed.
  for (const name of ["page.html", "page.htm", "page.shtml", "page.shtm", "INDEX.HTML"]) {
    assert.deepEqual(viewOf(`/work/${name}`, groups), { view: "code", language: "html" }, name);
  }
  assert.equal(editable(viewOf("/work/page.html", groups).view, false), true);
});

test("TypeScript and JSX use JavaScript colors", () => {
  for (const name of ["app.ts", "app.tsx", "app.mts", "app.cts", "types.d.ts", "app.jsx", "app.mjs", "app.cjs"]) {
    assert.equal(viewOf(`/work/${name}`, groups).language, "javascript", name);
  }
});

test("extensions without a known language are drawn without colors", () => {
  assert.deepEqual(viewOf("/work/notes.txt", groups), { view: "code", language: null });
  assert.equal(viewOf("/work/server.log", groups).language, null);
  assert.equal(viewOf("/work/table.csv", groups).language, null);
});

test("text is drawn up to exactly 1 MB and not beyond", () => {
  for (const name of ["app.ts", "plan.md"]) {
    const found = viewOf(`/work/${name}`, groups);
    assert.equal(blockerOf(found, probe(1048576)), null);
    assert.equal(blockerOf(found, probe(1048577)), "large");
  }
});

test("an image is drawn up to exactly 20 MB and not beyond", () => {
  const found = viewOf("/work/shot.png", groups);
  assert.equal(blockerOf(found, probe(1048577)), null);
  assert.equal(blockerOf(found, probe(20971520)), null);
  assert.equal(blockerOf(found, probe(20971521)), "large");
});

test("a file that is gone, unreadable or of no view is stopped with its reason", () => {
  const found = viewOf("/work/app.ts", groups);
  assert.equal(blockerOf(null, probe(10)), "unsupported");
  assert.equal(blockerOf(found, { found: false }), "missing");
  assert.equal(blockerOf(found, { found: true, readable: false }), "unreadable");
  // Gone or unreadable says more than "no view" for a file of no listed extension.
  assert.equal(blockerOf(null, { found: false }), "missing");
  assert.equal(blockerOf(null, { found: true, readable: false }), "unreadable");
});

test("a file of no listed extension gets the code view without colors when its first bytes are UTF-8 text", () => {
  for (const text of ["", "<?if(!$site->isPartnerSite()){?>\n", "// 한글 주석\n", "\uFEFF앞에 BOM\n", "tab\tand emoji 😀\n"]) {
    assert.deepEqual(textViewOf(probed(utf8(text))), PLAIN, JSON.stringify(text));
  }
});

test("a NUL byte, bytes that are not UTF-8, or a probe that read nothing keep a file out of the code view", () => {
  assert.equal(textViewOf(probed([...utf8("abc"), 0, ...utf8("def")])), null);
  // "한글" in EUC-KR.
  assert.equal(textViewOf(probed([0xc7, 0xd1, 0xb1, 0xdb])), null);
  // A lone continuation byte, a byte that never leads, an overlong "/", a surrogate half and a
  // code point past U+10FFFF: a strict UTF-8 reader refuses each.
  for (const bad of [[0x80], [0xff], [0xc0, 0xaf], [0xe0, 0x80, 0xaf], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80]]) {
    assert.equal(textViewOf(probed(bad)), null, bad.join(","));
  }
  assert.equal(textViewOf({ found: false }), null);
  assert.equal(textViewOf({ found: true, readable: false }), null);
  assert.equal(textViewOf(probed([], 10)), null);
});

test("a character split by the end of the probe's bytes reads as text only when the file goes on", () => {
  const han = utf8("한");
  const head = [...utf8("a".repeat(4094)), han[0], han[1]];
  assert.deepEqual(textViewOf(probed(head, 9000)), PLAIN);
  assert.equal(textViewOf(probed(head)), null);
  // The bytes before the cut still have to belong to the character.
  assert.equal(textViewOf(probed([...utf8("a".repeat(4094)), han[0], 0x41], 9000)), null);
});

test("a file with unsaved edits keeps its listed view, and one with none keeps the code view it was edited in", () => {
  assert.deepEqual(editedViewOf("/work/plan.md", groups), viewOf("/work/plan.md", groups));
  assert.deepEqual(editedViewOf("/work/index.sub", groups), PLAIN);
  assert.deepEqual(editedContentOf("/work/index.sub", { state: "missing" }, editedViewOf("/work/index.sub", groups), "<?php\n"),
    { state: "code", text: "<?php\n", language: null });
});

test("an empty markdown, code or svg file is read into its view; an empty svgz or picture gets the empty notice", () => {
  for (const name of ["plan.md", "app.ts", "server.log", "logo.svg", "LOGO.SVG"]) {
    assert.equal(blockerOf(viewOf(`/work/${name}`, groups), probe(0), `/work/${name}`), null, name);
  }
  for (const name of ["shot.png", "logo.svgz"]) {
    assert.equal(blockerOf(viewOf(`/work/${name}`, groups), probe(0), `/work/${name}`), "empty", name);
  }
  assert.equal(editable("code", false), true);
  assert.equal(editable("markdown", true), true);
  assert.equal(editable("markdown", false), false);
  assert.equal(editable("empty", true), false);
});

// The probe is the script the mod runs to learn about a file before reading it.
const run = (file) => readProbe(spawnSync("sh", ["-c", PROBE, "sh", file], { encoding: "utf8" }).stdout);

test("the probe of a file on disk tells text the code view can show from bytes it can't", () => {
  const dir = tempDir("side-viewer-text-");
  const at = (name, data) => {
    const file = join(dir, name);
    writeFileSync(file, data);
    return file;
  };
  // 3000 three-byte characters: the probe's 4096 bytes end inside one.
  const sub = at("index.sub", "가".repeat(3000));
  assert.deepEqual(textViewOf(run(sub)), PLAIN);
  const png = at("shot.cm", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
  assert.equal(textViewOf(run(png)), null);
  assert.equal(textViewOf(run(dir)), null);
  assert.equal(textViewOf(run(join(dir, "none.cls"))), null);
});

test("an svg with nothing written in it yet is blank: named .svg, empty or only whitespace", () => {
  const dir = tempDir("side-viewer-blank-");
  const at = (name, text) => {
    const file = join(dir, name);
    writeFileSync(file, text);
    return file;
  };
  for (const [name, text] of [["empty.svg", ""], ["blank.svg", " \n\t\r\n"], ["BLANK.SVG", "\n"]]) {
    const file = at(name, text);
    assert.equal(blankSvg(file, run(file)), true, name);
  }
  for (const [name, text] of [["logo.svg", "<svg/>"], ["spaced.svg", "\n<svg/>\n"], ["blank.svgz", " \n"], ["blank.png", " \n"], ["blank.md", ""]]) {
    const file = at(name, text);
    assert.equal(blankSvg(file, run(file)), false, name);
  }
  // Whitespace past the probe's first bytes could hide a picture after it: not known blank.
  const long = at("long.svg", " ".repeat(5000));
  assert.equal(blankSvg(long, run(long)), false);
  assert.equal(blankSvg(join(dir, "none.svg"), run(join(dir, "none.svg"))), false);
  assert.equal(blankSvg("/work/a.svg", { found: true, readable: false }), false);
});

test("a blank svg is read into its source with no picture, and its rendering shows the empty notice", () => {
  const svg = viewOf("/work/new.svg", groups);
  const empty = { found: true, readable: true, bytes: 0, modified: 1, head: [] };
  assert.equal(blockerOf(svg, empty, "/work/new.svg"), null);
  const content = sourceOnlySvg(" \n");
  assert.deepEqual(content, { state: "svg", text: " \n", path: null, size: null });
  assert.equal(switchable(content.state), true);
  assert.deepEqual(editorOf(content.state), { soft_wrap: true, language: "xml" });
  assert.equal(rendersEmpty(shownText(noEdits(), "/work/new.svg", content.text)), true);
});

test("a rendering with no text to draw shows the empty notice; any written text is drawn", () => {
  for (const text of ["", " ", "\n\n", " \t\r\n"]) assert.equal(rendersEmpty(text), true, JSON.stringify(text));
  for (const text of ["#", "x", " <svg/>\n", "\n- [ ] a\n"]) assert.equal(rendersEmpty(text), false, JSON.stringify(text));
});

test("an empty markdown or svg written in from its source renders the written text", () => {
  for (const [file, written] of [["/work/new.md", "# new\n"], ["/work/new.svg", "<svg/>"]]) {
    const edits = typed(noEdits(), file, "", written);
    assert.equal(rendersEmpty(shownText(edits, file, "")), false, file);
    // Emptied again in the source, the rendering says so again.
    assert.equal(rendersEmpty(shownText(typed(edits, file, "", " "), file, "")), true, file);
  }
});

test("an edited svg emptied outside keeps the edits on screen and raises the changed-outside bar", () => {
  const file = "/work/logo.svg";
  const found = viewOf(file, groups);
  const blank = { found: true, readable: true, bytes: 0, modified: 1, head: [] };
  // The viewer's read of the emptied file, as main.js does it: no blocker, a blank svg's source.
  assert.equal(blockerOf(found, blank, file), null);
  assert.equal(blankSvg(file, blank), true);
  const read = sourceOnlySvg("");
  const edits = typed(noEdits(), file, "<svg/>", "<svg><g/></svg>");
  const step = diskRead(edits, file, "");
  assert.equal(step.step, "keep");
  const content = editedContentOf(file, read, found, step.edits[file].disk);
  assert.equal(content.state, "svg");
  assert.equal(shownText(step.edits, file, content.text), "<svg><g/></svg>");
  assert.equal(rendersEmpty(shownText(step.edits, file, content.text)), false);
  assert.deepEqual(barOf(step.edits, file, translator("ko")), { kind: "conflict", message: "외부에서 바뀌었습니다" });
  // The disk comes back to the text the edits started from: the bar goes, the edits stay.
  const back = diskRead(step.edits, file, "<svg/>");
  assert.equal(back.step, "keep");
  assert.equal(barOf(back.edits, file, translator("ko")), null);
  assert.equal(shownText(back.edits, file, "<svg/>"), "<svg><g/></svg>");
});

test("reading the same file again shows no loading notice, opening another file does", () => {
  assert.equal(showsLoading("/w/a.md", "/w/a.md"), false);
  assert.equal(showsLoading("/w/a.md", "/w/b.md"), true);
  assert.equal(showsLoading(null, "/w/a.md"), true);
});

test("a second read that gives the same content changes nothing on screen", () => {
  assert.equal(refreshOf({ state: "markdown", text: "# A" }, { state: "markdown", text: "# A" }), "keep");
  assert.equal(refreshOf({ state: "code", text: "x", language: "go", editor: {} }, { state: "code", text: "x", language: "go" }), "keep");
  const image = { state: "image", path: "data/side-viewer/images/a-1-1.png", size: { width: 2, height: 1 } };
  assert.equal(refreshOf(image, { ...image, size: { width: 2, height: 1 } }), "keep");
  assert.equal(refreshOf({ state: "missing" }, { state: "missing" }), "keep");
});

test("changed content replaces what is shown", () => {
  assert.equal(refreshOf({ state: "markdown", text: "# A" }, { state: "markdown", text: "# B" }), "replace");
  assert.equal(refreshOf({ state: "markdown", text: "# A" }, { state: "missing" }), "replace");
  assert.equal(refreshOf({ state: "missing" }, { state: "unreadable" }), "replace");
  assert.equal(refreshOf({ state: "loading" }, { state: "markdown", text: "# A" }), "replace");
  const image = { state: "image", path: "data/side-viewer/images/a-1-1.png", size: null };
  assert.equal(refreshOf(image, { ...image, path: "data/side-viewer/images/a-1-2.png" }), "replace");
  assert.equal(refreshOf({ state: "code", text: "x", language: "go", editor: {} }, { state: "code", text: "x", language: null }), "replace");
});

test("a read of the same file in progress is waited for, a read of another file is not", () => {
  // Starting again would throw away the read under way: a file written faster than it can
  // be read would then never get on screen.
  assert.equal(waitsForRead("/w/a.log", "/w/a.log"), true);
  // Another file was opened: the earlier read is of no use any more.
  assert.equal(waitsForRead("/w/a.log", "/w/b.log"), false);
  assert.equal(waitsForRead(null, "/w/a.log"), false);
  assert.equal(waitsForRead(null, null), false);
});

test("a file with the size and time of the last read is not read again", () => {
  const last = { file: "/w/a.md", bytes: 10, modified: 100 };
  const seen = (bytes, modified) => ({ found: true, readable: true, bytes, modified, head: [] });
  assert.equal(sameProbe(last, "/w/a.md", seen(10, 100)), true);
  assert.equal(sameProbe(last, "/w/a.md", seen(11, 100)), false);
  assert.equal(sameProbe(last, "/w/a.md", seen(10, 101)), false);
  assert.equal(sameProbe(last, "/w/b.md", seen(10, 100)), false);
  assert.equal(sameProbe(null, "/w/a.md", seen(10, 100)), false);
  assert.equal(sameProbe(last, "/w/a.md", { found: false }), false);
  assert.equal(sameProbe(last, "/w/a.md", { found: true, readable: false }), false);
});

test("a probe is only remembered once the file's time is safely in the past", () => {
  const seen = { found: true, readable: true, bytes: 10, modified: 100, head: [] };
  assert.deepEqual(settledProbe("/w/a.md", seen, 102), { file: "/w/a.md", bytes: 10, modified: 100 });
  // The time is in whole seconds: a second write in the same second would look the same.
  assert.equal(settledProbe("/w/a.md", seen, 100), null);
  assert.equal(settledProbe("/w/a.md", seen, 101), null);
  assert.equal(settledProbe("/w/a.md", { found: false }, 200), null);
  assert.equal(settledProbe("/w/a.md", { found: true, readable: false }, 200), null);
});

test("code drawn under another theme gets a new editor, whose colors are fixed when it is made", () => {
  const shown = { state: "code", text: "x", language: "go", theme: "#111 #222", editor: {} };
  assert.equal(refreshOf(shown, { state: "code", text: "x", language: "go", theme: "#111 #222" }), "keep");
  assert.equal(refreshOf(shown, { state: "code", text: "x", language: "go", theme: "#eee #ddd" }), "replace");
  // New text and a new theme at once: the editor is still rebuilt.
  assert.equal(refreshOf(shown, { state: "code", text: "y", language: "go", theme: "#eee #ddd" }), "replace");
  assert.equal(refreshOf(shown, { state: "code", text: "y", language: "go", theme: "#111 #222" }), "retext");
});

test("the same markdown under another theme only gets a new source editor", () => {
  const shown = { state: "markdown", text: "# A", theme: "#111 #222", editor: {} };
  assert.equal(refreshOf(shown, { state: "markdown", text: "# A", theme: "#111 #222" }), "keep");
  assert.equal(refreshOf(shown, { state: "markdown", text: "# A", theme: "#eee #ddd" }), "recolor");
  // New text redraws the rendering too, whatever the theme.
  assert.equal(refreshOf(shown, { state: "markdown", text: "# B", theme: "#eee #ddd" }), "replace");
  assert.equal(refreshOf(shown, { state: "markdown", text: "# B", theme: "#111 #222" }), "replace");
  // Without an editor there is nothing to recolor.
  assert.equal(refreshOf({ ...shown, editor: undefined }, { state: "markdown", text: "# A", theme: "#eee #ddd" }), "replace");
});

test("changed code in the same language keeps its editor and only gets the new text", () => {
  assert.equal(refreshOf({ state: "code", text: "x", language: "go", editor: {} }, { state: "code", text: "y", language: "go" }), "retext");
  assert.equal(refreshOf({ state: "code", text: "x", language: "go" }, { state: "code", text: "y", language: "go" }), "replace");
});

test("typing goes into the markdown source and the code view, nowhere else", () => {
  assert.equal(editable("markdown", true), true);
  assert.equal(editable("code", false), true);
  assert.equal(editable("code", true), true);
  assert.equal(editable("markdown", false), false);
  assert.equal(editable("image", false), false);
  for (const notice of ["none", "loading", "empty", "missing", "unreadable", "unsupported", "large"]) {
    assert.equal(editable(notice, false), false, notice);
    assert.equal(editable(notice, true), false, notice);
  }
});

test("the markdown source's editor wraps long lines in markdown's colors, the code view's does not wrap", () => {
  assert.deepEqual(editorOf("markdown"), { soft_wrap: true, language: "markdown" });
  assert.deepEqual(editorOf("code"), { soft_wrap: false });
  assert.equal(editorOf("image"), null);
  assert.equal(editorOf("missing"), null);
});

test("an svg is drawn as a picture that also has its source; svgz and other images have none", () => {
  assert.equal(imageState("/work/logo.svg", "svg", 900), "svg");
  assert.equal(imageState("/work/LOGO.SVG", "svg", 900), "svg");
  // svgz is compressed: there is no text to show or edit.
  assert.equal(imageState("/work/logo.svgz", "svgz", 900), "image");
  // An svgz file that holds plain svg text is still an svgz to the user.
  assert.equal(imageState("/work/logo.svgz", "svg", 900), "image");
  assert.equal(imageState("/work/shot.png", "png", 900), "image");
  // The source is read as text, so it has the text views' limit.
  assert.equal(imageState("/work/logo.svg", "svg", 1024 * 1024), "svg");
  assert.equal(imageState("/work/logo.svg", "svg", 1024 * 1024 + 1), "image");
});

test("the rendering and source switch is on markdown and svg, nowhere else", () => {
  assert.equal(switchable("markdown"), true);
  assert.equal(switchable("svg"), true);
  for (const state of ["image", "code", "none", "loading", "empty", "missing", "unreadable", "unsupported", "large"]) {
    assert.equal(switchable(state), false, state);
  }
});

test("an svg takes typing in its source only; the picture and other images never do", () => {
  assert.equal(editable("svg", true), true);
  assert.equal(editable("svg", false), false);
  assert.equal(editable("image", true), false);
});

test("an svg's source is edited with XML colors and wraps long lines like the markdown source", () => {
  assert.deepEqual(editorOf("svg"), { soft_wrap: true, language: "xml" });
});

test("a changed svg keeps its source editor and only gets the new text", () => {
  const shown = { state: "svg", text: "<svg/>", path: "data/side-viewer/images/a-6-1.svg", size: null, theme: "#1", editor: {} };
  const next = { state: "svg", text: "<svg />", path: "data/side-viewer/images/a-7-2.svg", size: null, theme: "#1" };
  assert.equal(refreshOf(shown, next), "retext");
  assert.equal(refreshOf(shown, { ...next, theme: "#2" }), "replace");
  assert.equal(refreshOf(shown, { ...shown, editor: undefined }), "keep");
  assert.equal(refreshOf(shown, { ...next, state: "image" }), "replace");
});

test("a file with unsaved edits that is now gone, empty or too large comes back as its view, not a notice", () => {
  const md = viewOf("/work/plan.md", groups);
  for (const state of ["missing", "empty", "large", "unreadable"]) {
    assert.deepEqual(editedContentOf("/work/plan.md", { state }, md, "# plan\n"), { state: "markdown", text: "# plan\n" }, state);
  }
  assert.deepEqual(editedContentOf("/work/main.py", { state: "missing" }, viewOf("/work/main.py", groups), "x = 1\n"),
    { state: "code", text: "x = 1\n", language: "python" });
  assert.deepEqual(editedContentOf("/work/logo.svg", { state: "missing" }, viewOf("/work/logo.svg", groups), "<svg/>"),
    { state: "svg", text: "<svg/>", path: null, size: null });
});

test("an edited text file of no listed extension that turns binary comes back as its code view, not a notice", () => {
  const file = "/work/notes.cfg";
  assert.equal(viewOf(file, groups), null);
  // The viewer's read, as main.js does it: no listed view, no text view for the new bytes.
  const now = probed([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00]);
  const blocker = blockerOf(textViewOf(now), now, file);
  assert.equal(blocker, "unsupported");
  const edits = typed(noEdits(), file, "a = 1\n", "a = 2\n");
  const step = diskRead(edits, file, undefined);
  assert.equal(step.step, "keep");
  // load() passes editedViewOf, the view the edits were made in.
  const content = editedContentOf(file, { state: blocker }, editedViewOf(file, groups), step.edits[file].disk);
  assert.deepEqual(content, { state: "code", text: "a = 1\n", language: null });
  assert.equal(shownText(step.edits, file, content.text), "a = 2\n");
});

test("an edited markdown or code file emptied outside keeps the edits on screen and raises the changed-outside bar", () => {
  for (const [file, before] of [["/work/plan.md", "# plan\n"], ["/work/main.py", "x = 1\n"]]) {
    const found = viewOf(file, groups);
    // The viewer's read of the emptied file, as main.js does it: no blocker, then contentOf.
    assert.equal(blockerOf(found, probe(0)), null, file);
    const read = contentOf(file, "", found);
    const edits = typed(noEdits(), file, before, before + "more\n");
    const step = diskRead(edits, file, "");
    assert.equal(step.step, "keep", file);
    const content = editedContentOf(file, read, found, step.edits[file].disk);
    assert.equal(content.state, found.view, file);
    assert.equal(shownText(step.edits, file, content.text), before + "more\n", file);
    assert.deepEqual(barOf(step.edits, file, translator("ko")), { kind: "conflict", message: "외부에서 바뀌었습니다" }, file);
  }
});

test("an edited svg that grew past the text limit or stopped being svg comes back as its source, other pictures do not", () => {
  const svg = viewOf("/work/logo.svg", groups);
  const grown = { state: "image", path: "/work/logo.svg", size: { width: 10, height: 10 } };
  assert.deepEqual(editedContentOf("/work/logo.svg", grown, svg, "<svg/>"), { state: "svg", text: "<svg/>", path: null, size: null });
  assert.deepEqual(editedContentOf("/work/logo.svg", { state: "unsupported" }, svg, "<svg/>"), { state: "svg", text: "<svg/>", path: null, size: null });
  const png = viewOf("/work/shot.png", groups);
  const picture = { state: "image", path: "/work/shot.png", size: { width: 10, height: 10 } };
  assert.equal(editedContentOf("/work/shot.png", picture, png, "x"), picture);
  assert.deepEqual(editedContentOf("/work/shot.png", { state: "unsupported" }, png, "x"), { state: "unsupported" });
});

test("a read that can be drawn, or a file without edits, keeps the read's own content", () => {
  const md = viewOf("/work/plan.md", groups);
  const read = { state: "markdown", text: "# new\n" };
  assert.equal(editedContentOf("/work/plan.md", read, md, "# plan\n"), read);
  assert.equal(editedContentOf("/work/plan.md", null, md, "# plan\n"), null);
  assert.deepEqual(editedContentOf("/work/plan.md", { state: "missing" }, md, undefined), { state: "missing" });
  assert.deepEqual(editedContentOf("/work/plan.md", { state: "unsupported" }, null, "# plan\n"), { state: "unsupported" });
  assert.deepEqual(editedContentOf("/work/shot.png", { state: "missing" }, viewOf("/work/shot.png", groups), "x"), { state: "missing" });
});

test("only drawn content offers a new tab; a notice offers the default app and Finder alone", () => {
  for (const state of ["markdown", "code", "image", "svg"]) assert.equal(opensInTab(state), true, state);
  for (const state of ["none", "loading", "empty", "missing", "unreadable", "unsupported", "large"]) {
    assert.equal(opensInTab(state), false, state);
  }
});

test("an extensions.json that is not there fails as one that can't be read, not as no list", () => {
  assert.throws(() => groupsOf(null), /extensions\.json/);
  assert.deepEqual(groupsOf('{"markdown":["md"],"image":["png"],"code":["js"]}'), { markdown: ["md"], image: ["png"], code: ["js"] });
});

test("preview code past the preview limit is drawn as rows, and pinned code keeps its editor", () => {
  const P = PREVIEW_BYTES;
  assert.equal(bodyOf("code", P - 1, true), "editor");
  assert.equal(bodyOf("code", P, true), "editor");
  assert.equal(bodyOf("code", P + 1, true), "rows");
  for (const bytes of [P - 1, P, P + 1]) assert.equal(bodyOf("code", bytes, false), "editor", String(bytes));
});

test("pinned code past the color limit gets an editor without colors; a preview of it is rows", () => {
  const C = COLOR_BYTES;
  assert.equal(bodyOf("code", C, false), "editor");
  assert.equal(bodyOf("code", C + 1, false), "plain-editor");
  assert.equal(bodyOf("code", C + 1, true), "rows");
});

test("the limits sit at 15 KB for a preview and 100 KB for colors", () => {
  assert.equal(bodyOf("code", 15360, true), "editor");
  assert.equal(bodyOf("code", 15361, true), "rows");
  assert.equal(bodyOf("code", 102400, false), "editor");
  assert.equal(bodyOf("code", 102401, false), "plain-editor");
});

test("long unbroken words in JavaScript count as the code that takes as long to color", () => {
  const bodies = (text, language = "javascript") => [true, false].map((preview) => bodyOf("code", colorBytesOf(text, text.length, language), preview));
  const lines = (count, line) => Array(count).fill(line).join("\n");
  // 99 KB of 1,000-character words takes some 15 seconds, 3 KB of them half a second.
  assert.deepEqual(bodies(lines(99, "x".repeat(1000))), ["rows", "plain-editor"]);
  assert.deepEqual(bodies(lines(4, `const a = "${"0a1B_$".repeat(170)}";`)), ["rows", "plain-editor"]);
  assert.deepEqual(bodies(lines(20, "가".repeat(500))), ["rows", "plain-editor"], "a word of any script");
  // One such word is one short stop, however long it is.
  assert.deepEqual(bodies(`const a = "${"f".repeat(50000)}";`)[1], "editor");
  // Ordinary code, and words broken by other characters, count as their size, in long lines too.
  for (const line of ["const a1=f(b,\"cc\",[1,2]);", "identifier-".repeat(100), "aB3/".repeat(250), "x".repeat(60)]) {
    const text = lines(5, line);
    assert.equal(colorBytesOf(text, text.length, "javascript"), text.length, line.slice(0, 20));
  }
  // An HTML page's scripts are JavaScript; the page around them isn't.
  const words = lines(10, "x".repeat(1000));
  assert.deepEqual(bodies(`<p>a</p><script type="module">${words}</script><p>b</p>`, "html"), ["rows", "plain-editor"]);
  assert.deepEqual(bodies(`<script>a()</script><p>${words}</p>`, "html"), ["editor", "editor"]);
  // Only JavaScript's coloring is slow in them, and past the color limit the size is enough.
  for (const language of ["json", "python", "yaml", null]) assert.deepEqual(bodies(lines(10, "x".repeat(1000)), language), ["editor", "editor"], String(language));
  assert.equal(colorBytesOf("x".repeat(COLOR_BYTES + 1), COLOR_BYTES + 1, "javascript"), COLOR_BYTES + 1);
  assert.ok(colorBytesOf("x".repeat(COLOR_BYTES + 1), COLOR_BYTES + 1, "js", 400000) > COLOR_BYTES + 1, "up to the limit it is asked for");
});

test("the sources keep their editor at any size, and states without one have no body choice", () => {
  for (const state of ["markdown", "svg"]) {
    assert.equal(bodyOf(state, 900 * 1024, true), "editor", state);
    assert.equal(bodyOf(state, 900 * 1024, false), "editor", state);
  }
  for (const state of ["image", "none", "loading", "missing", "large"]) assert.equal(bodyOf(state, 10, true), null, state);
});

test("a body choice refuses a size or a preview flag it can't read", () => {
  for (const bytes of [-1, 1.5, NaN, "10", null, undefined]) assert.throws(() => bodyOf("code", bytes, true), /bodyOf: bytes/);
  for (const preview of ["yes", 1, null, undefined]) assert.throws(() => bodyOf("code", 10, preview), /bodyOf: preview/);
});

test("an editor is reused only for the same language, colors, wrapping, font and readonly", () => {
  const syntax = { keyword: "#ff0000", string: "#00ff00" };
  const js = lookOf({ value: "a", soft_wrap: false, language: "javascript", syntax, font_family: "Mono", readonly: false });
  assert.deepEqual(js, { language: "javascript", theme: "#ff0000 #00ff00", wrap: false, font: "Mono", readonly: false });
  assert.equal(reusable(js, lookOf({ value: "other text", soft_wrap: false, language: "javascript", syntax, font_family: "Mono", readonly: false })), true);
  assert.equal(reusable(js, { ...js, language: "python" }), false);
  assert.equal(reusable(js, { ...js, theme: "#ff0000 #0000ff" }), false);
  assert.equal(reusable(js, { ...js, wrap: true }), false);
  assert.equal(reusable(js, { ...js, font: null }), false);
  assert.equal(reusable(js, { ...js, readonly: true }), false);
  assert.equal(reusable(null, js), false);
  // Plain text and a language the editor is not given are one look; xml code and an svg's source are not.
  assert.deepEqual(lookOf({ soft_wrap: false, syntax }), { language: null, theme: "#ff0000 #00ff00", wrap: false, font: null, readonly: false });
  assert.equal(reusable(lookOf({ soft_wrap: false, language: "xml", syntax }), lookOf({ soft_wrap: true, language: "xml", syntax })), false);
});

test("a pane makes a view for its active tab only, and drops the views of closed tabs", () => {
  const tabs = [{ id: 1, file: "/a.js", pinned: true }, { id: 2, file: "/b.js", pinned: true }, { id: 3, file: "/c.js", pinned: false }];
  // Tabs brought back after a restart: only the active one gets a view.
  assert.deepEqual(viewPlan({ tabs, active: 2, next: 4 }, []), { make: 2, drop: [] });
  assert.deepEqual(viewPlan({ tabs, active: 2, next: 4 }, [2]), { make: null, drop: [] });
  // The preview tab reused for another file under a new id: the old id's view goes.
  const reused = [tabs[0], tabs[1], { id: 4, file: "/d.js", pinned: false }];
  assert.deepEqual(viewPlan({ tabs: reused, active: 4, next: 5 }, [1, 3]), { make: 4, drop: [3] });
  assert.deepEqual(viewPlan({ tabs: [], active: null, next: 5 }, [1, 4]), { make: null, drop: [1, 4] });
});
