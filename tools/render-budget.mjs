// Draws a long markdown document the way the viewer does, an editor pane's row of 50 file
// tabs, and code rows painting the find bar's matches, in Herdr's own script engine
// (`herdr-app check`), and fails when a render() comes near the 50 ms Herdr allows one
// (RECIPE.md, Watch out). It draws the viewer's column, the largest chunk, the tab row, the
// rows, one long row at its left and right ends and rows of tabs scrolled right, each a few
// times, the Status bar with its items for a Claude Code session, a Codex session and a Claude
// Code session on another machine and with the faces it keeps drawn after a move of the focus, the System popup with its cells, the PR popup
// with 200 pull requests and its Blockers view, the Settings popup with its rows, the Diff popup
// with a diff as long as it gets, and the Commit panel with 2,000 files marked as read or changed
// since, and passes while every draw stays under LIMIT_MS.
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
// "change-rows" is those rows under the query const, a match on every line, with 500 change
// marks beside them, one per slice of the height (find.js MARK_SLICES), under the 501 find
// marks (500 slices and the current match's).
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
import { changeMarks } from "./adapters/in/logic/change-marks.js";
import { queryOf, matchesFrom } from "./core/domain/find-query.js";

const KINDS = ["modified", "added", "whitespace", "deleted"];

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
      : queryOf({ text: tabRows ? "a" : "${part}" === "change-rows" ? "const" : "b", matchCase: false, words: false, regex: tabRows });
    this.matches = matchesFrom(this.rows.source, query, { limit: MATCH_LIMIT }).matches;
    Object.assign(this.rows.list, tabRows ? { height: 1720, fit: 86 } : { height: 1200, fit: 60 });
    this.rows.width = 1600;
    const at = long || tabRows ? 0 : 5;
    this.rows.showFound(this.matches, at);
    if ("${part}" === "long-row-right") this.rows.left = this.rows.maxLeft();
    if (tabRows) this.rows.left = 1200;
    this.marks = markShares(this.rows.source, this.matches, at);
    // A changed line at the start of every slice of the rows shown, the kinds in turn, so no
    // two marks join.
    const lines = this.rows.rows.length;
    this.changes = "${part}" === "change-rows"
      ? changeMarks(Array.from({ length: 500 }, (_, i) => {
        const kind = KINDS[i % 4], start = Math.ceil((i * lines) / 500);
        return { kind, start, end: kind === "deleted" ? start : start + 1, baseStart: 0, baseEnd: 0 };
      }), lines)
      : null;
  }

  render(cx) {
    const t = theme();
    const colors = { match: "#ffff0059", current: "#0000ff99", tick: "#ffff00cc", currentTick: "#0000ffff" };
    const start = Date.now();
    this.rows.render(t, cx, { ...this.marks, colors }, this.changes);
    const took = Date.now() - start;
    if (!this.changes) throw new Error(\`[budget] \${took} ms, \${this.matches.length} matches\`);
    const finds = this.marks.shares.length + (this.marks.current === null ? 0 : 1);
    if (this.changes.length !== 500 || finds !== 501) throw new Error(\`change-rows draws \${this.changes.length} change marks and \${finds} find marks, not 500 and 501\`);
    throw new Error(\`[budget] \${took} ms, \${this.changes.length + finds} marks\`);
  }
}
`;

// The Agent Section's six items for a Claude Code session (one stale, one failed, the context near
// its compact point, both limits) and for a Codex session (the time since its last response for
// the cache, its window with no compact point, tokens with no price, its rollout's limits), and
// for a Claude Code session on another machine (no tokens or limits, two items failed with the
// remote read's reasons, one stale).
// The limits are read at READ_AT; their resets fall later that local day and on the next one, so
// they take the paths a limits item takes on the bar (status-face.js resetWords).
const READ_AT = new Date(2026, 11, 16, 11, 26).getTime();
const RESET_TODAY = new Date(2026, 11, 16, 14, 0).getTime();
const RESET_TOMORROW = new Date(2026, 11, 17, 6, 59).getTime();
const AGENT_ITEMS = {
  claude: `
  { id: "model", section: "agent", state: "shown", value: { name: "Opus 5.5", model: "claude-opus-5-5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false } },
  { id: "context", section: "agent", state: "shown", value: { used: 372000, window: 1000000, compactAt: 400000 } },
  { id: "cache", section: "agent", state: "shown", value: { ttl: "1h", until: 0, left: 600000 } },
  { id: "tokens", section: "agent", state: "stale", value: { tokens: 81234567, cost: 1234.5678, since: 0, asOf: "2026-12-11" }, age: 70000 },
  { id: "limits", section: "agent", state: "shown", value: { windows: [{ id: "5h", used: 0.82, resetsAt: ${RESET_TODAY} }, { id: "7d", used: 0.41, resetsAt: ${RESET_TOMORROW} }], plan: "Max", fetchedAt: ${READ_AT - 300000}, age: 300000, readAt: ${READ_AT}, agent: "Claude Code" } },
  { id: "version", section: "agent", state: "failed", msg: { key: "status.recordFailed", args: { detail: "denied" } }, last: { version: "2.1.300", agent: "Claude Code" } },`,
  codex: `
  { id: "model", section: "agent", state: "shown", value: { name: "gpt-test-1", model: "gpt-test-1", effort: "xhigh", agent: "Codex", icon: "icons/codex.svg", tint: true } },
  { id: "context", section: "agent", state: "shown", value: { used: 234829, window: 258400, compactAt: null } },
  { id: "cache", section: "agent", state: "shown", value: { idle: 754000, at: 0, agent: "Codex" } },
  { id: "tokens", section: "agent", state: "shown", value: { tokens: 9742363, cost: null, since: null, asOf: "2026-12-11" } },
  { id: "limits", section: "agent", state: "stale", value: { windows: [{ id: "5h", used: 0.93, resetsAt: ${RESET_TODAY} }, { id: "7d", used: 0.17, resetsAt: ${RESET_TOMORROW} }], plan: "pro", fetchedAt: ${READ_AT - 2400000}, age: 2400000, readAt: ${READ_AT}, agent: "Codex" }, age: 2400000 },
  { id: "version", section: "agent", state: "shown", value: { version: "0.180.0", agent: "Codex" } },`,
  remote: `
  { id: "model", section: "agent", state: "shown", value: { name: "Opus 5.5", model: "claude-opus-5-5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false } },
  { id: "context", section: "agent", state: "failed", msg: { key: "status.remoteFailed", args: { machine: "far", detail: "far is unreachable: cannot reach far: ssh: connect to host far port 22: Operation timed out" } }, last: { used: 372000, window: 1000000, compactAt: 400000 } },
  { id: "cache", section: "agent", state: "failed", msg: { key: "status.remoteSlow", args: { machine: "far", seconds: 5 } }, last: { ttl: "1h", until: 0, left: 600000 } },
  { id: "tokens", section: "agent", state: "none" },
  { id: "limits", section: "agent", state: "none" },
  { id: "version", section: "agent", state: "stale", value: { version: "2.1.345", agent: "Claude Code" }, age: 70000 },`,
};

// The Git Section's four items: a long branch name, commits to push and to pull, an operation in
// progress and a pull request with its checks.
const GIT_ITEMS = `
  { id: "branch", section: "git", state: "shown", value: { name: "feature/".concat("status-bar-".repeat(8)), detached: false } },
  { id: "sync", section: "git", state: "shown", value: { ahead: 12, behind: 345 } },
  { id: "operation", section: "git", state: "shown", value: { name: { key: "ops.rebasing", args: { name: "main" } } } },
  { id: "pr", section: "git", state: "shown", value: { number: 12345, state: "draft", ci: "pending", url: "https://github.com/o/r/pull/12345" } },`;

// The Status bar with every item it can show drawn: the Agent Section's six for one agent
// (AGENT_ITEMS), the Git Section's four (GIT_ITEMS) and the System Section's four, each with a
// value, two of them in their warning colors.
const statusHarness = (agent) => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { statusBarElement } from "./adapters/in/panels/view-status-bar.js";
import { faceOf } from "./adapters/in/logic/status-face.js";
import { translator } from "./core/i18n/i18n.js";

const GiB = 2 ** 30;
const ITEMS = [${AGENT_ITEMS[agent]}${GIT_ITEMS}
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
    // As the bar does: a hidden item has no face.
    const faces = ITEMS.map((item) => ({ section: item.section, face: faceOf(item, tr) })).filter((one) => one.face);
    statusBarElement(t, faces, "JetBrains Mono", { system: () => {}, agent: () => {}, git: () => {}, pr: () => {} });
    throw new Error(\`[budget] \${Date.now() - start} ms, \${faces.length} items\`);
  }
}
`;

// The Status bar the frame after the focus moved, drawn by its own render(): the Agent Section's six
// faces kept for the agent now in front and the Git Section's four kept for its folder
// (status-held.js), drawn in place of reads not answered yet, each kind holding as many targets as
// it keeps, beside the System Section's four read. The draw takes the path a move takes: the bar
// was drawn on another agent and folder before, the widget following that folder, so the draw
// measured lets that visit go (widget.leave()) and notes the new ones from the workspace and the
// folder, looks the faces up, and runs shownParts and drawnFaces. It fails unless it moved from the
// visit before, drew the faces kept for the target now, which differ from every other target's,
// and scheduled the reads of the target now (the widget's catch-up and the agent's read) and the
// redraw that shows them.
const statusHeldHarness = () => `import { View } from "gpui-kit";
import StatusBar from "./adapters/in/panels/view-status-bar.js";
import { faceOf } from "./adapters/in/logic/status-face.js";
import { keepFaces, heldOf, HELD_MAX } from "./adapters/in/logic/status-held.js";
import { oneTimer } from "./adapters/in/logic/later.js";
import { statusPort } from "./core/ports/status-port.js";
import { translator } from "./core/i18n/i18n.js";

const GiB = 2 ** 30;
const AGENT = [${AGENT_ITEMS.claude}
];
const GIT = [${GIT_ITEMS}
];
// The System Section's values and how old each is, ms: the disk's past STALE_MS.
const SYSTEM = {
  cpu: [{ used: 0.91 }, 0],
  memory: [{ used: 41 * GiB, total: 48 * GiB }, 0],
  pressure: [{ level: "warning", swapUsed: 15 * GiB, swapTotal: 16 * GiB }, 0],
  disk: [{ used: 0.76, free: 222 * GiB, total: 926 * GiB }, 70000],
};
const PROGRAM = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
const WORKSPACE = {
  focused: { space: "s1", tab: "s1-t", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/work/app" },
  agents: [{ address: "t1", pane: "p1", space: "s1", app: "claude-code", program: PROGRAM, status: "idle" }],
  spaces: [{ id: "s1", machine: null }], terminals: [{ address: "t1", foreground: { pid: 4242 } }],
};
// Where the focus was before it moved: another agent, in another space, and another folder.
const BEFORE = {
  focused: { space: "s0", tab: "s0-t", pane: "p0", terminal: "t0", shown: null, agent: null, cwd: "/work/before" },
  agents: [{ address: "t0", pane: "p0", space: "s0", app: "claude-code", program: PROGRAM, status: "idle" }],
  spaces: [{ id: "s0", machine: null }, { id: "s1", machine: null }], terminals: [{ address: "t0", foreground: { pid: 4141 } }],
};

export default class Budget extends View {
  init(props, cx) {
    const tr = translator("en");
    const bar = new StatusBar();
    Object.assign(bar, { t: tr, lang: "en" });
    bar.init(props, cx);
    const now = Date.now();
    let ws = BEFORE, at = { folder: "/work/before", on: null, space: "s0" };
    bar.port = statusPort({ snapshot: () => ({ platform: "macos", visible: true, active: true }), exec: async () => ({ code: 1, stdout: "", stderr: "" }),
      readFile: async () => null, now: Date.now, settings: () => null, workspace: () => ws, home: () => "/home/someone" });
    bar.where = () => at;
    bar.kept = { ...bar.kept, asked: now, fail: {}, last: Object.fromEntries(Object.entries(SYSTEM).map(([id, [value, age]]) => [id, { value, at: now - age }])) };
    // The visit before, settled: drawn once, then the timers that draw set have rung, the widget's
    // catch-up and the swap's redraw (shownParts), and the widget follows its folder (moveTo, what
    // the catch-up does), and the choices are read (readChoices). Timers don't ring here: one left
    // set would have the frame measured skip setting its own.
    bar.render(cx);
    bar.widget.catching = oneTimer();
    bar.swapSoon = oneTimer();
    bar.widget.moveTo(bar.widget.contextKey());
    bar.choicesRead = true;
    this.before = { agent: bar.agentVisit.key, git: bar.gitVisit.key };
    ws = WORKSPACE;
    at = { folder: "/work/app", on: null, space: "s1" };
    const face = (item) => faceOf(item, tr);
    this.agent = AGENT.map(face).filter(Boolean);
    this.git = GIT.map(face).filter(Boolean);
    const other = (faces, i) => faces.map((one) => ({ ...one, text: "other " + i }));
    for (let i = 1; i < HELD_MAX; i++) { keepFaces("agent", "agent-" + i, other(this.agent, i)); keepFaces("git", "folder-" + i, other(this.git, i)); }
    keepFaces("agent", bar.agentKeyNow(), this.agent);
    keepFaces("git", bar.gitKeyNow(), this.git);
    this.bar = bar;
  }

  render(cx) {
    const bar = this.bar;
    if (this.before.agent === undefined || this.before.git === undefined || bar.widget.context === null) throw new Error("no visit before the move to measure");
    if (bar.widget.catching.busy() || bar.swapSoon.busy()) throw new Error("a timer of the visit before still waits");
    const start = Date.now();
    bar.render(cx);
    const took = Date.now() - start;
    if (bar.agentVisit.key === this.before.agent || bar.gitVisit.key === this.before.git || bar.widget.context !== null) {
      throw new Error("the draw measured didn't leave the visit before");
    }
    // It scheduled the reads of the target now, the widget's catch-up of the folder and the agent's
    // read, and the redraw that shows them.
    if (!bar.widget.catching.busy() || !bar.soon.busy() || !bar.swapSoon.busy()) throw new Error("the draw measured didn't schedule the reads of the target now");
    const drawn = bar.drawn;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(drawn.agent, heldOf(this.agent)) || !same(drawn.git, heldOf(this.git))) {
      throw new Error(\`the bar drew other faces than the ones kept for the target now: \${JSON.stringify(drawn)}\`);
    }
    throw new Error(\`[budget] \${took} ms, \${drawn.agent.length + drawn.git.length + Object.keys(SYSTEM).length} items\`);
  }
}
`;

// The System popup with every row it can show, the CPU and memory rows charting a full history with
// the pointer on a bar, one in its warning color and one stale.
const systemPopupHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { systemPopupElement } from "./adapters/in/dialogs/view-system-popup.js";
import { systemRows, systemPopupSize } from "./adapters/in/logic/system-rows.js";
import { SERIES } from "./core/app/status-read.js";
import { translator } from "./core/i18n/i18n.js";

const GiB = 2 ** 30;
const ITEMS = [
  { id: "cpu", section: "system", state: "shown", value: { used: 0.91 } },
  { id: "memory", section: "system", state: "shown", value: { used: 41 * GiB, total: 48 * GiB } },
  { id: "pressure", section: "system", state: "shown", value: { level: "warning", swapUsed: 15 * GiB, swapTotal: 16 * GiB } },
  { id: "disk", section: "system", state: "stale", value: { used: 0.76, free: 222 * GiB, total: 926 * GiB }, age: 70000 },
];
const HISTORY = Array.from({ length: SERIES }, (_, i) => ({ share: (i % 10) / 10, at: i * 5000 }));

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const model = systemRows(ITEMS, { cpu: HISTORY, memory: HISTORY }, tr, 48 * GiB, { id: "cpu", back: 7, now: SERIES * 5000 });
    systemPopupElement(t, model, "JetBrains Mono", tr, systemPopupSize(ITEMS.map((one) => one.id)).height);
    throw new Error(\`[budget] \${Date.now() - start} ms, \${model.rows.length} items\`);
  }
}
`;

// The PR popup with 200 pull requests of two accounts in open groups, most of them team requests in a group
// for each of many teams, two of one name and each of a long one, long Korean titles, each one's
// branch checked out in a worktree with a long name and several agents in it, the longest title shown whole with the keyboard on
// it and its menu open, scrolled to that row.
const prPopupHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { prPopupElement } from "./adapters/in/dialogs/view-pr-popup.js";
import { prLines, rowPlaces, linesView, lineTop, failedText, PR_POPUP, HEAD_H, STRIP_H } from "./adapters/in/logic/pr-rows.js";
import { agentTerminals } from "./core/domain/pr-worktree.js";
import { translator } from "./core/i18n/i18n.js";

const NOW = 1.8e12, ROWS = 200, AGENTS = 4;
const TEAMS = Array.from({ length: 20 }, (_, i) => ({ key: "octo-org/team-" + i, name: "결제와 정산을 맡은 플랫폼 ".repeat(4) + Math.max(1, i) }));
const IDS = ["turn", "waiting", "draft", ...TEAMS.map((team) => "team:" + team.key), "team", "bot"];
const EACH = Math.ceil(ROWS / IDS.length);
const row = (i) => ({
  url: "https://github.com/octo-org/paper/pull/" + i, number: i, repo: "octo-org/paper", title: "목록에서 저장한 값이 다시 열어도 남도록 고친다 ".repeat(1 + (i % 4)),
  branch: "fix/" + i, headRepo: "octo-org/paper", base: "main", fork: false, draft: false, mine: i % 2 === 0, login: "octo-home", logins: ["octo-home", "octo-work"], author: { login: "mona", bot: false },
  reason: { id: "threads", n: 3 }, tone: "warn", ci: ["pass", "fail", "pending"][i % 3], updatedAt: new Date(NOW - i * 3600000).toISOString(), teams: TEAMS.slice(0, 3),
});
const ACCOUNTS = [{ login: "octo-home", count: 100, failed: "HTTP 502" }, { login: "octo-work", count: 100, failed: null }];
const PLACES = [{ on: null, root: "/Users/me/paper", current: true, remotes: [{ name: "origin", repo: "octo-org/paper" }], worktrees: Array.from({ length: ROWS }, (_, i) => ({
  on: null, path: "/Users/me/worktrees/paper/" + "목록에서-저장한-값-".repeat(4) + i, branch: "fix/" + i, upstream: { branch: "fix/" + i, repo: "octo-org/paper" }, current: i === 80, held: i % 2 === 0,
  agents: Array.from({ length: AGENTS }, (_, k) => "far/agent-" + i + "-" + k),
})) }];
const STATES = ["idle", "working", "done", "blocked"];
const TERMINALS = PLACES[0].worktrees.flatMap(({ path, agents }, i) => agents.map((address, k) => ({ address, cwd: path, state: "live", status: "working", program: { name: "Claude Code" }, shown: STATES[(i + k) % STATES.length] })));
// Read on the popup's timer, not in its render().
const NOW_THERE = new Map(agentTerminals({ terminals: TERMINALS, agents: TERMINALS.map(({ address, shown }) => ({ address, status: shown })) }).map((one) => [one.address, one]));

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("ko");
    const start = Date.now();
    const groups = IDS.map((id, g) => ({ id, rows: Array.from({ length: Math.min(EACH, ROWS - g * EACH) }, (_, i) => row(g * EACH + i)), quiet: [], count: EACH, team: TEAMS.find((team) => id === "team:" + team.key) }));
    const model = { state: "shown", detail: null, turn: EACH, stale: true, accounts: ACCOUNTS, groups, over: [{ login: "octo-home", list: "mine", total: 80 }], partial: false, hidden: [] };
    const room = PR_POPUP.height - HEAD_H - STRIP_H;
    const lines = prLines(model, { folded: Object.fromEntries(IDS.map((id) => [id, false])), whole: groups[10].rows[3].url, t: tr });
    const at = lines.findIndex((line) => line.whole), view = linesView(lines, lineTop(lines, at) - 100, room);
    if (lines.slice(view.from, view.to).filter((line) => line.kind === "group" && line.id.startsWith("team:")).length < 1) throw new Error("no team's header is drawn");
    if (at < view.from || at >= view.to || !(lines[at].height > lines[at - 1].height)) throw new Error("the row shown whole isn't drawn");
    const { trees } = rowPlaces(lines, PLACES);
    if (lines.slice(view.from, view.to).some((line) => line.kind === "pr" && !trees.get(line.row.url).tree)) throw new Error("a row drawn has no worktree");
    if (NOW_THERE.size !== ROWS * AGENTS) throw new Error("an agent of a worktree isn't counted");
    const menu = { kind: "row", at: 1, width: 220, spot: { x: 200, y: 200 }, items: ["prs.open", "prs.go", "prs.copyLink", "prs.copyBranch", "prs.hide"].map((key) => ({ label: tr(key) })) };
    prPopupElement(t, {
      now: NOW, at: NOW, model, many: true, only: null, folded: {}, lines, trees, agents: NOW_THERE, failed: failedText(ACCOUNTS, tr), reading: true, room,
      instead: null, view, on: lines[at].key, over: lines[at + 1].key, menu,
    }, tr, { scroll: 0 });
    throw new Error(\`[budget] \${Date.now() - start} ms, \${lines.filter((line) => line.kind === "pr").length} items\`);
  }
}
`;

// The Blockers view of the PR popup with 100 failed checks, all open, and 100 conversations of 50 comments each, all
// open too: long Korean comments, some with a word that never breaks, one as long as GitHub takes, and one check's log
// as long as is shown, its lines as long too. Its lines are made as a line has just been opened, then drawn where the
// rows are lowest and most, where that log ends, and where the longest comment is.
const prBlockersHarness = () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { prBlockersElement } from "./adapters/in/dialogs/pr-blockers.js";
import { blockerLines, picked, endShown, toldOf, BAR_H } from "./adapters/in/logic/blocker-rows.js";
import { linesView, lineTop, PR_POPUP, HEAD_H, STRIP_H } from "./adapters/in/logic/pr-rows.js";
import { shownText } from "./core/domain/blockers.js";
import { LINE_MAX, LOG_LINES } from "./core/domain/check-log.js";
import { translator } from "./core/i18n/i18n.js";

const THREADS = 100, COMMENTS = 50, URL = "https://github.com/octo-org/paper/pull/46";
const LONG = shownText("값이 비어 있을 때 저장한 목록이 사라집니다. 다시 열기 전에 확인해 주세요. ".repeat(12) + "a".repeat(600) + "가".repeat(600));
const LONGEST = shownText(("값이 비어 있을 때 " + "x".repeat(50) + "\\n").repeat(1100));
const read = {
  kind: "read", moreThreads: true, moreChecks: true, partial: "HTTP 502",
  checks: Array.from({ length: 100 }, (_, i) => ({ key: "check:" + i, name: "시험과 빌드를 돌리는 검사 ".repeat(6) + i, url: "https://ci.example.com/" + i, id: i + 1, actions: true })),
  threads: Array.from({ length: THREADS }, (_, i) => ({
    key: "thread:" + i, path: "packages/" + "아주-긴-폴더-이름/".repeat(6) + i + ".js", line: i, outdated: true, url: URL + "#discussion_r" + i, more: true,
    comments: Array.from({ length: COMMENTS }, (_, k) => ({ author: "a-rather-long-login-name", text: i === 50 && k === 0 ? LONGEST : LONG })),
  })),
};
const row = { url: URL, number: 46, repo: "octo-org/paper", title: "목록에서 저장한 값이 다시 열어도 남도록 고친다 ".repeat(4), branch: "fix/46" };
const LOGGED = "check:99";
const OPEN = new Set([LOGGED, ...read.threads.map((one) => one.key)]), HEIGHTS = new Map();
// Lines as check-log.js logPart gives them, every other one an error's, so each is a text of its own.
const LOG = { cut: true, lines: Array.from({ length: LOG_LINES }, (_, i) => ({ error: i % 2 === 1, text: ["시험이 저장한 값을 다시 읽지 못했습니다. ", "x", "가", "    at run (packages/a.js:3) "][(i >> 1) % 4].repeat(LINE_MAX).slice(0, LINE_MAX) + "…" })) };
const TOLD = new Map([[LOGGED, toldOf({ since: null, answer: { notes: { ok: true, list: Array.from({ length: 100 }, () => LONG), more: true }, log: { ok: true, ...LOG } } })]]);
const linesOf = (open, tr) => blockerLines(read, { open, told: TOLD, heights: HEIGHTS, url: URL, login: "octo-home", t: tr });

export default class Budget extends View {
  init() {
    // All but the one just opened have been drawn, so their heights are known.
    for (const { key } of read.threads) if (key !== "thread:50") for (let k = 0; k < COMMENTS; k++) HEIGHTS.set(k + ":" + key, 200);
  }

  render() {
    const t = theme();
    const tr = translator("ko");
    const room = PR_POPUP.height - HEAD_H - STRIP_H - BAR_H;
    const start = Date.now();
    const lines = linesOf(OPEN, tr), picks = picked(read, new Set());
    let worst = Date.now() - start;
    const draw = (scroll, want) => {
      const from = Date.now(), view = linesView(lines, scroll, room);
      if (!want(lines.slice(view.from, view.to))) throw new Error("the lines drawn aren't the ones to measure");
      prBlockersElement(t, {
        row, lines, view, room, picks, instead: null, note: "일부만 읽었습니다: HTTP 502", reading: true, tree: { current: false, held: true },
        on: lines[view.from + 1]?.key, out: new Set(), copied: false,
      }, tr, { scroll, popup: {} });
      return Date.now() - from;
    };
    const most = draw(lineTop(lines, 20), (shown) => shown.length >= 10 && shown.every((line) => line.kind === "check"));
    const logged = draw(endShown(lines, LOGGED, 0, room), (shown) => shown.some((line) => line.kind === "log"));
    const long = draw(lineTop(lines, lines.findIndex((line) => line.key === "0:thread:50")) - 60, (shown) => shown.some((line) => line.comment?.text === LONGEST));
    const shut = linesOf(new Set(), tr);
    const again = Date.now(), closed = linesView(shut, lineTop(shut, 110), room);
    prBlockersElement(t, { row, lines: shut, view: closed, room, picks, instead: null, note: "HTTP 502", reading: true, tree: { current: false, held: true }, on: shut[closed.from].key, out: new Set(), copied: false }, tr, { scroll: closed.scroll, popup: {} });
    if (shut.slice(closed.from, closed.to).filter((line) => line.kind === "thread").length < 10) throw new Error("no conversations are drawn");
    worst += Math.max(most, logged, long, Date.now() - again);
    throw new Error(\`[budget] \${worst} ms, \${lines.length} items\`);
  }
}
`;

// The Settings popup with every Section listed, the most it can hold: every item of the table,
// two of them off, the pull request with its longest reason line, and a note of two causes; under them
// twelve account folders of every kind, and their note of two causes.
const statusSettingsHarness = () => `import { View } from "gpui-kit";
import { ScrollHandle } from "gpui-base";
import { theme } from "herdr";
import { statusSettingsElement } from "./adapters/in/dialogs/view-status-settings.js";
import { settingsModel, foldersModel, settingsNote, folderNote } from "./adapters/in/logic/status-settings-rows.js";
import { STATUS_ITEMS, SECTIONS } from "./core/domain/status-items.js";
import { translator } from "./core/i18n/i18n.js";

const ITEMS = STATUS_ITEMS.map((item) => ({ id: item.id, section: item.section, state: "none",
  ...(item.id === "pr" ? { why: { key: "status.prNone", args: { branch: "feature/".concat("status-bar-".repeat(8)) } } } : {}) }));
const CHOICES = { cpu: false, version: false };
const HOWS = ["found", "added", "removed"];
const FOLDERS = { ok: true, rows: Array.from({ length: 12 }, (_, i) => ({
  path: \`/Users/me/.\${i % 2 ? "codex" : "claude"}-\${i}\`, real: i === 11 ? null : \`/Users/me/.agent-\${i}\`, kind: i === 11 ? null : i % 2 ? "codex" : "claude",
  how: HOWS[i % 3], on: i % 3 !== 2, removedBy: [] })) };

export default class Budget extends View {
  init() { this.scroll = ScrollHandle.new(); }
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const model = settingsModel(ITEMS, CHOICES, tr, SECTIONS);
    const file = "/Users/me/.config/herdr-app/workbench/settings.json", home = "/Users/me";
    const note = settingsNote(tr, home, { reason: { key: "status.settings.broken", args: { file } }, failed: { msg: null, err: "denied" } });
    const folders = { model: foldersModel(FOLDERS, home, tr), scroll: this.scroll,
      note: folderNote(tr, home, { reason: { key: "status.folders.dropped", args: { file, count: 2 } }, note: { key: "status.folders.refusedNoRecords", args: { path: "/Users/me/plain" } } }),
      flip: () => {}, forget: () => {}, add: () => {} };
    statusSettingsElement(t, model, note, () => {}, folders);
    throw new Error(\`[budget] \${Date.now() - start} ms, \${ITEMS.length} items, \${FOLDERS.rows.length} folders\`);
  }
}
`;

// The Agent popup's This session tab at its fullest: BARS bars in each of the chart's two rows (a
// session of thousands of requests summed in runs over two days, so times carry their day's word),
// marked bars with the legend, the pointer on a marked bar, the context and the cache from the
// Status bar's read, the new tokens' band, sub-agents apart, TOP rows in each list with their
// reasons, and dollars in the tooltips. For a Codex session ("codex"), in tokens: no cache writes
// recorded, no cache lifetime, the context out of the model's window. For an OpenCode session
// ("opencode") and a Pi session ("pi"), in tokens with the Claude model's window.
const agentPopupHarness = (agent) => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { agentPopupElement } from "./adapters/in/dialogs/view-agent-popup.js";
import { sessionModel, popupHead, agentTabs } from "./adapters/in/logic/agent-popup-model.js";
import { BARS, TOP } from "./core/app/session-helper.js";
import { translator } from "./core/i18n/i18n.js";

const T0 = 1765000000000;
const peak = (tokens, at, after) => [tokens, at, after];
const request = (i, over) => ({ n: 100 * i + 7, at: T0 + i * 60000, after: i === 0, cold: i === 1, input: 1000, write: 380000 - i * 10000, read: 0, output: 9000 - i * 1000, tokens: 400000, cost: 3 - i / 2, ...over });
const SUMMARY = {
  requests: 4800, unit: "cost", per: 80, first: T0, last: T0 + 30 * 3600000,
  bars: Array.from({ length: BARS }, (_, i) => ({ write: peak(20000 + (i % 7) * 50000, T0 + i * 1800000, i % 3 === 1), output: peak(1000 + (i % 5) * 2000, T0 + i * 1800000 + 60000, false) })),
  spans: Array.from({ length: BARS }, (_, i) => [T0 + i * 1800000, T0 + i * 1800000 + 1700000, 80]),
  writes: Array.from({ length: TOP }, (_, i) => request(i)),
  outputs: Array.from({ length: TOP }, (_, i) => request(i, { after: false, cold: false })),
  totals: { input: 120000, write5m: 2000, write1h: 4100000, read: 98000000, output: 1500000, tokens: 103722000, cost: 92.41 },
  costs: { input: 0.48, write: 32.81, read: 19.6, output: 39.52 },
  main: { tokens: 90000000, cost: 80.1 }, sub: { files: 12, requests: 640, tokens: 13722000, cost: 12.31 },
  compactions: Array.from({ length: 20 }, (_, i) => ({ at: T0, n: 240 * i + 100, trigger: "auto", pre: 390000, post: 32000 })), compacted: 31,
  hints: { cold: { count: 14, tokens: 5200000, cost: 41.6 } }, known: { input: true, write: true, read: true, output: true },
  model: "claude-opus-5-5", context: 372000, window: 1000000, compactAt: 400000, recent: { at: T0 + 30 * 3600000, minutes: Array.from({ length: 60 }, (_, i) => i / 10) },
  ttl: "1h", requested: null, rewrite: { "5m": 1.86, "1h": 2.976 },
};
const NOW = T0 + 30 * 3600000 + 600000;
const FACTS = { model: "claude-opus-5-5", ttl: "1h", until: NOW + 1800000, at: NOW - 60000 };
const unpriced = (one) => ({ ...one, cost: null });
const CODEX = {
  ...SUMMARY, unit: "tokens", totals: { ...SUMMARY.totals, write5m: 0, write1h: 0, cost: null }, costs: null,
  main: { tokens: SUMMARY.totals.tokens, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
  writes: [], outputs: SUMMARY.outputs.map(unpriced), known: { ...SUMMARY.known, write: false },
  compactions: SUMMARY.compactions.map((one) => ({ ...one, trigger: null, pre: 0, post: 0 })), hints: { cold: null },
  model: "gpt-test-1", context: 234829, window: 258400, compactAt: null, ttl: null, rewrite: null, recent: { ...SUMMARY.recent, minutes: SUMMARY.recent.minutes.map((one) => one * 100000) },
};
const OPENCODE = {
  ...SUMMARY, unit: "tokens", totals: { ...SUMMARY.totals, cost: null }, costs: null, main: { tokens: SUMMARY.totals.tokens, cost: null }, sub: { ...SUMMARY.sub, cost: null },
  writes: SUMMARY.writes.map(unpriced), outputs: SUMMARY.outputs.map(unpriced), hints: { cold: null }, window: 1000000, compactAt: null, ttl: null, rewrite: null, recent: CODEX.recent,
};
const PI = { ...OPENCODE, sub: CODEX.sub };
const SHOWN = ${agent === "codex" ? "CODEX" : agent === "opencode" ? "OPENCODE" : agent === "pi" ? "PI" : "SUMMARY"};
const SHOWN_FACTS = ${agent === "codex" ? "{ model: \"gpt-test-1\", ttl: null, until: null, at: NOW }" : agent === "claude" ? "FACTS" : "null"};
const HEAD = ${agent === "codex"
  ? '{ name: "gpt-test-1", effort: "xhigh", agent: "Codex", icon: null, tint: true, version: "0.180.0", tokens: 103722000, cost: null }'
  : agent === "opencode" ? '{ name: "Opus 5.5", effort: "high", agent: "OpenCode", icon: null, tint: true, version: null, tokens: 103722000, cost: null }'
  : agent === "pi" ? '{ name: "Opus 5.5", effort: "high", agent: "Pi", icon: null, tint: true, version: null, tokens: 103722000, cost: null }'
  : '{ name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: null, tint: true, version: "2.1.300", tokens: 103722000, cost: 92.41 }'};

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const pointed = SHOWN.known.write ? "write" : "output";
    const body = sessionModel({ noNode: null, none: null, kept: { summary: SHOWN, fail: null }, bar: { row: pointed, i: 19 }, facts: SHOWN_FACTS }, tr, NOW);
    if (!body.chart.axis.text) throw new Error("the pointer's bar wasn't read out");
    agentPopupElement(t, { head: popupHead(HEAD, SHOWN, tr), icon: HEAD, tabs: agentTabs("session", null, tr), body }, "JetBrains Mono", () => {});
    const bars = body.chart.rows.reduce((sum, row) => sum + row.bars.length, 0);
    throw new Error(\`[budget] \${Date.now() - start} ms, \${bars} items\`);
  }
}
`;

// The Agent popup's Today and Accounts tabs at their fullest: USAGE_DAYS days with the pointer on
// one, some of them blank, TODAY_ROWS sessions of one folder name (each with its start under it)
// and projects with how many more, the index behind and records not read; and more limits'
// cards than the tab is tall, with every note, over the most model rows an answer holds
// (MODEL_ROWS ids, some unused in 30 days, and each agent's rest and Unknown model).
const usagePopupHarness = (tab) => () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { agentPopupElement } from "./adapters/in/dialogs/view-agent-popup.js";
import { todayModel, accountsModel, popupHead, agentTabs } from "./adapters/in/logic/agent-popup-model.js";
import { TODAY_ROWS, USAGE_DAYS, MODEL_ROWS } from "./core/app/usage-index.js";
import { translator } from "./core/i18n/i18n.js";

const NOW = 1765000000000;
// The index answers in local days, and the tabs draw only an answer of NOW's day.
const AT = new Date(NOW);
const TODAY = AT.getFullYear() + "-" + String(AT.getMonth() + 1).padStart(2, "0") + "-" + String(AT.getDate()).padStart(2, "0");
const sum = (k) => [1234567 * k, 3.21 * k, k % 3 ? 0 : 1000];
const USAGE = {
  done: false, started: NOW - 40 * 86400000, began: "2026-05-10", since: "2026-05-04", today: TODAY, total: sum(9), days: Array.from({ length: USAGE_DAYS }, (_, i) => sum(i % 5)),
  progress: { files: 9000, bytes: 2.2e10, left: 7.9e9 }, skipped: 12, unreadable: 3, size: 5.4e6,
  sessions: Array.from({ length: TODAY_ROWS }, (_, i) => ({ kind: i % 2 ? "codex" : "claude", project: "/home/someone/personal/a-rather-long-project-name-" + i + "/worktree", start: NOW - i * 600000, account: null, tokens: 9e6 - i, cost: 30 - i, unpriced: 0 })), moreSessions: 14,
  projects: Array.from({ length: TODAY_ROWS }, (_, i) => ({ project: "/home/someone/personal/project-" + i, sessions: 3, tokens: 2e7 - i, cost: 50 - i, unpriced: i })), moreProjects: 4,
  models: [
    ...Array.from({ length: MODEL_ROWS }, (_, i) => ({ kind: i % 2 ? "codex" : "claude", model: i % 2 ? "gpt-6." + i + "-astra" : "claude-opus-5-" + i, rest: 0,
      ids: i % 2 ? ["gpt-6." + i + "-astra"] : ["claude-opus-5-" + i, "claude-opus-5-" + i + "-20261120", "claude-opus-5-" + i + "[1m]"],
      today: 1234567 * i, week: 2345678 * i, month: i % 7 === 6 ? 0 : 3456789 * i, all: 4567890 * (i + 40) })),
    ...["claude", "codex"].flatMap((kind) => [{ kind, model: null, ids: [], rest: 7, today: 0, week: 0, month: 0, all: 9e9 }, { kind, model: null, ids: [], rest: 0, today: 0, week: 0, month: 5e6, all: 8e9 }]),
  ],
  accounts: Array.from({ length: 12 }, (_, i) => ({ kind: i < 9 ? "claude" : "codex", path: i < 11 ? "/home/someone/.agent-folder-" + i : null, other: i === 8 || i === 11,
    limits: i >= 9 ? { at: NOW - 60000, raw: { primary: { used_percent: 24, window_minutes: 300, resets_at: null }, secondary: { used_percent: 70, window_minutes: 10080, resets_at: null }, plan_type: "prolite" } } : null })),
};
const LIMITS = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ["/home/someone/.agent-folder-" + i, { at: NOW, limits: { windows: [{ id: "5h", used: 0.2, resetsAt: NOW + 7200000 }, { id: "7d", used: 0.744, resetsAt: NOW + 259200000 }], scoped: [{ id: "7d", model: "Fable", used: 0.617, resetsAt: NOW + 259200000 }], plan: "Max", fetchedAt: NOW - 9000000 }, fail: null }]));
const HEAD = { name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: null, tint: true, version: "2.1.300", tokens: 103722000, cost: 92.41 };

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const view = { noNode: null, usage: { at: NOW, usage: USAGE, fail: null, why: null }, limits: LIMITS, home: "/home/someone", bar: 12 };
    const body = "${tab}" === "today" ? todayModel(view, tr, NOW) : accountsModel(view, tr, NOW);
    if (body.kind !== "${tab}") throw new Error("the ${tab} tab drew " + body.kind + ", not its sums");
    agentPopupElement(t, { head: popupHead(HEAD, null, tr), icon: HEAD, tabs: agentTabs("${tab}", null, tr), body }, "JetBrains Mono", () => {});
    const items = body.kind === "today" ? body.sessions.rows.length + body.projects.rows.length : body.sums.rows.length;
    throw new Error(\`[budget] \${Date.now() - start} ms, \${items} items\`);
  }
}
`;

// The Agent popup before its first answers: one tab's faint places, as a render() draws only the
// tab that shows.
const skeletonPopupHarness = (tab) => () => `import { View } from "gpui-kit";
import { theme } from "herdr";
import { agentPopupElement } from "./adapters/in/dialogs/view-agent-popup.js";
import { sessionModel, todayModel, accountsModel, popupHead, agentTabs } from "./adapters/in/logic/agent-popup-model.js";
import { translator } from "./core/i18n/i18n.js";

const HEAD = { name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: null, tint: true, version: "2.1.300", tokens: 103722000, cost: 92.41 };

export default class Budget extends View {
  render() {
    const t = theme();
    const tr = translator("en");
    const start = Date.now();
    const tab = "${tab}";
    const body = tab === "session" ? sessionModel({ noNode: null, none: null, kept: null }, tr, 0) : tab === "today" ? todayModel({ noNode: null, usage: null }, tr, 0) : accountsModel({ noNode: null, usage: null }, tr, 0);
    // Another body would measure another scene: no budget line, so the check fails.
    if (body.kind !== "skeleton" || body.shape !== tab) throw new Error("the " + tab + " tab drew " + body.kind + " " + (body.shape ?? "") + ", not its skeleton");
    agentPopupElement(t, { head: popupHead(HEAD, null, tr), icon: HEAD, tabs: agentTabs(tab, null, tr), body }, "JetBrains Mono", () => {});
    throw new Error(\`[budget] \${Date.now() - start} ms, 1 items\`);
  }
}
`;

// The Diff popup (view-diff.js) with the most rows a diff has (git-diff.js MAX_ROWS), opened from
// the most files a popup carries (diff-nav.js FILES_MOST) of a longer list, all of them marked as
// read, with 60 rows in view,
// at the last change with the line that says the next press goes on, so every
// way through it is worked out: "changes" has a change on every other row, "band" one change over
// every row, so the band is on each one drawn, and "long" lines of 4,000 colored characters scrolled
// to their middle, as many as the diff's characters allow (MAX_CHARS), then short ones. Its rows
// come from a read's answer and its colors are worked out before the draw, as they are once the
// paint has gone past them. It fails unless it drew the last change with its band, the files'
// place and the line.
const diffPopupHarness = (part) => () => `import { View } from "gpui-kit";
import DiffView from "./adapters/in/tabs/view-diff.js";
import { withFiles, FILES_MOST } from "./adapters/in/logic/diff-nav.js";
import { paintSome } from "./adapters/in/logic/diff-syntax.js";
import { fileKey } from "./core/domain/read-marks.js";
import { MAX_ROWS, MAX_CHARS } from "./core/app/git-diff.js";
import { translator } from "./core/i18n/i18n.js";

const PART = "${part}", TALL = 1200, LONG = 4000;
const CODE = 'const value = read("settings", 42); // kept ';
const long = Math.floor(MAX_CHARS / LONG) - 2;
const kindOf = { changes: (i) => (i % 2 ? "context" : i % 4 ? "add" : "del"), band: () => "add", long: (i) => (i % 2 ? "context" : "add") }[PART];
const ROWS = Array.from({ length: MAX_ROWS }, (_, i) => {
  const kind = kindOf(i), n = i + 1;
  return { kind, old: kind === "add" ? null : n, new: kind === "del" ? null : n, text: PART === "long" && i < long ? CODE.repeat(LONG / CODE.length) : CODE + i };
});

export default class Budget extends View {
  init(_props, cx) {
    const view = this.view = new DiffView();
    Object.assign(view, { t: translator("ko"), lang: "ko", bus: { id: "budget" }, wait: () => () => {} });
    const path = (i) => "packages/part-" + i + "/src/components/Widget" + i + ".js";
    const total = FILES_MOST * 3, at = FILES_MOST;
    const file = (i) => ({ root: "/work/app", on: "far", path: path(i), commit: null, status: "modified", oldPath: null });
    view.init({ ...withFiles(file(at), { total, at, target: file, by: "opener" }), view: "diff", anchor: "p1", overlay: "o1" }, cx);
    view.width = 1600; view.height = TALL;
    Object.assign(view.list, { height: TALL, fit: TALL / 20 });
    const version = { head: "a".repeat(40), headMode: "100644", work: "b".repeat(40), mode: "100644" };
    view.marked = { marks: new Map(view.files.list.map((f) => [f.path, { ...version, at: 1 }])), states: new Map(view.files.list.map((f) => [fileKey(f), "read"])) };
    view.apply({ ok: true, binary: false, truncated: true, from: "HEAD", to: "Working Tree", rows: ROWS, version });
    while (!view.paint.done) paintSome(view.paint);
    if (PART === "long") { view.goTo(Math.floor(long / 2) - 2); view.left = LONG / 2; }
    else { view.list.scrollTo(ROWS.length, ROWS.length); view.goTo(view.changes.length - 1); view.act("next-change", cx); }
  }

  render(cx) {
    const view = this.view, said = PART !== "long";
    const start = Date.now();
    view.render(cx);
    const took = Date.now() - start;
    const at = view.changes[view.now];
    if (!view.isRead()) throw new Error("the file shown isn't drawn as read");
    if (view.files.list.length !== FILES_MOST || view.rows.length !== MAX_ROWS) throw new Error("the popup drew " + view.rows.length + " rows with " + view.files.list.length + " files");
    if ((view.armed() !== null) !== said || at.to < view.list.top || at.from >= view.list.top + view.list.fit) throw new Error("the change it is at isn't drawn as the scene says");
    throw new Error(\`[budget] \${took} ms, \${view.rows.length} items\`);
  }
}
`;

// The Commit panel (view-commit.js) with 2,000 changed files, as a flat list and as a tree, each
// one marked as read or changed since it was, scrolled to its middle with 60 rows in view. The
// icons of the files in view are looked up before the draw: they are remembered by path
// (icon-theme.js), so the draw measured is any but the first of those files. It fails unless the rows in view have both marks and the group its count.
const commitPanelHarness = (grouped) => () => `import { View } from "gpui-kit";
import CommitView from "./adapters/in/panels/view-commit.js";
import { fileGlyph } from "./adapters/in/shared/ui.js";
import { countRead, fileKey } from "./core/domain/read-marks.js";
import { translator } from "./core/i18n/i18n.js";

const TOTAL = 2000, TALL = 1440;
const FILES = Array.from({ length: TOTAL }, (_, i) => ({ path: "packages/part-" + (i % 40) + "/src/components/Widget" + i + ".js", status: i % 9 ? "modified" : "deleted", xy: ".M" }));

export default class Budget extends View {
  init(_props, cx) {
    const view = this.view = new CommitView();
    Object.assign(view, { t: translator("ko"), lang: "ko", bus: { id: "budget" }, wait: () => () => {}, locks: { holder: () => null, take: () => true, release: () => {} } });
    view.init({ folder: "/work/app", on: "far" }, cx);
    view.context = view.contextKey(); view.read = true; view.grouped = ${grouped};
    view.repo = { git: {}, root: "/work/app", on: "far", folder: "/work/app" };
    view.apply({ hasHead: true, detached: false, changes: FILES, unversioned: [] });
    const states = new Map(FILES.map((f, i) => [fileKey(f), i % 2 ? "read" : "changed"]));
    view.marks = { states, changes: countRead(FILES, states), unversioned: 0 };
    const fit = 60;
    Object.assign(view.list, { height: TALL, fit });
    view.list.scrollTo(TOTAL / 2, view.rows.length);
    for (const r of view.rows.slice(view.list.top, view.list.top + fit + 1)) if (r.kind === "file") fileGlyph(r.path);
  }

  render(cx) {
    const view = this.view;
    const start = Date.now();
    view.render(cx);
    const took = Date.now() - start;
    const drawn = view.rows.slice(view.list.top, view.list.top + view.list.fit).filter((r) => r.kind === "file").map((r) => view.marks.states.get(fileKey(r.item)));
    if (drawn.length < 40 || !drawn.includes("read") || !drawn.includes("changed") || view.marks.changes !== TOTAL / 2) throw new Error("the panel drew " + drawn.length + " marked files");
    throw new Error(\`[budget] \${took} ms, \${view.rows.length} items\`);
  }
}
`;

const HARNESSES = {
  "commit-panel": commitPanelHarness(false),
  "commit-panel-tree": commitPanelHarness(true),
  "diff-popup": diffPopupHarness("changes"),
  "diff-popup-band": diffPopupHarness("band"),
  "diff-popup-long": diffPopupHarness("long"),
  "status-bar": () => statusHarness("claude"),
  "status-bar-codex": () => statusHarness("codex"),
  "status-bar-remote": () => statusHarness("remote"),
  "status-bar-held": statusHeldHarness,
  "system-popup": systemPopupHarness,
  "pr-popup": prPopupHarness,
  "pr-blockers": prBlockersHarness,
  "agent-popup": () => agentPopupHarness("claude"),
  "agent-popup-codex": () => agentPopupHarness("codex"),
  "agent-popup-opencode": () => agentPopupHarness("opencode"),
  "agent-popup-pi": () => agentPopupHarness("pi"),
  "agent-popup-today": usagePopupHarness("today"),
  "agent-popup-accounts": usagePopupHarness("accounts"),
  "agent-popup-skeleton-session": skeletonPopupHarness("session"),
  "agent-popup-skeleton-today": skeletonPopupHarness("today"),
  "agent-popup-skeleton-accounts": skeletonPopupHarness("accounts"),
  "status-settings": statusSettingsHarness,
  tabs: tabsHarness, rows: rowsHarness, "long-row": () => rowsHarness("long-row"), "long-row-right": () => rowsHarness("long-row-right"),
  "tab-rows": () => rowsHarness("tab-rows"), "change-rows": () => rowsHarness("change-rows"),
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
    const found = out.match(/\[budget\] (\d+) ms, (\d+ (?:chunks|tabs|matches|marks|items))/);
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
      && measure(probe, "change-rows") && measure(probe, "long-row") && measure(probe, "long-row-right") && measure(probe, "tab-rows")
      && measure(probe, "status-bar") && measure(probe, "status-bar-codex") && measure(probe, "status-bar-remote") && measure(probe, "status-bar-held") && measure(probe, "system-popup") && measure(probe, "pr-popup") && measure(probe, "pr-blockers") && measure(probe, "agent-popup") && measure(probe, "agent-popup-codex") && measure(probe, "agent-popup-opencode") && measure(probe, "agent-popup-pi") && measure(probe, "agent-popup-today") && measure(probe, "agent-popup-accounts") && measure(probe, "agent-popup-skeleton-session") && measure(probe, "agent-popup-skeleton-today") && measure(probe, "agent-popup-skeleton-accounts") && measure(probe, "status-settings")
      && measure(probe, "diff-popup") && measure(probe, "diff-popup-band") && measure(probe, "diff-popup-long")
      && measure(probe, "commit-panel") && measure(probe, "commit-panel-tree");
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
