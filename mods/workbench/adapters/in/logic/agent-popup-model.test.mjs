// bun agent-popup-model.test.mjs: what the Agent popup draws from the bar's items and the session
// summary and the usage index, and what it runs next.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import { agentHead, agentTabs, openingTab, popupHead, headSummary, sessionModel, todayModel, accountsModel, OTHER_CARD_MS, nextRun, money, bytesWords, AGENT_TABS, pastTime, dayWord, resetTime, WEEKDAY_DAYS, nextMarksAsk, rememberMarks, agentMarks, USAGE_SPANS,
  rememberSession, recallSession, forgetPopupMemory, KEPT_SESSIONS, usageShown, rememberUsage, recallUsage, forgetLimits, keptLimits, sameBar, stepTab, chartLanes, startBar, stepBar, walkedLane, walkedBar,
  NO_WALK, walkOn, litBar, pointAt, pointOff, walkKey, chartKeysTip } from "./agent-popup-model.js";
import { USAGE_MS, BEHIND_MS } from "../../../core/app/usage-index.js";
import { translator, formatMonthDay } from "../../../core/i18n/i18n.js";
import { REREAD_MS, readSummary } from "../../../core/app/session-helper.js";
import { AGENT_READERS } from "../../../core/domain/agent-readers.js";
import { LIMITS_STALE_MS } from "../../../core/app/claude-limits.js";
import { nextDay, windowTip, faceOf } from "./status-face.js";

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
  assert.deepEqual(popupHead(agentHead(items), null, t), { title: "Opus 5.5 · high", detail: "Claude Code", total: "12K tokens · $0.50", tip: "$0.50 at API list prices" });
  assert.equal(popupHead(null, { totals: { tokens: 5, cost: null } }, t).total, "5 tokens");
  // The money is at API list prices: said in the total's tooltip, in the Status bar's words.
  assert.equal(popupHead(agentHead(items), null, t).tip, "$0.50 at API list prices");
  assert.equal(popupHead(agentHead(items), null, translator("ko")).tip, "API 정가 환산 $0.50");
  assert.equal(popupHead(null, { totals: { tokens: 5, cost: null } }, t).tip, null, "no money, no tooltip");
}

// The summary the header sums up: one the popup read itself on any tab; the one an earlier popup
// kept only under This session, which draws it, as Today and Accounts don't read it again.
{
  const kept = { totals: { tokens: 1e6, cost: 6.5 } }, own = { totals: { tokens: 2.1e6, cost: 7 } };
  assert.deepEqual(["session", "today", "accounts"].map((tab) => headSummary({ tab, summary: kept, recalled: kept })), [kept, null, null]);
  assert.deepEqual(["session", "today", "accounts"].map((tab) => headSummary({ tab, summary: own, recalled: kept })), [own, own, own]);
  assert.equal(headSummary({ tab: "session", summary: null, recalled: null }), null);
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
  const target = { path: "/r.jsonl", on: null, address: "t1", kind: "claude" };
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
  assert.equal(nextRun({ ...base, target: { none: { key: "status.agent.unread", args: { name: "Codex" } } } }, 0), "node");
  assert.equal(nextRun({ ...base, target: { none: {} }, nodeKnown: true }, 0), null);
  assert.equal(nextRun({ ...base, target: { ...target, on: "far" } }, 0), "node", "a remote record says nothing of node here");
  assert.equal(nextRun({ ...base, target: { ...target, on: "far" }, nodeKnown: true }, 0), "summary");
  assert.equal(nextRun({ ...base, noNode: { key: "status.agent.noNode", args: {} }, nodeKnown: true }, 0), null);
  // A new day by the helper's clock: sums whose day has ended (usage.ends) are read again at the
  // first look after its end, well before USAGE_MS.
  const night = new Date(2026, 11, 1, 23, 59, 50).getTime(), midnight = new Date(2026, 11, 2).getTime(), morning = midnight + 5000;
  const read = (at, ends, fail = null) => ({ at, usage: { done: true, today: "2026-12-01", ends }, fail, why: fail ? "failed" : null });
  assert.equal(nextRun({ ...base, tab: "today", usage: read(night, midnight), accounts: [] }, morning), "usage");
  assert.equal(nextRun({ ...base, tab: "accounts", usage: read(night, midnight), accounts: [], limits: {} }, morning), "usage");
  assert.equal(nextRun({ ...base, tab: "today", usage: read(night, midnight), accounts: [] }, night + 5000), null, "the same day");
  // A run started before midnight and answered after it: its sums are of the day before, read
  // again at once.
  assert.equal(nextRun({ ...base, tab: "today", usage: read(morning, midnight), accounts: [] }, morning + 1000), "usage");
  // A run started at 23:59:55 that failed at 00:00:05 with the day before's sums kept: it waits
  // from its end as any failure does.
  const failed = { key: "status.usage.failed", args: {} };
  assert.equal(nextRun({ ...base, tab: "today", usage: read(morning, midnight, failed), accounts: [] }, morning + 1000), null);
  assert.equal(nextRun({ ...base, tab: "today", usage: read(morning, midnight, failed), accounts: [] }, morning + USAGE_MS), "usage");
  // The helper in a time zone behind this one: its day goes on past this computer's midnight.
  assert.equal(nextRun({ ...base, tab: "today", usage: read(morning, midnight + 9 * 3600000), accounts: [] }, morning + 1000), null);
}

// What Today and Accounts draw: this popup's answer, else what the popup before left, each only
// for the account folders chosen now and while the helper's day it was read on lasts (usage.ends).
{
  forgetPopupMemory();
  const now = new Date(2026, 11, 2, 9, 0).getTime();
  const chosen = { add: ["/a"], remove: [] };
  const accounts = [{ kind: "claude", path: "/a", real: "/a" }, { kind: "claude", path: "/b", real: "/b" }];
  const tomorrow = new Date(2026, 11, 3).getTime(), midnight = new Date(2026, 11, 2).getTime();
  const answer = (ends, tokens, fail = null) => ({ at: now - 1000, usage: { done: true, today: "2026-12-02", ends, total: [tokens, 0, 0], days: [[tokens, 0, 0]], sessions: [], moreSessions: 0, projects: [], moreProjects: 0 }, fail, why: fail ? "failed" : null });
  const failed = { key: "status.usage.failed", args: { machine: "", detail: "boom" } };
  const limits = { "/a": { at: now - 1000, limits: { windows: [], plan: null, fetchedAt: now - 5000 }, fail: null } };
  const recalled = { folders: chosen, accounts, usage: answer(tomorrow, 5), limits };
  const own = answer(tomorrow, 7);
  const view = (rest) => ({ usage: null, accounts: null, limits: null, folders: null, recalled: null, ...rest });
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: chosen }), chosen, now), { usage: own, limits: null });
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: chosen, recalled }), chosen, now), { usage: own, limits }, "the limits before until this popup reads them");
  assert.deepEqual(usageShown(view({ recalled }), chosen, now), { usage: recalled.usage, limits });
  assert.deepEqual(usageShown(view({ recalled }), { add: [], remove: [] }, now), { usage: null, limits: null }, "other folders chosen");
  assert.deepEqual(usageShown(view({ recalled: { ...recalled, usage: answer(midnight, 5) } }), chosen, now), { usage: null, limits: null }, "yesterday's");
  // The helper in a time zone behind this one dates its day 2026-12-01 at this computer's 09:00:
  // its answer is of today while that day lasts, recalled or this popup's.
  const behind = (tokens) => { const one = answer(now + 3 * 3600000, tokens); return { ...one, usage: { ...one.usage, today: "2026-12-01" } }; };
  assert.deepEqual(usageShown(view({ usage: behind(7), accounts, folders: chosen }), chosen, now).usage, behind(7));
  assert.deepEqual(usageShown(view({ recalled: { ...recalled, usage: behind(5) } }), chosen, now).usage, behind(5));
  assert.deepEqual(usageShown(view({ usage: own, accounts, folders: { add: [], remove: [] } }), chosen, now).usage, null, "read for other folders");
  // A failed first run: the sums before, with its reason.
  const shown = usageShown(view({ usage: { at: now, usage: null, fail: failed, why: "failed" }, folders: chosen, recalled }), chosen, now);
  assert.deepEqual([shown.usage.usage, shown.usage.fail], [recalled.usage.usage, failed]);
  assert.equal(todayModel({ noNode: null, usage: shown.usage }, t, now).note, "Showing the last index. " + t("status.usage.failed", failed.args));
  // A failed run after midnight with nothing of today: the reason alone.
  assert.equal(usageShown(view({ usage: answer(midnight, 7, failed), accounts, folders: chosen }), chosen, now).usage.usage, null);
  assert.equal(todayModel({ noNode: null, usage: usageShown(view({ usage: answer(midnight, 7, failed), accounts, folders: chosen }), chosen, now).usage }, t, now).kind, "line");

  // What is kept: plain data, a good answer only, the limits without a failure.
  assert.equal(recallUsage(), null);
  rememberUsage({ folders: chosen, accounts, usage: answer(tomorrow, 5, failed), limits: null });
  rememberUsage({ folders: chosen, accounts, usage: { at: now, usage: null, fail: { key: "status.agent.noNode", args: {} }, why: "noNode" }, limits: null });
  assert.equal(recallUsage(), null, "no failed answer, no missing node");
  const lost = { "/a": { at: now, limits: null, fail: failed }, "/b": { at: now, limits: limits["/a"].limits, fail: failed } };
  rememberUsage({ folders: chosen, accounts, usage: own, limits: lost });
  assert.deepEqual(recallUsage(), { folders: chosen, accounts, usage: own, limits: { "/b": { at: now, limits: limits["/a"].limits, fail: null } } });
  // An answer read before the limits keeps the limits kept for the same folders.
  rememberUsage({ folders: chosen, accounts, usage: answer(tomorrow, 9), limits: null });
  assert.deepEqual(recallUsage().limits, { "/b": { at: now, limits: limits["/a"].limits, fail: null } });
  rememberUsage({ folders: { add: [], remove: [] }, accounts, usage: answer(tomorrow, 9), limits: null });
  assert.equal(recallUsage().limits, null, "not the limits of other folders");
  forgetPopupMemory();
  assert.equal(recallUsage(), null);

  // The limits are kept apart from the index: limits read after an index run that failed replace
  // the ones kept, so the next popup draws the share read last, not an older one.
  const share = (used, at) => ({ "/a": { at, limits: { windows: [{ id: "5h", used, resetsAt: null }], plan: null, fetchedAt: at - 100 }, fail: null } });
  rememberUsage({ folders: chosen, accounts, usage: own, limits: share(0.2, now - 60000) });
  rememberUsage({ folders: chosen, accounts, usage: answer(tomorrow, 7, failed), limits: share(0.9, now) });
  assert.deepEqual(usageShown(view({ recalled: recallUsage() }), chosen, now), { usage: own, limits: share(0.9, now) }, "the good index answer before, the limits read last");
  forgetPopupMemory();

  // The folder chosen is a link that leads to another account since the limits were read (the
  // account found has another real path): those limits aren't recalled for the account now.
  rememberUsage({ folders: chosen, accounts: [{ kind: "claude", path: "/a", real: "/accounts/one" }], usage: own, limits: share(0.4, now) });
  assert.deepEqual(recallUsage().limits, share(0.4, now));
  rememberUsage({ folders: chosen, accounts: [{ kind: "claude", path: "/a", real: "/accounts/two" }], usage: answer(tomorrow, 8), limits: null });
  assert.equal(recallUsage().limits, null, "not the limits of the account the link led to before");
  forgetPopupMemory();

  // Folders found without an account whose limits are kept: its limits don't come back with a folder
  // at the same real path later. The others' stay, and other folders chosen drop none.
  const pair = ["/a", "/b"].map((path) => ({ kind: "claude", path, real: path }));
  const both = { "/a": share(0.4, now)["/a"], "/b": share(0.6, now)["/a"] };
  rememberUsage({ folders: chosen, accounts: pair, usage: null, limits: both });
  forgetLimits({ add: [], remove: [] }, []);
  assert.deepEqual(Object.keys(keptLimits(chosen, pair)), ["/a", "/b"]);
  forgetLimits(chosen, pair.slice(1));
  assert.deepEqual(Object.keys(keptLimits(chosen, pair)), ["/b"]);
  forgetPopupMemory();
}

// The tab's line before a summary: node missing, no record, a failure, a record not written yet,
// reading.
{
  const line = (view) => sessionModel(view, t);
  assert.deepEqual(line({ noNode: { key: "status.agent.noNode", args: {} } }), { kind: "line", text: t("status.agent.noNode"), dim: true });
  assert.equal(line({ none: { key: "status.agent.noSession", args: {} } }).text, "No session record for this agent");
  assert.equal(line({ kept: { summary: null, fail: { key: "status.agent.slow", args: { seconds: 20 } } } }).text, "The session summary took over 20 s");
  assert.equal(line({ kept: { summary: null, fail: null, missing: true } }).text, "The session has no record yet");
  assert.deepEqual(line({ kept: null }), { kind: "skeleton", shape: "session" }, "nothing kept: the summary's places, faint, with no words");
}

// A past time, by the local day it falls on as of now: today the clock alone, then yesterday,
// the day before, and days ago; never a month or a day of the month. Midnight passed between the
// two counts as a day.
{
  const ko = translator("ko");
  const now = new Date(2026, 11, 16, 23, 0).getTime();
  const at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  assert.deepEqual([16, 15, 14, 13].map((d) => pastTime(at(d, 21, 26), now, t)), ["21:26", "yesterday 21:26", "2 days ago 21:26", "3 days ago 21:26"]);
  assert.deepEqual([16, 15, 14, 13].map((d) => pastTime(at(d, 21, 26), now, ko)), ["21:26", "어제 21:26", "그제 21:26", "3일 전 21:26"]);
  assert.equal(pastTime(at(16, 23, 50), new Date(2026, 11, 17, 0, 5).getTime(), ko), "어제 23:50", "fifteen minutes before, across midnight");
  assert.equal(pastTime(at(1, 9, 0), new Date(2027, 0, 2, 9, 0).getTime(), t), "32 days ago 09:00", "across a month and a year");
  assert.deepEqual([0, 1, 2, 5].map((n) => dayWord(n, ko)), ["오늘", "어제", "그제", "5일 전"]);
  assert.deepEqual([0, 1, 2, 5].map((n) => dayWord(n, t)), ["today", "yesterday", "2 days ago", "5 days ago"]);
}

// A summary at its fullest, every amount in tokens: the context out of the window the Status bar
// read for the same model, with how far it is to the compaction point; the cache kept, as an
// estimate, with its minutes left; the new tokens (the cache's reads apart) and their kinds; the
// chart's two rows on their own scales; the lists as the helper ranked them. Dollars only in
// tooltips.
const at = (h, m) => new Date(2026, 11, 1, h, m).getTime();
const NOW_S = at(23, 20);
const peakBar = (write, output, after = false) => ({ write: [write, at(21, 0), after], output: [output, at(21, 0), after] });
const request = (over) => ({ n: 9, at: at(21, 26), after: false, cold: false, input: 100, write: 120000, read: 30000, output: 400, tokens: 150500, cost: 1.2, ...over });
const ALL_KNOWN = { input: true, write: true, read: true, output: true };
const FULL = {
  requests: 24, unit: "cost", per: 8, bars: [peakBar(2000, 300), peakBar(120000, 900), peakBar(99000, 4000, true)],
  spans: [[at(20, 50), at(21, 0), 8], [at(21, 0), at(22, 0), 8], [at(22, 0), at(23, 10), 8]],
  writes: [request({}), request({ n: 2, at: at(20, 50) - 86400000, cold: true, write: 110000 }), request({ n: 17, after: true, write: 99000 })],
  outputs: [request({ n: 20, output: 4000 }), request({ n: 12, output: 2000 }), request({ n: 3, output: 1000, cost: null })],
  first: at(20, 50), last: at(23, 10),
  totals: { input: 1000, write5m: 0, write1h: 300000, read: 6000000, output: 100000, tokens: 6401000, cost: 5 },
  costs: { input: 0.004, write: 2.4, read: 1.2, output: 2 }, main: { tokens: 6000000, cost: 4.8 }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
  compactions: [{ at: at(22, 0), n: 17, trigger: "auto", pre: 340000, post: 31000 }], compacted: 6, hints: { cold: { count: 3, tokens: 330000, cost: 2.64 } },
  known: ALL_KNOWN, model: "claude-opus-5-5", context: 157000, window: 1000000, compactAt: 400000, recent: { at: NOW_S, minutes: [0.5, ...Array(59).fill(0)] },
  ttl: "1h", cacheFrom: at(23, 10), requested: null, rewrite: { "5m": 0.785, "1h": 1.256 },
};
const HOUR = 3600000;
// Every string of a model but its tooltips', where the dollars go.
function bodyWords(node, out = []) {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const one of node) bodyWords(one, out);
  else if (node && typeof node === "object") for (const [key, value] of Object.entries(node)) if (!/tip$/i.test(key)) bodyWords(value, out);
  return out;
}
{
  const m = sessionModel({ kept: { summary: FULL, fail: null } }, t, NOW_S);
  assert.equal(m.kind, "summary");
  assert.deepEqual(bodyWords(m).filter((one) => one.includes("$")), [], "no dollars in the body");
  assert.deepEqual([m.context.used, m.context.of, m.context.share, m.context.mark, m.context.right], ["157K", "/ 1M", 0.157, 0.4, "about 243K to compaction"]);
  assert.equal(m.context.tip, "15.7% of the window used · the line marks where it's expected to compact on its own, 400K");
  assert.deepEqual([m.cache.state, m.cache.text, m.cache.left, m.cache.hits], ["kept", "Kept (est.)", "about 50 min left", "input hits 95%"]);
  // Writing the 157K context again for an hour on Opus 5.5 ($8 per million): $1.26.
  assert.equal(m.cache.tip, "Assumed kept for 1 hour from the last request · 95% of the input read from the cache\nWritten again once it expires: about $1.26 for the cache write alone (157K tokens)");
  assert.equal(m.turn, at(23, 10) + HOUR - 50 * 60000 + 1, "drawn again when the minutes left turn 49");
  // The new tokens: the cache writes, the output and the input, without the cache's reads.
  assert.equal(m.fresh.total, "401K");
  assert.deepEqual(m.fresh.parts.map((one) => [one.kind, one.value, Math.round(one.share * 1000) / 1000]), [["write", "300K", 0.748], ["output", "100K", 0.249], ["input", "1K", 0.002]]);
  assert.equal(m.fresh.tip, "Input outside the cache + cache writes + output · $4.40 at API list prices\nwrites $2.40 · output $2.00 · input <$0.01 · apart from what a subscription bills");
  assert.deepEqual([m.read.value, m.read.share, m.read.tip], ["6M", "93.7% of all", "93.7% of all tokens · $1.20 at API list prices"]);
  assert.deepEqual([m.chart.title, m.chart.note, m.chart.legend, m.chart.sub], ["Main thread: 24 requests", "largest of every 8", "6 compactions", null]);
  assert.equal(m.chart.legendTip, t("status.agent.markTip") + " · last compaction 340K → 31K");
  assert.equal(m.chart.tip, t("status.agent.chartTip") + "\n$0.20 a request on average · $0.50 in the last hour\n↓: read the bars by keyboard · ←/→: move · ↑/↓: other row · ↑ on the first row: back to the tabs");
  assert.deepEqual(m.chart.rows.map((row) => [row.kind, row.label, row.scale, row.bars.map((bar) => [Math.round(bar.share * 100) / 100, bar.marked])]),
    [["write", "Cache write", "max 120K", [[0.02, false], [1, false], [0.83, true]]], ["output", "Output", "max 4K", [[0.08, false], [0.23, false], [1, true]]]]);
  assert.deepEqual(m.chart.axis, { from: "20:50", mid: "request order", to: "23:10" });
  const [writes, outputs] = m.lists;
  assert.deepEqual(writes.rows.map((row) => [row.time, row.why, row.right]), [["21:26", "added", "120K"], ["yesterday 20:50", "cold (est.)", "110K"], ["21:26", "compacted", "99K"]]);
  // Each reason short in the row, in full in its tooltip.
  assert.equal(writes.rows[0].tip, "New context written to the cache\n21:26 · wrote 120,000 tokens\nwhole request 150,500 tokens · $1.20");
  assert.deepEqual(writes.rows.slice(1).map((row) => row.tip.split("\n")[0]), ["Wrote the cache again after it went cold (an estimate from the times)", "Right after a compaction"]);
  assert.equal(writes.tip, "3 times a request after the cache's lifetime wrote more than it read · 330K · writes $2.64");
  assert.deepEqual(outputs.rows.map((row) => [row.right, row.share]), [["4K", 1], ["2K", 0.5], ["1K", 0.25]], "a bar of the first row's output");
  assert.equal(outputs.rows[2].tip, "21:26 · output 1,000 tokens\nwhole request 150,500 tokens", "no dollars without a price");
  assert.deepEqual([writes.empty, outputs.empty, writes.count], [null, null, "top 3"]);
  // The first request's writes are all it sent.
  assert.equal(sessionModel({ kept: { summary: { ...FULL, writes: [request({ n: 1 })] }, fail: null } }, t, NOW_S).lists[0].rows[0].why, "1st request");
  // The bar under the pointer, in a row: its request's time, the row's tokens in full, the mark.
  assert.deepEqual(sessionModel({ kept: { summary: FULL, fail: null }, bar: { row: "write", i: 2 } }, t, NOW_S).chart.axis, { text: "21:00 · Cache write 99,000 tokens · after a compaction" });
  assert.deepEqual(sessionModel({ kept: { summary: FULL, fail: null }, bar: { row: "output", i: 9 } }, t, NOW_S).chart.axis.mid, "request order", "a bar gone from a new summary");
  // In Korean.
  const k = sessionModel({ kept: { summary: FULL, fail: null } }, translator("ko"), NOW_S);
  assert.deepEqual([k.context.right, k.cache.text, k.cache.left, k.chart.title, k.chart.note, k.lists[0].rows[1].why], ["압축까지 약 243K", "유지 추정", "약 50분 남음", "본 대화 요청 24회", "8건씩 묶어 최댓값", "재작성 추정"]);
}

// Compacted after the last request: the compaction's time, not the context from before it, and no
// rewrite of that context in the cache's tooltip.
{
  const view = (over, words = t) => sessionModel({ kept: { summary: { ...FULL, ...over }, fail: null } }, words, NOW_S);
  const m = view({ justCompacted: { at: at(23, 15) } });
  assert.deepEqual([m.context.used, m.context.of, m.context.share, m.context.mark, m.context.right], ["Compacted 23:15", null, null, null, null]);
  assert.equal(m.context.tip, "157K before the compaction · The context isn't known until the next response");
  assert.doesNotMatch(m.cache.tip, /Written again/);
  assert.equal(view({ justCompacted: { at: at(23, 15) } }, translator("ko")).context.used, "23:15 압축됨");
  assert.equal(view({ justCompacted: { at: null } }).context.used, "Compacted");
}

// An idle session may be compacted before the point: said from idleFrom on, for an hour's cache,
// until 55 minutes have passed since the last request.
{
  const view = (over, words = t) => sessionModel({ kept: { summary: { ...FULL, context: 279000, compactAt: 365000, idleFrom: 200000, ...over }, fail: null } }, words, NOW_S).context;
  assert.equal(view({}).right, "compacts in 86K or 55m idle");
  assert.match(view({}).tip, / · from 200K, about 55 minutes without a request may compact it sooner \(est\.\)$/);
  assert.equal(view({}, translator("ko")).right, "86K 더 쓰거나 55분 쉬면 압축");
  const plain = "about 86K to compaction";
  assert.equal(view({ cacheFrom: NOW_S - 55 * 60000 + 1 }).right, "compacts in 86K or 55m idle");
  assert.equal(view({ cacheFrom: NOW_S - 55 * 60000 }).right, plain, "55 minutes passed without one");
  assert.deepEqual([view({ ttl: "5m" }).right, view({ idleFrom: null }).right], [plain, plain]);
  assert.deepEqual([view({ context: 200000 }).right, view({ context: 199999 }).right], ["compacts in 165K or 55m idle", "about 165K to compaction"]);
}

// The cache's state by the clock, counted from the last request's start (cacheFrom), not from when
// its response was written: expired once its lifetime passed.
{
  const view = (summary) => sessionModel({ kept: { summary, fail: null } }, t, NOW_S);
  const gone = view({ ...FULL, cacheFrom: NOW_S - 1 - HOUR });
  assert.deepEqual([gone.cache.state, gone.cache.text, gone.cache.left, gone.turn], ["cold", "Expired (est.)", null, null]);
  // The request started an hour and 30 seconds ago and its response came 76 seconds later.
  const slow = view({ ...FULL, cacheFrom: NOW_S - HOUR - 30000, last: NOW_S - HOUR + 46000 });
  assert.equal(slow.cache.state, "cold", "timed from the request's start");
  const one = view({ ...FULL, cacheFrom: NOW_S + 90000 - HOUR });
  assert.deepEqual([one.cache.left, one.turn], ["about 1 min left", NOW_S + 90000], "the last minute turns at the end");
}

// What isn't known says so, never a zero or a guess: no lifetime (another agent, or no read), the
// window and the compaction point of a model the bar's read didn't see, and a kind the record
// doesn't name (a Codex that writes no cache writes), apart from a kind it names with none.
{
  const codex = { ...FULL, unit: "tokens", totals: { ...FULL.totals, write5m: 0, write1h: 0, cost: null }, costs: null, main: { tokens: 6000000, cost: null }, model: "gpt-test-1", window: 258400,
    compactAt: null, ttl: null, rewrite: null, writes: [], known: { ...ALL_KNOWN, write: false } };
  const m = sessionModel({ kept: { summary: codex, fail: null } }, t, NOW_S);
  assert.deepEqual([m.cache.state, m.cache.text, m.cache.left], ["unknown", "Whether it's kept: unknown", null]);
  assert.equal(m.cache.tip, "This record names no cache lifetime · 100% of the input read from the cache");
  assert.deepEqual([m.context.of, m.context.mark, m.context.right], ["/ 258K", null, "compaction point unknown"]);
  const write = m.fresh.parts.find((one) => one.kind === "write");
  assert.deepEqual([write.value, write.share, write.known, m.fresh.total], ["–", 0, false, "101K"], "the unrecorded writes count nowhere");
  assert.deepEqual([m.chart.rows[0].scale, m.chart.rows[0].bars], ["unrecorded", []]);
  assert.deepEqual([m.lists[0].rows, m.lists[0].empty], [[], "Not in this agent's record"]);
  assert.match(m.lists[0].tip, / · This agent's record doesn't name these tokens$/);
  assert.equal(m.fresh.tip, "Input outside the cache + cache writes + output\n– not recorded: Cache write", "no dollars without prices");
  // Recorded, and none written: a zero, and the list says no request wrote.
  const zero = sessionModel({ kept: { summary: { ...codex, known: ALL_KNOWN, totals: { ...codex.totals, write1h: 0 } }, fail: null } }, t, NOW_S);
  assert.deepEqual([zero.fresh.parts[0].value, zero.lists[0].empty], ["0", "No request wrote to the cache"]);
  // A Claude Code record that tells no lifetime (the helper's ttl null): not known, no rewrite line.
  const untold = sessionModel({ kept: { summary: { ...FULL, ttl: null }, fail: null } }, t, NOW_S);
  assert.deepEqual([untold.cache.state, untold.cache.left], ["unknown", null]);
  assert.doesNotMatch(untold.cache.tip, /Written again/);
  // No context yet (after a compaction, before the next response).
  assert.deepEqual([sessionModel({ kept: { summary: { ...FULL, context: null }, fail: null } }, t, NOW_S).context.used], ["unknown"]);
  // No reads recorded: no hit rate.
  assert.equal(sessionModel({ kept: { summary: { ...FULL, known: { ...ALL_KNOWN, read: false }, totals: { ...FULL.totals, read: 0 } }, fail: null } }, t, NOW_S).cache.hits, "input hits unknown");
}

// A failed rerun over the summary kept: the note first, its reason in its tooltip; sub-agents' tokens
// beside the requests, apart, their requests and dollars in its tooltip; one request a bar says so.
{
  const m = sessionModel({ kept: { summary: { ...FULL, per: 1, sub: { files: 2, requests: 9, tokens: 2000, cost: 0.5 } }, fail: { key: "status.agent.slow", args: { seconds: 20 } } } }, t, NOW_S);
  assert.deepEqual(m.note, { text: "Reading again failed · showing the last summary", tip: "The session summary took over 20 s" });
  assert.deepEqual([m.chart.sub, m.chart.subTip, m.chart.note], ["sub-agents 2K apart", "2 sub-agents · 9 requests · 2K tokens · $0.50", null]);
  assert.match(m.chart.tip, /^Each row has its own scale\. A column is one request\./);
  assert.equal(sessionModel({ kept: { summary: FULL, fail: null } }, t, NOW_S).note, null);
}

// sameBar: the Today tab's bars are indexes, This session's { row, i }; moving from one Today bar
// to the next is a change, a new object for the same session bar isn't.
{
  assert.equal(sameBar(0, 1), false);
  assert.equal(sameBar(1, 2), false, "two bars past the first");
  assert.equal(sameBar(2, 2), true);
  assert.equal(sameBar(null, 0), false);
  assert.equal(sameBar(0, null), false);
  assert.equal(sameBar({ row: "write", i: 2 }, { row: "write", i: 2 }), true);
  assert.deepEqual([sameBar({ row: "write", i: 2 }, { row: "output", i: 2 }), sameBar({ row: "write", i: 2 }, { row: "write", i: 3 })], [false, false]);
}

// The cache's lifetime and the window come from the summary's last request: a 5-minute request is
// timed by its own 5 minutes, with the rewrite at that lifetime; a Codex model switched to with no
// window recorded shows none.
{
  const view = (summary) => sessionModel({ kept: { summary, fail: null } }, t, NOW_S);
  const after = view({ ...FULL, cacheFrom: NOW_S - 6 * 60000, ttl: "5m" });
  assert.deepEqual([after.cache.state, after.cache.tip.split(" · ")[0]], ["cold", "Assumed kept for 5 minutes from the last request"]);
  const working = view({ ...FULL, cacheFrom: NOW_S - 60000, ttl: "5m" });
  assert.deepEqual([working.cache.state, working.cache.left], ["kept", "about 4 min left"]);
  assert.match(working.cache.tip, /about \$0\.79 for the cache write alone/, "the rewrite at the request's own lifetime");
  const switched = view({ ...FULL, model: "gpt-b", window: null, compactAt: null, ttl: null, cacheFrom: null, rewrite: null });
  assert.deepEqual([switched.context.of, switched.context.share, switched.context.tip.split(" · ")[0]], ["window unknown", null, "window unknown"]);
  // No list price on the request's terms (fast mode): no rewrite line.
  assert.doesNotMatch(view({ ...FULL, rewrite: { "5m": null, "1h": null } }).cache.tip, /Written again/);
}

// An OpenCode session whose tokens are all its sub-agents' so far: the main thread's requests name
// no kind, but the session's make-up holds what the totals hold; the chart says unrecorded.
{
  const sub = { ...FULL, unit: "tokens", costs: null, known: { input: false, write: false, read: false, output: false }, requests: 0, bars: [], spans: [], writes: [], outputs: [],
    totals: { input: 10, write5m: 200, write1h: 0, read: 300, output: 25, tokens: 535, cost: null }, main: { tokens: 0, cost: null }, sub: { files: 1, requests: 2, tokens: 535, cost: null } };
  const m = sessionModel({ kept: { summary: sub, fail: null } }, t, NOW_S);
  assert.deepEqual([m.fresh.total, m.fresh.parts.map((one) => one.value), m.read.value], ["235", ["200", "25", "10"], "300"]);
  assert.deepEqual(m.chart.rows.map((row) => row.scale), ["unrecorded", "unrecorded"]);
}

// Not recorded apart from zero in the dollars too: a kind no request names has no dollars.
{
  const m = sessionModel({ kept: { summary: { ...FULL, known: { ...ALL_KNOWN, write: false }, totals: { ...FULL.totals, write1h: 0 } }, fail: null } }, t, NOW_S);
  assert.match(m.fresh.tip, /writes not recorded · output \$/);
}

// One of a thing in the singular, from the number before it is grouped.
{
  const one = { ...FULL, requests: 1, per: 1, compacted: 1, sub: { files: 1, requests: 1, tokens: 1, cost: null }, hints: { cold: { count: 1, tokens: 5000, cost: null } },
    bars: [peakBar(1, 1)], spans: [[at(21, 0), at(21, 0), 1]], outputs: [request({ n: 1, output: 1, tokens: 1 })] };
  const m = sessionModel({ kept: { summary: one, fail: null }, bar: { row: "output", i: 0 } }, t, NOW_S);
  assert.deepEqual([m.chart.title, m.chart.legend, m.chart.subTip], ["Main thread: 1 request", "1 compaction", "1 sub-agent · 1 request · 1 token"]);
  assert.match(m.chart.axis.text, /Output 1 token$/);
  assert.match(m.lists[1].rows[0].tip, /output 1 token\nwhole request 1 token/);
  assert.match(m.lists[0].tip, /^Once a request/);
  assert.equal(popupHead(null, { totals: { tokens: 1, cost: null } }, t).total, "1 token");
  assert.equal(sessionModel({ kept: { summary: { ...one, requests: 1200 }, fail: null } }, t, NOW_S).chart.title, "Main thread: 1,200 requests");
  const rewrite = (context) => sessionModel({ kept: { summary: { ...FULL, context }, fail: null } }, t, NOW_S).cache.tip.split("\n")[1];
  assert.deepEqual([rewrite(1), rewrite(1200)], ["Written again once it expires: about $1.26 for the cache write alone (1 token)", "Written again once it expires: about $1.26 for the cache write alone (1K tokens)"]);
}

// A session on another machine whose clock is two hours behind this computer's: the helper counts
// the last hour back from that machine's now, and the tab ages it from when the answer came here,
// so a request ten minutes before the run is in the last hour.
{
  const folder = tempDir("agent-popup-model-");
  const there = Date.parse("2026-12-01T10:00:00.000Z"), here = there + 2 * 3600000;
  const record = join(folder, "far.jsonl");
  // 250,000 input tokens on Opus 5.5 at $4 per million: $1.00.
  const usage = { input_tokens: 250000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 };
  writeFileSync(record, JSON.stringify({ type: "assistant", timestamp: new Date(there - 600000).toISOString(), requestId: "q1", isSidechain: false,
    message: { id: "m1", model: "claude-opus-5-5", content: [{ type: "text", text: "ok" }], usage } }) + "\n");
  // Herdr's exec on that machine: the helper runs here, told that machine's now.
  const exec = async (command, args) => {
    const r = spawnSync(command, [...args, String(there)], { encoding: "utf8" });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const kept = await readSummary({ exec, now: () => here }, { path: record, on: "far", address: "t1", kind: "claude" }, null);
  assert.equal(kept.fail, null);
  assert.match(sessionModel({ kept }, t, here + 60000).chart.tip, / · \$1\.00 in the last hour\n↓: read the bars by keyboard/);

  // On this computer the hour is by the one clock both run on: the time the run took doesn't make a
  // minute younger. The request is 59 and a half minutes before the run, whose answer came 15 s after.
  const ran = there - 600000 + 59.5 * 60000;
  const local = async (command, args) => {
    const r = spawnSync(command, [...args, String(ran)], { encoding: "utf8" });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const own = await readSummary({ exec: local, now: () => ran + 15000 }, { path: record, on: null, address: "t1", kind: "claude" }, null);
  assert.match(sessionModel({ kept: own }, t, ran + 15000).chart.tip, / · \$1\.00 in the last hour/);
  assert.match(sessionModel({ kept: own }, t, ran + 60000).chart.tip, / · \$0(\.00)? in the last hour/, "an hour and half a minute old");
}

// The usage tabs. Sums are [tokens, dollars, tokens without a list price].
const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const T = NOW - 3600000;
const sum = (tokens, cost, unpriced = 0) => [tokens, cost, unpriced];
const model = (kind, id, [today, week, month, all]) => ({ kind, model: id, ids: id === null ? [] : [id], rest: 0, today, week, month, all });
const USAGE = {
  done: true, started: Date.parse("2026-11-20T09:00:00.000Z"), began: "2026-11-20", since: "2026-10-22", today: "2026-12-01", total: sum(1250000, 4.5, 3000),
  // The last 30 days, today last: yesterday $2, 3 days ago $12.30, the other days of the week
  // before today $0.50 but one with nothing, and $0.50 eight days ago.
  days: [...Array.from({ length: 21 }, () => sum(0, 0)), sum(1000, 0.5), sum(1000, 0.5), sum(0, 0), sum(1000, 0.5), sum(1000, 0.5), sum(9e6, 12.3), sum(1000, 0.5), sum(2000, 2), sum(1250000, 4.5, 3000)],
  progress: { files: 40, bytes: 9e9, left: 0 }, skipped: 0, unreadable: 0, size: 5e6,
  sessions: [
    { kind: "claude", project: "/home/someone/work/app", start: T, account: "/home/someone/.claude", tokens: 1200000, cost: 4.5, unpriced: 0 },
    { kind: "claude", project: null, start: null, account: null, tokens: 3000, cost: 0, unpriced: 3000 },
    { kind: "codex", project: "/home/someone/work/tool", start: T, account: "/home/someone/.codex", tokens: 47000, cost: 0, unpriced: 47000 },
  ], moreSessions: 2,
  projects: [{ project: "/home/someone/work/app", sessions: 2, tokens: 1203000, cost: 4.5, unpriced: 3000 }], moreProjects: 0,
  accounts: [
    { kind: "claude", path: "/home/someone/.claude", other: false, limits: null },
    { kind: "claude", path: "/elsewhere/.claude-x", other: false, limits: null },
    { kind: "codex", path: "/home/someone/.codex", other: false,
      limits: { at: NOW - 120000, raw: { primary: { used_percent: 24, window_minutes: 10080, resets_at: null }, secondary: null, plan_type: "prolite" } } },
    { kind: "claude", path: "/home/someone/.claude-old", other: true, limits: null },
  ],
  // Tokens by model: [today, 7 days, 30 days, all].
  models: [
    model("claude", "claude-opus-5-5", [1.2e6, 9e6, 2e7, 3e7]),
    model("codex", "gpt-6.3-astra", [47000, 47000, 47000, 47000]),
    model("claude", "claude-sonnet-5-5", [0, 3000, 3000, 4000]),
    model("codex", "gpt-x", [0, 0, 3000, 5000]),
    model("claude", "claude-opus-5-5-20261120", [0, 0, 1000, 1000]),
    model("claude", "claude-sonnet-4-5", [0, 0, 0, 2e6]),
    model("claude", "claude-haiku-4-5", [0, 0, 0, 5]),
    { ...model("codex", null, [0, 0, 0, 100]), rest: 3 },
    model("claude", null, [0, 0, 0, 9e6]),
  ],
};
const kept = (over = {}) => ({ at: NOW, usage: USAGE, fail: null, why: null, ...over });

// Before sums: node missing, a failure, reading; a busy run reads on.
{
  const noNode = { key: "status.agent.noNode", args: {} };
  assert.deepEqual(todayModel({ noNode, usage: null }, t, NOW), { kind: "line", text: t("status.agent.noNode"), dim: true });
  assert.deepEqual(accountsModel({ noNode, usage: kept() }, t, NOW).kind, "line");
  const fail = { key: "status.usage.broken", args: { file: "/app/workbench/usage-index.json" } };
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail, why: "broken" } }, t, NOW), { kind: "line", text: t("status.usage.broken", fail.args), dim: true });
  assert.deepEqual(todayModel({ usage: null }, t, NOW), { kind: "skeleton", shape: "today" });
  assert.deepEqual(accountsModel({ usage: null }, t, NOW), { kind: "skeleton", shape: "accounts" });
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail: { key: "status.agent.busy", args: {} }, why: "busy" } }, t, NOW), { kind: "skeleton", shape: "today" });
}

// Today, in tokens: today's tokens large, its tooltip what is counted and its dollars at list
// prices; the average of the 7 days before today, a day with nothing counting as zero; a bar a day
// as a share of the tallest, a day with nothing a blank; the bar under the pointer read out; the
// lists as the helper ranked them, each row's facts in its tooltip.
{
  const m = todayModel({ usage: kept(), home: "/home/someone" }, t, NOW);
  assert.equal(m.kind, "today");
  assert.equal(m.note, null);
  assert.deepEqual(m.today, { label: "Today", value: "1.3M tok", state: "tokens",
    tip: "This computer's Claude Code and Codex records\n$4.50 at API list prices · 3K tokens without a list price left out" });
  assert.deepEqual(m.average, { label: "7-day average", value: "1.3M tok", tip: "Yesterday 2K tok · days without use count as zero" },
    "(1K · 4 + 0 + 9M + 2K) / 7 = 1,286,571: eight days ago left out, the empty day counted");
  assert.equal(m.chart.bars.length, 30);
  assert.deepEqual(m.chart.bars.slice(-2).map((bar) => [bar.today, bar.on]), [[false, false], [true, false]]);
  assert.deepEqual([m.chart.bars[26].share, m.chart.bars[28].share, m.chart.bars[29].share], [1, 2000 / 9e6, 1250000 / 9e6], "shares of the tallest day's tokens");
  assert.deepEqual([m.chart.bars[23], m.chart.bars[24].empty], [{ share: 0, empty: true, today: false, on: false }, false], "a day with nothing is a blank, a day with a little is not");
  assert.deepEqual([m.chart.axis, m.chart.tip], [{ from: "29 days ago", to: "today" }, "A blank day had no use\nAmounts are at API list prices\n↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs"]);
  assert.deepEqual(todayModel({ usage: kept(), bar: 26 }, t, NOW).chart.axis, { text: "3 days ago · 9M tok · $12.30" });
  assert.deepEqual(todayModel({ usage: kept(), bar: 29 }, translator("ko"), NOW).chart.axis, { text: "오늘 · 토큰 1.3M · $4.50 + 정가 없는 토큰 3K" });
  assert.deepEqual(todayModel({ usage: kept(), bar: 23 }, t, NOW).chart.axis, { text: "6 days ago · 0 tok" });
  const ko = todayModel({ usage: kept() }, translator("ko"), NOW);
  assert.deepEqual([ko.today.value, ko.average.label, ko.average.tip], ["토큰 1.3M", "직전 7일 평균", "어제 토큰 2K · 쓰지 않은 날도 평균에 포함"]);
  assert.deepEqual([m.sessions.title, m.sessions.count, m.sessions.tip], ["Sessions", "Top 3", "3 of 5 sessions used today"]);
  const at = new Date(T).toTimeString().slice(0, 5);
  assert.deepEqual(m.sessions.rows, [
    { prefix: "", name: "app", tag: null, sub: null, right: "1.2M", tip: "/home/someone/work/app\nClaude Code · started " + at + " · 1.2M tok · $4.50 at API list prices" },
    { prefix: "", name: "(no folder)", tag: null, sub: null, right: "3K", tip: "(no folder)\nClaude Code · started – · 3K tok · 3K tokens without a list price" },
    { prefix: "", name: "tool", tag: "Codex", sub: null, right: "47K", tip: "/home/someone/work/tool\nCodex · started " + at + " · 47K tok · 47K tokens without a list price" },
  ].map((row) => ({ ...row, tip: row.tip.replace("/home/someone", "~") })));
  assert.deepEqual([m.projects.title, m.projects.count, m.projects.tip], ["Projects", "Top 1", "Projects used today: 1"]);
  assert.deepEqual(m.projects.rows, [{ prefix: "work/", name: "app", tag: null, sub: null, right: "1.2M",
    tip: "~/work/app\n2 sessions · 1.2M tok · $4.50 at API list prices · 3K tokens without a list price left out" }]);
  assert.equal(todayModel({ usage: kept() }, t, NOW).projects.rows[0].tip.startsWith("/home/someone/work/app\n"), true, "without a home the folder as it is");
  const alone = todayModel({ usage: kept({ usage: { ...USAGE, projects: [{ ...USAGE.projects[0], sessions: 1 }] } }) }, t, NOW).projects.rows[0].tip;
  assert.equal(alone.split("\n")[1].startsWith("1 session · "), true, alone);
  // An index of three days: three bars, the average of the two before today.
  const short = todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1), sum(3000, 3), sum(4000, 4.5)] } }) }, translator("ko"), NOW);
  assert.deepEqual([short.chart.bars.length, short.chart.axis, short.average.label, short.average.value], [3, { from: "그제", to: "오늘" }, "직전 2일 평균", "토큰 2K"]);
  // Today alone: nothing to compare.
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1)] } }) }, t, NOW).average, null);
  for (const one of [m, short]) assert.doesNotMatch(JSON.stringify(one), /Dec \d|12월/);
}

// Two sessions of one folder's name say when each began, under the name; the others don't.
{
  const twins = [USAGE.sessions[0], { ...USAGE.sessions[0], project: "/elsewhere/app", start: T - 7200000 }, USAGE.sessions[2]];
  const rows = todayModel({ usage: kept({ usage: { ...USAGE, sessions: twins } }) }, t, NOW).sessions.rows;
  const at = (ms) => "started " + new Date(ms).toTimeString().slice(0, 5);
  assert.deepEqual(rows.map((row) => [row.name, row.sub]), [["app", at(T)], ["app", at(T - 7200000)], ["tool", null]]);
}

// Today with no tokens says "No use" only when every record was read into a whole index after a run
// that succeeded; else it isn't known, and the note says why. Some records not read shows on
// Today too, with the counts in its tooltip, tokens or none.
{
  const zero = (over = {}, { bar = null, ...run } = {}) => todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1), sum(0, 0)], sessions: [], moreSessions: 0, projects: [], moreProjects: 0, ...over }, ...run }), bar }, t, NOW);
  const none = zero();
  assert.deepEqual([none.today.state, none.today.value, none.note, none.today.tip], ["none", "No use", null, "This computer's Claude Code and Codex records"]);
  assert.deepEqual([none.sessions.rows, none.projects.rows, none.sessions.tip], [[], [], "Sessions used today: 0"]);
  const behind = zero({ done: false, progress: { files: 40, bytes: 2e10, left: 7.5e9 } });
  assert.deepEqual([behind.today.state, behind.today.value, behind.note], ["unknown", "Not known yet", "Indexing the agents' records: 62% · 7.5 GB left"]);
  const unread = zero({ unreadable: 2, skipped: 1 });
  assert.deepEqual([unread.today.state, unread.note, unread.noteTip],
    ["unknown", "Some records couldn't be read", "1 compressed Codex record skipped: this node can't read zstd\n2 record files or folders couldn't be read"]);
  const failed = zero({}, { fail: { key: "status.usage.slow", args: { seconds: 20 } }, why: "slow" });
  assert.deepEqual([failed.today.state, failed.note, failed.noteTip], ["unknown", "Showing the last index. Indexing took over 20 s", "Showing the last index. Indexing took over 20 s"]);
  // Not known: the chart doesn't call a blank "no use" of every record, and today's column reads
  // the head line's value, not a zero. Whole: no use, and today's column says so.
  const slow = { fail: { key: "status.usage.slow", args: { seconds: 20 } }, why: "slow" };
  const notKnown = [[{ done: false, progress: { files: 40, bytes: 2e10, left: 7.5e9 } }], [{ skipped: 1 }], [{ unreadable: 1 }], [{}, slow]];
  for (const [over, run] of notKnown) {
    assert.equal(zero(over, run).chart.tip, "A blank day had no use in the records read\nAmounts are at API list prices\n↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs", JSON.stringify(over));
    assert.deepEqual(zero(over, { ...run, bar: 1 }).chart.axis, { text: "today · Not known yet" }, JSON.stringify(over));
  }
  assert.equal(none.chart.tip, "A blank day had no use\nAmounts are at API list prices\n↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs");
  assert.deepEqual(zero({}, { bar: 1 }).chart.axis, { text: "today · No use" });
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, unreadable: 1 } }) }, translator("ko"), NOW).chart.tip, "읽어 온 기록에 사용 내역이 없는 날은 빈칸입니다\n금액은 API 정가 환산\n↓: 키보드로 막대 보기 · ←/→: 옮기기 · ↑: 탭으로 돌아가기", "tokens today, some records not read");
  // Some records not read after a run that failed for a long reason: the line says the records
  // first, as a long reason is cut at the line's end; the tooltip has the reason and the counts.
  const broken = { key: "status.usage.broken", args: { file: "/Users/someone/" + "deep/".repeat(40) + "usage-index.json" } };
  const both = zero({ unreadable: 3 }, { fail: broken, why: "broken" });
  assert.equal(both.note, "Some records couldn't be read · Showing the last index. " + t(broken.key, broken.args));
  assert.equal(both.noteTip, "Showing the last index. " + t(broken.key, broken.args) + "\n3 record files or folders couldn't be read");
  const some = todayModel({ usage: kept({ usage: { ...USAGE, unreadable: 1 } }) }, translator("ko"), NOW);
  assert.deepEqual([some.today.state, some.note], ["tokens", "일부 기록을 읽지 못함"], "tokens read, and the note that some weren't");
}

// Behind: how much is left, at most 99%; a failure after sums: the last ones and why.
{
  const behind = { ...USAGE, done: false, progress: { files: 40, bytes: 2e10, left: 7.5e9 } };
  assert.equal(todayModel({ usage: kept({ usage: behind }) }, t, NOW).note, "Indexing the agents' records: 62% · 7.5 GB left");
  assert.equal(todayModel({ usage: kept({ usage: { ...behind, progress: { files: 1, bytes: 1e9, left: 1 } } }) }, t, NOW).note.startsWith("Indexing the agents' records: 99% · "), true);
  const fail = { key: "status.usage.slow", args: { seconds: 20 } };
  assert.equal(accountsModel({ usage: kept({ fail, why: "slow" }) }, t, NOW).note, "Showing the last index. Indexing took over 20 s");
  assert.deepEqual([bytesWords(2e10), bytesWords(5.12e8), bytesWords(64000), bytesWords(10)], ["20.0 GB", "512 MB", "64 KB", "1 KB"]);
}

// Accounts: the limits above the sums, for Claude from their reads, for Codex from the index; the
// sums one table of tokens by agent and model; the start of the count and the notes.
const rowsOf = (m) => m.sums.rows;
{
  const limits = { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.744, resetsAt: null }], plan: "Max", fetchedAt: NOW - 3 * 3600000 }, fail: null },
    "/elsewhere/.claude-x": { at: NOW, limits: null, fail: { key: "status.limitsNoFile", args: { file: "/elsewhere/.claude-x/.claude.json" } } },
    "/home/someone/.claude-old": { at: NOW, limits: { windows: [{ id: "5h", used: 0.5, resetsAt: null }], plan: null, fetchedAt: NOW }, fail: null } };
  const m = accountsModel({ usage: kept(), limits, home: "/home/someone" }, t, NOW);
  assert.deepEqual([m.sums.title, m.sums.head, m.sums.heads], ["Usage on this computer", "Model", ["Today", "7 days", "30 days", "All"]]);
  // Only the accounts with limits or a reason they have none; a folder off the list isn't read.
  assert.deepEqual([m.limits.title, m.limits.hint], ["Limits left", "Left as of each account's reading · projected at its average pace until then"]);
  assert.deepEqual(m.limits.accounts.map((one) => [one.kind, one.label, one.plan, one.age, one.fail, one.windows.length]), [
    ["claude", "~/.claude", "Max", "3 hours ago", null, 1],
    ["claude", "/elsewhere/.claude-x", null, null, "No usage file for this account: /elsewhere/.claude-x/.claude.json", 0],
    ["codex", "~/.codex", "Pro 100", null, null, 1],
  ]);
  assert.equal(m.limits.accounts[0].tip, "Claude Code · ~/.claude · Max plan · as of 3 hours ago");
  assert.equal(m.limits.accounts[2].tip, "Codex · ~/.codex · Pro 100 plan · as of 2 minutes ago", "the age in the tooltip, fresh or not");
  // Limits read before and a read in this popup that failed: the values stay, with the reason.
  const failed = { ...limits["/home/someone/.claude"], fail: { key: "status.limitsFailed", args: { detail: "boom" } } };
  const both = accountsModel({ usage: kept(), limits: { ...limits, "/home/someone/.claude": failed }, home: "/home/someone" }, t, NOW).limits.accounts[0];
  assert.deepEqual([both.windows.length, both.age, both.fail], [1, "3 hours ago", "Couldn't read the account's usage: boom"]);
  // A window without a reset time: its share left and color, no reset and no forecast.
  assert.deepEqual(m.limits.accounts[0].windows[0], { name: "Weekly", share: 0.26, percent: "26%", tone: null, time: "", forecast: null, out: null, past: false, tip: "Weekly 26% left" });
  assert.deepEqual([m.limits.title, accountsModel({ usage: kept(), limits, home: "/home/someone" }, translator("ko"), NOW).limits.title], ["Limits left", "남은 한도"]);
  // Under the table: the start of the count with the first day left from before it, what a dash
  // means only when one shows, then the notes that apply.
  const monthDay = (ms, lang) => formatMonthDay(ms, lang);
  const began = new Date(2026, 10, 20, 12).getTime(), since = new Date(2026, 9, 22, 12).getTime();
  assert.deepEqual(m.foot, { start: "Counted since " + monthDay(began, "en") + " · with records left from " + monthDay(since, "en"), none: "– no use recorded", notes: [] });
  const more = accountsModel({ usage: kept({ usage: { ...USAGE, since: null, skipped: 3, unreadable: 1, accounts: [USAGE.accounts[0]], models: [model("claude", "claude-opus-5-5", [1, 2, 3, 4])] } }), limits: null, home: "/home/someone" }, translator("ko"), NOW);
  assert.deepEqual(more.foot, { start: monthDay(began, "ko") + " 집계 시작", none: null,
    notes: ["압축된 Codex 기록 3개를 건너뛰었습니다: 이 node는 zstd를 읽지 못합니다", "기록 파일·폴더 1개를 읽지 못했습니다"] }, "no dash, no word for it");
  assert.equal(more.limits, null, "no limits read yet");
}

// The models' table: a row an agent's model name, ids of one name together (a date-stamped id),
// an id modelName doesn't know as it is; by 30 days' tokens, then all; an agent's models unused in
// 30 days and the ids the index summed past its limit in "Other models", its tokens of no model in
// "Unknown model", those after every model, an agent's together. Tokens only, a dash for none.
{
  const m = accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, t, NOW);
  const row = (kind, label, about, cells) => ({ kind, label, named: (kind === "claude" ? "Claude · " : "Codex · ") + label,
    tip: (kind === "claude" ? "Claude Code · " : "Codex · ") + about, cells });
  assert.deepEqual(m.sums.rows, [
    row("claude", "Opus 5.5", "claude-opus-5-5, claude-opus-5-5-20261120", ["1.2M", "9M", "20M", "30M"]),
    row("codex", "gpt-6.3-astra", "gpt-6.3-astra", ["47K", "47K", "47K", "47K"]),
    row("codex", "gpt-x", "gpt-x", ["–", "–", "3K", "5K"]),
    row("claude", "Sonnet 5.5", "claude-sonnet-5-5", ["–", "3K", "3K", "4K"]),
    row("claude", "Other models", "Sonnet 4.5, Haiku 4.5", ["–", "–", "–", "2M"]),
    row("claude", "Unknown model", "Tokens of records that name no model, or counted without one (before the index counted by model, or by an older Workbench) from records not read again yet or gone since: deleted, rewritten or unreadable", ["–", "–", "–", "9M"]),
    row("codex", "Other models", "and 3 more", ["–", "–", "–", "100"]),
  ]);
  const text = JSON.stringify(m.sums);
  assert.ok(!text.includes("$"), "no money in the table: " + text);
  const ko = translator("ko");
  assert.deepEqual(rowsOf(accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, ko, NOW)).slice(4).map((row) => [row.label, row.tip]), [
    ["그 밖의 모델", "Claude Code · Sonnet 4.5, Haiku 4.5"],
    ["모델 미상", "Claude Code · 기록에 모델 이름이 없는 토큰입니다. 모델별로 집계하기 전이나 옛 Workbench에서 센 토큰도, 그 기록을 아직 다시 읽지 않았거나 기록이 지워지거나 바뀌거나 읽을 수 없으면 여기에 넣습니다."],
    ["그 밖의 모델", "Codex · 외 3개"],
  ]);
  // A model of the 30 days by one token isn't put with the others; an agent's models unused in 30
  // days are named in the order of the index and with the ids summed past its limit.
  const edge = accountsModel({ usage: kept({ usage: { ...USAGE, models: [
    model("claude", "claude-opus-5-5", [0, 0, 1, 1]), model("claude", "claude-fable-5-2", [0, 0, 0, 9]), { ...model("claude", null, [0, 0, 0, 7]), rest: 2 },
  ] } }), limits: null, home: "/home/someone" }, t, NOW);
  assert.deepEqual(edge.sums.rows.map((row) => [row.label, row.tip, row.cells]), [
    ["Opus 5.5", "Claude Code · claude-opus-5-5", ["–", "–", "1", "1"]],
    ["Other models", "Claude Code · Fable 5.2 and 2 more", ["–", "–", "–", "16"]],
  ]);
  // Every span's tokens are kept whole however rows are put together.
  const small = [model("claude", "claude-opus-5-5", [1, 2, 3, 4]), model("claude", "claude-opus-5-5[1m]", [5, 6, 7, 8]), model("claude", "claude-haiku-4-5", [0, 0, 0, 9]),
    model("codex", "gpt-a", [10, 20, 30, 40]), { ...model("codex", null, [0, 0, 0, 50]), rest: 1 }, model("codex", null, [1, 1, 1, 1])];
  const cells = rowsOf(accountsModel({ usage: kept({ usage: { ...USAGE, models: small } }), limits: null, home: "/home/someone" }, t, NOW)).map((row) => row.cells.map((one) => (one === "–" ? 0 : Number(one))));
  USAGE_SPANS.forEach((span, i) => assert.equal(cells.reduce((n, one) => n + one[i], 0), small.reduce((n, one) => n + one[span], 0), span));
  assert.equal(cells.length, 5, "Opus 5.5 once: " + JSON.stringify(cells));
}

// A limit's reset by the local day it falls on, at this computer's clock: today and tomorrow in
// words, the next days of the week by weekday, later by month and day.
{
  const ko = translator("ko");
  const now = new Date(2026, 11, 21, 9, 30).getTime();
  const on = (day, h = 6, m = 56) => new Date(2026, 11, day, h, m).getTime();
  assert.deepEqual([resetTime(on(21, 23, 59), now, ko), resetTime(on(22, 0, 1), now, ko), resetTime(on(23), now, ko), resetTime(on(21 + WEEKDAY_DAYS), now, ko), resetTime(on(22 + WEEKDAY_DAYS), now, ko)],
    ["오늘 23:59", "내일 00:01", "수 06:56", "일 06:56", "12월 28일 06:56"], "Mon Dec 21: Wed the 23rd, Sun the 27th, then a date on the next Monday");
  assert.deepEqual([resetTime(on(21, 23, 59), now, t), resetTime(on(22), now, t), resetTime(on(23), now, t), resetTime(on(28), now, t)],
    ["today 23:59", "tomorrow 06:56", "Wed 06:56", "Dec 28 06:56"]);
  assert.equal(WEEKDAY_DAYS, 6, "a week ahead would name today's weekday");
  assert.equal(resetTime(new Date(2027, 0, 2, 6, 56).getTime(), new Date(2026, 11, 31, 22, 0).getTime(), ko), "토 06:56", "across a year");
}

// A limit window's row: the window named in a word, the share left, the reset by its day, and the
// whole reading in the tooltip; past its reset a dash and "reset", the share left before in the tooltip.
{
  const H = 3600000, MIN = 60000;
  const one = (window, tr = t, fetchedAt = NOW) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [window], plan: null, fetchedAt }, fail: null } }, home: "/home/someone" }, tr, NOW).limits.accounts[0].windows[0];
  const ko = translator("ko");
  const resets = NOW + 2 * H + 13 * MIN;
  assert.equal(one({ id: "7d", used: 0.5, resetsAt: resets }).time, resetTime(resets, NOW, t));
  // 15% used with 2 h 13 min of 7 days left: about 15.3% by the reset, 85% left now and 85% then.
  assert.equal(one({ id: "7d", used: 0.15, resetsAt: resets }).tip, "Weekly 85% left · resets " + resetTime(resets, NOW, t) + " · about 85% left at reset");
  assert.equal(one({ id: "7d", used: 0.5, resetsAt: resets }).tip, "Weekly 50% left · resets " + resetTime(resets, NOW, t) + " · about 49% left at reset");
  assert.equal(one({ id: "7d", used: 0.5, resetsAt: resets }, ko).tip, "주간 50% 남음 · " + resetTime(resets, NOW, ko) + " 초기화 · 초기화 때 약 49% 남음");
  assert.equal(one({ id: "5h", used: 0.9, resetsAt: NOW + 280 * MIN }).tip, "5-hour 10% left · resets " + resetTime(NOW + 280 * MIN, NOW, t), "no forecast before a tenth of the window had gone");
  assert.deepEqual([one({ id: "5h", used: 0.5, resetsAt: null }).name, one({ id: "5h", used: 0.5, resetsAt: null }, ko).name, one({ id: "7d", used: 0.5, resetsAt: null }, ko).name, one({ id: "1d", used: 0.5, resetsAt: null }).name],
    ["5-hour", "5시간", "주간", "1-day"]);

  // Past its reset the share read is of a window that ended: a dash, "reset", and no forecast; the
  // tooltip says the share left before and that the use since is unknown.
  assert.deepEqual(one({ id: "7d", used: 0.96, resetsAt: NOW - 1000 }), { name: "Weekly", share: 0, percent: "—", tone: null, time: "reset", forecast: null, out: null, past: true,
    tip: "Weekly · 4% left before the reset · use since the reset unknown" });
  const pastKo = one({ id: "7d", used: 0.96, resetsAt: NOW - 1000 }, ko);
  assert.deepEqual([pastKo.percent, pastKo.time, pastKo.tip], ["—", "초기화됨", "주간 · 초기화 전 4% 남음 · 초기화 이후 사용량 미확인"]);

  // The forecast, at the pace up to the reading (5h: 300 minutes; read at NOW, the window started
  // 300 minutes before its reset): the share by the reset, the time it runs out, or that it may
  // have run out already.
  const forecast = (used, leftMinutes, tr = t, fetchedAt = NOW, id = "5h") => one({ id, used, resetsAt: NOW + leftMinutes * MIN }, tr, fetchedAt).forecast;
  // 150 of 300 minutes gone, 40% used: 80% used by the reset, 20% left.
  assert.deepEqual(forecast(0.4, 150), { kind: "reset", text: "about 20% left at reset" });
  assert.deepEqual(forecast(0.4, 150, ko), { kind: "reset", text: "초기화 때 약 20% 남음" });
  assert.deepEqual(forecast(0.5, 150), { kind: "reset", text: "about 0% left at reset" }, "all of it right at the reset");
  // 150 minutes gone, 75% used: all of it 200 minutes after the start, 50 minutes from now.
  assert.deepEqual(forecast(0.75, 150), { kind: "out", text: "runs out in about 50m" });
  assert.deepEqual(forecast(0.75, 150, ko), { kind: "out", text: "약 50분 뒤 소진" });
  // The same reading an hour old: by its pace it ran out 10 minutes ago.
  assert.deepEqual(one({ id: "5h", used: 0.75, resetsAt: NOW + 90 * MIN }, t, NOW - 60 * MIN).forecast, { kind: "unknown", text: "may have run out by now" });
  assert.equal(one({ id: "5h", used: 0.75, resetsAt: NOW + 90 * MIN }, ko, NOW - 60 * MIN).forecast.text, "이미 소진됐을 수 있음");
  // 7 days: 2 of 7 days gone at 60%, all of it 3 days and 8 hours after the start, 1 day and 8
  // hours after the reading.
  assert.deepEqual(forecast(0.6, 5 * 1440, t, NOW, "7d"), { kind: "out", text: "runs out in about 1d 8h" });
  // None: before a tenth had gone when read, without a reset time, all of it used, past the reset,
  // a window of an unknown length.
  assert.equal(forecast(0.9, 271), null, "under a tenth of the window gone");
  assert.notEqual(forecast(0.9, 270), null, "a tenth gone");
  assert.equal(one({ id: "5h", used: 0.5, resetsAt: null }).forecast, null);
  assert.equal(forecast(1, 150), null, "all of it used");
  assert.equal(forecast(0.5, -1), null, "past its reset");
  assert.equal(forecast(0.5, 150, t, NOW, "7d_opus"), null, "a window of an unknown length");
  assert.deepEqual(forecast(0, 150), { kind: "reset", text: "about 100% left at reset" }, "nothing used");

  // When the tab is to be drawn again: the first time a row changes by the clock alone, the
  // forecast's running out (it turns "may have run out") or else the reset (it turns past).
  // At local noon, read 40 minutes before, so already stale: the rows' own times, each within the
  // local day.
  const AT = new Date(2026, 11, 1, 12).getTime();
  const READ = AT - 40 * MIN;
  const turn = (windows, fetchedAt = READ, scoped = []) => accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [USAGE.accounts[0]] } }), limits: { "/home/someone/.claude": { at: AT, limits: { windows, scoped, plan: null, fetchedAt }, fail: null } }, home: "/home/someone" }, t, AT).turn;
  assert.ok(nextDay(AT) - AT > 271 * MIN, "the times below come before AT's local midnight");
  // 5h from AT - 150 minutes, read 110 minutes in at 50%: all of it 220 minutes in.
  assert.equal(turn([{ id: "5h", used: 0.5, resetsAt: AT + 150 * MIN }]), AT + 70 * MIN, "runs out 70 minutes from now");
  assert.equal(turn([{ id: "5h", used: 0.2, resetsAt: AT + 150 * MIN }]), AT + 150 * MIN, "not before the reset");
  assert.equal(turn([{ id: "5h", used: 0.75, resetsAt: AT + 150 * MIN }]), AT + 150 * MIN, "may have run out already: the reset");
  assert.equal(turn([{ id: "5h", used: 0.9, resetsAt: AT + 271 * MIN }]), AT + 271 * MIN, "no forecast: the reset");
  assert.equal(turn([{ id: "7d", used: 0.5, resetsAt: AT + 30 * MIN }, { id: "5h", used: 0.5, resetsAt: AT + 150 * MIN }]), AT + 30 * MIN, "the first of them");
  assert.equal(turn([{ id: "7d", used: 0.1, resetsAt: AT + 5 * 1440 * MIN }], READ, [{ id: "7d", model: "Fable", used: 0.97, resetsAt: AT + 5 * 1440 * MIN }]), AT - 2 * 1440 * MIN + (2 * 1440 - 40) * MIN / 0.97,
    "a model's own limit counts");
  assert.equal(turn([{ id: "5h", used: 0.5, resetsAt: null }, { id: "7d", used: 0.5, resetsAt: AT - 1000 }]), null, "nothing changes by the clock");
  // The reset's day words (resetTime) turn at the mod's local midnight, with no row's own time
  // before it; values read 10 minutes ago turn stale 20 minutes and a millisecond from now.
  assert.equal(turn([{ id: "7d", used: 0.1, resetsAt: AT + 3 * 1440 * MIN }]), nextDay(AT), "a reset days away: its words at midnight");
  assert.equal(turn([{ id: "5h", used: 0.5, resetsAt: null }], AT - 10 * MIN), AT + 20 * MIN + 1, "the first moment the card says its age");
  assert.equal(turn([{ id: "5h", used: 0.5, resetsAt: null }], AT - LIMITS_STALE_MS - 1), null, "already stale, no reset");
  assert.equal(accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, t, NOW).turn, NOW - 2 * MIN + LIMITS_STALE_MS + 1, "the Codex card, read 2 minutes ago, turns stale");

  // The row shows the forecast's words only when the limit runs out before the reset; every
  // forecast is in the tooltip.
  const row = (used, leftMinutes, fetchedAt = NOW) => one({ id: "5h", used, resetsAt: NOW + leftMinutes * MIN }, t, fetchedAt);
  assert.deepEqual([row(0.75, 150).out, row(0.4, 150).out, row(0.75, 90, NOW - 60 * MIN).out, row(0.9, 271).out], ["runs out in about 50m", null, null, null]);
  assert.match(row(0.75, 150).tip, / · runs out in about 50m$/);
  assert.match(row(0.4, 150).tip, / · about 20% left at reset$/);
  assert.match(row(0.75, 90, NOW - 60 * MIN).tip, / · may have run out by now$/);
  assert.equal(one({ id: "5h", used: 0.75, resetsAt: NOW + 150 * MIN }, ko).tip, "5시간 25% 남음 · " + resetTime(NOW + 150 * MIN, NOW, ko) + " 초기화 · 약 50분 뒤 소진");

  // The share left, 100 less the whole percent used, its bar's fill and its color: from 25% and
  // from 10% left.
  const left = (used) => { const row = one({ id: "7d", used, resetsAt: null }); return [row.percent, row.share, row.tone]; };
  assert.deepEqual([-0.15, 0, 0.15, 0.74, 0.75, 0.89, 0.9, 0.996, 1, 1.2].map(left), [
    ["100%", 1, null], ["100%", 1, null], ["85%", 0.85, null], ["26%", 0.26, null], ["25%", 0.25, "warn"], ["11%", 0.11, "warn"],
    ["10%", 0.1, "bad"], ["0%", 0, "bad"], ["0%", 0, "bad"], ["0%", 0, "bad"]]);
  // The Status bar shows the same window with the same percent left and the same color, in its
  // text and its tooltip, either side of each mark.
  const bar = (used) => faceOf({ id: "limits", section: "agent", state: "shown",
    value: { windows: [{ id: "7d", used, resetsAt: null }], plan: null, fetchedAt: NOW, age: 0, readAt: NOW, agent: "Claude Code" } }, t);
  for (const used of [-0.15, 0, 0.15, 0.744, 0.745, 0.894, 0.895, 0.996, 1]) {
    const [percent, , tone] = left(used);
    assert.deepEqual([bar(used).text, bar(used).tone], ["7d " + percent, tone], String(used));
    assert.equal(windowTip({ id: "7d", used, resetsAt: null }, NOW, t), "7d limit " + percent + " left", String(used));
  }
}

// A model's own 7-day limit (claude-limits.js scoped): a row right after the 7-day window, which
// then says it is the whole; one without a 7-day window beside it at the end; an account without
// any keeps "7 days".
{
  const H = 3600000;
  const scopedRows = (limits, tr = t) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { plan: null, fetchedAt: NOW, ...limits }, fail: null } }, home: "/home/someone" }, tr, NOW).limits.accounts[0].windows;
  const windows = [{ id: "5h", used: 0.1, resetsAt: NOW + H }, { id: "7d", used: 0.87, resetsAt: NOW + 57 * H }];
  const fable = { id: "7d", model: "Fable", used: 0.617, resetsAt: NOW + 57 * H };
  assert.deepEqual(scopedRows({ windows, scoped: [fable] }).map((row) => [row.name, row.percent, row.time]),
    [["5-hour", "90%", resetTime(NOW + H, NOW, t)], ["Weekly", "13%", resetTime(NOW + 57 * H, NOW, t)], ["Fable", "38%", resetTime(NOW + 57 * H, NOW, t)]]);
  assert.deepEqual(scopedRows({ windows, scoped: [fable] }, translator("ko")).map((row) => row.name), ["5시간", "주간", "Fable"]);
  assert.match(scopedRows({ windows, scoped: [fable] })[2].tip, /^Fable Weekly 38% left · resets /);
  assert.match(scopedRows({ windows, scoped: [fable] }, translator("ko"))[2].tip, /^Fable 주간 38% 남음 · /);
  assert.deepEqual(scopedRows({ windows: [windows[0]], scoped: [fable] }).map((row) => row.name), ["5-hour", "Fable"]);
  assert.deepEqual(scopedRows({ windows }).map((row) => row.name), ["5-hour", "Weekly"], "no list read: the windows alone");
}

// A Codex account's limits come from its rollout in the same shape: each window's time left and forecast.
{
  const resets = Math.round((NOW + 150 * 60000) / 1000);
  const codex = { ...USAGE.accounts[2], limits: { at: NOW - 60000, raw: { primary: { used_percent: 56, window_minutes: 300, resets_at: resets }, secondary: { used_percent: 10, window_minutes: 10080, resets_at: null }, plan_type: "plus" } } };
  const m = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [codex] } }), limits: null, home: "/home/someone" }, t, NOW);
  assert.deepEqual(m.limits.accounts[0].windows.map((one) => [one.name, one.percent, one.time, one.forecast?.kind ?? null]), [["5-hour", "44%", resetTime(NOW + 150 * 60000, NOW, t), "out"], ["Weekly", "90%", "", null]]);
  assert.deepEqual([m.limits.accounts[0].kind, m.limits.accounts[0].plan, m.limits.accounts[0].age], ["codex", "Plus", null]);
}

// Every model's own limit is drawn, in the order read.
{
  const H = 3600000;
  const codex = { ...USAGE.accounts[2], limits: null };
  const scoped = [{ id: "7d", model: "Fable", used: 0.6, resetsAt: NOW + 57 * H }, { id: "7d", model: "Sonnet", used: 0.2, resetsAt: NOW + 57 * H }];
  const limits = { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: NOW + 57 * H }], scoped, plan: null, fetchedAt: NOW }, fail: null } };
  const m = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [USAGE.accounts[0], codex] } }), limits, home: "/home/someone" }, t, NOW);
  assert.deepEqual(m.limits.accounts[0].windows.map((row) => [row.name, row.percent]), [["Weekly", "50%"], ["Fable", "40%"], ["Sonnet", "80%"]]);
}

// The tab a popup opens on: This session without one, the tab given, a TypeError for any other.
{
  assert.deepEqual([openingTab(undefined), openingTab(null), openingTab("accounts"), openingTab("today")], ["session", "session", "accounts", "today"]);
  assert.throws(() => openingTab("limits"), TypeError);
}

// Every models' row and card carries its agent as its kind, drawn as the agent's icon, and no
// agent's name in its words: a Codex account with no folder too. The card's tooltip names the agent in full.
{
  const nowhere = { ...USAGE.accounts[2], path: null, other: true };
  const m = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [nowhere] } }), limits: null, home: "/home/someone" }, t, NOW);
  const rows = rowsOf(m);
  assert.deepEqual(new Set(rows.map((row) => row.kind)), new Set(USAGE.models.map((one) => one.kind)));
  const names = AGENT_READERS.flatMap((one) => [one.name, one.short]);
  assert.ok(rows.every((row) => !names.some((name) => row.label.includes(name))), JSON.stringify(rows.map((row) => row.label)));
  assert.deepEqual([m.limits.accounts[0].label, m.limits.accounts[0].tip.startsWith("Codex · ")], ["Another account", true]);
}

// The card of an account no folder holds goes once its last record is older than the longest limit
// window, 7 days: exactly that old it is drawn, and the tab is drawn again the moment after. A
// folder's card of an older record stays, and the tokens of the account whose card went stay in
// the table.
{
  const DAY_MS = 86400000;
  const raw = USAGE.accounts[2].limits.raw;
  const nowhere = (age) => ({ kind: "codex", path: null, other: true, limits: { at: NOW - age, raw } });
  const folder = { ...USAGE.accounts[2], limits: { at: NOW - 8 * DAY_MS, raw } };
  const tab = (accounts) => accountsModel({ usage: kept({ usage: { ...USAGE, accounts } }), limits: null, home: "/home/someone" }, t, NOW);
  assert.equal(OTHER_CARD_MS, 7 * DAY_MS);
  const edge = tab([nowhere(7 * DAY_MS)]);
  assert.deepEqual(edge.limits.accounts.map((card) => card.label), ["Another account"]);
  assert.equal(edge.turn, NOW + 1, "drawn again the moment it goes");
  assert.equal(tab([nowhere(7 * DAY_MS + 1)]).limits, null, "a millisecond older");
  const both = tab([folder, nowhere(8 * DAY_MS)]);
  assert.deepEqual(both.limits.accounts.map((card) => card.label === "Another account"), [false], "the folder's card stays");
  assert.deepEqual(rowsOf(both), rowsOf(tab([folder])), "the tokens stay in the table");
}

// The agents' icons a popup keeps from Herdr's program table, by its key: the programs with an
// icon, a one-color glyph unless tint is false; what isn't a list keeps the icons kept.
{
  forgetPopupMemory();
  assert.deepEqual(agentMarks(), {});
  const older = nextMarksAsk(), newer = nextMarksAsk();
  rememberMarks([{ key: "claude", icon: "icons/claude.svg", tint: true }, { key: "codex", icon: "icons/codex.png", tint: false }, { key: "pi", icon: null, tint: true }], newer);
  assert.deepEqual(agentMarks(), { claude: { icon: "icons/claude.svg", tint: true }, codex: { icon: "icons/codex.png", tint: false } });
  rememberMarks(undefined, nextMarksAsk());
  assert.deepEqual(Object.keys(agentMarks()), ["claude", "codex"]);
  // Two popups' asks answered out of order: the older ask's answer doesn't replace the newer one's.
  rememberMarks([{ key: "claude", icon: "icons/old.svg", tint: true }], older);
  assert.equal(agentMarks().claude.icon, "icons/claude.svg", "an older ask's late answer");
  assert.throws(() => rememberMarks([], undefined), TypeError, "an answer must say which ask it is");
  forgetPopupMemory();
}

// Two agents' rows of the same words: each row's named puts its agent's short name first, for a
// drawing without the icons, and its tooltip says the agent in full.
{
  for (const lang of ["en", "ko"]) {
    const tr = translator(lang);
    const rows = rowsOf(accountsModel({ usage: kept({ usage: { ...USAGE, models: [model("claude", null, [0, 0, 0, 3000]), model("codex", null, [0, 0, 0, 8000])] } }), limits: null, home: "/home/someone" }, tr, NOW));
    const word = tr("status.usage.unknownModel"), why = tr("status.usage.unknownModelWhy");
    assert.deepEqual(rows.map((row) => [row.label, row.named, row.tip]), [
      [word, "Claude · " + word, "Claude Code · " + why],
      [word, "Codex · " + word, "Codex · " + why],
    ], lang);
  }
}

// The start of the count and the first day left from before it are the helper's dates, compared
// and written on its calendar: a helper in Seoul that began at 01:00 on Dec 10 there began on
// Dec 10, whatever the mod's time zone, and records from Dec 9 are earlier.
{
  const start = (began, since) => accountsModel({ usage: kept({ usage: { ...USAGE, started: Date.parse("2026-12-09T16:00:00.000Z"), began, since } }), limits: null, home: "/home/someone" }, t, NOW).foot.start;
  assert.equal(start("2026-12-10", "2026-12-09"), "Counted since Dec 10 · with records left from Dec 9");
  assert.equal(start("2026-12-10", "2026-12-10"), "Counted since Dec 10", "nothing from before the start");
  assert.equal(start("2026-12-10", null), "Counted since Dec 10");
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
  const target = { path: "/r.jsonl", on: null, address: "t1", kind: "claude" };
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
  const target = { path: "/r.jsonl", on: null, address: "t1", kind: "claude" };
  const base = { tab: "session", target, kept: { target, at: 0, why: null }, noNode: null, nodeKnown: true, running: false };
  assert.equal(nextRun(base, 1), null);
  assert.equal(nextRun({ ...base, recheck: { summary: true } }, 1), "summary");
  assert.equal(nextRun({ ...base, recheck: { summary: true }, noNode: { key: "status.agent.noNode", args: {} } }, 1), null);
}

// An account's card says how old its values are only once the Status bar calls them stale
// (claude-limits.js LIMITS_STALE_MS, 30 minutes), by the Status bar's rule in words; the tooltip
// says it always.
{
  const card = (ms, tr = t) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: null }], plan: "Ultra", fetchedAt: NOW - ms }, fail: null } }, home: "/home/someone" }, tr, NOW).limits.accounts[0];
  assert.equal(LIMITS_STALE_MS, 30 * 60000);
  assert.deepEqual([card(LIMITS_STALE_MS - 1000).age, card(LIMITS_STALE_MS).age, card(LIMITS_STALE_MS + 1000).age, card(LIMITS_STALE_MS + 60000).age], [null, null, "30 minutes ago", "31 minutes ago"]);
  assert.deepEqual([card(1017 * 60000).age, card(24 * 3600000).age, card(2 * 86400000 + 5 * 3600000).age], ["16 hours ago", "1 day ago", "2 days ago"]);
  const ko = translator("ko");
  assert.deepEqual([card(19 * 60000, ko).age, card(31 * 60000, ko).age, card(2 * 86400000, ko).age], [null, "31분 전", "2일 전"]);
  assert.equal(card(19 * 60000, ko).tip, "Claude Code · ~/.claude · Ultra 플랜 · 19분 전 기준");
  // A Codex account goes by the same line.
  const codex = (ms) => accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [{ ...USAGE.accounts[2], limits: { ...USAGE.accounts[2].limits, at: NOW - ms } }] } }), limits: null, home: "/home/someone" }, t, NOW).limits.accounts[0].age;
  assert.deepEqual([codex(29 * 60000), codex(31 * 60000)], [null, "31 minutes ago"]);
}

// The forecast takes the pace when the share was read (fetchedAt): a reading left as it is
// doesn't turn slower while the popup stays open. The time left and "none past the reset" go by
// now.
{
  const H = 3600000, MIN = 60000;
  const row = (window, fetchedAt, now) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: fetchedAt, limits: { windows: [window], plan: null, fetchedAt }, fail: null } }, home: "/home/someone" }, t, now).limits.accounts[0].windows[0];
  const window = { id: "5h", used: 0.4, resetsAt: NOW + 4 * H };
  // 40% read when a fifth of the window had gone: all of it 2.5 hours after the start, 1.5 hours
  // after the reading; an hour later 30 minutes are left.
  assert.deepEqual([row(window, NOW, NOW).forecast?.text, row(window, NOW, NOW + H).forecast?.text], ["runs out in about 1h 30m", "runs out in about 30m"]);
  assert.equal(row(window, NOW, NOW + 2 * H).forecast.kind, "unknown", "past the time it ran out by that pace");
  assert.equal(row(window, NOW, NOW + 3 * H).time, resetTime(NOW + 4 * H, NOW + 3 * H, t));
  assert.equal(row(window, NOW, NOW + 4 * H + 1000).forecast, null, "past its reset");
  assert.equal(row({ id: "5h", used: 0.9, resetsAt: NOW + 280 * MIN }, NOW, NOW + 2 * H).forecast, null, "read before a tenth of the window had gone");
}

// A day whose tokens had no list price is a bar of its tokens like any other: the bar under the
// pointer and today's tooltip name the tokens without a list price, the dollars of the rest.
{
  const days = [sum(1000, 0.5), sum(3.4e6, 0, 3.4e6), sum(3.6e6, 1.2, 3.4e6), sum(5e5, 0, 5e5)];
  const m = todayModel({ usage: kept({ usage: { ...USAGE, days } }) }, t, NOW);
  assert.deepEqual(m.chart.bars.map((bar) => [bar.share, bar.empty]), [[1000 / 3.6e6, false], [3.4e6 / 3.6e6, false], [1, false], [5e5 / 3.6e6, false]], "one scale: tokens");
  assert.deepEqual([m.today.value, m.today.tip.split("\n")[1]], ["500K tok", "500K tokens without a list price"]);
  assert.equal(m.average.value, "2.3M tok", "(1K + 3.4M + 3.6M) / 3");
  const read = (bar) => todayModel({ usage: kept({ usage: { ...USAGE, days } }), bar }, t, NOW).chart.axis.text;
  assert.deepEqual([read(0), read(1), read(2), read(3)], ["3 days ago · 1K tok · $0.50", "2 days ago · 3.4M tok · 3.4M tokens without a list price",
    "yesterday · 3.6M tok · $1.20 + 3.4M tokens without a list price", "today · 500K tok · 500K tokens without a list price"]);
  assert.doesNotMatch(JSON.stringify(m), /\$[\d.]+\+/, "no + after a sum of money");
}

// A session of today that began yesterday says its day, as every past time of the popup does.
{
  const evening = new Date(NOW);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(21, 26, 0, 0);
  const sessions = [{ ...USAGE.sessions[0], start: evening.getTime() }];
  const m = todayModel({ usage: kept({ usage: { ...USAGE, sessions } }) }, t, NOW);
  assert.match(m.sessions.rows[0].tip, / · started yesterday 21:26 · /);
}

// ←/→ between the tabs: the nearest tab that is not off that way, nothing past either end (no
// wrapping), nothing when every tab is off.
{
  const tabs = (on, off = []) => ["session", "today", "accounts"].map((id) => ({ id, on: id === on, off: off.includes(id) }));
  assert.deepEqual([stepTab(tabs("today"), -1), stepTab(tabs("today"), 1)], ["session", "accounts"]);
  assert.equal(stepTab(tabs("session", ["today"]), 1), "accounts", "an off tab is passed over");
  assert.equal(stepTab(tabs("accounts", ["today"]), -1), "session");
  assert.equal(stepTab(tabs("session", ["today", "accounts"]), 1), null, "nothing to move to");
  assert.deepEqual([stepTab(tabs("session"), -1), stepTab(tabs("accounts"), 1)], [null, null], "the ends stop");
  const noNode = agentTabs("today", { key: "status.agent.noNode", args: {} }, t);
  assert.deepEqual([stepTab(noNode, -1), stepTab(noNode, 1)], [null, null], "every tab off");
  assert.throws(() => stepTab(tabs("today"), 0), TypeError);
}

// The bars the keyboard walks: This session's rows with bars, Today's days, none elsewhere.
{
  const bars = (n) => Array.from({ length: n }, () => ({ share: 1 }));
  const session = { kind: "summary", chart: { rows: [{ kind: "write", bars: bars(45) }, { kind: "output", bars: [] }] } };
  assert.deepEqual(chartLanes(session), [{ row: "write", count: 45 }], "a kind not recorded has no bars to walk");
  assert.deepEqual(chartLanes({ kind: "today", chart: { bars: bars(3) } }), [{ row: null, count: 3 }]);
  for (const kind of ["line", "skeleton", "accounts"]) assert.deepEqual(chartLanes({ kind }), [], kind);
  assert.deepEqual(chartLanes({ kind: "today", chart: { bars: [] } }), []);
  assert.equal(startBar([]), null);
}

// Walking Today's days: the walk starts on the newest; ←/→ one day, stopping at both ends; Home/End the
// first and the last; ↑/↓ stay; from no day, any key lights the newest; a day past the last (fewer
// days drawn now) is taken as the last.
{
  const days = [{ row: null, count: 3 }];
  assert.equal(startBar(days), 2);
  assert.deepEqual(["left", "right", "home", "end", "up", "down"].map((key) => stepBar(days, 1, key)), [0, 2, 0, 2, 1, 1]);
  assert.deepEqual([stepBar(days, 0, "left"), stepBar(days, 2, "right")], [0, 2], "the ends stop");
  assert.equal(stepBar(days, null, "left"), 2, "from no day, the newest");
  assert.deepEqual(["left", "home", "end"].map((key) => stepBar(days, 7, key)), [1, 0, 2], "from past the last, as from the last");
  assert.throws(() => stepBar(days, 1, "pageup"), TypeError);
}

// Walking This session's two rows: the newest cache write first; ↓/↑ the same column of the other
// row, stopping at the last and the first row. A new summary of fewer bars keeps the row walked and
// brings the bar into it; a row left without bars hands the walk to the first row that has some.
{
  const rows = [{ row: "write", count: 45 }, { row: "output", count: 45 }];
  assert.deepEqual(startBar(rows), { row: "write", i: 44 });
  assert.deepEqual(stepBar(rows, { row: "write", i: 10 }, "down"), { row: "output", i: 10 });
  assert.deepEqual(stepBar(rows, { row: "output", i: 10 }, "down"), { row: "output", i: 10 });
  assert.deepEqual(stepBar(rows, { row: "write", i: 10 }, "up"), { row: "write", i: 10 });
  assert.deepEqual(stepBar(rows, { row: "output", i: 10 }, "left"), { row: "output", i: 9 });
  assert.deepEqual(stepBar(rows, { row: "output", i: 10 }, "home"), { row: "output", i: 0 });
  const fewer = [{ row: "write", count: 31 }, { row: "output", count: 31 }];
  assert.deepEqual(walkedBar(fewer, { row: "output", i: 59 }), { row: "output", i: 30 }, "the row kept, the bar brought into it");
  assert.deepEqual(["home", "end", "left", "right"].map((key) => stepBar(fewer, { row: "output", i: 59 }, key)),
    [{ row: "output", i: 0 }, { row: "output", i: 30 }, { row: "output", i: 29 }, { row: "output", i: 30 }]);
  const writeOnly = [{ row: "write", count: 45 }];
  assert.deepEqual(walkedBar(writeOnly, { row: "output", i: 10 }), { row: "write", i: 10 }, "a row gone: the first left");
  assert.deepEqual([walkedLane(rows, { row: "output", i: 45 }), walkedLane(writeOnly, { row: "output", i: 0 }), walkedLane([], { row: "write", i: 0 })], [1, 0, -1]);
  assert.deepEqual([walkedBar(rows, null), walkedBar([], { row: "write", i: 0 })], [null, null]);
}

// The chart's state kept on the bars drawn: a pointer off them goes, the walk is brought into its
// row (or the first row left), and without bars both go.
{
  const rows = [{ row: "write", count: 31 }, { row: "output", count: 31 }];
  const at = (row, i) => ({ row, i });
  const cases = [
    [{ pointer: at("output", 31), walk: at("output", 59), last: "pointer" }, rows, { pointer: null, walk: at("output", 30), last: "pointer" }, "past the row's end"],
    [{ pointer: at("output", 30), walk: null, last: "pointer" }, rows, { pointer: at("output", 30), walk: null, last: "pointer" }, "on a bar: kept"],
    [{ pointer: at("output", 3), walk: at("output", 3), last: "keys" }, [{ row: "write", count: 31 }], { pointer: null, walk: at("write", 3), last: "keys" }, "the row gone"],
    [{ pointer: at("write", -1), walk: null, last: "pointer" }, rows, { pointer: null, walk: null, last: "pointer" }, "not an index"],
    [{ pointer: 3, walk: 5, last: "keys" }, [], { pointer: null, walk: null, last: "keys" }, "no bars: no walk"],
    [{ pointer: 29, walk: 40, last: "keys" }, [{ row: null, count: 30 }], { pointer: 29, walk: 29, last: "keys" }, "Today's days"],
  ];
  for (const [state, lanes, kept, why] of cases) assert.deepEqual(walkOn(state, lanes), kept, why);
}

// The bar lit: the walk's when the keys came last, else the pointer's, else the walk's.
{
  const cases = [
    [NO_WALK, null],
    [{ pointer: 4, walk: null, last: "pointer" }, 4],
    [{ pointer: 4, walk: 7, last: "pointer" }, 4],
    [{ pointer: 4, walk: 7, last: "keys" }, 7],
    [{ pointer: null, walk: 7, last: "pointer" }, 7],
    [{ pointer: 4, walk: null, last: "keys" }, 4],
  ];
  for (const [state, lit] of cases) assert.equal(litBar(state), lit, JSON.stringify(state));
  assert.deepEqual(pointAt({ pointer: null, walk: 7, last: "keys" }, 7), { pointer: 7, walk: 7, last: "pointer" }, "the pointer, the latest input, on the bar lit already");
  assert.deepEqual(pointOff({ pointer: 4, walk: 7, last: "pointer" }, null), { pointer: null, walk: 7, last: "pointer" }, "leaving Today's days keeps the walk");
  assert.deepEqual(pointOff({ pointer: { row: "write", i: 4 }, walk: null, last: "pointer" }, "write"), { pointer: null, walk: null, last: "pointer" }, "leaving the pointer's row");
  assert.deepEqual(pointOff({ pointer: { row: "output", i: 4 }, walk: null, last: "pointer" }, "write"), { pointer: { row: "output", i: 4 }, walk: null, last: "pointer" }, "the leave of a row after another row's bar's enter");
  assert.deepEqual(pointOff({ pointer: null, walk: { row: "write", i: 2 }, last: "keys" }, "write"), { pointer: null, walk: { row: "write", i: 2 }, last: "keys" }, "no pointer to clear");
}

// The keys on a chart: ↓ starts on the bar lit (startBar without one), ↑ from the first row's bar
// lit ends the walk; while it walks, BAR_KEYS move from the bar lit; the rest isn't taken, Tab with
// it.
{
  const rows = [{ row: "write", count: 45 }, { row: "output", count: 45 }];
  const at = (row, i) => ({ row, i });
  const s = (pointer, walk, last) => ({ pointer, walk, last });
  const cases = [
    [NO_WALK, rows, "down", s(null, at("write", 44), "keys"), "↓ with nothing lit: the newest bar"],
    [s(at("output", 3), null, "pointer"), rows, "down", s(at("output", 3), at("output", 3), "keys"), "↓ on the pointer's bar"],
    [s(null, at("write", 9), "keys"), rows, "down", s(null, at("output", 9), "keys"), "↓ again: the other row"],
    [s(null, at("output", 9), "keys"), rows, "down", s(null, at("output", 9), "keys"), "the last row stops ↓"],
    [s(null, at("write", 9), "keys"), rows, "up", s(null, null, "keys"), "↑ from the first row ends it"],
    [s(at("write", 3), at("write", 3), "keys"), rows, "up", s(at("write", 3), null, "keys"), "↑ ends it, the pointer's bar lit"],
    [s(at("write", 3), at("output", 9), "pointer"), rows, "up", s(at("write", 3), null, "pointer"), "↑ from the pointer's bar, the latest, in the first row"],
    [s(null, 3, "keys"), [{ row: null, count: 30 }], "up", s(null, null, "keys"), "Today's days are one row"],
    [NO_WALK, rows, "up", null, "↑ with no walk"],
    [NO_WALK, rows, "tab", null, "Tab with no walk"],
    [s(null, at("write", 9), "keys"), rows, "tab", null, "Tab while it walks"],
    [NO_WALK, [], "down", null, "↓ without bars"],
    [s(null, 3, "keys"), [], "down", null, "a walk with no bars left is over"],
    [s(at("write", 10), at("output", 20), "pointer"), rows, "right", s(at("write", 10), at("write", 11), "keys"), "from the pointer's bar, the latest"],
    [s(at("write", 10), at("output", 20), "keys"), rows, "right", s(at("write", 10), at("output", 21), "keys"), "from the walk's bar, the latest"],
    [s(null, at("output", 20), "pointer"), rows, "up", s(null, at("write", 20), "keys"), "↑"],
    [s(null, at("output", 20), "pointer"), rows, "home", s(null, at("output", 0), "keys"), "Home in the row shown"],
    [s(null, at("output", 20), "keys"), rows, "cmd-left", null, "a modified key"],
    [s(null, at("output", 20), "keys"), rows, "pageup", null, "another key"],
    [NO_WALK, rows, "left", null, "← with no walk is the tabs'"],
  ];
  for (const [state, lanes, key, next, why] of cases) assert.deepEqual(walkKey(state, lanes, key), next, why);
}

// The keys named in a chart's tooltip: none without bars, ↑/↓ between the rows only with another.
{
  assert.equal(chartKeysTip([], t), null);
  assert.equal(chartKeysTip([{ row: null, count: 30 }], t), "↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs");
  assert.equal(chartKeysTip([{ row: "write", count: 1 }, { row: "output", count: 1 }], t), "↓: read the bars by keyboard · ←/→: move · ↑/↓: other row · ↑ on the first row: back to the tabs");
}

console.log("ok");
