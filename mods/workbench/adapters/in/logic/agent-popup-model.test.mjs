// bun agent-popup-model.test.mjs: what the Agent popup draws from the bar's items and the session
// summary and the usage index, and what it runs next.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import { agentHead, agentTabs, openingTab, popupHead, headSummary, sessionModel, todayModel, accountsModel, OTHER_CARD_MS, nextRun, money, bytesWords, AGENT_TABS, pastTime, dayWord, resetTime, WEEKDAY_DAYS, nextMarksAsk, rememberMarks, agentMarks, USAGE_SPANS,
  rememberSession, recallSession, forgetPopupMemory, KEPT_SESSIONS, usageShown, rememberUsage, recallUsage } from "./agent-popup-model.js";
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

// A summary in tokens (a model without a price): the numbers, the chart, the mix and the list go
// by tokens, the cold cache without money, a failure after it said under the summary. No
// compaction and no sub-agent: the line leaves both out.
{
  const at = new Date(2026, 11, 1, 9, 5).getTime();
  const now = at + 120000;
  const summary = {
    requests: 2, priced: false, unit: "tokens", per: 1, bars: [10, 40], spans: [[at, at, 1], [at + 60000, at + 60000, 1]], first: at, last: at + 60000,
    totals: { input: 25, write5m: 25, write1h: 0, read: 50, output: 0, tokens: 100, cost: null }, costs: null, main: { tokens: 100, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    top: [{ n: 2, at: null, model: "x", cost: null, parts: null, after: false, tokens: 40, input: 5, write: 0, read: 30, output: 5 }], tools: [], compactions: [], compacted: 0, marks: [false, false],
    hints: { cold: { count: 1, tokens: 25, cost: null }, repeated: [] }, model: "x", context: 35, recent: { at: now, minutes: [40, 10, ...Array(58).fill(0)] },
  };
  const m = sessionModel({ kept: { summary, fail: { key: "status.agent.busy", args: {} } } }, t, now);
  // The total is a count of tokens here, and its name says so.
  assert.deepEqual(m.stats, [{ value: "100", label: "total tokens" }, { value: "50/h", label: "last hour" }, { value: "50%", label: "cache hits" }, { value: "35", label: "context now" }]);
  assert.equal(sessionModel({ kept: { summary, fail: null } }, translator("ko"), now).stats[0].label, "총 토큰");
  // A record that names its model's context window (a Codex rollout's): the context out of it.
  assert.equal(sessionModel({ kept: { summary: { ...summary, window: 258400 }, fail: null } }, t, now).stats[3].value, "35/258K");
  assert.equal(m.line, "2 requests · 50 tokens a request on average");
  assert.equal(m.chart.title, "Tokens per request");
  assert.deepEqual(m.chart.bars, [{ share: 0.25, marked: false, on: false }, { share: 1, marked: false, on: false }]);
  assert.deepEqual([m.chart.note, m.chart.scale, m.chart.axis, m.chart.legend], [null, "40", { from: "09:05", to: "09:06" }, null]);
  assert.equal(m.mix.title, "Token mix");
  assert.deepEqual(m.mix.parts.map((one) => [one.kind, one.share, one.words]), [["read", 0.5, "cache read 50 50%"], ["input", 0.25, "input 25 25%"], ["write", 0.25, "cache write 25 25%"], ["output", 0, "output 0 0%"]]);
  assert.deepEqual(m.top, { title: "Largest requests", rows: [{ time: "–", left: "context 35", right: "40" }] });
  assert.deepEqual(m.mix.savings, { lines: ["The cache went cold 1 times: 25 tokens written again (25.0% of the total)"], none: false });
  assert.equal(m.tools, null, "no tool results: no line");
  assert.equal(m.note, "Showing the last summary. Another summary is still running");
  const none = sessionModel({ kept: { summary: { ...summary, hints: { cold: null, repeated: [] } }, fail: null } }, t, now);
  assert.deepEqual([none.mix.savings, none.note], [{ lines: ["Nothing in the record points to a saving"], none: true }, null]);
  // An hour on: the requests of the last run's hour have left it.
  assert.equal(sessionModel({ kept: { summary, fail: null } }, t, now + 3600000).stats[1].value, "0/h");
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
  assert.equal(sessionModel({ kept }, t, here + 60000).stats[1].value, "$1.00/h");
}

// A priced summary: four numbers over a line of the requests, the average and the last
// compaction's sizes, and the sub-agents; the chart's scale is the tallest bar's sum, its ends
// the first and the last request's times, the bar after a compaction marked and named in the
// legend, the bar under the pointer read out in the axis's place; the mix by money, largest
// first, with the cache gone cold as a share of the total under it; the three costliest requests
// with their time and why; the largest tool result on one line, all of them in its tooltip.
{
  const at = (h, m) => new Date(2026, 11, 1, h, m).getTime();
  const now = at(23, 20);
  const row = (over) => ({ n: 9, at: at(21, 26), model: "claude-opus-5-5", cost: 1, parts: { input: 0.01, write: 0.1, read: 0.4, output: 0.05 }, after: false, cold: false, tokens: 0, input: 1000, write: 12000, read: 400000, output: 2500, ...over });
  // The last hour as of the run, ten minutes before now: slots 50 and up are past now's hour.
  const minutes = Array(60).fill(0);
  minutes[0] = 0.25; minutes[49] = 0.5; minutes[50] = 4;
  const summary = {
    requests: 8, priced: true, unit: "cost", per: 2, bars: [0.5, 2, 1, 0.25], first: at(20, 50), last: at(23, 10),
    spans: [[at(20, 50), at(20, 55), 2], [at(21, 0), at(21, 10), 2], [at(22, 0), at(22, 30), 2], [at(23, 0), at(23, 10), 2]],
    totals: { input: 3000, write5m: 0, write1h: 200000, read: 700000, output: 97000, tokens: 1000000, cost: 4 },
    costs: { input: 0.01, write: 1.2, read: 2.4, output: 0.39 },
    main: { tokens: 990000, cost: 3.75 }, sub: { files: 2, requests: 5, tokens: 10000, cost: 0.5 },
    top: [
      row({ cost: 1.46, after: true, parts: { input: 0, write: 1.4, read: 0, output: 0.06 }, write: 290000, read: 0 }),
      row({ cost: 0.844, parts: { input: 0.004, write: 0.8, read: 0, output: 0.04 }, write: 100000, read: 0, cold: true }),
      row({ cost: 0.362, parts: { input: 0.002, write: 0.32, read: 0.02, output: 0.02 }, write: 40000, read: 100000 }),
      row({ cost: 0.451, parts: { input: 0.001, write: 0.05, read: 0.1, output: 0.3 }, output: 15000 }),
      row({ cost: 0.56 }),
    ],
    tools: [{ name: "Read", chars: 45000, at: at(21, 26), n: 12, sub: false }, { name: "Grep", chars: 12000, at: at(21, 27), n: null, sub: true }],
    compactions: [{ at: at(22, 0), n: 4, trigger: "auto", pre: 371000, post: 42000 }], compacted: 3, marks: [false, false, true, false],
    hints: { cold: { count: 4, tokens: 497000, cost: 0.152 }, repeated: [{ name: "Read", chars: 45000, count: 3 }] }, model: "claude-opus-5-5",
    context: 372000, recent: { at: now - 600000, minutes },
  };
  const m = sessionModel({ kept: { summary, fail: null } }, t, now);
  assert.deepEqual(m.stats, [{ value: "$4.00", label: "total" }, { value: "$0.75/h", label: "last hour" }, { value: "78%", label: "cache hits" }, { value: "372K", label: "context now · 3 compactions" }],
    "hits: read 700K of 903K sent; the hour: the slots within an hour of now");
  assert.equal(m.line, "8 requests · $0.47 a request on average · last compaction 371K → 42K · 2 sub-agents $0.50");
  assert.deepEqual([m.chart.title, m.chart.note, m.chart.scale, m.chart.axis], ["Cost per request", "2 requests a bar", "$2.00", { from: "20:50", to: "23:10" }]);
  assert.deepEqual(m.chart.bars.map((bar) => [bar.share, bar.marked, bar.on]), [[0.25, false, false], [1, false, false], [0.5, true, false], [0.125, false, false]], "requests 5 and 6 come right after the compaction");
  assert.equal(m.chart.legend, "after a compaction");
  const over = sessionModel({ kept: { summary, fail: null }, bar: 2 }, t, now);
  assert.deepEqual(over.chart.axis, { text: "22:00–22:30 · 2 requests · $1.00 · after a compaction" }, "the bar under the pointer, read out");
  assert.deepEqual(over.chart.bars.map((bar) => bar.on), [false, false, true, false]);
  assert.deepEqual(sessionModel({ kept: { summary, fail: null }, bar: 1 }, t, now).chart.axis, { text: "21:00–21:10 · 2 requests · $2.00" });
  assert.deepEqual(sessionModel({ kept: { summary, fail: null }, bar: 9 }, t, now).chart.axis, { from: "20:50", to: "23:10" }, "a bar gone from a new answer reads nothing");
  assert.equal(m.mix.title, "Cost mix");
  assert.deepEqual(m.mix.parts.map((one) => [one.kind, one.share, one.words]), [["read", 0.6, "cache read $2.40 60%"], ["write", 0.3, "cache write $1.20 30%"], ["output", 0.0975, "output $0.39 10%"], ["input", 0.0025, "input $0.01 0%"]]);
  assert.deepEqual(m.mix.savings, { lines: ["The cache went cold 4 times: 497K tokens written again, $0.15 (3.8% of the total)", "Read returned the same 45K characters 3 times"], none: false });
  assert.equal(m.top.title, "Costliest requests");
  assert.deepEqual(m.top.rows, [
    { time: "21:26", left: "after a compaction", right: "$1.46" },
    { time: "21:26", left: "cache written again 100K", right: "$0.84" },
    { time: "21:26", left: "cache write 40K", right: "$0.36" },
  ], "the three costliest; after a compaction; else a write of half the cost or more, written again when the helper says the cache went cold before it");
  // The same write with no request before it, or one whose cache was still warm: a write.
  const first = sessionModel({ kept: { summary: { ...summary, top: [{ ...summary.top[1], cold: false }] }, fail: null } }, t, now);
  assert.equal(first.top.rows[0].left, "cache write 100K");
  assert.deepEqual(m.tools, { line: "Largest tool result: Read 45K chars · 1 more", tip: "Read · 21:26 · 45K chars\nGrep · sub-agent · 21:27 · 12K chars" });
  // The reasons past the three shown, as the helper's top list holds five.
  const rest = sessionModel({ kept: { summary: { ...summary, top: summary.top.slice(3) }, fail: null } }, t, now);
  assert.deepEqual(rest.top.rows.map((one) => one.left), ["output 15K", "context 413K"], "else the output when it costs most; else the context");

  // Over two days every time says its day by word.
  const two = { ...summary, first: at(23, 50) - 86400000, spans: [[at(23, 50) - 86400000, at(0, 30), 2], ...summary.spans.slice(1)] };
  const late = sessionModel({ kept: { summary: two, fail: null }, bar: 0 }, t, now);
  assert.deepEqual([late.chart.axis, sessionModel({ kept: { summary: two, fail: null } }, t, now).chart.axis.from], [{ text: "yesterday 23:50–00:30 · 2 requests · $0.50" }, "yesterday 23:50"]);
  assert.deepEqual(sessionModel({ kept: { summary, fail: null } }, t, now + 86400000).top.rows[0].time, "yesterday 21:26");

  // The same in Korean, a sub-agent's requests only in the main record, a compaction without sizes.
  const ko = translator("ko");
  const k = sessionModel({ kept: { summary: { ...summary, sub: { files: 0, requests: 5, tokens: 10000, cost: 0.5 }, compactions: [{ ...summary.compactions[0], pre: 0, post: 0 }] }, fail: null }, bar: 2 }, ko, now);
  assert.deepEqual(k.stats.map((one) => one.label), ["총액", "최근 1시간", "캐시 적중", "지금 컨텍스트 · 압축 3번"]);
  assert.equal(k.stats[1].value, "$0.75/시간");
  assert.equal(k.line, "요청 8개 · 요청당 평균 $0.47 · 하위 에이전트 요청 5개 $0.50");
  assert.deepEqual([k.chart.title, k.chart.note, k.chart.legend, k.mix.title], ["요청별 금액", "막대마다 요청 2개", "압축 직후", "금액 구성"]);
  assert.deepEqual(k.chart.axis, { text: "22:00–22:30 · 요청 2개 · $1.00 · 압축 직후" });
  assert.deepEqual(k.mix.parts.map((one) => one.words), ["캐시 읽기 $2.40 60%", "캐시 쓰기 $1.20 30%", "출력 $0.39 10%", "입력 $0.01 0%"]);
  assert.equal(k.mix.savings.lines[0], "캐시가 4번 식어 497K 토큰을 다시 썼습니다: $0.15(전체의 3.8%)");
  assert.deepEqual(k.top.rows.map((one) => one.left), ["압축 직후", "캐시 다시 쓰기 100K", "캐시 쓰기 40K"]);
  assert.deepEqual(k.tools, { line: "가장 큰 도구 결과 Read 45K자 외 1개", tip: "Read · 21:26 · 45K자\nGrep · 하위 에이전트 · 21:27 · 12K자" });
  const sized = sessionModel({ kept: { summary, fail: null } }, ko, now);
  assert.equal(sized.line, "요청 8개 · 요청당 평균 $0.47 · 마지막 압축 371K → 42K · 하위 에이전트 2개 $0.50");
  const days = sessionModel({ kept: { summary: two, fail: null } }, ko, now);
  assert.deepEqual(days.chart.axis, { from: "어제 23:50", to: "23:10" });
  // One tool result: no "more".
  assert.equal(sessionModel({ kept: { summary: { ...summary, tools: summary.tools.slice(0, 1) }, fail: null } }, ko, now).tools.line, "가장 큰 도구 결과 Read 45K자");

  // No month or day of the month anywhere on the tab, in either language.
  for (const one of [m, over, late, k, days]) assert.doesNotMatch(JSON.stringify(one), /Dec \d|12월|월 \d+일/);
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
  assert.deepEqual([m.chart.axis, m.chart.tip], [{ from: "29 days ago", to: "today" }, "A blank day had no use\nAmounts are at API list prices"]);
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
    assert.equal(zero(over, run).chart.tip, "A blank day had no use in the records read\nAmounts are at API list prices", JSON.stringify(over));
    assert.deepEqual(zero(over, { ...run, bar: 1 }).chart.axis, { text: "today · Not known yet" }, JSON.stringify(over));
  }
  assert.equal(none.chart.tip, "A blank day had no use\nAmounts are at API list prices");
  assert.deepEqual(zero({}, { bar: 1 }).chart.axis, { text: "today · No use" });
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, unreadable: 1 } }) }, translator("ko"), NOW).chart.tip, "빈칸은 읽은 기록에 사용 없음\n금액은 API 정가 환산", "tokens today, some records not read");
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
    ["모델 미상", "Claude Code · 모델을 적지 않은 기록의 토큰, 또는 모델 없이 센 토큰(색인이 모델별로 세기 전이나 옛 Workbench가 센 몫) 중 아직 다시 읽지 않았거나 그 뒤 지워졌거나 바뀌었거나 읽지 못하는 기록의 몫"],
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
  assert.equal(one({ id: "5h", used: 0.75, resetsAt: NOW + 90 * MIN }, ko, NOW - 60 * MIN).forecast.text, "현재 소진 여부 미확인");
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

// A costly request with a price says why from its own dollars, also in a session where another
// request had no price (ranked by tokens): cheap cache reads don't outweigh its output.
{
  const at = new Date(2026, 11, 1, 9, 5).getTime();
  const summary = {
    requests: 2, priced: false, unit: "tokens", per: 1, bars: [303000, 40], spans: [[at, at, 1], [at + 60000, at + 60000, 1]], first: at, last: at + 60000, marks: [false, false],
    totals: { input: 5, write5m: 0, write1h: 0, read: 300030, output: 3005, tokens: 303040, cost: null }, costs: null, main: { tokens: 303040, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    top: [{ n: 1, at, model: "claude-opus-5-5", cost: 1.2, parts: { input: 0, write: 0, read: 0.3, output: 0.9 }, after: false, tokens: 303000, input: 0, write: 0, read: 300000, output: 3000 },
      { n: 2, at: at + 60000, model: "x", cost: null, parts: null, after: false, tokens: 40, input: 5, write: 0, read: 30, output: 5 }],
    tools: [], compactions: [], compacted: 0, hints: { cold: null, repeated: [] }, model: "x", context: 35, recent: { at, minutes: Array(60).fill(0) },
  };
  const m = sessionModel({ kept: { summary, fail: null } }, t, at + 120000);
  assert.deepEqual(m.top.rows.map((row) => row.left), [t("status.agent.why.output", { tokens: "3K" }), t("status.agent.why.context", { tokens: "35" })]);
}

// A bar is marked by the requests it holds (the helper's marks), not by the compactions the
// summary lists: those are the last few, and the last of them may have no request after it.
{
  const at = new Date(2026, 11, 1, 9, 5).getTime();
  const summary = {
    requests: 3, priced: false, unit: "tokens", per: 1, bars: [10, 20, 30], spans: [[at, at, 1], [at, at, 1], [at, at, 1]], first: at, last: at, marks: [true, false, false],
    totals: { input: 60, write5m: 0, write1h: 0, read: 0, output: 0, tokens: 60, cost: null }, costs: null, main: { tokens: 60, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    top: [], tools: [], compactions: [{ at, n: 3, trigger: "auto", pre: 0, post: 0 }], compacted: 2, hints: { cold: null, repeated: [] }, model: "x", context: 10, recent: { at, minutes: Array(60).fill(0) },
  };
  const m = sessionModel({ kept: { summary, fail: null }, bar: 0 }, t, at);
  assert.deepEqual(m.chart.bars.map((bar) => bar.marked), [true, false, false]);
  assert.match(m.chart.axis.text, / · after a compaction$/);
}

console.log("ok");
