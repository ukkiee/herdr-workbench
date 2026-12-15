// Draws a long markdown document the way the viewer does, an editor pane's row of 50 file
// tabs, and code rows painting the find bar's matches, in Herdr's own script engine
// (`herdr-app check`), and fails when a render() comes near the 50 ms Herdr allows one
// (RECIPE.md, Watch out). It draws the viewer's column, the largest chunk, the tab row, the
// rows, one long row at its left and right ends and rows of tabs scrolled right, each a few
// times, the Status bar with its items, the System popup with its cells and the Settings popup with
// its rows, and passes while every draw stays under LIMIT_MS.
//   bun tools/render-budget.mjs [mod-dir]      (node works too)
// mod-dir defaults to mods/workbench; pass another copy to measure it instead.
// LIMIT_MS (default 25) is the most one draw may take. Needs herdr-app on PATH.
//
// The check runs on a temporary copy of the mod: its main.js is replaced by a harness that
// throws "[budget] N ms, M chunks" (or "M tabs", "M items") from render(), the only way to get a number out of
// `herdr-app check`. A render() Herdr stops reads as "interrupted" and fails outright.
import { tempDir } from "./temp-dir.mjs";
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const mod = resolve(process.argv[2] ?? join(root, "mods/workbench"));
const limit = limitOf(process.env.LIMIT_MS);
const runs = 3;

// Unset or empty means 25. Anything but a positive whole number is refused before any draw:
// Number() would read "" as 0, and "Infinity", "1.5" or "1e2" as limits no one meant.
function limitOf(text) {
  if (text === undefined || text === "") return 25;
  if (!/^[1-9][0-9]*$/.test(text) || !Number.isSafeInteger(Number(text))) return null;
  return Number(text);
}

// Writes a new plain file in place of whatever is at path, so a link copied from the source
// cannot carry the write back to the file it points at.
function writeFresh(path, text) {
  rmSync(path, { force: true });
  writeFileSync(path, text, { flag: "wx" });
}

// The samples, sixteen times over: about 67 KB, three times the longest document seen stopped.
function fixture() {
  const samples = join(root, "docs/samples");
  const one = ["markdown-sample.md", "markdown-sample.en.md", "code-sample.md"]
    .map((name) => readFileSync(join(samples, name), "utf8")).join("\n\n");
  const text = Array.from({ length: 16 }, () => one).join("\n\n");
  return `export const DOC = ${JSON.stringify(text)};\nexport const FILE = "/tmp/budget/long.md";\n`;
}

const harness = (part) => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { renderMarkdown, renderChunk } from "./adapters/in/viewer/markdown-view.js";
import { MarkdownDocument } from "./adapters/in/viewer/markdown-document.js";
import { sizeOf, parseMemo, parsedOf } from "./adapters/in/logic/markdown-chunks.js";
import { CodeCards } from "./adapters/in/viewer/code-card.js";
import { translator } from "./core/i18n/i18n.js";
import { DOC, FILE } from "./budget-fixture.js";

const WANT = { file: FILE, text: DOC, generation: 1, cards: 0, lang: "en" };

export default class Budget extends View {
  init(_props, cx) {
    const memo = parseMemo();
    this.document = new MarkdownDocument({ parse: (text) => parsedOf(memo, text), draw: () => null, ring: () => null });
    this.document.sync(WANT, cx);
    this.cards = new CodeCards();
  }

  render() {
    const t = theme();
    const tr = translator("en");
    const size = (part) => part.blocks.reduce((sum, block) => sum + sizeOf(block), 0);
    const largest = this.document.parts.reduce((a, b) => (size(b) > size(a) ? b : a));
    const images = { of: () => ({ state: "loading" }), room: () => null, setRoom: () => {} };
    const start = Date.now();
    if ("${part}" === "column") {
      const shown = this.document.shown(FILE);
      renderMarkdown(t, { file: FILE, empty: false, chunks: shown.views, doc: shown.doc, generation: shown.generation, onLink: () => {}, tr });
    } else {
      renderChunk(t, {
        blocks: largest.blocks, start: largest.start, doc: this.document.doc, generation: 1, onLink: () => {},
        takeCard: this.cards.drawing(largest.from), images, onTerminal: () => {}, onCheckbox: () => {}, tr,
        onBlockSize: () => {},
      });
    }
    throw new Error(\`[budget] \${Date.now() - start} ms, \${this.document.views.length} chunks\`);
  }
}
`;

// 50 tabs as a pane holds them: ten files share the name index.ts in folders that differ only
// three levels up, so their titles take long hints; one preview tab, some unsaved, and the
// last one active, so the row is asked to bring it into sight.
const TABS = 50;

const tabsHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { newStrip, renderTabStrip } from "./adapters/in/viewer/tab-strip.js";
import { translator } from "./core/i18n/i18n.js";

const files = [];
for (let i = 0; i < ${TABS}; i++) {
  files.push(i % 5 === 0 ? \`/Users/me/work/app/packages/p\${i}/src/lib/index.ts\` : \`/Users/me/work/app/src/components/part-\${i}/Widget\${i}.tsx\`);
}
const TABS = files.map((file, i) => ({ id: i + 1, file, pinned: i !== 3, unsaved: i % 7 === 0 }));

export default class Budget extends View {
  init() {
    this.strip = newStrip();
  }

  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    renderTabStrip(t, this.strip, { tabs: TABS, active: TABS.length, onPress: () => {}, onClose: () => {} }, tr);
    throw new Error(\`[budget] \${Date.now() - start} ms, \${TABS.length} tabs\`);
  }
}
`;

// About 1 MB of code rows (code-rows.js) under a one-letter query: every other character of
// the lines in view is a match, the most paints a draw can be asked for, and the bar's
// 10,000 matches are found as the find bar finds them. The colors of the rows in view are
// worked out first, as they are once the paint has gone past them.
// "long-row" is one line of a tab and 399,999 letters under the regex .+, one match as long as
// the line, drawn at the left edge and scrolled to the right end: a match's paint may only cost
// the columns in view, wherever the view is.
// "tab-rows" is 86 rows in a taller view, scrolled 1,200 columns right under the regex a: eight
// rows of 879 matches followed by 27,000 tabs, all left of the view, then 78 rows of 305 tabs
// and 38 matches in view. The matches left of the view may cost nothing. Its colors are not
// worked out, so the draw is the find's paint over plain rows: with colors, the Hangul in view
// draws those 78 rows a piece at a time (code-rows.js painted), which costs about as much as
// this limit without any find (docs/design.md section 7).
const rowsHarness = (part = "rows") => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { CodeRows } from "./adapters/in/shared/code-rows.js";
import { paintSome } from "./adapters/in/logic/diff-syntax.js";
import { markShares, MATCH_LIMIT } from "./adapters/in/logic/find.js";
import { queryOf, matchesFrom } from "./core/domain/find-query.js";

export default class Budget extends View {
  init() {
    const tabRows = "${part}" === "tab-rows";
    const long = "${part}".startsWith("long-row");
    const text = tabRows
      ? ("a".repeat(879) + "\\t".repeat(27000) + "\\n").repeat(8) + ("\\t".repeat(305) + "한 " + "a=1; ".repeat(38) + "\\n").repeat(78)
      : long ? \`\\t\${"a".repeat(399999)}\` : Array.from({ length: 4000 }, (_, i) => \`\\tconst b\${i} = \${"b ".repeat(120)};\`).join("\\n");
    this.rows = new CodeRows("budget-rows", this);
    this.rows.show(text, "/tmp/budget/dense.js");
    for (let k = 0; !tabRows && k < 6 && !this.rows.paint.done; k++) paintSome(this.rows.paint);
    const query = long ? queryOf({ text: ".+", matchCase: false, words: false, regex: true })
      : queryOf({ text: tabRows ? "a" : "b", matchCase: false, words: false, regex: tabRows });
    this.matches = matchesFrom(this.rows.source, query, { limit: MATCH_LIMIT }).matches;
    Object.assign(this.rows.list, tabRows ? { height: 1720, fit: 86 } : { height: 1200, fit: 60 });
    this.rows.width = 1600;
    const at = long || tabRows ? 0 : 5;
    this.rows.showFound(this.matches, at);
    if ("${part}" === "long-row-right") this.rows.left = this.rows.maxLeft();
    if (tabRows) this.rows.left = 1200;
    this.marks = markShares(this.rows.source, this.matches, at);
  }

  render(cx) {
    const t = theme();
    const colors = { match: "#ffff0059", current: "#0000ff99", tick: "#ffff00cc", currentTick: "#0000ffff" };
    const start = Date.now();
    this.rows.render(t, cx, { ...this.marks, colors });
    throw new Error(\`[budget] \${Date.now() - start} ms, \${this.matches.length} matches\`);
  }
}
`;

// The Status bar with every item it can show drawn, each with a value and a meter, two of them
// in their warning colors.
const statusHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { statusBarElement } from "./adapters/in/panels/view-status-bar.js";
import { faceOf } from "./adapters/in/logic/status-face.js";
import { translator } from "./core/i18n/i18n.js";

const GiB = 2 ** 30;
const ITEMS = [
  { id: "cpu", section: "system", state: "shown", value: { used: 0.91 } },
  { id: "memory", section: "system", state: "shown", value: { used: 41 * GiB, total: 48 * GiB } },
  { id: "pressure", section: "system", state: "shown", value: { level: "warning", swapUsed: 15 * GiB, swapTotal: 16 * GiB } },
  { id: "disk", section: "system", state: "stale", value: { used: 0.76, free: 222 * GiB, total: 926 * GiB }, age: 70000 },
];

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const faces = ITEMS.map((item) => ({ section: item.section, face: faceOf(item, tr) }));
    statusBarElement(t, faces, "JetBrains Mono");
    throw new Error(\`[budget] \${Date.now() - start} ms, \${faces.length} items\`);
  }
}
`;

// The System popup with every cell it can show, the CPU and memory cells charting a full history,
// one in its warning color and one stale.
const systemPopupHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { systemPopupElement } from "./adapters/in/dialogs/view-system-popup.js";
import { systemCells } from "./adapters/in/logic/system-cells.js";
import { SERIES } from "./core/app/status-read.js";
import { translator } from "./core/i18n/i18n.js";

const GiB = 2 ** 30;
const ITEMS = [
  { id: "cpu", section: "system", state: "shown", value: { used: 0.91 } },
  { id: "memory", section: "system", state: "shown", value: { used: 41 * GiB, total: 48 * GiB } },
  { id: "pressure", section: "system", state: "shown", value: { level: "warning", swapUsed: 15 * GiB, swapTotal: 16 * GiB } },
  { id: "disk", section: "system", state: "stale", value: { used: 0.76, free: 222 * GiB, total: 926 * GiB }, age: 70000 },
];
const HISTORY = Array.from({ length: SERIES }, (_, i) => (i % 10) / 10);

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const model = systemCells(ITEMS, { cpu: HISTORY, memory: HISTORY }, tr, 48 * GiB);
    systemPopupElement(t, model, "JetBrains Mono", tr);
    throw new Error(\`[budget] \${Date.now() - start} ms, \${model.cells.length} items\`);
  }
}
`;

// The Settings popup with every Section listed, the most it can hold: every item of the table,
// two of them off, one with its reason line, and both notes.
const statusSettingsHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { statusSettingsElement } from "./adapters/in/dialogs/view-status-settings.js";
import { settingsModel } from "./adapters/in/logic/status-settings-rows.js";
import { STATUS_ITEMS, SECTIONS } from "./core/domain/status-items.js";
import { translator } from "./core/i18n/i18n.js";

const ITEMS = STATUS_ITEMS.map((item) => ({ id: item.id, section: item.section, state: "none",
  ...(item.id === "pr" ? { why: { key: "status.settings.saveFailed", args: { err: "no pull request" } } } : {}) }));
const CHOICES = { cpu: false, version: false };

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const model = settingsModel(ITEMS, CHOICES, tr, SECTIONS);
    const notes = [tr("status.settings.broken", { file: "/app/workbench/settings.json" }), tr("status.settings.saveFailed", { err: "denied" })];
    statusSettingsElement(t, model, notes, () => {});
    throw new Error(\`[budget] \${Date.now() - start} ms, \${ITEMS.length} items\`);
  }
}
`;

const HARNESSES = {
  "status-bar": statusHarness,
  "system-popup": systemPopupHarness,
  "status-settings": statusSettingsHarness,
  tabs: tabsHarness, rows: rowsHarness, "long-row": () => rowsHarness("long-row"), "long-row-right": () => rowsHarness("long-row-right"),
  "tab-rows": () => rowsHarness("tab-rows"),
};

// Returns true when every draw of the part stays within the limit; stops at the first
// draw that is interrupted or prints no budget line.
function measure(probe, part) {
  writeFresh(join(probe, "main.js"), HARNESSES[part]?.() ?? harness(part));
  let worst = 0;
  let count = "";
  for (let i = 0; i < runs; i++) {
    const r = spawnSync("herdr-app", ["check", probe], { encoding: "utf8", timeout: 120000 });
    if (r.error) throw r.error;
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    const found = out.match(/\[budget\] (\d+) ms, (\d+ (?:chunks|tabs|matches|items))/);
    if (!found) {
      if (out.includes("interrupted")) console.error(`${part}: render() was stopped (interrupted)`);
      else console.error(`${part}: unexpected check output:\n${out.trimEnd()}`);
      return false;
    }
    worst = Math.max(worst, Number(found[1]));
    count = found[2];
  }
  console.log(`${part}: at most ${worst} ms over ${runs} draws (${count}; limit ${limit} ms)`);
  return worst <= limit;
}

function run() {
  const work = tempDir("render-budget-");
  try {
    const probe = join(work, "workbench");
    // The copy follows every link, mod-dir itself included: cpSync keeps links by default, and a
    // kept link would send the harness and fixture writes into the source.
    cpSync(realpathSync(mod), probe, { recursive: true, dereference: true });
    writeFresh(join(probe, "budget-fixture.js"), fixture());
    return measure(probe, "column") && measure(probe, "chunk") && measure(probe, "tabs") && measure(probe, "rows")
      && measure(probe, "long-row") && measure(probe, "long-row-right") && measure(probe, "tab-rows")
      && measure(probe, "status-bar") && measure(probe, "system-popup") && measure(probe, "status-settings");
  } catch (error) {
    if (error.code === "ENOENT" && error.path === "herdr-app") console.error("herdr-app is not on PATH");
    else console.error(error);
    return false;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// exitCode, not exit(): a piped stdout on macOS is written asynchronously and exit() can cut it.
if (limit === null) {
  console.error(`LIMIT_MS must be a positive whole number of milliseconds, got ${JSON.stringify(process.env.LIMIT_MS)}`);
  process.exitCode = 2;
} else {
  process.exitCode = run() ? 0 : 1;
}
