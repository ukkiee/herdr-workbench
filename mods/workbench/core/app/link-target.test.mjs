// node --test: what a cmd-click on a terminal link opens. Which conversation it opens beside,
// which file a link names, and that mod.json's link rule takes every file path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linkOpening, wantsHome, uriHost, linkFile, clickOutcome, opensElsewhere, passNotice, placeOf, LINK_PATTERN } from "./link-target.js";
import { openingOf } from "./request.js";

const groups = JSON.parse(readFileSync(new URL("../../extensions.json", import.meta.url), "utf8"));
const mod = JSON.parse(readFileSync(new URL("../../mod.json", import.meta.url), "utf8"));
const HOME = "/home/me";
const CWD = "/home/me/work/app";
const target = (link, cwd = CWD, home = HOME) => linkFile({ link: { kind: "file", path: null, ...link }, cwd, home, groups });
const file = (link, cwd, home) => target(link, cwd, home).file ?? null;

const PANES = [
  { pane: "linux/p1", tab: "linux/t5", terminal: "linux/t6" },
  { pane: "p1", tab: "t1", terminal: "t9" },
  { pane: "linux/p7", tab: "linux/t2", terminal: "linux/t3" },
];

test("the clicked pane is the conversation, with its space value", () => {
  assert.deepEqual(linkOpening({ pane: "p1", machine: null, space: "s1" }, PANES), { conversation: "p1", space: "s1" });
});

test("a remote pane is found under its machine prefix, whichever form the click gives", () => {
  const expected = { conversation: "linux/p7", space: "s2" };
  assert.deepEqual(linkOpening({ pane: "linux/p7", machine: "linux", space: "linux/s2" }, PANES), expected);
  assert.deepEqual(linkOpening({ pane: "p7", machine: "linux", space: "s2" }, PANES), expected);
});

test("a local pane is never taken for a remote one with the same id, listed first", () => {
  assert.deepEqual(linkOpening({ pane: "p1", machine: null, space: "s1" }, PANES), { conversation: "p1", space: "s1" });
  assert.deepEqual(linkOpening({ pane: "p7", machine: null, space: "s1" }, PANES), { conversation: null, space: "s1" });
});

test("a click from no listed pane (a layout's terminal block) keeps only the space", () => {
  assert.deepEqual(linkOpening({ pane: null, machine: null, space: "s1" }, PANES), { conversation: null, space: "s1" });
  assert.deepEqual(linkOpening({ pane: "p404", machine: null, space: "s1" }, PANES), { conversation: null, space: "s1" });
});

test("a click with no space passes on", () => {
  assert.equal(linkOpening({ pane: "p1", machine: null, space: null }, PANES), null);
  assert.equal(linkOpening(null, PANES), null);
});

test("a path Herdr resolved opens as it is", () => {
  assert.equal(file({ raw: "docs/plan.md:12", path: "/Users/me/app/docs/plan.md" }), "/Users/me/app/docs/plan.md");
});

test("a resolved path the viewer cannot show passes on", () => {
  assert.equal(file({ raw: "fix.diff", path: "/Users/me/fix.diff" }), null);
  assert.equal(file({ raw: "Makefile", path: "/Users/me/Makefile" }), null);
});

test("raw text is a path as it stands, with a line number, backticks or punctuation", () => {
  assert.equal(file({ raw: "/srv/app/README.md" }), "/srv/app/README.md");
  assert.equal(file({ raw: "docs/plan.md:12:3" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "docs/plan.md:12-20" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "`src/main.ts`" }), `${CWD}/src/main.ts`);
  assert.equal(file({ raw: "../other/a.json," }), "/home/me/work/other/a.json");
  assert.equal(file({ raw: "~/notes/todo.md" }), "/home/me/notes/todo.md");
  assert.equal(file({ raw: "c.json:3" }), `${CWD}/c.json`);
});

test("words Herdr hands over after a space fall away", () => {
  assert.equal(file({ raw: ".scratch/review/pr-draft.md 파일." }), `${CWD}/.scratch/review/pr-draft.md`);
  assert.equal(file({ raw: "docs/plan.md 를" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "docs/plan.md:12 에서" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "`src/main.ts` 파일." }), `${CWD}/src/main.ts`);
  assert.equal(file({ raw: "docs/plan.md를 보세요" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "docs/my notes.md" }), null);
});

test("a particle stuck to a path's end falls away, with what follows it", () => {
  assert.equal(file({ raw: "docs/plan.md를" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "/srv/app/README.md에서." }), "/srv/app/README.md");
  assert.equal(file({ raw: "docs/plan.md:12에서" }), `${CWD}/docs/plan.md`);
  assert.equal(file({ raw: "`src/main.ts`를" }), `${CWD}/src/main.ts`);
  assert.equal(
    file({ raw: "/var/folders/4t/T/review-context-2026-12-07.md에 정리해서 넘겼어요." }),
    "/var/folders/4t/T/review-context-2026-12-07.md",
  );
});

test("ASCII letters or digits stuck to a path's end make it no path", () => {
  assert.equal(file({ raw: "docs/plan.mdx2" }), null);
  assert.equal(file({ raw: "docs/plan.md-v2" }), null);
  assert.equal(file({ raw: "docs/plan.md_old" }), null);
});

test("the shortest path is not taken when more extension follows", () => {
  assert.equal(file({ raw: "docs/a.md.bak" }), null);
  assert.equal(file({ raw: "dist/app.min.js" }), `${CWD}/dist/app.min.js`);
});

test("raw text that needs a folder or home it does not have passes on", () => {
  assert.equal(file({ raw: "docs/plan.md" }, null), null);
  assert.equal(file({ raw: "~/notes/todo.md" }, CWD, null), null);
});

test("a file URI with no host, or localhost, gives its decoded path, in any spelling", () => {
  assert.equal(file({ raw: "file:///home/me/My%20Docs/a.md" }), "/home/me/My Docs/a.md");
  assert.equal(file({ raw: "file://localhost/home/me/b.png" }), "/home/me/b.png");
  assert.equal(file({ raw: "FILE://LOCALHOST/home/me/b.png" }), "/home/me/b.png");
  assert.equal(file({ raw: "file:/home/me/b.png" }), "/home/me/b.png");
  assert.equal(file({ raw: "file:///home/me/%E0%A4%A.md" }), null);
});

test("a file URI naming a host opens only when it is the terminal's machine", () => {
  const named = (host) => linkFile({ link: { kind: "file", raw: "file://Build-Box/home/me/b.md", path: null }, cwd: CWD, home: HOME, host, groups }).file ?? null;
  assert.equal(named("build-box"), "/home/me/b.md");
  assert.equal(named("other"), null);
  assert.equal(named(null), null);
});

test("only a raw file URI naming a host other than localhost asks for the host name", () => {
  assert.equal(uriHost({ raw: "file://Build-Box/a.md", path: null }), "Build-Box");
  assert.equal(uriHost({ raw: "file://localhost/a.md", path: null }), null);
  assert.equal(uriHost({ raw: "file:///a.md", path: null }), null);
  assert.equal(uriHost({ raw: "file://Build-Box/a.md", path: "/a.md" }), null);
  assert.equal(uriHost({ raw: "docs/a.md", path: null }), null);
});

test("a URL link is not a file", () => {
  assert.equal(linkFile({ link: { kind: "url", raw: "https://x.dev/a.md", url: "https://x.dev/a.md" }, cwd: CWD, home: HOME, groups }).file, undefined);
});

test("a click that opens no file says why, with the path it read", () => {
  assert.deepEqual(target({ raw: "docs/plan.md-v2 를" }), { reason: "noPath", path: "docs/plan.md-v2" });
  assert.deepEqual(target({ raw: "docs/plan.md" }, null), { reason: "noFolder", path: "docs/plan.md" });
  assert.deepEqual(target({ raw: "~/notes/todo.md" }, CWD, null), { reason: "noFolder", path: "~/notes/todo.md" });
  assert.deepEqual(target({ raw: "file://Build-Box/home/me/b.md" }), { reason: "otherHost", path: "file://Build-Box/home/me/b.md", host: "Build-Box" });
  assert.deepEqual(target({ raw: "docs/a.md.bak에" }), { reason: "unshown", path: `${CWD}/docs/a.md.bak` });
  assert.deepEqual(target({ raw: "fix.diff", path: "/Users/me/fix.diff" }), { reason: "unshown", path: "/Users/me/fix.diff" });
});

// readProbe's answer for a readable file holding `head` and nothing more.
const probed = (head) => ({ found: true, readable: true, bytes: head.length, modified: 1, head });

test("a path that is not on the machine passes as missing, whatever its kind", () => {
  assert.deepEqual(clickOutcome({ file: "/a/plan.md" }, { there: true }), { file: "/a/plan.md" });
  assert.deepEqual(clickOutcome({ file: "/a/plan.md" }, { there: false }), { reason: "missing", path: "/a/plan.md" });
  assert.deepEqual(clickOutcome({ reason: "unshown", path: "/a/index.sub" }, { probe: { found: false } }), { reason: "missing", path: "/a/index.sub" });
  assert.deepEqual(clickOutcome({ reason: "noPath", path: "plan.md-v2" }, {}), { reason: "noPath", path: "plan.md-v2" });
});

test("a file with no listed extension opens when its first bytes are text, and passes as unshown when not", () => {
  const php = [...new TextEncoder().encode("<?if(!$site->isPartnerSite()){?> 도움말\n")];
  assert.deepEqual(clickOutcome({ reason: "unshown", path: "/a/index.sub" }, { probe: probed(php) }), { file: "/a/index.sub" });
  const pdf = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3];
  assert.deepEqual(clickOutcome({ reason: "unshown", path: "/a/report.pdf" }, { probe: probed(pdf) }), { reason: "unshown", path: "/a/report.pdf" });
  // A folder is there, but the probe reads no bytes of it.
  assert.deepEqual(clickOutcome({ reason: "unshown", path: "/a/docs" }, { probe: { found: true, readable: false } }), { reason: "unshown", path: "/a/docs" });
});

test("only a click nothing else will open gets a notice", () => {
  const resolvedHere = { kind: "file", raw: "a.md.bak", path: "/Users/me/a.md.bak" };
  const unresolved = { kind: "file", raw: "a.md에", path: null };
  // Herdr opens a path it resolved on this Mac in its default app.
  assert.equal(opensElsewhere({ link: resolvedHere, machine: null, handlers: ["workbench"] }), true);
  assert.equal(opensElsewhere({ link: unresolved, machine: null, handlers: ["workbench"] }), false);
  // In a remote space Herdr opens nothing.
  assert.equal(opensElsewhere({ link: resolvedHere, machine: "linux", handlers: ["workbench"] }), false);
  // A later link handler may take it; an earlier one already passed.
  assert.equal(opensElsewhere({ link: unresolved, machine: "linux", handlers: ["workbench", "other"] }), true);
  assert.equal(opensElsewhere({ link: unresolved, machine: null, handlers: ["other", "workbench"] }), false);
  assert.equal(opensElsewhere({ link: unresolved, machine: null, handlers: null }), false);
});

test("each reason a click passes has its own notice, with the path or Herdr's words", () => {
  const tr = (key, args) => (args ? `${key} ${JSON.stringify(args)}` : key);
  const warn = (title, body) => (body === undefined ? { title, level: "warning" } : { title, body, level: "warning" });
  assert.deepEqual(passNotice({ reason: "noPath", path: "plan.md-v2" }, tr), warn("alerts.noPathTitle", 'alerts.noPathBody {"word":"plan.md-v2"}'));
  assert.deepEqual(passNotice({ reason: "noFolder", path: "docs/a.md" }, tr), warn("alerts.openFailedTitle", 'alerts.noFolder {"path":"docs/a.md"}'));
  assert.deepEqual(passNotice({ reason: "otherHost", path: "file://box/a.md", host: "box" }, tr), warn("alerts.openFailedTitle", 'alerts.otherHost {"host":"box","path":"file://box/a.md"}'));
  assert.deepEqual(passNotice({ reason: "unshown", path: "/a/b.md.bak" }, tr), warn("alerts.unshown", "/a/b.md.bak"));
  assert.deepEqual(passNotice({ reason: "missing", path: "/a/plan.md" }, tr), warn("alerts.missing", "/a/plan.md"));
  assert.deepEqual(passNotice({ reason: "missing", path: "/a/plan.md", machine: "linux" }, tr), warn("alerts.missingOn {\"machine\":\"linux\"}", "/a/plan.md"));
  assert.deepEqual(passNotice({ reason: "unreachable", machine: "linux" }, tr), warn('alerts.unreachable {"machine":"linux"}'));
  assert.deepEqual(passNotice({ reason: "windows", machine: "win" }, tr), warn("body.windows"));
  assert.deepEqual(passNotice({ reason: "popup", error: new Error("overlay refused") }, tr), warn("alerts.popupFailedTitle", "overlay refused"));
  assert.deepEqual(passNotice({ reason: "failed", error: new Error("bad json\nat line 2") }, tr), warn("alerts.openFailedTitle", "bad json"));
  assert.deepEqual(passNotice({ reason: "failed", error: null }, tr), warn("alerts.openFailedTitle"));
  assert.throws(() => passNotice({ reason: "nope" }, tr), /nope/);
  assert.throws(() => passNotice({ reason: "missing", path: "/a" }), /translator/);
});

test("only an unresolved ~ path asks for the home", () => {
  assert.equal(wantsHome({ raw: "~/a.md", path: null }), true);
  assert.equal(wantsHome({ raw: "~/a.md", path: "/Users/me/a.md" }), false);
  assert.equal(wantsHome({ raw: "docs/a.md", path: null }), false);
});

test("mod.json's link rule takes every file path, so the handler decides what opens", () => {
  const rules = mod.link_handlers;
  assert.equal(rules.length, 1);
  assert.equal(rules[0].kind, "file");
  assert.equal(rules[0].pattern, LINK_PATTERN);
  // A Rust regex and a JS one read this pattern the same way.
  const rule = new RegExp(LINK_PATTERN);
  for (const path of ["/a/b.md", "html/site/admin/design/index.sub:417", "/a/b.diff", "src/Makefile", "docs/adr/", "/a/도움말.cls"]) {
    assert.ok(rule.test(path), path);
  }
});

// Herdr reads the line and column after a plain path ("src/app.ts:42:7") into link.line and
// link.column (herdr.d.ts LinkClick).
test("a click keeps the line and column Herdr read after the path, for the cursor", () => {
  const link = { kind: "file", raw: "src/app.ts:42:7", path: "/home/me/work/app/src/app.ts", line: 42, column: 7 };
  assert.deepEqual(placeOf(link), { line: 42, column: 7 });
  assert.deepEqual(placeOf({ ...link, column: undefined }), { line: 42, column: null });
  assert.deepEqual(placeOf({ kind: "file", raw: "src/app.ts", path: "/home/me/work/app/src/app.ts" }), { line: null, column: null });
  // A link Herdr could not resolve still has its place.
  assert.deepEqual(placeOf({ kind: "file", raw: "~/notes.md:3", path: null, line: 3 }), { line: 3, column: null });
});

test("a line or column that is no whole number of 1 or more is left out, and the file still opens", () => {
  for (const bad of [0, -1, 2.5, "42", null, NaN]) {
    assert.deepEqual(placeOf({ kind: "file", raw: "a.ts", path: "/a.ts", line: bad, column: 7 }), { line: null, column: null }, `line ${String(bad)}`);
    assert.deepEqual(placeOf({ kind: "file", raw: "a.ts", path: "/a.ts", line: 4, column: bad }), { line: 4, column: null }, `column ${String(bad)}`);
  }
  assert.deepEqual(placeOf(null), { line: null, column: null });
});

test("every place a click gives is one the editor pane's request takes", () => {
  for (const link of [{ line: 42, column: 7 }, { line: 1 }, {}, { line: 0, column: 3 }, { line: 9, column: -2 }]) {
    const place = placeOf({ kind: "file", raw: "a.ts", path: "/a.ts", ...link });
    assert.deepEqual(openingOf({ how: "preview", ...place }), { how: "preview", ...place }, JSON.stringify(link));
  }
});
