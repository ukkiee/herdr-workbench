// bun agent-popup-model.test.mjs: what the Agent popup draws from the bar's items and the session
// summary and the usage index, and what it runs next.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { agentHead, agentTabs, popupHead, sessionModel, todayModel, accountsModel, nextRun, money, bytesWords, AGENT_TABS,
  rememberSession, recallSession, forgetPopupMemory, KEPT_SESSIONS, usageShown, rememberUsage, recallUsage } from "./agent-popup-model.js";
import { USAGE_MS, BEHIND_MS } from "../../../core/app/usage-index.js";
import { translator } from "../../../core/i18n/i18n.js";
import { REREAD_MS } from "../../../core/app/session-helper.js";

const t = translator("en");

// The header: the bar's model item, failed or not, with its version and tokens; none without a
// model value.
{
  const items = [
    { id: "model", state: "failed", msg: { key: "status.recordFailed", args: {} }, last: { name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: null, tint: true } },
    { id: "tokens", state: "stale", value: { tokens: 12000, cost: 0.5 }, age: 90000 },
    { id: "version", state: "none" },
  ];
  assert.deepEqual(agentHead(items), { name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: null, tint: true, version: null, tokens: 12000, cost: 0.5 });
  assert.equal(agentHead([{ id: "model", state: "none" }]), null);
  assert.deepEqual(popupHead(agentHead(items), null, t), { title: "Opus 5.5 · high", detail: "Claude Code", total: "12K tokens · $0.50" });
  assert.equal(popupHead(null, { totals: { tokens: 5, cost: null } }, t).total, "5 tokens");
}

// Money under a cent doesn't read as free.
assert.deepEqual([money(0.004), money(0.005), money(0), money(12.345)], ["<$0.01", "$0.01", "$0.00", "$12.35"]);

// The tabs: in their order, the shown one on, all off without node.
{
  assert.deepEqual(AGENT_TABS, ["session", "today", "accounts"]);
  assert.deepEqual(agentTabs("today", null, t).map((tab) => [tab.id, tab.on, tab.off]), [["session", false, false], ["today", true, false], ["accounts", false, false]]);
  assert.ok(agentTabs("session", { key: "status.agent.noNode", args: {} }, t).every((tab) => tab.off));
}

// What runs next: the summary while This session shows and its record is due; first a node check
// when the tab has no record of this computer to run on; nothing while a run goes or without node.
{
  const target = { path: "/r.jsonl", on: null, address: "t1" };
  const base = { tab: "session", target, kept: null, noNode: null, nodeKnown: false, running: false };
  assert.equal(nextRun(base, 0), "summary");
  assert.equal(nextRun({ ...base, running: true }, 0), null);
  // Today and Accounts: the index when due, whatever the record; nothing without node.
  assert.equal(nextRun({ ...base, tab: "today" }, 0), "usage");
  assert.equal(nextRun({ ...base, tab: "accounts", target: { none: {} } }, 0), "usage");
  assert.equal(nextRun({ ...base, tab: "today", usage: { at: 0, usage: { done: true }, fail: null, why: null } }, USAGE_MS - 1), null);
  assert.equal(nextRun({ ...base, tab: "today", usage: { at: 0, usage: { done: false }, fail: null, why: null } }, BEHIND_MS), "usage");
  assert.equal(nextRun({ ...base, tab: "accounts", noNode: { key: "status.agent.noNode", args: {} } }, 0), null);
  assert.equal(nextRun({ ...base, tab: "today", running: true }, 0), null);
  const indexed = { at: 0, usage: { done: true }, fail: null, why: null };
  assert.equal(nextRun({ ...base, tab: "accounts", usage: indexed, accounts: [] }, 1), "limits", "Accounts opened after Today's run");
  assert.equal(nextRun({ ...base, tab: "accounts", usage: indexed, accounts: [], limits: {} }, 1), null);
  assert.equal(nextRun({ ...base, tab: "today", usage: indexed, accounts: [] }, 1), null);
  assert.equal(nextRun({ ...base, kept: { target, at: 0, why: null } }, REREAD_MS - 1), null);
  assert.equal(nextRun({ ...base, kept: { target, at: 0, why: null } }, REREAD_MS), "summary");
  assert.equal(nextRun({ ...base, target: { none: { key: "status.agent.codexSession", args: {} } } }, 0), "node");
  assert.equal(nextRun({ ...base, target: { none: {} }, nodeKnown: true }, 0), null);
  assert.equal(nextRun({ ...base, target: { ...target, on: "far" } }, 0), "node", "a remote record says nothing of node here");
  assert.equal(nextRun({ ...base, target: { ...target, on: "far" }, nodeKnown: true }, 0), "summary");
  assert.equal(nextRun({ ...base, noNode: { key: "status.agent.noNode", args: {} }, nodeKnown: true }, 0), null);
  // A new local day: the sums read yesterday are read again at the first look after midnight,
  // well before USAGE_MS; a run that failed after midnight waits as any failure does.
  const night = new Date(2026, 11, 1, 23, 59, 50).getTime(), morning = new Date(2026, 11, 2, 0, 0, 5).getTime();
  const read = (at, today, fail = null) => ({ at, usage: { done: true, today }, fail, why: fail ? "failed" : null });
  assert.equal(nextRun({ ...base, tab: "today", usage: read(night, "2026-12-01"), accounts: [] }, morning), "usage");
  assert.equal(nextRun({ ...base, tab: "accounts", usage: read(night, "2026-12-01"), accounts: [], limits: {} }, morning), "usage");
  assert.equal(nextRun({ ...base, tab: "today", usage: read(night, "2026-12-01"), accounts: [] }, night + 5000), null, "the same day");
  assert.equal(nextRun({ ...base, tab: "today", usage: read(morning, "2026-12-01", { key: "status.usage.failed", args: {} }), accounts: [] }, morning + 1000), null);
}

// What Today and Accounts draw: this popup's answer, else what the popup before left, each only
// for the account folders chosen now and of today by the local clock.
{
  forgetPopupMemory();
  const now = new Date(2026, 11, 2, 9, 0).getTime();
  const chosen = { add: ["/a"], remove: [] };
  const accounts = [{ kind: "claude", path: "/a" }];
  const answer = (today, tokens, fail = null) => ({ at: now - 1000, usage: { done: true, today, total: [tokens, 0, 0], sessions: [], moreSessions: 0, projects: [], moreProjects: 0 }, fail, why: fail ? "failed" : null });
  const failed = { key: "status.usage.failed", args: { machine: "", detail: "boom" } };
  const limits = { "/a": { at: now - 1000, limits: { windows: [], plan: null, fetchedAt: now - 5000 }, fail: null } };
  const recalled = { folders: chosen, accounts, usage: answer("2026-12-02", 5), limits };
  const own = answer("2026-12-02", 7);
  const view = (rest) => ({ usage: null, accounts: null, limits: null, folders: null, recalled: null, ...rest });
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: chosen }), chosen, now), { usage: own, limits: null });
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: chosen, recalled }), chosen, now), { usage: own, limits }, "the limits before until this popup reads them");
  assert.deepEqual(usageShown(view({ recalled }), chosen, now), { usage: recalled.usage, limits });
  assert.deepEqual(usageShown(view({ recalled }), { add: [], remove: [] }, now), { usage: null, limits: null }, "other folders chosen");
  assert.deepEqual(usageShown(view({ recalled: { ...recalled, usage: answer("2026-12-01", 5) } }), chosen, now), { usage: null, limits: null }, "yesterday's");
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: { add: [], remove: [] } }), chosen, now).usage, null, "read for other folders");
  // A failed first run: the sums before, with its reason.
  const shown = usageShown(view({ usage: { at: now, usage: null, fail: failed, why: "failed" }, folders: chosen, recalled }), chosen, now);
  assert.deepEqual([shown.usage.usage, shown.usage.fail], [recalled.usage.usage, failed]);
  assert.equal(todayModel({ noNode: null, usage: shown.usage }, t).note, "Showing the last index. " + t("status.usage.failed", failed.args));
  // A failed run after midnight with nothing of today: the reason alone.
  assert.equal(usageShown(view({ usage: answer("2026-12-01", 7, failed), accounts, folders: chosen }), chosen, now).usage.usage, null);
  assert.equal(todayModel({ noNode: null, usage: usageShown(view({ usage: answer("2026-12-01", 7, failed), accounts, folders: chosen }), chosen, now).usage }, t).kind, "line");

  // What is kept: plain data, a good answer only, the limits without a failure.
  assert.equal(recallUsage(), null);
  rememberUsage({ folders: chosen, accounts, usage: answer("2026-12-02", 5, failed), limits: null });
  rememberUsage({ folders: chosen, accounts, usage: { at: now, usage: null, fail: { key: "status.agent.noNode", args: {} }, why: "noNode" }, limits: null });
  assert.equal(recallUsage(), null, "no failed answer, no missing node");
  const lost = { "/a": { at: now, limits: null, fail: failed }, "/b": { at: now, limits: limits["/a"].limits, fail: failed } };
  rememberUsage({ folders: chosen, accounts, usage: own, limits: lost });
  assert.deepEqual(recallUsage(), { folders: chosen, accounts, usage: own, limits: { "/b": { at: now, limits: limits["/a"].limits, fail: null } } });
  // An answer read before the limits keeps the limits kept for the same folders.
  rememberUsage({ folders: chosen, accounts, usage: answer("2026-12-02", 9), limits: null });
  assert.deepEqual(recallUsage().limits, { "/b": { at: now, limits: limits["/a"].limits, fail: null } });
  rememberUsage({ folders: { add: [], remove: [] }, accounts, usage: answer("2026-12-02", 9), limits: null });
  assert.equal(recallUsage().limits, null, "not the limits of other folders");
  forgetPopupMemory();
  assert.equal(recallUsage(), null);
}

// The tab's line before a summary: node missing, no record, a failure, a record not written yet,
// reading.
{
  const line = (view) => sessionModel(view, t);
  assert.deepEqual(line({ noNode: { key: "status.agent.noNode", args: {} } }), { kind: "line", text: t("status.agent.noNode"), dim: true });
  assert.equal(line({ none: { key: "status.agent.noSession", args: {} } }).text, "No Claude Code session record for this agent");
  assert.equal(line({ kept: { summary: null, fail: { key: "status.agent.slow", args: { seconds: 20 } } } }).text, "The session summary took over 20 s");
  assert.equal(line({ kept: { summary: null, fail: null, missing: true } }).text, "The session has no record yet");
  assert.deepEqual(line({ kept: null }), { kind: "skeleton", shape: "session" }, "nothing kept: the summary's places, faint, with no words");
}

// A summary in tokens (a model without a price): the chart and the list go by tokens, the cold
// cache without money, a failure after it said under the summary.
{
  const summary = {
    requests: 2, priced: false, unit: "tokens", per: 1, bars: [10, 40],
    totals: { input: 25, write5m: 25, write1h: 0, read: 50, output: 0, tokens: 100, cost: null }, main: { tokens: 100, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    top: [{ n: 2, at: null, model: "x", cost: null, tokens: 40, write: 0, read: 0, output: 0 }], tools: [], compactions: [], compacted: 0,
    hints: { cold: { count: 1, tokens: 25, cost: null }, repeated: [] }, model: "x",
  };
  const m = sessionModel({ kept: { summary, fail: { key: "status.agent.busy", args: {} } } }, t);
  assert.equal(m.chart.title, "Tokens per request");
  assert.deepEqual(m.chart.bars, [{ share: 0.25, marked: false }, { share: 1, marked: false }]);
  assert.equal(m.chart.note, "2 requests");
  assert.equal(m.mix.words, "input 25% · cache write 25% · cache read 50% · output 0%");
  assert.deepEqual(m.top, { title: "Largest requests", rows: [{ left: "#2", right: "40" }] });
  assert.equal(m.sub, "No sub-agents");
  assert.equal(m.compactions, "No compactions");
  assert.deepEqual(m.hints.lines, ["The cache went cold 1 times: 25 tokens written again"]);
  assert.equal(m.note, "Showing the last summary. Another summary is still running");
  const none = sessionModel({ kept: { summary: { ...summary, hints: { cold: null, repeated: [] } }, fail: null } }, t);
  assert.deepEqual([none.hints.lines, none.hints.none, none.note], [["Nothing in the record points to a saving"], true, null]);
}

console.log("ok");

// The usage tabs. Sums are [tokens, dollars, tokens without a list price].
const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const T = NOW - 3600000;
const sum = (tokens, cost, unpriced = 0) => [tokens, cost, unpriced];
const USAGE = {
  done: true, started: Date.parse("2026-11-20T09:00:00.000Z"), since: "2026-10-22", today: "2026-12-01", total: sum(1250000, 4.5, 3000),
  progress: { files: 40, bytes: 9e9, left: 0 }, skipped: 0, unreadable: 0, size: 5e6,
  sessions: [
    { kind: "claude", project: "/home/someone/work/app", start: T, account: "/home/someone/.claude", tokens: 1200000, cost: 4.5, unpriced: 0 },
    { kind: "claude", project: null, start: null, account: null, tokens: 3000, cost: 0, unpriced: 3000 },
    { kind: "codex", project: "/home/someone/work/tool", start: T, account: "/home/someone/.codex", tokens: 47000, cost: 0, unpriced: 47000 },
  ], moreSessions: 2,
  projects: [{ project: "/home/someone/work/app", sessions: 2, tokens: 1203000, cost: 4.5, unpriced: 3000 }], moreProjects: 0,
  accounts: [
    { kind: "claude", path: "/home/someone/.claude", other: false, unassigned: false, today: sum(1200000, 4.5), week: sum(9e6, 30, 3000), month: sum(2e7, 70), all: sum(3e7, 99), limits: null },
    { kind: "claude", path: "/elsewhere/.claude-x", other: false, unassigned: false, today: sum(0, 0), week: sum(0, 0), month: sum(0, 0), all: sum(0, 0), limits: null },
    { kind: "codex", path: "/home/someone/.codex", other: false, unassigned: false, today: sum(47000, 0, 47000), week: sum(47000, 0, 47000), month: sum(47000, 0, 47000), all: sum(47000, 0, 47000),
      limits: { at: NOW - 120000, raw: { primary: { used_percent: 24, window_minutes: 10080, resets_at: null }, secondary: null, plan_type: "prolite" } } },
    { kind: "claude", path: "/home/someone/.claude-old", other: true, unassigned: false, today: sum(0, 0), week: sum(0, 0), month: sum(2e6, 8), all: sum(2e6, 8), limits: null },
    { kind: "claude", path: "/home/someone/.claude-work", other: true, unassigned: false, today: sum(0, 0), week: sum(0, 0), month: sum(0, 0), all: sum(1e6, 2), limits: null },
    { kind: "codex", path: null, other: true, unassigned: false, today: sum(0, 0), week: sum(0, 0), month: sum(5, 0, 5), all: sum(5, 0, 5), limits: null },
    { kind: "codex", path: null, other: false, unassigned: true, today: sum(0, 0), week: sum(0, 0), month: sum(0, 0), all: sum(9e6, 0, 9e6), limits: null },
  ],
};
const kept = (over = {}) => ({ at: NOW, usage: USAGE, fail: null, why: null, ...over });

// Before sums: node missing, a failure, reading; a busy run reads on.
{
  const noNode = { key: "status.agent.noNode", args: {} };
  assert.deepEqual(todayModel({ noNode, usage: null }, t), { kind: "line", text: t("status.agent.noNode"), dim: true });
  assert.deepEqual(accountsModel({ noNode, usage: kept() }, t, NOW).kind, "line");
  const fail = { key: "status.usage.broken", args: { file: "/app/workbench/usage-index.json" } };
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail, why: "broken" } }, t), { kind: "line", text: t("status.usage.broken", fail.args), dim: true });
  assert.deepEqual(todayModel({ usage: null }, t), { kind: "skeleton", shape: "today" });
  assert.deepEqual(accountsModel({ usage: null }, t, NOW), { kind: "skeleton", shape: "accounts" });
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail: { key: "status.agent.busy", args: {} }, why: "busy" } }, t), { kind: "skeleton", shape: "today" });
}

// Today: the day's sum, sessions and projects with how many more; tokens alone without a price.
{
  const m = todayModel({ usage: kept() }, t);
  assert.equal(m.kind, "today");
  assert.equal(m.note, null);
  assert.equal(m.total, "Today 1.3M · $4.50");
  assert.deepEqual([m.sessions.title, m.sessions.note], ["Sessions today", "2 more"]);
  const at = new Date(T).toTimeString().slice(0, 5);
  assert.deepEqual(m.sessions.rows, [
    { left: "work/app · " + at, right: "1.2M · $4.50" },
    { left: "(no folder) · –", right: "3K" },
    { left: "work/tool · " + at + " · Codex", right: "47K" },
  ]);
  assert.deepEqual([m.projects.note, m.projects.rows], [null, [{ left: "work/app · 2 sessions", right: "1.2M · $4.50" }]]);
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, total: sum(0, 0) } }) }, t).total, "No agent used tokens today");
}

// Behind: how much is left, at most 99%; a failure after sums: the last ones and why.
{
  const behind = { ...USAGE, done: false, progress: { files: 40, bytes: 2e10, left: 7.5e9 } };
  assert.equal(todayModel({ usage: kept({ usage: behind }) }, t).note, "Indexing the agents' records: 62% · 7.5 GB left");
  assert.equal(todayModel({ usage: kept({ usage: { ...behind, progress: { files: 1, bytes: 1e9, left: 1 } } }) }, t).note.startsWith("Indexing the agents' records: 99% · "), true);
  const fail = { key: "status.usage.slow", args: { seconds: 20 } };
  assert.equal(accountsModel({ usage: kept({ fail, why: "slow" }) }, t, NOW).note, "Showing the last index. Indexing took over 20 s");
  assert.deepEqual([bytesWords(2e10), bytesWords(5.12e8), bytesWords(64000), bytesWords(10)], ["20.0 GB", "512 MB", "64 KB", "1 KB"]);
}

// Accounts: a row an account, dollars where there is a price, tokens where there is none, a dash
// for nothing; limits for Claude from their reads, for Codex from the index; the start of the
// count and the notes.
{
  const limits = { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.744, resetsAt: null }], plan: "Max", fetchedAt: NOW - 3 * 3600000 }, fail: null },
    "/elsewhere/.claude-x": { at: NOW, limits: null, fail: { key: "status.limitsNoFile", args: { file: "/elsewhere/.claude-x/.claude.json" } } },
    "/home/someone/.claude-old": { at: NOW, limits: { windows: [{ id: "5h", used: 0.5, resetsAt: null }], plan: null, fetchedAt: NOW }, fail: null } };
  const m = accountsModel({ usage: kept(), limits, home: "/home/someone" }, t, NOW);
  assert.deepEqual(m.heads, ["Account", "Today", "7 days", "30 days", "All"]);
  assert.deepEqual(m.rows, [
    { label: "Claude · ~/.claude", cells: ["$4.50", "$30.00", "$70.00", "$99.00"], limits: "7d 74% · Max plan · as of 3h ago" },
    { label: "Claude · /elsewhere/.claude-x", cells: ["–", "–", "–", "–"], limits: "No usage file for this account: /elsewhere/.claude-x/.claude.json" },
    { label: "Codex · ~/.codex", cells: ["47K tok", "47K tok", "47K tok", "47K tok"], limits: "7d 24% · prolite plan · as of 2m ago" },
    { label: "Claude · unlisted · ~/.claude-old", cells: ["–", "–", "$8.00", "$8.00"], limits: null },
    { label: "Claude · unlisted · ~/.claude-work", cells: ["–", "–", "–", "$2.00"], limits: null },
    { label: "Codex · another account", cells: ["–", "–", "5 tok", "5 tok"], limits: null },
    { label: "Codex · Unassigned", cells: ["–", "–", "–", "9M tok"], limits: null },
  ]);
  assert.deepEqual(accountsModel({ usage: kept(), limits, home: "/home/someone" }, translator("ko"), NOW).rows.slice(3, 6).map((row) => row.label),
    ["Claude · 목록 밖 · ~/.claude-old", "Claude · 목록 밖 · ~/.claude-work", "Codex · 다른 계정"]);
  const started = new Date(USAGE.started);
  const date = started.getFullYear() + "-" + String(started.getMonth() + 1).padStart(2, "0") + "-" + String(started.getDate()).padStart(2, "0");
  assert.deepEqual(m.foot, ["Counted since " + date + "; records from before then count while they were on disk (from 2026-10-22)", "Dollar sums leave out models without a list price"]);
  const more = accountsModel({ usage: kept({ usage: { ...USAGE, skipped: 3, unreadable: 1, accounts: [USAGE.accounts[0]] } }), limits: null, home: "/home/someone" }, translator("ko"), NOW);
  assert.deepEqual(more.foot.slice(2), ["압축된 Codex 기록 3개를 건너뛰었습니다: 이 node는 zstd를 읽지 못합니다", "기록 파일·폴더 1개를 읽지 못했습니다"]);
  assert.equal(more.rows[0].limits, null, "no limits read yet");
}

// A Claude folder off the list may be unticked in the Settings popup or still ticked and gone
// from disk (its folder renamed, its disk ejected): its name says it is off the list and never
// that it was removed.
for (const lang of ["en", "ko"]) {
  const tr = translator(lang);
  const label = accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, tr, NOW).rows.find((row) => row.label.endsWith("~/.claude-old")).label;
  assert.equal(label.includes(tr("status.folders.removed")), false, lang + ": " + label);
  assert.equal(label, tr("status.usage.unlistedClaude", { folder: "~/.claude-old" }));
}

// What a popup remembers for the next one: the last summary per target, the least recently used
// dropped past KEPT_SESSIONS.
{
  forgetPopupMemory();
  const target = (i) => ({ path: "/r" + i + ".jsonl", on: null, address: "t" + i });
  const kept = (i) => ({ target: target(i), at: i, stamp: "s" + i, summary: { n: i }, missing: false, fail: null, why: null });
  assert.equal(recallSession(target(0)), null);
  for (let i = 0; i < KEPT_SESSIONS; i++) rememberSession(kept(i));
  assert.equal(recallSession(target(0)).stamp, "s0", "recalled, so now the most recently used");
  rememberSession(kept(KEPT_SESSIONS));
  assert.equal(recallSession(target(1)), null, "the least recently used goes first");
  assert.equal(recallSession(target(0)).stamp, "s0");
  assert.equal(recallSession(target(KEPT_SESSIONS)).stamp, "s" + KEPT_SESSIONS);
  assert.equal(recallSession({ ...target(0), on: "far" }), null, "the same path on another machine is another target");
  rememberSession({ ...kept(0), stamp: "s0b" });
  assert.equal(recallSession(target(0)).stamp, "s0b", "one entry per target, the last kept");
  forgetPopupMemory();
  assert.equal(recallSession(target(0)), null);
}

// A popup remembers summaries, never a failure: an answer with no summary (a run past its time, no
// record yet) forgets what was kept for its target, and one that failed after a summary keeps the
// summary without the failure.
{
  forgetPopupMemory();
  const target = { path: "/r.jsonl", on: null, address: "t1" };
  rememberSession({ target, at: 1, stamp: "s1", summary: { n: 1 }, missing: false, fail: null, why: null });
  const late = { key: "status.agent.slow", args: {} };
  rememberSession({ target, at: 2, stamp: "s1", summary: { n: 1 }, missing: false, fail: late, why: "timeout" });
  assert.deepEqual([recallSession(target)?.summary, recallSession(target)?.fail, recallSession(target)?.why], [{ n: 1 }, null, null]);
  rememberSession({ target, at: 3, stamp: null, summary: null, missing: false, fail: late, why: "timeout" });
  assert.equal(recallSession(target), null, "no summary: nothing kept");
  rememberSession({ target, at: 4, stamp: "s4", summary: { n: 4 }, missing: false, fail: null, why: null });
  rememberSession({ target, at: 5, stamp: null, summary: null, missing: true, fail: null, why: null });
  assert.equal(recallSession(target), null, "the record gone: nothing kept");
  forgetPopupMemory();
}

// What a popup opened again runs first: the summary it recalled, once, even before it is due.
{
  const target = { path: "/r.jsonl", on: null, address: "t1" };
  const base = { tab: "session", target, kept: { target, at: 0, why: null }, noNode: null, nodeKnown: true, running: false };
  assert.equal(nextRun(base, 1), null);
  assert.equal(nextRun({ ...base, recheck: { summary: true } }, 1), "summary");
  assert.equal(nextRun({ ...base, recheck: { summary: true }, noNode: { key: "status.agent.noNode", args: {} } }, 1), null);
}

// An account's limits say how old they are by the Status bar's rule: days from 24 hours.
{
  const aged = (ms) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: null }], plan: null, fetchedAt: NOW - ms }, fail: null } }, home: "/home/someone" }, t, NOW).rows[0].limits;
  assert.deepEqual([aged(59000), aged(1017 * 60000), aged(24 * 3600000), aged(2 * 86400000 + 5 * 3600000)],
    ["7d 50% · as of 59s ago", "7d 50% · as of 16h ago", "7d 50% · as of 1d ago", "7d 50% · as of 2d ago"]);
}
