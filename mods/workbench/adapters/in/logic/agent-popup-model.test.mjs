// bun agent-popup-model.test.mjs: what the Agent popup draws from the bar's items and the session
// summary and the usage index, and what it runs next.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import { agentHead, agentTabs, openingTab, popupHead, headSummary, sessionModel, todayModel, accountsModel, nextRun, money, bytesWords, AGENT_TABS, pastTime, dayWord,
  rememberSession, recallSession, forgetPopupMemory, KEPT_SESSIONS, usageShown, rememberUsage, recallUsage } from "./agent-popup-model.js";
import { USAGE_MS, BEHIND_MS } from "../../../core/app/usage-index.js";
import { translator } from "../../../core/i18n/i18n.js";
import { REREAD_MS, readSummary } from "../../../core/app/session-helper.js";
import { readerByKey } from "../../../core/domain/agent-readers.js";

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
const USAGE = {
  done: true, started: Date.parse("2026-11-20T09:00:00.000Z"), since: "2026-10-22", today: "2026-12-01", total: sum(1250000, 4.5, 3000),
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
  assert.deepEqual(todayModel({ noNode, usage: null }, t, NOW), { kind: "line", text: t("status.agent.noNode"), dim: true });
  assert.deepEqual(accountsModel({ noNode, usage: kept() }, t, NOW).kind, "line");
  const fail = { key: "status.usage.broken", args: { file: "/app/workbench/usage-index.json" } };
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail, why: "broken" } }, t, NOW), { kind: "line", text: t("status.usage.broken", fail.args), dim: true });
  assert.deepEqual(todayModel({ usage: null }, t, NOW), { kind: "skeleton", shape: "today" });
  assert.deepEqual(accountsModel({ usage: null }, t, NOW), { kind: "skeleton", shape: "accounts" });
  assert.deepEqual(todayModel({ usage: { at: NOW, usage: null, fail: { key: "status.agent.busy", args: {} }, why: "busy" } }, t, NOW), { kind: "skeleton", shape: "today" });
}

// Today: the last 30 days a bar each, today's lit and named; a line of today, yesterday and the
// average of the 7 days before today (a day with nothing counts as zero); the bar under the
// pointer read out by its day word; then the sessions and projects with how many more; tokens
// alone without a price.
{
  const m = todayModel({ usage: kept() }, t, NOW);
  assert.equal(m.kind, "today");
  assert.equal(m.note, null);
  assert.equal(m.line, "today $4.50+ · yesterday $2.00 · 7-day average $2.33", "(0.5 · 4 + 0 + 12.3 + 2) / 7, eight days ago left out; today holds 3K unpriced tokens");
  assert.equal(m.chart.bars.length, 30);
  assert.deepEqual(m.chart.bars.slice(-2).map((bar) => [bar.today, bar.on]), [[false, false], [true, false]]);
  assert.deepEqual([m.chart.bars[26].share, m.chart.bars[28].share], [1, 2 / 12.3], "shares of the tallest day");
  assert.deepEqual(m.chart.axis, { from: "29 days ago", to: "today" });
  assert.deepEqual(todayModel({ usage: kept(), bar: 26 }, t, NOW).chart.axis, { text: "3 days ago $12.30" });
  assert.deepEqual(todayModel({ usage: kept(), bar: 29 }, translator("ko"), NOW).chart.axis, { text: "오늘 $4.50 + 정가 없는 토큰 3K" });
  assert.equal(todayModel({ usage: kept() }, translator("ko"), NOW).line, "오늘 $4.50+ · 어제 $2.00 · 7일 평균 $2.33");
  assert.deepEqual([m.sessions.title, m.sessions.note], ["Sessions today", "2 more"]);
  const at = new Date(T).toTimeString().slice(0, 5);
  assert.deepEqual(m.sessions.rows, [
    { left: "work/app · " + at, right: "1.2M · $4.50" },
    { left: "(no folder) · –", right: "3K" },
    { left: "work/tool · " + at + " · Codex", right: "47K" },
  ]);
  assert.deepEqual([m.projects.note, m.projects.rows], [null, [{ left: "work/app · 2 sessions", right: "1.2M · $4.50" }]]);
  // An index of three days: three bars, the average of the two before today.
  const short = todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1), sum(1000, 3), sum(1000, 4.5)] } }) }, translator("ko"), NOW);
  assert.deepEqual([short.chart.bars.length, short.chart.axis, short.line], [3, { from: "그제", to: "오늘" }, "오늘 $4.50 · 어제 $3.00 · 2일 평균 $2.00"]);
  // Today alone: nothing to compare.
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(0, 0)] } }) }, t, NOW).line, "today $0.00");
  // No price on any day: tokens.
  const tokens = todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(500, 0, 500), sum(47000, 0, 47000)] } }) }, t, NOW);
  assert.deepEqual([tokens.line, tokens.chart.bars.map((bar) => bar.share)], ["today 47K tok · yesterday 500 tok · 1-day average 500 tok", [500 / 47000, 1]]);
  for (const one of [m, short]) assert.doesNotMatch(JSON.stringify(one), /Dec \d|12월/);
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

// Accounts: a row an account, in the money table when any of its sums had a list price (dollars,
// tokens for a cell with none), in the tokens table when it had tokens and no price (bare counts),
// a dash for nothing; the limits above the sums, for Claude from their reads, for Codex from the
// index; the start of the count and the notes.
const rowsOf = (m) => m.sums.tables.flatMap((table) => table.rows);
{
  const limits = { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.744, resetsAt: null }], plan: "Max", fetchedAt: NOW - 3 * 3600000 }, fail: null },
    "/elsewhere/.claude-x": { at: NOW, limits: null, fail: { key: "status.limitsNoFile", args: { file: "/elsewhere/.claude-x/.claude.json" } } },
    "/home/someone/.claude-old": { at: NOW, limits: { windows: [{ id: "5h", used: 0.5, resetsAt: null }], plan: null, fetchedAt: NOW }, fail: null } };
  const m = accountsModel({ usage: kept(), limits, home: "/home/someone" }, t, NOW);
  assert.deepEqual([m.sums.title, m.sums.hint], ["Usage by account on this computer", "At API list prices · apart from subscription billing"]);
  assert.deepEqual(m.sums.tables.map((table) => [table.id, table.title, table.heads]), [
    ["money", "List-price amount", ["Today", "7 days", "30 days", "All"]],
    ["tokens", "Tokens without a list price", ["Today", "7 days", "30 days", "All"]],
  ]);
  // A money column says its dollars are at API list prices, as the header's money does (a Codex
  // session's header has none): the column's dollars, a column without any none; the tokens
  // table's none.
  assert.deepEqual(m.sums.tables.map((table) => table.tips), [
    ["$4.50 at API list prices", "$30.00 at API list prices", "$78.00 at API list prices", "$109.00 at API list prices"], [null, null, null, null]]);
  const codexOnly = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [USAGE.accounts[2]] } }), limits: null, home: "/home/someone" }, t, NOW);
  assert.deepEqual(codexOnly.sums.tables.map((table) => table.id), ["tokens"], "an empty table isn't drawn");
  assert.deepEqual(m.sums.tables[0].rows, [
    { label: "Claude · ~/.claude", cells: ["$4.50", "$30.00", "$70.00", "$99.00"] },
    { label: "Claude · /elsewhere/.claude-x", cells: ["–", "–", "–", "–"] },
    { label: "Claude · unlisted · ~/.claude-old", cells: ["–", "–", "$8.00", "$8.00"] },
    { label: "Claude · unlisted · ~/.claude-work", cells: ["–", "–", "–", "$2.00"] },
  ]);
  assert.deepEqual(m.sums.tables[1].rows, [
    { label: "Codex · ~/.codex", cells: ["47K", "47K", "47K", "47K"] },
    { label: "Codex · another account", cells: ["–", "–", "5", "5"] },
    { label: "Codex · Unassigned", cells: ["–", "–", "–", "9M"] },
  ]);
  // A cell with tokens and no price in a row of the money table keeps the word for tokens, so it
  // doesn't read as dollars.
  const mixed = { ...USAGE.accounts[0], today: sum(3000, 0, 3000) };
  assert.deepEqual(rowsOf(accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [mixed] } }), limits: null, home: "/home/someone" }, t, NOW))[0].cells,
    ["3K tok", "$30.00", "$70.00", "$99.00"]);
  // Only the accounts with limits or a reason they have none; a folder off the list isn't read.
  assert.deepEqual([m.limits.title, m.limits.hint], ["Usage limits", "Projected at each account's average pace until it was read"]);
  assert.deepEqual(m.limits.accounts.map((one) => [one.label, one.age, one.fail, one.windows.length]), [
    ["Claude · ~/.claude", "Max plan · as of 3 hours ago", null, 1],
    ["Claude · /elsewhere/.claude-x", null, "No usage file for this account: /elsewhere/.claude-x/.claude.json", 0],
    ["Codex · ~/.codex", "prolite plan · as of 2 minutes ago", null, 1],
  ]);
  assert.equal(m.limits.accounts[0].tip, "Claude · ~/.claude · Max plan · as of 3 hours ago");
  // Limits read before and a read in this popup that failed: the values stay, with the reason.
  const failed = { ...limits["/home/someone/.claude"], fail: { key: "status.limitsFailed", args: { detail: "boom" } } };
  const both = accountsModel({ usage: kept(), limits: { ...limits, "/home/someone/.claude": failed }, home: "/home/someone" }, t, NOW).limits.accounts[0];
  assert.deepEqual([both.windows.length, both.age, both.fail], [1, "Max plan · as of 3 hours ago", "Couldn't read the account's usage: boom"]);
  // A window without a reset time: its share and color, no time left and no forecast.
  assert.deepEqual(m.limits.accounts[0].windows[0], { name: "7 days", share: 0.744, percent: "74%", left: null, tip: "7 days limit 74% used", forecast: null, tone: null, past: null });
  assert.deepEqual(rowsOf(accountsModel({ usage: kept(), limits, home: "/home/someone" }, translator("ko"), NOW)).map((row) => row.label).slice(2, 5),
    ["Claude · 목록 밖 · ~/.claude-old", "Claude · 목록 밖 · ~/.claude-work", "Codex · ~/.codex"]);
  const started = new Date(USAGE.started);
  const date = started.getFullYear() + "-" + String(started.getMonth() + 1).padStart(2, "0") + "-" + String(started.getDate()).padStart(2, "0");
  assert.deepEqual(m.foot, ["Counted since " + date + "; records from before then count while they were on disk (from 2026-10-22)", "Dollar sums leave out models without a list price", "– no use recorded"]);
  const more = accountsModel({ usage: kept({ usage: { ...USAGE, skipped: 3, unreadable: 1, accounts: [USAGE.accounts[0]] } }), limits: null, home: "/home/someone" }, translator("ko"), NOW);
  assert.deepEqual(more.foot.slice(2), ["압축된 Codex 기록 3개를 건너뛰었습니다: 이 node는 zstd를 읽지 못합니다", "기록 파일·폴더 1개를 읽지 못했습니다"], "no dash, no word for it");
  assert.equal(more.limits, null, "no limits read yet");
}

// A limit window's line: the time left to its reset in days and hours, hours and minutes, or
// minutes; the exact time in the tooltip by the Status bar's words, the window named in words.
{
  const H = 3600000, MIN = 60000;
  const one = (window, tr = t, fetchedAt = NOW) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [window], plan: null, fetchedAt }, fail: null } }, home: "/home/someone" }, tr, NOW).limits.accounts[0].windows[0];
  const left = (ms, tr = t) => one({ id: "7d", used: 0.5, resetsAt: NOW + ms }, tr).left;
  assert.deepEqual([left(2 * H + 13 * MIN), left(27 * H), left(13 * MIN - 20000)], ["resets in 2h 13m", "resets in 1d 3h", "resets in 13m"]);
  const ko = translator("ko");
  assert.deepEqual([left(2 * H + 13 * MIN, ko), left(27 * H, ko), left(13 * MIN - 20000, ko)], ["2시간 13분 뒤 초기화", "1일 3시간 뒤 초기화", "13분 뒤 초기화"]);
  const at = new Date(NOW + 2 * H + 13 * MIN);
  const time = String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0");
  assert.match(one({ id: "7d", used: 0.5, resetsAt: NOW + 2 * H + 13 * MIN }).tip, new RegExp("^7 days limit 50% used, resets .*" + time + "$"));
  assert.deepEqual([one({ id: "5h", used: 0.5, resetsAt: null }).name, one({ id: "5h", used: 0.5, resetsAt: null }, ko).name, one({ id: "7d", used: 0.5, resetsAt: null }, ko).name],
    ["5 hours", "5시간", "7일"]);

  // Past its reset the share read is of a window that ended: no bar, share, time left or
  // forecast, but that the use since is unknown and the share before.
  assert.deepEqual(one({ id: "7d", used: 0.04, resetsAt: NOW - 1000 }), { name: "7 days", share: 0, percent: null, left: null, tip: one({ id: "7d", used: 0.04, resetsAt: NOW - 1000 }).tip,
    forecast: null, tone: null, past: { text: "use since the reset unknown", before: "was 4%" } });
  assert.match(one({ id: "7d", used: 0.04, resetsAt: NOW - 1000 }).tip, /^7 days limit 4% used, reset /);
  assert.deepEqual(one({ id: "7d", used: 0.96, resetsAt: NOW - 1000 }, ko).past, { text: "초기화 이후 사용량 미확인", before: "이전 96%" });

  // The forecast, at the pace up to the reading (5h: 300 minutes; read at NOW, the window started
  // 300 minutes before its reset): the share by the reset, the time it runs out, or that it may
  // have run out already.
  const forecast = (used, leftMinutes, tr = t, fetchedAt = NOW, id = "5h") => one({ id, used, resetsAt: NOW + leftMinutes * MIN }, tr, fetchedAt).forecast;
  // 150 of 300 minutes gone, 40% used: 80% by the reset.
  assert.deepEqual(forecast(0.4, 150), { kind: "reset", text: "about 80% at the reset" });
  assert.deepEqual(forecast(0.4, 150, ko), { kind: "reset", text: "초기화 직전 약 80%" });
  assert.deepEqual(forecast(0.5, 150), { kind: "reset", text: "about 100% at the reset" }, "all of it right at the reset");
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
  assert.deepEqual(forecast(0, 150), { kind: "reset", text: "about 0% at the reset" }, "nothing used");

  // When the tab is to be drawn again: the first time a row changes by the clock alone, the
  // forecast's running out (it turns "may have run out") or else the reset (it turns past).
  const turn = (windows, fetchedAt = NOW, scoped = []) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows, scoped, plan: null, fetchedAt }, fail: null } }, home: "/home/someone" }, t, NOW).turn;
  assert.equal(turn([{ id: "5h", used: 0.75, resetsAt: NOW + 150 * MIN }]), NOW + 50 * MIN, "runs out 50 minutes from now");
  assert.equal(turn([{ id: "5h", used: 0.4, resetsAt: NOW + 150 * MIN }]), NOW + 150 * MIN, "not before the reset");
  assert.equal(turn([{ id: "5h", used: 0.75, resetsAt: NOW + 90 * MIN }], NOW - 60 * MIN), NOW + 90 * MIN, "may have run out already: the reset");
  assert.equal(turn([{ id: "5h", used: 0.9, resetsAt: NOW + 271 * MIN }]), NOW + 271 * MIN, "no forecast: the reset");
  assert.equal(turn([{ id: "7d", used: 0.5, resetsAt: NOW + 30 * MIN }, { id: "5h", used: 0.75, resetsAt: NOW + 150 * MIN }]), NOW + 30 * MIN, "the first of them");
  assert.equal(turn([{ id: "7d", used: 0.1, resetsAt: NOW + 5 * 1440 * MIN }], NOW, [{ id: "7d", model: "Fable", used: 0.6, resetsAt: NOW + 5 * 1440 * MIN }]), NOW - 2 * 1440 * MIN + 2 * 1440 * MIN / 0.6,
    "a model's own limit counts");
  assert.equal(turn([{ id: "5h", used: 0.5, resetsAt: null }, { id: "7d", used: 0.5, resetsAt: NOW - 1000 }]), null, "nothing changes by the clock");
  assert.equal(accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, t, NOW).turn, null, "no limits read, the Codex limit without a reset");

  // The color: the Status bar's, from 75% and from 90% used.
  const tone = (used) => one({ id: "7d", used, resetsAt: null }).tone;
  assert.deepEqual([tone(0.74), tone(0.75), tone(0.89), tone(0.9), tone(1.2)], [null, "warn", "warn", "bad", "bad"]);
  assert.equal(one({ id: "7d", used: 1.2, resetsAt: null }).share, 1, "the bar stops full");
}

// A model's own 7-day limit (claude-limits.js scoped): a row right after the 7-day window, which
// then says it is the whole; one without a 7-day window beside it at the end; an account without
// any keeps "7 days".
{
  const H = 3600000;
  const scopedRows = (limits, tr = t) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { plan: null, fetchedAt: NOW, ...limits }, fail: null } }, home: "/home/someone" }, tr, NOW).limits.accounts[0].windows;
  const windows = [{ id: "5h", used: 0.1, resetsAt: NOW + H }, { id: "7d", used: 0.87, resetsAt: NOW + 57 * H }];
  const fable = { id: "7d", model: "Fable", used: 0.617, resetsAt: NOW + 57 * H };
  assert.deepEqual(scopedRows({ windows, scoped: [fable] }).map((row) => [row.name, row.percent, row.left]),
    [["5 hours", "10%", "resets in 1h 0m"], ["7 days total", "87%", "resets in 2d 9h"], ["7 days Fable", "62%", "resets in 2d 9h"]]);
  assert.deepEqual(scopedRows({ windows, scoped: [fable] }, translator("ko")).map((row) => row.name), ["5시간", "7일 전체", "7일 Fable"]);
  assert.match(scopedRows({ windows, scoped: [fable] })[2].tip, /^7 days Fable limit 62% used, resets /);
  assert.deepEqual(scopedRows({ windows: [windows[0]], scoped: [fable] }).map((row) => row.name), ["5 hours", "7 days Fable"]);
  assert.deepEqual(scopedRows({ windows }).map((row) => row.name), ["5 hours", "7 days"], "no list read: the windows alone");
}

// A Codex account's limits come from its rollout in the same shape: each window's time left and forecast.
{
  const resets = Math.round((NOW + 150 * 60000) / 1000);
  const codex = { ...USAGE.accounts[2], limits: { at: NOW - 60000, raw: { primary: { used_percent: 56, window_minutes: 300, resets_at: resets }, secondary: { used_percent: 10, window_minutes: 10080, resets_at: null }, plan_type: "plus" } } };
  const m = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [codex] } }), limits: null, home: "/home/someone" }, t, NOW);
  assert.deepEqual(m.limits.accounts[0].windows.map((one) => [one.name, one.percent, one.left, one.forecast?.kind ?? null]), [["5 hours", "56%", "resets in 2h 30m", "out"], ["7 days", "10%", null, null]]);
  assert.equal(m.limits.accounts[0].age, "plus plan · as of 1 minute ago");
}

// The table goes by the sums, not the agent: a Claude account with tokens and no price in the
// tokens table, a Codex account with no use in the money table. Every model's own limit is drawn,
// in the order read.
{
  const H = 3600000;
  const unpriced = sum(3000, 0, 3000), none = sum(0, 0);
  const claude = { ...USAGE.accounts[0], today: unpriced, week: unpriced, month: unpriced, all: unpriced };
  const codex = { ...USAGE.accounts[2], today: none, week: none, month: none, all: none, limits: null };
  const scoped = [{ id: "7d", model: "Fable", used: 0.6, resetsAt: NOW + 57 * H }, { id: "7d", model: "Sonnet", used: 0.2, resetsAt: NOW + 57 * H }];
  const limits = { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: NOW + 57 * H }], scoped, plan: null, fetchedAt: NOW }, fail: null } };
  const m = accountsModel({ usage: kept({ usage: { ...USAGE, accounts: [claude, codex] } }), limits, home: "/home/someone" }, t, NOW);
  assert.deepEqual(m.sums.tables.map((table) => [table.id, table.rows.map((row) => row.label)]), [["money", ["Codex · ~/.codex"]], ["tokens", ["Claude · ~/.claude"]]]);
  assert.deepEqual(m.limits.accounts[0].windows.map((row) => [row.name, row.percent]), [["7 days total", "50%"], ["7 days Fable", "60%"], ["7 days Sonnet", "20%"]]);
}

// The tab a popup opens on: This session without one, the tab given, a TypeError for any other.
{
  assert.deepEqual([openingTab(undefined), openingTab(null), openingTab("accounts"), openingTab("today")], ["session", "session", "accounts", "today"]);
  assert.throws(() => openingTab("limits"), TypeError);
}

// A Claude folder off the list may be unticked in the Settings popup or still ticked and gone
// from disk (its folder renamed, its disk ejected): its name says it is off the list and never
// that it was removed.
for (const lang of ["en", "ko"]) {
  const tr = translator(lang);
  const label = rowsOf(accountsModel({ usage: kept(), limits: null, home: "/home/someone" }, tr, NOW)).find((row) => row.label.endsWith("~/.claude-old")).label;
  assert.equal(label.includes(tr("status.folders.removed")), false, lang + ": " + label);
  assert.equal(label, tr("status.usage.unlisted", { agent: "Claude", folder: "~/.claude-old" }));
}

// Every Accounts row names its agent by the reader table's short name: a folder off the list and
// an account with no folder too, so one agent has one name in the tab.
{
  const nowhere = { ...USAGE.accounts[2], path: null, limits: null };
  const accounts = [...USAGE.accounts, nowhere];
  const said = (key, args) => JSON.stringify([key, args ?? {}]);
  const rows = rowsOf(accountsModel({ usage: kept({ usage: { ...USAGE, accounts } }), limits: null, home: "/home/someone" }, said, NOW));
  assert.ok(accounts.some((one) => one.other) && accounts.some((one) => one.unassigned));
  assert.deepEqual(rows.map((row) => JSON.parse(row.label)[1].agent).sort(), accounts.map((one) => readerByKey(one.kind).short).sort());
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

// An account's limits say how old they are by the Status bar's rule, in words: days from 24 hours.
{
  const aged = (ms) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: null }], plan: null, fetchedAt: NOW - ms }, fail: null } }, home: "/home/someone" }, t, NOW).limits.accounts[0].age;
  assert.deepEqual([aged(59000), aged(1017 * 60000), aged(24 * 3600000), aged(2 * 86400000 + 5 * 3600000)],
    ["as of 59 seconds ago", "as of 16 hours ago", "as of 1 day ago", "as of 2 days ago"]);
  const agedKo = (ms) => accountsModel({ usage: kept(), limits: { "/home/someone/.claude": { at: NOW, limits: { windows: [{ id: "7d", used: 0.5, resetsAt: null }], plan: "Ultra", fetchedAt: NOW - ms }, fail: null } }, home: "/home/someone" }, translator("ko"), NOW).limits.accounts[0].age;
  assert.deepEqual([agedKo(19 * 60000), agedKo(24 * 3600000)], ["Ultra 플랜 · 19분 전 기준", "Ultra 플랜 · 1일 전 기준"]);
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
  assert.equal(row(window, NOW, NOW + 3 * H).left, "resets in 1h 0m");
  assert.equal(row(window, NOW, NOW + 4 * H + 1000).forecast, null, "past its reset");
  assert.equal(row({ id: "5h", used: 0.9, resetsAt: NOW + 280 * MIN }, NOW, NOW + 2 * H).forecast, null, "read before a tenth of the window had gone");
}

// A day whose tokens had no list price isn't a day of $0.00: a day with no priced use says so,
// a day with both says its dollars and "+"; the bar under the pointer says both; the average is
// of the priced dollars, "+" when those days hold unpriced tokens; the line's tooltip says what
// "+" means.
{
  const days = [sum(1000, 0.5), sum(3.4e6, 0, 3.4e6), sum(3.6e6, 1.2, 3.4e6), sum(5e5, 0, 5e5)];
  const m = todayModel({ usage: kept({ usage: { ...USAGE, days } }) }, t, NOW);
  assert.equal(m.line, "today no list price · yesterday $1.20+ · 3-day average $0.57+", "(0.5 + 0 + 1.2) / 3");
  assert.equal(m.tip, t("status.usage.unpriced"), "today has no dollars to say are at list prices");
  assert.deepEqual(m.chart.bars.map((bar) => bar.share), [0.5 / 1.2, 0, 1, 0], "one scale: dollars");
  const read = (bar, tr = t) => todayModel({ usage: kept({ usage: { ...USAGE, days } }), bar }, tr, NOW).chart.axis.text;
  assert.deepEqual([read(0), read(1), read(2), read(3)], ["3 days ago $0.50", "2 days ago 3.4M tokens without a list price", "yesterday $1.20 + 3.4M tokens without a list price", "today 500K tokens without a list price"]);
  const ko = translator("ko");
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days } }) }, ko, NOW).line, "오늘 정가 없음 · 어제 $1.20+ · 3일 평균 $0.57+");
  assert.equal(read(2, ko), "어제 $1.20 + 정가 없는 토큰 3.4M");
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(5, 0, 5), sum(1000, 1)] } }) }, t, NOW).line, "today $1.00 · yesterday no list price · 1-day average no list price");
  // Today's dollars are at API list prices, as the header's money is (a Codex session's header has none).
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1), sum(1000, 2)] } }) }, t, NOW).tip, "$2.00 at API list prices", "every day priced");
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(1000, 1), sum(3000, 2, 2000)] } }) }, t, NOW).tip, "$2.00 at API list prices\n" + t("status.usage.unpriced"));
  assert.equal(todayModel({ usage: kept({ usage: { ...USAGE, days: [sum(500, 0, 500), sum(47000, 0, 47000)] } }) }, t, NOW).tip, null, "tokens alone");
}

// A session of today that began yesterday says its day, as every past time of the popup does.
{
  const evening = new Date(NOW);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(21, 26, 0, 0);
  const sessions = [{ ...USAGE.sessions[0], start: evening.getTime() }];
  const m = todayModel({ usage: kept({ usage: { ...USAGE, sessions } }) }, t, NOW);
  assert.equal(m.sessions.rows[0].left, "work/app · yesterday 21:26");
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
