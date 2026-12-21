// What the Agent popup draws (view-agent-popup.js): its tabs, the This session tab's parts from
// the session summary (session-helper.js readSummary), and the Today and Accounts tabs' from the
// usage index (usage-index.js readUsage), in the copy's language, and what a popup keeps for the
// next one (the memory at the end). No `herdr`, tested by agent-popup-model.test.mjs.

import { compact, grouped, dollars, clock, ageSpan, leftPercent, limitTone, daysAhead, nextDay } from "./status-face.js";
import { formatMonthDay, formatWeekday } from "../../../core/i18n/i18n.js";
import { LIMITS_STALE_MS, WINDOW_IDS } from "../../../core/app/claude-limits.js";
import { summaryDue, sameTarget, COST_KINDS } from "../../../core/app/session-helper.js";
import { usageDue, MODEL_SPANS } from "../../../core/app/usage-index.js";
import { modelName } from "../../../core/domain/claude-models.js";
import { limitsOf as codexLimits } from "../../../core/app/codex-session.js";
import { ACCOUNT_READERS, readerByKey } from "../../../core/domain/agent-readers.js";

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

// A cell of the models' table: its tokens, or NONE for none, which the line under the table explains.
const NONE = "–";
const cellWords = (tokens) => (tokens > 0 ? compact(tokens) : NONE);
// A number of bytes in a few characters: 18.0 GB, 512 MB, 64 KB.
export function bytesWords(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + " GB";
  if (n >= 1e6) return Math.round(n / 1e6) + " MB";
  return Math.max(1, Math.round(n / 1e3)) + " KB";
}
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

// todayModel(view, t, now) → what the Today tab shows, every amount in tokens:
//   { kind: "line", text, dim } or { kind: "skeleton", shape: "today" }
//   { kind: "today", note, noteTip, today, average, chart, projects, sessions }
// note: that some records couldn't be read, first so a long failure can't push it out of the line,
// then how far the index is behind or why the last run failed (usageNote), joined; noteTip the
// failure in full and the counts of what wasn't read, or null.
// today: { label, value, state, tip }. state "tokens" with today's tokens; "none" when the index is
// whole, every record was read and today has none; "unknown" when today has none but the index is
// behind, some records weren't read or the last run failed, so zero isn't stated as a fact. tip:
// what is counted (ACCOUNT_READERS' agents on this computer) and today's dollars at API list prices,
// with the tokens without a list price they leave out.
// average: { label, value, tip } of the days before today, up to 7, a day with nothing counting as
// zero (an index younger than a week averages the days it has); tip yesterday's tokens and that
// rule. null for an index of today alone.
// chart: a bar a day, today's the last: { share, empty, today, on }, share of the tallest day's
// tokens, empty for a day with none (drawn as a blank, never as a sliver); axis the first day's word
// and today's, or the bar under the pointer read out (its day word, tokens and dollars; today's
// value as the head line says it, so an unknown day isn't read out as zero); tip what a blank means,
// only of the records read unless the index is whole, and that the dollars are at API list prices.
// projects and sessions: listOf's. now: the time drawn at, for the sessions' start.
// view: { noNode, usage, bar, home }: usage readUsage's kept; bar the index of the day's bar under
// the pointer, or null; home the home folder, written ~ in the rows' tooltips.
export function todayModel(view, t, now) {
  const line = usageLine(view, "today", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const days = usage.days;
  const last = days.length - 1;
  const tokens = (n) => t("status.usage.tokens", { tokens: compact(Math.round(n)) });
  const partial = usage.skipped > 0 || usage.unreadable > 0;
  const todayTokens = days[last][0];
  const whole = usage.done && !partial && !fail;
  const state = todayTokens > 0 ? "tokens" : whole ? "none" : "unknown";
  const value = state === "tokens" ? tokens(todayTokens) : t(state === "none" ? "status.usage.noneToday" : "status.usage.unknownToday");
  const scope = t("status.usage.scope", { agents: ACCOUNT_READERS.map((one) => one.name).join(t("status.usage.agentsJoin")) });
  const before = days.slice(Math.max(0, last - 7), last);
  const mean = before.reduce((all, one) => all + one[0], 0) / Math.max(1, before.length);
  const most = Math.max(0, ...days.map((one) => one[0]));
  const on = Number.isInteger(view.bar) && view.bar >= 0 && view.bar <= last ? view.bar : null;
  const dayRead = (i) => [dayWord(last - i, t), i === last ? value : tokens(days[i][0]), shortMoney(days[i], t)].filter(Boolean).join(" · ");
  const lastRun = usageNote(usage, fail, t);
  const notes = [partial ? t("status.usage.partial") : null, lastRun].filter(Boolean);
  const noteWhy = [fail ? lastRun : null, usage.skipped ? t("status.usage.skipped", { n: usage.skipped }) : null, usage.unreadable ? t("status.usage.unreadable", { n: usage.unreadable }) : null].filter(Boolean);
  return {
    kind: "today",
    note: notes.length ? notes.join(" · ") : null,
    noteTip: noteWhy.length ? noteWhy.join("\n") : null,
    today: { label: t("status.usage.today"), value, state, tip: [scope, longMoney(days[last], t)].filter(Boolean).join("\n") },
    average: before.length ? {
      label: t("status.usage.averageLabel", { n: before.length }), value: tokens(mean),
      tip: t("status.usage.averageTip", { amount: tokens(before[before.length - 1][0]) }),
    } : null,
    chart: {
      bars: days.map((one, i) => ({ share: share(one[0], most), empty: one[0] === 0, today: i === last, on: i === on })),
      axis: on === null ? { from: dayWord(last, t), to: dayWord(0, t) } : { text: dayRead(on) },
      tip: t(whole ? "status.usage.chartTip" : "status.usage.chartTipRead") + "\n" + t("status.usage.chartMoney"),
    },
    projects: listOf("projects", usage.projects, usage.moreProjects, (one) => projectRow(one, view.home, t), t),
    sessions: listOf("sessions", usage.sessions, usage.moreSessions, (one, i, all) => sessionRow(one, all, view.home, now, t), t),
  };
}

// A day's or a row's dollars at API list prices in a tooltip, with the tokens without a list price
// they leave out; those tokens alone when none had one; null for no tokens. sum: [tokens, dollars,
// tokens without a list price].
function longMoney(sum, t) {
  if (!sum[0]) return null;
  if (sum[0] === sum[2]) return t("status.usage.unpricedTokens", { tokens: compact(sum[2]) });
  const priced = t("status.listPriced", { cost: money(sum[1]) });
  return sum[2] ? priced + " · " + t("status.usage.unpricedLeft", { tokens: compact(sum[2]) }) : priced;
}
// The same in the few words of a bar read out under the chart.
function shortMoney(sum, t) {
  if (!sum[0]) return null;
  if (sum[0] === sum[2]) return t("status.usage.unpricedTokens", { tokens: compact(sum[2]) });
  return sum[2] ? t("status.usage.withUnpriced", { amount: money(sum[1]), tokens: compact(sum[2]) }) : money(sum[1]);
}

// A list of today, projects or sessions, as the helper ranks them (usage-index.js: by tokens, then
// dollars): { title, count, tip, rows }. count says how many rows show; tip how many there were
// today. rows: [{ prefix, name, tag, sub, right, tip }] (row(one, i, all)).
const LIST_WORDS = {
  projects: { title: "status.usage.projects", of: "status.usage.projectsOf", all: "status.usage.projectsAll" },
  sessions: { title: "status.usage.sessions", of: "status.usage.sessionsOf", all: "status.usage.sessionsAll" },
};
function listOf(kind, items, more, row, t) {
  const words = LIST_WORDS[kind];
  const total = items.length + more;
  return {
    title: t(words.title), count: t("status.usage.top", { n: items.length }),
    tip: more ? t(words.of, { n: items.length, total }) : t(words.all, { total }),
    rows: items.map((one, i) => row(one, i, items)),
  };
}

// A record's folder in full, the home folder written ~; words for none.
function fullPlace(project, home, t) {
  if (!project) return t("status.usage.noFolder");
  return home && project.startsWith(home + "/") ? "~" + project.slice(home.length) : project;
}
// A record's folder's last part, and the part before it: the row draws that faint before the name.
function placeParts(project, t) {
  const parts = (project ?? "").split("/").filter(Boolean);
  if (!project) return { prefix: "", name: t("status.usage.noFolder") };
  if (!parts.length) return { prefix: "", name: "/" };
  return { prefix: parts.length > 1 ? parts[parts.length - 2] + "/" : "", name: parts[parts.length - 1] };
}
const sumOf = (one) => [one.tokens, one.cost, one.unpriced];

// A project's row: its folder's last two parts, its tokens; in the tooltip the folder in full, how
// many sessions, the tokens and the dollars.
function projectRow(one, home, t) {
  const facts = [t("status.usage.projectSessions", { n: one.sessions }), t("status.usage.tokens", { tokens: compact(one.tokens) }), longMoney(sumOf(one), t)];
  return { ...placeParts(one.project, t), tag: null, sub: null, right: compact(one.tokens),
    tip: fullPlace(one.project, home, t) + "\n" + facts.filter(Boolean).join(" · ") };
}

// A session's row: its folder's last part, the agent's short name for an entry of the agent reader
// table that is tagged, and its start under the name only when another row shows the same name;
// its tokens. In the tooltip the folder in full, the agent, the start, the tokens and the dollars.
function sessionRow(one, all, home, now, t) {
  const { name } = placeParts(one.project, t);
  const reader = readerByKey(one.kind);
  const started = t("status.usage.startedAt", { time: one.start === null ? "–" : pastTime(one.start, now, t) });
  const twin = all.some((other) => other !== one && placeParts(other.project, t).name === name);
  const facts = [reader?.name ?? one.kind, started, t("status.usage.tokens", { tokens: compact(one.tokens) }), longMoney(sumOf(one), t)];
  return { prefix: "", name, tag: reader?.tagged ? reader.short : null, sub: twin ? started : null, right: compact(one.tokens),
    tip: fullPlace(one.project, home, t) + "\n" + facts.filter(Boolean).join(" · ") };
}

// The columns of the Accounts tab's models' table after the model's name, in order: the index's
// spans (usage-index.js MODEL_SPANS).
export const USAGE_SPANS = MODEL_SPANS;
const SPAN_WORDS = { today: "status.usage.today", week: "status.usage.week", month: "status.usage.month", all: "status.usage.all" };

// An account's name on its card: its folder, the home folder written ~, or for a Codex account no
// folder is signed in to, words that say so. The agent isn't in the words: its icon goes before them.
function accountWords(one, home) {
  if (!one.path) return null;
  return home && one.path.startsWith(home + "/") ? "~" + one.path.slice(home.length) : one.path;
}

// modelTable(models, t) → the rows of the Accounts tab's models' table from the index's model rows
// (usage-index.js takeUsage models): [{ kind, label, named, tip, cells }].
//   - Ids of one agent that modelName gives one name (a date-stamped id, "[1m]") are one row,
//     named so; an id it doesn't know keeps the id.
//   - Rows by tokens in the last 30 days, then in all, most first.
//   - An agent's models with none in the last 30 days, and the ids the index summed past its
//     limit (rest), are one row "Other models" whose tip names them.
//   - Tokens of no model named are one row "Unknown model" an agent.
//   Those two come after every model's row, an agent's together, in the agent reader table's order.
// kind the agent, whose icon goes before the label; named the label after the agent's short name,
// for a row drawn without the agent's icon, so two agents' rows of one name stay apart; tip the
// agent's name and the ids, the models or why.
export function modelTable(models, t) {
  const blank = (kind) => ({ kind, ids: [], names: [], rest: 0, today: 0, week: 0, month: 0, all: 0 });
  const add = (row, one) => { for (const span of USAGE_SPANS) row[span] += one[span]; };
  const named = new Map(), other = new Map(), unknown = new Map();
  const of = (map, key, kind) => map.get(key) ?? map.set(key, blank(kind)).get(key);
  for (const one of models) {
    if (one.model === null) {
      const row = of(one.rest ? other : unknown, one.kind, one.kind);
      row.rest += one.rest;
      add(row, one);
      continue;
    }
    const name = modelName(one.model);
    const row = of(named, one.kind + "\n" + name, one.kind);
    row.name = name;
    row.ids.push(...one.ids);
    add(row, one);
  }
  const shown = [];
  for (const row of named.values()) {
    if (row.month > 0) { shown.push(row); continue; }
    const rest = of(other, row.kind, row.kind);
    rest.names.push(row.name);
    add(rest, row);
  }
  shown.sort((a, b) => b.month - a.month || b.all - a.all);
  const agentOrder = (kind) => { const at = ACCOUNT_READERS.findIndex((one) => one.key === kind); return at < 0 ? ACCOUNT_READERS.length : at; };
  const kinds = [...new Set([...other.keys(), ...unknown.keys()])].sort((a, b) => agentOrder(a) - agentOrder(b));
  const rowOf = (row, label, about) => {
    const reader = readerByKey(row.kind);
    return { kind: row.kind, label, named: (reader?.short ?? row.kind) + " · " + label, tip: [reader?.name ?? row.kind, ...about].join(" · "),
      cells: USAGE_SPANS.map((span) => cellWords(row[span])) };
  };
  const rows = shown.map((row) => rowOf(row, row.name, [row.ids.join(", ")]));
  for (const kind of kinds) {
    const rest = other.get(kind);
    if (rest) {
      const names = rest.names.join(", ");
      const more = rest.rest ? t("status.usage.moreModels", { n: rest.rest }) : "";
      rows.push(rowOf(rest, t("status.usage.otherModels"), [names && more ? names + " " + more : names || more]));
    }
    const none = unknown.get(kind);
    if (none) rows.push(rowOf(none, t("status.usage.unknownModel"), [t("status.usage.unknownModelWhy")]));
  }
  return rows;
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
// How long the card of an account no folder holds stays after the record its limits came from:
// the longest limit window. Past it every window has reset since, so none of the values the card
// would show is still right. The account's tokens count in the table all the same.
export const OTHER_CARD_MS = Math.max(...WINDOW_IDS.map(windowLength));
// A window's name in a word: "Weekly" for 7 days (ko "주간"), else its length ("5-hour", ko
// "5시간"); an id of another shape as it is.
const NAME_UNITS = { m: "status.usage.window.m", h: "status.usage.window.h", d: "status.usage.window.d" };
function windowName(id, t) {
  if (id === "7d") return t("status.usage.window.week");
  const parts = /^(\d+)([mhd])$/.exec(id);
  return parts ? t(NAME_UNITS[parts[2]], { n: Number(parts[1]) }) : id;
}
// forecastOf(one, fetchedAt, now, t) → { kind, text } or null:
//   "reset"    the whole limit isn't reached before the reset: the share left by then, as the rows
//              count it (leftPercent)
//   "out"      it is reached after now and before the reset: how long until then
//   "unknown"  it was reached before now by that pace: whether it ran out isn't known
// null without a length or a reset, once the reset has passed, at all of the limit used, or for a
// value read before FROM of the window had gone.
function forecastOf(one, fetchedAt, now, t) {
  const pace = one.resetsAt !== null && one.resetsAt > now ? paceOf(one, fetchedAt) : null;
  if (!pace) return null;
  if (pace.out >= one.resetsAt) return { kind: "reset", text: t("status.usage.atReset", { percent: leftPercent(pace.atReset) }) };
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
// When an account's card next changes by the clock alone, after now, or null: the first of
// rowTurn's over its windows and models' own limits; the next local midnight while a row shows a
// reset time, whose day words (resetTime) turn then; and the first moment the values are older
// than LIMITS_STALE_MS, when the card starts to say their age (cardOf).
function limitsTurn(limits, now) {
  const all = [...limits.windows, ...(limits.scoped ?? [])];
  const turns = all.map((one) => rowTurn(one, limits.fetchedAt, now)).filter((at) => at !== null);
  if (all.some((one) => one.resetsAt !== null && one.resetsAt > now)) turns.push(nextDay(now));
  const stale = limits.fetchedAt + LIMITS_STALE_MS + 1;
  if (stale > now) turns.push(stale);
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

// resetTime(at, now, t) → a limit's reset in its row, by the local day it falls on: today and
// tomorrow in words, the rest of the coming week by its weekday, later by its date ("today 06:56",
// "tomorrow 06:56", "Wed 06:56", "Dec 28 06:56"; ko "오늘 06:56", "내일 06:56", "수 06:56",
// "12월 28일 06:56"). The days are counted as the Status bar's limits tooltip counts them
// (status-face.js daysAhead), in other words: the tooltip's sentence reads a bare time as today's,
// while here the times of many rows stand in one column, so each names its day, and a weekday keeps
// the column narrow. A weekday only up to WEEKDAY_DAYS ahead: one a week ahead would read as today's.
export const WEEKDAY_DAYS = 6;
export function resetTime(at, now, t) {
  const n = daysAhead(at, now), time = clock(at);
  if (n <= 0) return t("status.usage.resetToday", { time });
  if (n === 1) return t("status.resetTomorrow", { time });
  return t("status.resetOn", { date: n <= WEEKDAY_DAYS ? formatWeekday(at, t.lang) : formatMonthDay(at, t.lang), time });
}

// What a window past its reset shows in place of its share.
const NO_SHARE = "—";
// A limit window's row: { name, share, percent, tone, time, forecast, out, past, tip }. name the
// window in a word, a model's own limit its model's name; share the bar's fill, the share left
// (status-face.js leftPercent, so the bar and the number agree), full when none is used; percent
// the percent left, as the Status bar shows it; tone the Status bar's warning color for the same
// window (limitTone), null above it; time its reset
// (resetTime), "" without one; forecast forecastOf's; out its words when it runs out before the
// reset ("out"), else null. tip the window in full, the share left, the reset and any forecast: the
// forecasts other than "out" show there only.
// Once the reset has passed the value read is of a window that ended (past): a dash for the share
// and "reset" for the time, the share left before in the tip, so the old share doesn't pass for the
// use now; the screen draws it apart from a window with nothing left. fetchedAt: when the limits
// were read.
function windowRow(one, model, fetchedAt, now, t) {
  const span = windowName(one.id, t);
  const full = model ? t("status.usage.windowModel", { model, span }) : span;
  const name = model ?? span;
  if (one.resetsAt !== null && one.resetsAt <= now) {
    return { name, share: 0, percent: NO_SHARE, tone: null, time: t("status.usage.wasReset"), forecast: null, out: null, past: true,
      tip: [full, t("status.usage.before", { percent: leftPercent(one.used) }), t("status.usage.sinceReset")].join(" · ") };
  }
  const forecast = forecastOf(one, fetchedAt, now, t);
  const time = one.resetsAt === null ? "" : resetTime(one.resetsAt, now, t);
  const left = leftPercent(one.used);
  const tip = [t("status.usage.left", { name: full, percent: left })];
  if (time) tip.push(t("status.usage.resetsAt", { time }));
  if (forecast) tip.push(forecast.text);
  return {
    name, share: left / 100, percent: left + "%", tone: limitTone(left), time,
    forecast, out: forecast?.kind === "out" ? forecast.text : null, past: false, tip: tip.join(" · "),
  };
}
// An account's window rows, in the order read, each model's own limit (claude-limits.js scoped)
// right after the window of the same id, or at the end when there is none.
function windowRows(limits, now, t) {
  const scoped = limits.scoped ?? [];
  const rows = [];
  for (const one of limits.windows) {
    rows.push(windowRow(one, null, limits.fetchedAt, now, t));
    for (const own of scoped.filter((model) => model.id === one.id)) rows.push(windowRow(own, own.model, limits.fetchedAt, now, t));
  }
  for (const own of scoped) {
    if (!limits.windows.some((one) => one.id === own.id)) rows.push(windowRow(own, own.model, limits.fetchedAt, now, t));
  }
  return rows;
}
// An account's card: { kind, label, plan, age, tip, fail, windows }. kind the agent, whose icon
// goes before the label; plan the plan's name or null; age how long ago the values were read, only
// when that is longer ago than the Status bar calls stale (claude-limits.js LIMITS_STALE_MS): a
// warning that they may be behind, never left out; tip the agent, the account, the plan and the
// age in full; fail why the last read failed: alone when there are no values, else under the
// values read before, so they don't pass for a new read. null for an account without limits or a
// reason.
function cardOf(one, label, limits, fail, now, t) {
  const agent = readerByKey(one.kind)?.name ?? one.kind;
  const why = fail ? t(fail.key, fail.args) : null;
  if (!limits) return why ? { kind: one.kind, label, plan: null, age: null, tip: agent + " · " + label, fail: why, windows: [] } : null;
  const gone = now - limits.fetchedAt, ago = ageSpan(gone, t);
  const tip = [agent, label, ...(limits.plan ? [t("status.limitsPlan", { plan: limits.plan })] : []), t("status.usage.limitsAge", { age: ago })].join(" · ");
  return { kind: one.kind, label, plan: limits.plan ?? null, age: gone > LIMITS_STALE_MS ? t("status.usage.ago", { age: ago }) : null, tip, fail: why, windows: windowRows(limits, now, t) };
}

// accountsModel(view, t, now) → what the Accounts tab shows:
//   { kind: "line", text, dim } or { kind: "skeleton", shape: "accounts" }
//   { kind: "accounts", note, limits: { title, hint, accounts: [cardOf's] } or null,
//     sums: { title, head, heads, rows: [modelTable's] }, foot: { start, none, notes }, turn }
// turn: the first time after now a card drawn changes by the clock alone (limitsTurn) or goes
// (OTHER_CARD_MS), when the tab is to be drawn again; null for none.
// limits.title says the rows' shares are what is left; limits.hint, for its tooltip, that they are as
// of each reading and how the forecasts are made. sums: the tokens of this computer by agent and
// model, head the name column's heading and heads the spans' words.
// foot: start when the index began counting and from when the records left before it count;
// none what a dash in a cell means, only when one shows, else null; notes the other lines under
// the table, each only when it applies.
// view: { noNode, usage, limits, home }: usage readUsage's kept; limits usage-index.js
// accountLimits' for the Claude account folders; home the home folder.
export function accountsModel(view, t, now) {
  const line = usageLine(view, "accounts", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const cards = [];
  let turn = null;
  for (const one of usage.accounts) {
    const label = accountWords(one, view.home) ?? t("status.usage.otherAccount");
    // A folder off the list isn't read (agent-accounts.js), so it has no limits.
    const where = readerByKey(one.kind)?.limits;
    const read = where === "account" && one.path && !one.other ? view.limits?.[one.path] ?? null : null;
    const limits = where === "record" ? codexLimits(one.limits) : read?.limits ?? null;
    // An account no folder holds whose last record is older than OTHER_CARD_MS draws no card; one
    // drawn is drawn again the first moment it is.
    const hides = one.other && limits ? limits.fetchedAt + OTHER_CARD_MS + 1 : null;
    if (hides !== null && hides <= now) continue;
    const card = cardOf(one, label, limits, read?.fail ?? null, now, t);
    if (card) cards.push(card);
    for (const at of [card && limits ? limitsTurn(limits, now) : null, hides]) if (at !== null && (turn === null || at < turn)) turn = at;
  }
  const rows = modelTable(usage.models, t);
  const notes = [];
  if (usage.skipped) notes.push(t("status.usage.skipped", { n: usage.skipped }));
  if (usage.unreadable) notes.push(t("status.usage.unreadable", { n: usage.unreadable }));
  return {
    kind: "accounts", note: usageNote(usage, fail, t),
    limits: cards.length ? { title: t("status.usage.limitsTitle"), hint: t("status.usage.limitsHint"), accounts: cards } : null,
    sums: { title: t("status.usage.sumsTitle"), head: t("status.usage.modelHead"), heads: USAGE_SPANS.map((span) => t(SPAN_WORDS[span])), rows },
    foot: { start: startWords(usage, t), none: rows.some((row) => row.cells.includes(NONE)) ? t("status.usage.noUse") : null, notes },
    turn,
  };
}

// When the index began counting (usage.began) and the first day of the records it found left from
// before then (usage.since), each as a month and day; the start alone without an earlier day. Both
// are the helper's local dates, "YYYY-MM-DD": node may run in another time zone than the mod, so
// they are compared and written as the dates they are, never through the mod's clock.
function startWords(usage, t) {
  const date = monthDayOf(usage.began, t);
  return usage.since !== null && usage.since < usage.began
    ? t("status.usage.started", { date, since: monthDayOf(usage.since, t) })
    : t("status.usage.startedOnly", { date });
}
// A "YYYY-MM-DD" date as a month and day: a time on that day of the mod's calendar is written.
function monthDayOf(day, t) {
  const [y, m, d] = day.split("-").map(Number);
  return formatMonthDay(new Date(y, m - 1, d, 12).getTime(), t.lang);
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

// The icons Herdr's program table gives the agents (herdr knownAgents' Program), by its key, which
// is the agent reader table's: { [key]: { icon, tint } }, for the Accounts tab's names. Kept so the
// next popup draws them at once; {} until a popup has asked.
let marksKept = {};

// The asks for the icons so far, and the ask of the icons kept: popups' asks may answer out of
// order, and an older one's answer doesn't replace a newer one's.
let marksAsks = 0;
let marksAsk = 0;
// nextMarksAsk() → a number for a new ask, larger than every one before.
export const nextMarksAsk = () => ++marksAsks;

// rememberMarks(programs, ask) keeps the icon of each program that has one, a path and whether it
// is a one-color glyph, for the answer to ask (nextMarksAsk's); anything that isn't a list of
// programs, or answers an ask older than the one kept, keeps what was kept.
export function rememberMarks(programs, ask) {
  if (!Number.isInteger(ask)) throw new TypeError("rememberMarks: ask must be nextMarksAsk's number");
  if (!Array.isArray(programs) || ask < marksAsk) return;
  marksAsk = ask;
  const marks = {};
  for (const one of programs) {
    if (typeof one?.key === "string" && typeof one.icon === "string" && one.icon) marks[one.key] = { icon: one.icon, tint: one.tint !== false };
  }
  marksKept = marks;
}

// agentMarks() → rememberMarks' { [key]: { icon, tint } }.
export const agentMarks = () => marksKept;

// forgetPopupMemory() drops all of it: for tests, which share the module.
export function forgetPopupMemory() {
  sessions = [];
  usageKept = null;
  limitsKept = null;
  marksKept = {};
  marksAsks = 0;
  marksAsk = 0;
}
