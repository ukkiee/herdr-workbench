// What the Agent popup draws (view-agent-popup.js): its tabs, the This session tab's parts from
// the session summary (session-helper.js readSummary), and the Today and Accounts tabs' from the
// usage index (usage-index.js readUsage), in the copy's language, and what a popup keeps for the
// next one (the memory at the end). No `herdr`, tested by agent-popup-model.test.mjs.

import { compact, grouped, dollars, clock, ageSpan, percent as percentOf, limitTone, windowTip } from "./status-face.js";
import { summaryDue, sameTarget, COST_KINDS } from "../../../core/app/session-helper.js";
import { usageDue } from "../../../core/app/usage-index.js";
import { limitsOf as codexLimits } from "../../../core/app/codex-session.js";
import { readerByKey } from "../../../core/domain/agent-readers.js";

// The popup's size, px: the Agent Section's items open it (view-status-bar.js).
export const AGENT_POPUP = { width: 560, height: 470 };
// The tabs, in their order. Today and Accounts read the usage index.
export const AGENT_TABS = ["session", "today", "accounts"];
const TAB_WORDS = { session: "status.agent.tab.session", today: "status.agent.tab.today", accounts: "status.agent.tab.accounts" };
// The kinds of the mix: the helper's split of a request's money (session-helper.js COST_KINDS).
export const MIX = COST_KINDS;
const MIX_WORDS = { input: "status.agent.input", write: "status.agent.write", read: "status.agent.read", output: "status.agent.output" };

// A sum of money: cents, or under a cent "<$0.01", so a cheap request doesn't read as free.
export const money = (n) => (n > 0 && n < 0.005 ? "<$0.01" : dollars(n));
const share = (part, whole) => (whole > 0 ? part / whole : 0);
const percent = (part, whole) => Math.round(share(part, whole) * 100);
// How many of the costliest requests the This session tab lists.
export const TOP_ROWS = 3;
const HOUR = 3600000, DAY = 86400000;

// ---- Past times, one rule for the whole popup: the clock alone for today, else a word for the
// local day it fell on (yesterday, the day before, n days ago) and the clock; never a month or a
// day of the month. Counted from local midnights as of now, at every draw, so 23:50 reads
// "yesterday 23:50" five minutes after midnight.
const DAY_WORDS = ["status.agent.day.today", "status.agent.day.yesterday", "status.agent.day.before"];
// dayWord(n, t) → the word for the local day n days before today: also the Today tab's bars'.
export const dayWord = (n, t) => (n < DAY_WORDS.length ? t(DAY_WORDS[n]) : t("status.agent.daysAgo", { n }));
// Local days from at's to now's; rounded, as a day across a clock change is 23 or 25 hours long.
// A time after now (another machine's clock) counts as today.
const daysAgo = (at, now) => Math.max(0, Math.round((dayStart(now) - dayStart(at)) / DAY));
// pastTime(at, now, t) → "21:26", "yesterday 21:26", "2 days ago 21:26", "3 days ago 21:26".
export function pastTime(at, now, t) {
  const n = daysAgo(at, now);
  return n === 0 ? clock(at) : t("status.agent.dayTime", { day: dayWord(n, t), time: clock(at) });
}
// From one time to another: the end's clock alone when it falls on the start's day, one time when
// both read the same.
function spanWords(from, to, now, t) {
  if (from === null) return "–";
  const start = pastTime(from, now, t);
  if (to === null) return start;
  const sameDay = daysAgo(to, now) === daysAgo(from, now);
  if (sameDay && clock(to) === clock(from)) return start;
  return t("status.agent.span", { from: start, to: sameDay ? clock(to) : pastTime(to, now, t) });
}

// openingTab(tab) → the tab a popup opens on (props.tab, view-status-bar.js): tab, one of
// AGENT_TABS, or This session when none is given; a TypeError for any other value.
export function openingTab(tab) {
  if (tab === undefined || tab === null) return "session";
  if (!AGENT_TABS.includes(tab)) throw new TypeError("not a tab of the Agent popup: " + String(tab));
  return tab;
}

// agentTabs(tab, noNode, t) → [{ id, label, on, off }]: on the tab shown; off every tab when
// node can't run here (noNode: its msg, or null).
export function agentTabs(tab, noNode, t) {
  return AGENT_TABS.map((id) => ({ id, label: t(TAB_WORDS[id]), on: id === tab, off: Boolean(noNode) }));
}

// agentHead(items) → what the Agent popup's header shows of the bar's Agent items
// (status-read.js statusItems): { name, effort, agent, icon, tint, version, tokens, cost }, each
// null when its item has no value; null when the model item has none.
export function agentHead(items) {
  const valueOf = (id) => {
    const item = items.find((one) => one.id === id);
    if (!item || item.state === "none") return null;
    return item.state === "failed" ? item.last ?? null : item.value ?? null;
  };
  const model = valueOf("model");
  if (!model) return null;
  const version = valueOf("version"), tokens = valueOf("tokens");
  return {
    name: model.name, effort: model.effort ?? null, agent: model.agent ?? null, icon: model.icon ?? null, tint: model.tint !== false,
    version: version?.version ?? null, tokens: tokens?.tokens ?? null, cost: tokens?.cost ?? null,
  };
}

// nextRun(view, now) → what the popup runs next, or null: "usage" when the Today or Accounts tab
// shows and the index is due (usage-index.js usageDue), or at once when the last run succeeded and
// the day its sums are of has ended by the helper's clock (a failed run waits as usageDue says,
// from its end); "limits" when Accounts shows and its
// Claude accounts' limits weren't read yet (the tab was opened after Today's run); "node" to learn whether node runs on this
// computer, when the tab's own run won't tell (no record to read here); "summary" when the This
// session tab shows and its record is due (session-helper.js summaryDue).
// A popup opened with the summary an earlier one kept (recallSession) runs it once as soon as its
// tab shows, due or not (recheck: { summary }).
//   view: { tab, target, kept, usage, accounts, limits, recheck, noNode, nodeKnown, running }
export function nextRun(view, now) {
  if (view.running) return null;
  const recheck = view.recheck ?? {};
  if (view.tab === "today" || view.tab === "accounts") {
    if (view.noNode) return null;
    if (usageDue(view.usage, now) || readYesterday(view.usage, now)) return "usage";
    return view.tab === "accounts" && view.accounts && !view.limits ? "limits" : null;
  }
  if (!view.nodeKnown && (!view.target?.path || view.target.on)) return "node";
  if (view.noNode || view.tab !== "session" || !view.target?.path) return null;
  return recheck.summary || summaryDue(view.kept, view.target, now) ? "summary" : null;
}

// popupHead(head, summary, t) → { title, detail, total, tip }: the model and effort the bar shows,
// the agent and its version, and the session's tokens and money: the summary's when there is one,
// else the bar's (summary: headSummary's); tip says the money is at API list prices, in the Status bar's words, as every
// sum of money in the popup is (null without money). head: what the bar handed over
// (view-status-bar.js agentHead), or null.
export function popupHead(head, summary, t) {
  const title = head?.name ? (head.effort ? head.name + " · " + head.effort : head.name) : t("status.agent.tab.session");
  const detail = [head?.agent, head?.version].filter(Boolean).join(" ");
  const tokens = summary ? summary.totals.tokens : head?.tokens ?? null;
  const cost = summary ? summary.totals.cost : head?.cost ?? null;
  const total = tokens === null ? "" : cost === null ? t("status.agent.totalTokens", { tokens: compact(tokens) }) : t("status.agent.total", { tokens: compact(tokens), cost: money(cost) });
  return { title, detail, total, tip: cost === null ? null : t("status.listPriced", { cost: money(cost) }) };
}

// headSummary(view) → the session summary popupHead sums up, or null for the bar's head: one this
// popup read itself, or the one an earlier popup kept (recallSession) while the This session tab
// draws that same summary under it. On Today and Accounts the kept one may be far behind the bar,
// as those tabs don't read the summary again, so until a read of its own the header is the bar's.
// A read that failed keeps the summary it had, so the kept one stays the kept one.
//   view: { tab, summary, recalled }: summary the popup's kept summary (readSummary's), recalled
//   the one it was opened with, or null
export function headSummary(view) {
  const { tab, summary, recalled } = view;
  if (!summary) return null;
  return summary !== recalled || tab === "session" ? summary : null;
}

// sessionModel(view, t, now) → what the This session tab shows:
//   { kind: "line", text, dim }  a line alone: why there is nothing
//   { kind: "skeleton", shape: "session" }  nothing read yet: the summary's places, faint
//   { kind: "summary", stats, line, chart, mix, top, tools, note }
// view: { noNode, none, kept, bar }: noNode the msg when node can't run here; none the msg when
// there is no record to read (session-helper.js summaryTarget); kept readSummary's; bar the
// index of the bar under the pointer, or null.
export function sessionModel(view, t, now) {
  const { noNode, none, kept } = view;
  if (noNode) return { kind: "line", text: t(noNode.key, noNode.args), dim: true };
  if (none) return { kind: "line", text: t(none.key, none.args), dim: true };
  const summary = kept?.summary ?? null;
  if (!summary) {
    if (kept?.fail) return { kind: "line", text: t(kept.fail.key, kept.fail.args), dim: true };
    if (kept?.missing) return { kind: "line", text: t("status.agent.missing"), dim: true };
    return { kind: "skeleton", shape: "session" };
  }
  const when = (at) => (at === null || at === undefined ? null : pastTime(at, now, t));
  return {
    kind: "summary",
    stats: statsOf(summary, now, t),
    line: summaryLine(summary, t),
    chart: chartOf(summary, view.bar ?? null, when, now, t),
    mix: { ...mixOf(summary, t), savings: savingLines(summary, t) },
    top: { title: t(summary.unit === "cost" ? "status.agent.top" : "status.agent.topTokens"), rows: summary.top.slice(0, TOP_ROWS).map((one) => topRow(one, summary.unit, when, t)) },
    tools: toolsLine(summary.tools, when, t),
    note: kept.fail ? t("status.agent.lastFailed", { reason: t(kept.fail.key, kept.fail.args) }) : null,
  };
}

// A sum in the summary's unit: dollars, or tokens for a session without prices.
const amountOf = (value, unit) => (unit === "cost" ? money(value) : compact(value));

// The four numbers over the tab, { value, label } each: the whole session's money (its tokens
// when a request had no price); the main thread's in the last hour as of now, from the minutes of
// the last run's hour still within it; the share of what was sent that the cache read; the
// context the last request sent, out of the model's window when the record names it, with how
// many compactions there were.
function statsOf(summary, now, t) {
  const { totals, recent, unit } = summary;
  const total = totals.cost === null ? compact(totals.tokens) : money(totals.cost);
  const past = now - recent.at;
  const hour = recent.minutes.reduce((sum, value, slot) => (past + slot * 60000 < HOUR ? sum + value : sum), 0);
  const sent = totals.input + totals.write5m + totals.write1h + totals.read;
  return [
    { value: total, label: t(totals.cost === null ? "status.agent.stat.totalTokens" : "status.agent.stat.total") },
    { value: t("status.agent.perHour", { amount: amountOf(hour, unit) }), label: t("status.agent.stat.hour") },
    { value: sent > 0 ? percent(totals.read, sent) + "%" : "–", label: t("status.agent.stat.hits") },
    { value: summary.context === null ? "–" : summary.window ? compact(summary.context) + "/" + compact(summary.window) : compact(summary.context),
      label: summary.compacted > 0 ? t("status.agent.stat.contextCompacted", { n: summary.compacted }) : t("status.agent.stat.context") },
  ];
}

// The small line under the numbers: the requests, what one costs on average (tokens without
// prices), the last compaction's sizes when the record has them, and the sub-agents, each left
// out when there is none.
function summaryLine(summary, t) {
  const parts = [t("status.agent.requests", { n: grouped(summary.requests) })];
  if (summary.requests > 0) {
    parts.push(summary.unit === "cost" && summary.main.cost !== null
      ? t("status.agent.average", { amount: money(summary.main.cost / summary.requests) })
      : t("status.agent.averageTokens", { tokens: compact(Math.round(summary.main.tokens / summary.requests)) }));
  }
  const last = summary.compactions[summary.compactions.length - 1];
  if (last?.pre && last?.post) parts.push(t("status.agent.lastCompaction", { pre: compact(last.pre), post: compact(last.post) }));
  const sub = summary.sub;
  if (sub.files || sub.requests) {
    const amount = sub.cost === null ? t("status.agent.totalTokens", { tokens: compact(sub.tokens) }) : money(sub.cost);
    parts.push(sub.files ? t("status.agent.subAgents", { n: sub.files, amount }) : t("status.agent.subRequests", { n: grouped(sub.requests), amount }));
  }
  return parts.join(" · ");
}

// The bars as shares of the tallest, which of them hold a request that came right after a
// compaction (marked, the helper's marks: the same requests as the list's "after a compaction"), and the one under the pointer (on); the tallest bar's sum as the scale,
// what the mark means when a bar has it, and in the axis's row either the first and the last
// request's times or the bar under the pointer read out: its first and last request's times, how
// many requests it holds, its sum, and the mark's words when it has it.
function chartOf(summary, bar, when, now, t) {
  const most = Math.max(0, ...summary.bars);
  const marked = (i) => summary.marks[i] === true;
  const on = Number.isInteger(bar) && bar >= 0 && bar < summary.bars.length ? bar : null;
  const bars = summary.bars.map((value, i) => ({ share: share(value, most), marked: marked(i), on: i === on }));
  const legend = bars.some((one) => one.marked) ? t("status.agent.mark") : null;
  let axis = { from: when(summary.first) ?? "", to: when(summary.last) ?? "" };
  if (on !== null) {
    const [from, to, n] = summary.spans[on];
    const words = [spanWords(from, to, now, t), t("status.agent.requests", { n: grouped(n) }), amountOf(summary.bars[on], summary.unit)];
    if (marked(on)) words.push(t("status.agent.mark"));
    axis = { text: words.join(" · ") };
  }
  return {
    title: t(summary.unit === "cost" ? "status.agent.perRequest" : "status.agent.tokensPerRequest"),
    note: summary.per > 1 ? t("status.agent.perBar", { n: summary.per }) : null,
    scale: amountOf(most, summary.unit), bars, legend, axis,
  };
}

// The mix of every request: by money when every request had a price, else by tokens; each kind's
// share, largest first, with its amount.
function mixOf(summary, t) {
  const { totals, costs } = summary;
  const unit = costs ? "cost" : "tokens";
  const values = costs ?? { input: totals.input, write: totals.write5m + totals.write1h, read: totals.read, output: totals.output };
  const whole = MIX.reduce((sum, kind) => sum + values[kind], 0);
  const kinds = [...MIX].sort((a, b) => values[b] - values[a]);
  return {
    title: t(costs ? "status.agent.costMix" : "status.agent.mix"),
    parts: kinds.map((kind) => ({ kind, share: share(values[kind], whole), words: t("status.agent.mixPart", { name: t(MIX_WORDS[kind]), amount: amountOf(values[kind], unit), percent: percent(values[kind], whole) }) })),
  };
}

// Why a costly request cost what it did, from its own numbers, by money when it had a price, else
// by tokens: right after a compaction; else a cache write of half its amount or more, "written
// again" when the helper found the cache went cold before it (cold, the hint savingLines counts);
// else its output
// when that is the largest kind; else the context it sent. Its own price, not the session's unit:
// a session with one unpriced request ranks by tokens, yet a priced request's why is its money's.
function whyOf(one, t) {
  const kinds = one.parts ?? { input: one.input, write: one.write, read: one.read, output: one.output };
  const whole = MIX.reduce((sum, kind) => sum + kinds[kind], 0);
  if (one.after) return t("status.agent.why.compacted");
  if (whole > 0 && kinds.write * 2 >= whole) return t(one.cold ? "status.agent.why.rewrite" : "status.agent.why.write", { tokens: compact(one.write) });
  if (whole > 0 && MIX.every((kind) => kinds.output >= kinds[kind])) return t("status.agent.why.output", { tokens: compact(one.output) });
  return t("status.agent.why.context", { tokens: compact(one.input + one.write + one.read) });
}

function topRow(one, unit, when, t) {
  const right = unit === "cost" && one.cost !== null ? money(one.cost) : compact(one.tokens);
  return { time: when(one.at) ?? "–", left: whyOf(one, t), right };
}

// The largest tool result on one line, with how many more there are; every one of them, its
// name, time and size, in the line's tooltip. null when the record has none.
function toolsLine(tools, when, t) {
  if (!tools.length) return null;
  const name = (one) => (one.sub ? t("status.agent.subAgent", { name: one.name }) : one.name);
  const chars = (one) => t("status.agent.chars", { n: compact(one.chars) });
  const line = t("status.agent.toolsLine", { name: name(tools[0]), chars: chars(tools[0]) });
  return {
    line: tools.length > 1 ? t("status.agent.toolsMore", { line, n: tools.length - 1 }) : line,
    tip: tools.map((one) => [name(one), when(one.at), chars(one)].filter(Boolean).join(" · ")).join("\n"),
  };
}

// The savings the record shows, under the mix: the cache gone cold with its share of the whole
// session's money (tokens without prices), then results that came back the same; a line saying
// there are none otherwise.
function savingLines(summary, t) {
  const { hints, totals } = summary;
  const lines = [];
  const cold = hints.cold;
  if (cold) {
    const part = (part, whole) => (100 * share(part, whole)).toFixed(1);
    lines.push(cold.cost === null || totals.cost === null
      ? t("status.agent.coldTokens", { n: cold.count, tokens: compact(cold.tokens), percent: part(cold.tokens, totals.tokens) })
      : t("status.agent.cold", { n: cold.count, tokens: compact(cold.tokens), cost: money(cold.cost), percent: part(cold.cost, totals.cost) }));
  }
  for (const one of hints.repeated) lines.push(t("status.agent.repeated", { name: one.name, chars: compact(one.chars), n: one.count }));
  return { lines: lines.length ? lines : [t("status.agent.noHints")], none: !lines.length };
}

// ---- Today and Accounts: the usage index's sums, [tokens, dollars, tokens without a list price]

// A sum in words: its tokens, and its dollars when any of them had a list price.
function amountWords(tokens, cost, unpriced, t) {
  return tokens > unpriced ? t("status.usage.amount", { tokens: compact(tokens), cost: money(cost) }) : compact(tokens);
}
// A sum in one cell: its dollars when any of its tokens had a list price, else its tokens, bare in
// the tokens table (bare: its title names them); NONE for none, which the notes under the tables
// explain.
const NONE = "–";
function cellWords(sum, bare, t) {
  if (!sum[0]) return NONE;
  if (sum[0] > sum[2]) return money(sum[1]);
  return bare ? compact(sum[0]) : t("status.usage.tokens", { tokens: compact(sum[0]) });
}
const partlyPriced = (sum) => sum[2] > 0 && sum[2] < sum[0];
// A record's folder in a few words: its last two parts.
function placeOf(project, t) {
  if (!project) return t("status.usage.noFolder");
  const parts = project.split("/").filter(Boolean);
  return parts.slice(-2).join("/") || "/";
}
// A number of bytes in a few characters: 18.0 GB, 512 MB, 64 KB.
export function bytesWords(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + " GB";
  if (n >= 1e6) return Math.round(n / 1e6) + " MB";
  return Math.max(1, Math.round(n / 1e3)) + " KB";
}
const dateOf = (ms) => {
  const at = new Date(ms);
  return at.getFullYear() + "-" + String(at.getMonth() + 1).padStart(2, "0") + "-" + String(at.getDate()).padStart(2, "0");
};
const dayStart = (ms) => {
  const at = new Date(ms);
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
};
// Whether the last run succeeded and the day of its sums has ended by the helper's clock: a run
// begun before midnight answers the day before even when it ends after. A failed run keeps the
// sums before it, of whatever day, and waits from its end as usageDue says.
const readYesterday = (kept, now) => Boolean(kept?.usage) && !kept.fail && now >= kept.usage.ends;
// Whether the sums are of today: until the end of the day the helper read them on (usage.ends).
// Not by this computer's date: node may run in another time zone than the mod.
const ofToday = (kept, now) => Boolean(kept?.usage) && now < kept.usage.ends;
// Whether two choices of account folders (view-status-bar.js statusFolders) are the same.
export const sameFolders = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Whether two lists of account folders found (agent-accounts.js readAccounts) are the same.
export const sameAccounts = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// usageShown(view, folders, now) → { usage, limits }, what the Today and Accounts tabs draw
// (todayModel's and accountsModel's usage and limits): this popup's answer, else the one an
// earlier popup left (recallUsage), each only when read for the account folders chosen now
// (folders: statusFolders().folders) and holding today's sums (ofToday). A run of this popup that failed
// before any sums of its own shows the kept sums with its reason. Checked on every draw: the
// folders can change while a run goes, before the run looks again.
//   view: { usage, limits, folders, recalled }: readUsage's kept, accountLimits', the folders
//   both were read for, and recallUsage's entry
export function usageShown(view, folders, now) {
  const own = sameFolders(view.folders, folders) ? view.usage : null;
  const kept = view.recalled && sameFolders(view.recalled.folders, folders) && ofToday(view.recalled.usage, now) ? view.recalled : null;
  if (own?.usage && ofToday(own, now)) return { usage: own, limits: view.limits ?? kept?.limits ?? null };
  if (kept) return { usage: own?.fail ? { ...kept.usage, fail: own.fail, why: own.why } : kept.usage, limits: view.limits ?? kept.limits };
  return { usage: own ? { ...own, usage: null } : null, limits: null };
}

// What a Today or Accounts tab shows above its parts: how far the index is behind, or why the
// last run failed; null when neither.
function usageNote(usage, fail, t) {
  if (fail) return t("status.usage.lastFailed", { reason: t(fail.key, fail.args) });
  if (usage.done) return null;
  const { bytes, left } = usage.progress;
  return t("status.usage.indexing", { percent: bytes ? Math.min(99, Math.floor(100 * (1 - left / bytes))) : 0, left: bytesWords(left) });
}

// What a usage tab shows while it has no sums: a line alone for node missing or the reason the
// index couldn't be read, else its places, faint (shape: the tab); null once there are sums.
function usageLine(view, shape, t) {
  if (view.noNode) return { kind: "line", text: t(view.noNode.key, view.noNode.args), dim: true };
  if (view.usage?.usage) return null;
  if (view.usage?.fail && view.usage.why !== "busy") return { kind: "line", text: t(view.usage.fail.key, view.usage.fail.args), dim: true };
  return { kind: "skeleton", shape };
}

// todayModel(view, t) → what the Today tab shows:
//   { kind: "line", text, dim } or { kind: "skeleton", shape: "today" }
//   { kind: "today", note, line, tip, chart: { bars, axis }, sessions: { title, note, rows }, projects: { title, note, rows } }
// tip: that today's dollars are at API list prices, as the header's money is (a Codex session's
// header has none), then what "+" in the line leaves out; null when the line says neither.
// view: { noNode, usage, bar }: usage readUsage's kept; bar the index of the day's bar under the
// pointer, or null.
// The line: today, yesterday and the average of the days before today, up to 7 (a day with
// nothing counts as zero; an index younger than a week averages the days it has). The chart: a
// bar a day, today's the last (today), as shares of the tallest; in the axis's row the first
// day's word and today's, or the day under the pointer with its sum. Dollars when any day had a
// list price or none was used, else tokens. In dollars a day's tokens without a list price aren't
// $0.00: a day with only those says it has no list price, a day with both its dollars and "+"
// (the line's tip says what "+" leaves out), the bar under the pointer both amounts; the average
// is of the dollars, with "+" alike. now: the time drawn at, for the sessions' start.
export function todayModel(view, t, now) {
  const line = usageLine(view, "today", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const days = usage.days;
  const last = days.length - 1;
  const priced = !(days.some((sum) => sum[0] > 0) && days.every((sum) => sum[0] === sum[2]));
  const value = (sum) => (priced ? sum[1] : sum[0]);
  const words = (n) => (priced ? money(n) : t("status.usage.tokens", { tokens: compact(Math.round(n)) }));
  const short = (sum) => (!priced || !sum[2] ? words(value(sum)) : sum[0] === sum[2] ? t("status.usage.noListPrice") : t("status.usage.pricedPlus", { amount: money(sum[1]) }));
  const long = (sum) => (!priced || !sum[2] ? words(value(sum))
    : sum[0] === sum[2] ? t("status.usage.unpricedTokens", { tokens: compact(sum[2]) }) : t("status.usage.withUnpriced", { amount: money(sum[1]), tokens: compact(sum[2]) }));
  const dayWords = (i, amount) => t("status.usage.dayAmount", { day: dayWord(last - i, t), amount: amount(days[i]) });
  const parts = [dayWords(last, short)];
  const before = days.slice(Math.max(0, last - 7), last);
  if (before.length) {
    parts.push(dayWords(last - 1, short));
    const mean = [0, 1, 2].map((k) => before.reduce((sum, one) => sum + one[k], 0) / before.length);
    parts.push(t("status.usage.average", { n: before.length, amount: short(mean) }));
  }
  const unpriced = priced && [days[last], ...before].some((sum) => sum[2] > 0);
  const listed = priced && days[last][0] > days[last][2] ? t("status.listPriced", { cost: money(days[last][1]) }) : null;
  const most = Math.max(0, ...days.map(value));
  const on = Number.isInteger(view.bar) && view.bar >= 0 && view.bar <= last ? view.bar : null;
  const more = (n) => (n ? t("status.usage.more", { n }) : null);
  return {
    kind: "today",
    note: usageNote(usage, fail, t),
    line: parts.join(" · "),
    tip: [listed, unpriced ? t("status.usage.unpriced") : null].filter(Boolean).join("\n") || null,
    chart: {
      bars: days.map((sum, i) => ({ share: share(value(sum), most), today: i === last, on: i === on })),
      axis: on === null ? { from: dayWord(last, t), to: dayWord(0, t) } : { text: dayWords(on, long) },
    },
    sessions: {
      title: t("status.usage.sessions"), note: more(usage.moreSessions),
      rows: usage.sessions.map((one) => ({
        left: sessionWords(one, now, t),
        right: amountWords(one.tokens, one.cost, one.unpriced, t),
      })),
    },
    projects: {
      title: t("status.usage.projects"), note: more(usage.moreProjects),
      rows: usage.projects.map((one) => ({ left: t("status.usage.project", { place: placeOf(one.project, t), n: one.sessions }), right: amountWords(one.tokens, one.cost, one.unpriced, t) })),
    },
  };
}

// A session row of Today: where and when it began, and the agent's name for an entry of the agent
// reader table that is tagged.
function sessionWords(one, now, t) {
  const words = { place: placeOf(one.project, t), time: one.start === null ? "–" : pastTime(one.start, now, t) };
  const reader = readerByKey(one.kind);
  return reader?.tagged ? t("status.usage.agentSession", { ...words, agent: reader.short }) : t("status.usage.session", words);
}

// The columns of the Accounts tab after the account's name, in order.
export const USAGE_SPANS = ["today", "week", "month", "all"];
const SPAN_WORDS = { today: "status.usage.today", week: "status.usage.week", month: "status.usage.month", all: "status.usage.all" };

// An account's name: its kind and folder, the home folder written ~. A Claude folder the last
// read of the account folders didn't list says so before its folder, which a long path's cut end
// would hide. The name doesn't say why: the folder may be unticked or still ticked and gone.
function accountWords(one, home, t) {
  const agent = readerByKey(one.kind)?.short ?? one.kind;
  if (one.unassigned) return t("status.usage.unassigned", { agent });
  if (!one.path) return t("status.usage.otherAccount", { agent });
  const folder = home && one.path.startsWith(home + "/") ? "~" + one.path.slice(home.length) : one.path;
  if (one.other) return t("status.usage.unlisted", { agent, folder });
  return t("status.usage.folder", { agent, folder });
}

// A limit window's forecast: where it ends at the pace it was used at up to when it was read
// (fetchedAt), the share used then over the time gone since the window's start (its reset less its
// length). Before FROM of the window had gone when read there is too little to tell. It is a
// projection, not a value an agent recorded: its words say "about", and the limits' title line says
// how it is made.
export const PACE = { from: 0.1 };
const UNIT_MS = { m: 60000, h: 3600000, d: 86400000 };
// A window's length from its id, as claude-limits.js and codex-session.js name them ("5h",
// "7d"); null for an id of another shape, which has no forecast.
function windowLength(id) {
  const parts = /^(\d+)([mhd])$/.exec(id);
  return parts ? Number(parts[1]) * UNIT_MS[parts[2]] : null;
}
// A window's name in words, by the age words' units: "5 hours", "7 days" (ko "5시간", "7일"); an id
// of another shape as it is. A model's own limit adds the model's name, and the window it is part
// of says it is the whole when the account has such a limit beside it ("7 days total", "7 days
// Fable").
const NAME_UNITS = { m: "status.ageMinutes", h: "status.ageHours", d: "status.ageDays" };
function windowName(id, model, whole, t) {
  const parts = /^(\d+)([mhd])$/.exec(id);
  const span = parts ? t(NAME_UNITS[parts[2]], { n: Number(parts[1]) }) : id;
  if (model) return t("status.usage.windowModel", { span, model });
  return whole ? t("status.usage.windowAll", { span }) : span;
}
// forecastOf(one, fetchedAt, now, t) → { kind, text } or null:
//   "reset"    the whole limit isn't reached before the reset: the share used by then
//   "out"      it is reached after now and before the reset: how long until then
//   "unknown"  it was reached before now by that pace: whether it ran out isn't known
// null without a length or a reset, once the reset has passed, at all of the limit used, or for a
// value read before FROM of the window had gone.
function forecastOf(one, fetchedAt, now, t) {
  const pace = one.resetsAt !== null && one.resetsAt > now ? paceOf(one, fetchedAt) : null;
  if (!pace) return null;
  if (pace.out >= one.resetsAt) return { kind: "reset", text: t("status.usage.atReset", { percent: Math.round(pace.atReset * 100) }) };
  if (pace.out > now) return { kind: "out", text: t("status.usage.runsOut", { time: durationWords(pace.out - now, t) }) };
  return { kind: "unknown", text: t("status.usage.outUnknown") };
}
// The pace up to the reading: { out, atReset }, when all of the limit is used (Infinity at none
// used) and the share used by the reset; null without a length or a reset, at all of it used, or
// read before FROM of the window had gone.
function paceOf(one, fetchedAt) {
  const length = windowLength(one.id);
  if (length === null || one.resetsAt === null || one.used >= 1) return null;
  const start = one.resetsAt - length, gone = fetchedAt - start;
  if (gone < PACE.from * length) return null;
  return { out: one.used > 0 ? start + gone / one.used : Infinity, atReset: one.used * length / gone };
}
// When a limit's row next changes by the clock alone, after now: its reset passing (windowRow's
// past), or before that the time its forecast runs out ("out" turns "unknown"); null for neither.
function rowTurn(one, fetchedAt, now) {
  if (one.resetsAt === null || one.resetsAt <= now) return null;
  const out = paceOf(one, fetchedAt)?.out ?? Infinity;
  return out > now && out < one.resetsAt ? out : one.resetsAt;
}
// The first of rowTurn's over an account's windows and models' own limits, or null.
function limitsTurn(limits, now) {
  const turns = [...limits.windows, ...(limits.scoped ?? [])].map((one) => rowTurn(one, limits.fetchedAt, now)).filter((at) => at !== null);
  return turns.length ? Math.min(...turns) : null;
}
// A span of time in two units at most, minutes rounded up so a window about to reset never reads
// as reset: days and hours from a day, hours and minutes from an hour, else minutes.
function durationWords(ms, t) {
  const minutes = Math.ceil(ms / 60000);
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  return days ? t("status.usage.spanDays", { d: days, h: hours })
    : hours ? t("status.usage.spanHours", { h: hours, m: rest }) : t("status.usage.spanMinutes", { m: rest });
}
// A limit window's row: { name, share, percent, left, tip, forecast, tone, past }. name the window
// in words (windowName); share the bar's fill (at most 1); left the time to its reset, null without
// a reset time; tip the Status bar's words with the exact time; forecast forecastOf's; tone the
// Status bar's color. Once the reset has passed the value read is of a window that ended: past
// { text, before } stands in place of the bar, the share, the time left and the forecast (share 0,
// the others null), so the old share doesn't pass for the use now. fetchedAt: when the limits were
// read.
function windowRow(one, name, fetchedAt, now, t) {
  const tip = windowTip({ ...one, id: name }, now, t);
  if (one.resetsAt !== null && one.resetsAt <= now) {
    return { name, share: 0, percent: null, left: null, tip, forecast: null, tone: null,
      past: { text: t("status.usage.sinceReset"), before: t("status.usage.before", { percent: percentOf(one.used) }) } };
  }
  return {
    name, share: Math.min(1, Math.max(0, one.used)), percent: percentOf(one.used) + "%",
    left: one.resetsAt === null ? null : t("status.usage.resetsIn", { time: durationWords(one.resetsAt - now, t) }),
    tip, forecast: forecastOf(one, fetchedAt, now, t), tone: limitTone(one.used), past: null,
  };
}
// An account's window rows, in the order read, each model's own limit (claude-limits.js scoped)
// right after the window of the same id, or at the end when there is none.
function windowRows(limits, now, t) {
  const scoped = limits.scoped ?? [];
  const rows = [];
  for (const one of limits.windows) {
    const models = scoped.filter((own) => own.id === one.id);
    rows.push(windowRow(one, windowName(one.id, null, models.length > 0, t), limits.fetchedAt, now, t));
    for (const own of models) rows.push(windowRow(own, windowName(own.id, own.model, false, t), limits.fetchedAt, now, t));
  }
  for (const own of scoped) {
    if (!limits.windows.some((one) => one.id === own.id)) rows.push(windowRow(own, windowName(own.id, own.model, false, t), limits.fetchedAt, now, t));
  }
  return rows;
}
// An account's limits: { label, age, tip, fail, windows }, age the plan and how old the values
// are, fail why the last read failed: alone when there are no values, else under the values read
// before, so they don't pass for a new read; null for an account without limits or a reason.
function limitsOf(label, limits, fail, now, t) {
  const why = fail ? t(fail.key, fail.args) : null;
  if (!limits) return why ? { label, age: null, tip: label + " · " + why, fail: why, windows: [] } : null;
  const age = [...(limits.plan ? [t("status.limitsPlan", { plan: limits.plan })] : []), t("status.usage.limitsAge", { age: ageSpan(now - limits.fetchedAt, t) })].join(" · ");
  return { label, age, tip: label + " · " + age, fail: why, windows: windowRows(limits, now, t) };
}

// The sums' two tables, in this order: an account any of whose sums had a list price goes in
// "money", one with tokens and no price in "tokens"; one with nothing at all in "money", its
// cells dashes either way.
const SUM_TABLES = [["money", "status.usage.moneyTable"], ["tokens", "status.usage.tokensTable"]];
const tableOf = (one) => (USAGE_SPANS.some((span) => one[span][0] > one[span][2]) || !USAGE_SPANS.some((span) => one[span][0] > 0) ? "money" : "tokens");

// accountsModel(view, t, now) → what the Accounts tab shows:
//   { kind: "line", text, dim } or { kind: "skeleton", shape: "accounts" }
//   { kind: "accounts", note, limits: { title, hint, accounts: [limitsOf's] } or null,
//     sums: { title, hint, tables: [{ id, title, heads, tips, rows: [{ label, cells }] }] }, foot: [line], turn }
// turn: the first time after now a limit's row drawn changes by the clock alone (rowTurn), when
// the tab is to be drawn again; null for none.
// limits.hint says how the forecasts are made; sums.hint that the money is at API list prices and
// apart from what a subscription bills. tables: SUM_TABLES' with any rows, each row in one of them
// (tableOf); heads the spans' words; tips a tooltip a heading, a money column's saying its
// dollars, the sum of its cells, are at API list prices, as the header's money is (a Codex
// session's header has none); null for a column without dollars and in the tokens table, whose
// cells leave out the word for tokens that its title says.
// view: { noNode, usage, limits, home }: usage readUsage's kept; limits usage-index.js
// accountLimits' for the Claude account folders; home the home folder.
export function accountsModel(view, t, now) {
  const line = usageLine(view, "accounts", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const limited = [];
  let turn = null;
  const rows = { money: [], tokens: [] };
  for (const one of usage.accounts) {
    const label = accountWords(one, view.home, t);
    // A folder off the list isn't read (agent-accounts.js), so it has no limits.
    const where = readerByKey(one.kind)?.limits;
    const read = where === "account" && one.path && !one.other ? view.limits?.[one.path] ?? null : null;
    const limits = where === "record" ? codexLimits(one.limits) : read?.limits ?? null;
    const shown = one.unassigned ? null : limitsOf(label, limits, read?.fail ?? null, now, t);
    if (shown) limited.push(shown);
    const at = shown && limits ? limitsTurn(limits, now) : null;
    if (at !== null && (turn === null || at < turn)) turn = at;
    const table = tableOf(one);
    rows[table].push({ label, cells: USAGE_SPANS.map((span) => cellWords(one[span], table === "tokens", t)) });
  }
  const foot = [t("status.usage.started", { date: dateOf(usage.started), since: usage.since ?? dateOf(usage.started) })];
  if (usage.accounts.some((one) => USAGE_SPANS.some((span) => partlyPriced(one[span])))) foot.push(t("status.usage.unpriced"));
  if (usage.skipped) foot.push(t("status.usage.skipped", { n: usage.skipped }));
  if (usage.unreadable) foot.push(t("status.usage.unreadable", { n: usage.unreadable }));
  if ([...rows.money, ...rows.tokens].some((row) => row.cells.includes(NONE))) foot.push(t("status.usage.noUse"));
  const priced = (span) => usage.accounts.some((one) => one[span][0] > one[span][2]);
  const moneyTips = USAGE_SPANS.map((span) => (priced(span) ? t("status.listPriced", { cost: money(usage.accounts.reduce((sum, one) => sum + one[span][1], 0)) }) : null));
  const heads = USAGE_SPANS.map((span) => t(SPAN_WORDS[span]));
  const tables = SUM_TABLES.filter(([id]) => rows[id].length > 0)
    .map(([id, title]) => ({ id, title: t(title), heads, tips: id === "money" ? moneyTips : USAGE_SPANS.map(() => null), rows: rows[id] }));
  return {
    kind: "accounts", note: usageNote(usage, fail, t),
    limits: limited.length ? { title: t("status.item.limits"), hint: t("status.usage.limitsHint"), accounts: limited } : null,
    sums: { title: t("status.usage.sumsTitle"), hint: t("status.usage.sumsHint"), tables },
    foot, turn,
  };
}

// ---- What a popup keeps for the next one: the session summaries and the Today and Accounts
// tabs' last answer. Each opening is a new popup, so they live in the module: a popup opened again
// on a session draws its summary at once and its first run reads the records whole again
// (view-agent-popup.js init); Today and Accounts draw the sums kept and read again. Plain data
// only, the helper's answers and the targets they were for: never a popup, a cx or a function,
// since the shared heap keeps a cycle until Herdr restarts (docs/design.md 5).

// How many sessions' summaries are kept, the least recently used dropped first. Each is one
// helper answer, at most OUTPUT_MAX of JSON (node-helper.js), so the worst case stays well under
// a megabyte; a person moves among a few agents' sessions, more than this is rarely reopened.
export const KEPT_SESSIONS = 8;
// [readSummary's kept], least recently used first.
let sessions = [];

// rememberSession(kept) keeps readSummary's answer for its target, as the most recently used: its
// summary, without a failure that came after it, which only the popup that met it shows. An answer
// with no summary (a run past its time, no record) forgets the target, so the next popup on it
// starts from the skeleton.
export function rememberSession(kept) {
  if (!kept?.target) return;
  sessions = sessions.filter((one) => !sameTarget(one.target, kept.target));
  if (!kept.summary) return;
  sessions.push(kept.fail || kept.why ? { ...kept, fail: null, why: null } : kept);
  if (sessions.length > KEPT_SESSIONS) sessions = sessions.slice(sessions.length - KEPT_SESSIONS);
}

// recallSession(target) → the answer kept for that target (now the most recently used), or null.
export function recallSession(target) {
  const found = sessions.find((one) => sameTarget(one.target, target)) ?? null;
  if (found) sessions = [...sessions.filter((one) => one !== found), found];
  return found;
}

// The Today and Accounts tabs' last good answer, so the next popup draws sums at once:
// { folders, accounts, usage }, the account folders chosen and found that the index (readUsage's
// kept) was read for; null for none. The Claude accounts' limits (accountLimits') are kept apart,
// { folders, reals, limits }: the account folders chosen they were read for, and the real path of
// each account folder they were read in (accountsFrom's real), as a folder can be a link that later
// leads to another account. A limits read that succeeds counts even when the index run before it
// failed. One entry each, as there is one choice of folders: about one index answer of JSON.
let usageKept = null;
let limitsKept = null;

// rememberUsage({ folders, accounts, usage, limits }) keeps the index answer when it holds sums
// and no failure; a failure and a missing node stay with the popup that met them. Limits given
// replace those kept, without their failures (the limits read before stay in their place);
// limits null leave them as they are.
export function rememberUsage({ folders, accounts, usage, limits }) {
  if (limits) {
    limitsKept = { folders, reals: realsOf(accounts),
      limits: Object.fromEntries(Object.entries(limits).filter(([, one]) => one.limits).map(([path, one]) => [path, one.fail ? { ...one, fail: null } : one])) };
  }
  if (usage?.usage && !usage.fail) usageKept = { folders, accounts, usage };
}

const realsOf = (accounts) => Object.fromEntries((accounts ?? []).map((one) => [one.path, one.real ?? null]));

// limitsFor(folders, accounts) → the limits kept for the account folders chosen, of each account
// folder found that is still the account it was read in (the same real path); null for none.
function limitsFor(folders, accounts) {
  if (!limitsKept || !sameFolders(limitsKept.folders, folders)) return null;
  const reals = realsOf(accounts);
  const same = Object.entries(limitsKept.limits).filter(([path]) => path in reals && path in limitsKept.reals && reals[path] === limitsKept.reals[path]);
  return same.length ? Object.fromEntries(same) : null;
}

// recallUsage() → { folders, accounts, usage, limits }: rememberUsage's index answer with the
// limits kept for the same account folders chosen and found (limitsFor; null for none), or null.
export const recallUsage = () => (usageKept ? { ...usageKept, limits: limitsFor(usageKept.folders, usageKept.accounts) } : null);

// forgetUsage(entry) drops the index answer kept when entry (recallUsage's) is still of it: a popup
// that found other account folders than it was read for, so no later popup draws it again.
export function forgetUsage(entry) {
  if (entry && usageKept && usageKept.usage === entry.usage) usageKept = null;
}

// keptLimits(folders, accounts) → the Claude accounts' limits kept for the account folders chosen
// now and found now (limitsFor), to stand before a popup's first read of them (usage-index.js
// accountLimits' kept): a read that fails keeps them. Whether an index answer was kept beside them
// doesn't count: a popup whose index run failed may still have read them. Their read time is left
// behind, so the first read runs however recent they are.
export function keptLimits(folders, accounts) {
  const kept = limitsFor(folders, accounts);
  return kept && Object.fromEntries(Object.entries(kept).map(([path, one]) => [path, { ...one, at: 0 }]));
}

// forgetPopupMemory() drops all of it: for tests, which share the module.
export function forgetPopupMemory() {
  sessions = [];
  usageKept = null;
  limitsKept = null;
}
