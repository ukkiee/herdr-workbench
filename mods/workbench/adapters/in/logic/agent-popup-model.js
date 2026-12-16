// What the Agent popup draws (view-agent-popup.js): its tabs, the This session tab's parts from
// the session summary (session-helper.js readSummary), and the Today and Accounts tabs' from the
// usage index (usage-index.js readUsage), in the copy's language, and what a popup keeps for the
// next one (the memory at the end). No `herdr`, tested by agent-popup-model.test.mjs.

import { compact, grouped, dollars, clock, ago, percent as percentOf, limitTone, windowTip } from "./status-face.js";
import { summaryDue, sameTarget, COST_KINDS } from "../../../core/app/session-helper.js";
import { formatMonthDay } from "../../../core/i18n/i18n.js";
import { usageDue } from "../../../core/app/usage-index.js";
import { limitsOf as codexLimits } from "../../../core/app/codex-session.js";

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
// shows and the index is due (usage-index.js usageDue), or at once when its sums were read on an
// earlier local day (a failed run after midnight waits as usageDue says); "limits" when Accounts shows and its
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

// popupHead(head, summary, t) → { title, detail, total }: the model and effort the bar shows, the
// agent and its version, and the session's tokens and money: the summary's when there is one,
// else the bar's. head: what the bar handed over (view-status-bar.js agentHead), or null.
export function popupHead(head, summary, t) {
  const title = head?.name ? (head.effort ? head.name + " · " + head.effort : head.name) : t("status.agent.tab.session");
  const detail = [head?.agent, head?.version].filter(Boolean).join(" ");
  const tokens = summary ? summary.totals.tokens : head?.tokens ?? null;
  const cost = summary ? summary.totals.cost : head?.cost ?? null;
  const total = tokens === null ? "" : cost === null ? t("status.agent.totalTokens", { tokens: compact(tokens) }) : t("status.agent.total", { tokens: compact(tokens), cost: money(cost) });
  return { title, detail, total };
}

// sessionModel(view, t) → what the This session tab shows:
//   { kind: "line", text, dim }  a line alone: why there is nothing
//   { kind: "skeleton", shape: "session" }  nothing read yet: the summary's places, faint
//   { kind: "summary", line, chart, mix, top, tools, hints, note }
// view: { noNode, none, kept, running }: noNode the msg when node can't run here; none the msg
// when there is no record to read (session-helper.js summaryTarget); kept readSummary's.
export function sessionModel(view, t) {
  const { noNode, none, kept } = view;
  if (noNode) return { kind: "line", text: t(noNode.key, noNode.args), dim: true };
  if (none) return { kind: "line", text: t(none.key, none.args), dim: true };
  const summary = kept?.summary ?? null;
  if (!summary) {
    if (kept?.fail) return { kind: "line", text: t(kept.fail.key, kept.fail.args), dim: true };
    if (kept?.missing) return { kind: "line", text: t("status.agent.missing"), dim: true };
    return { kind: "skeleton", shape: "session" };
  }
  const when = timeWords(summary, t);
  return {
    kind: "summary",
    line: summaryLine(summary, t),
    chart: chartOf(summary, when, t),
    mix: mixOf(summary, t),
    top: { title: t(summary.unit === "cost" ? "status.agent.top" : "status.agent.topTokens"), rows: summary.top.map((one) => topRow(one, summary.unit, when, t)) },
    tools: { title: t("status.agent.tools"), rows: summary.tools.map((one) => toolRow(one, when, t)) },
    hints: hintLines(summary.hints, t),
    note: kept.fail ? t("status.agent.lastFailed", { reason: t(kept.fail.key, kept.fail.args) }) : null,
  };
}

// A sum in the summary's unit: dollars, or tokens for a session without prices.
const amountOf = (value, unit) => (unit === "cost" ? money(value) : compact(value));

// The line over the tab: the requests, what one costs on average (tokens without prices), the
// compactions with the last one's sizes when the record has them, and the sub-agents, each left
// out when there is none.
function summaryLine(summary, t) {
  const parts = [t("status.agent.requests", { n: grouped(summary.requests) })];
  if (summary.requests > 0) {
    parts.push(summary.unit === "cost" && summary.main.cost !== null
      ? t("status.agent.average", { amount: money(summary.main.cost / summary.requests) })
      : t("status.agent.averageTokens", { tokens: compact(Math.round(summary.main.tokens / summary.requests)) }));
  }
  if (summary.compacted > 0) {
    const last = summary.compactions[summary.compactions.length - 1];
    parts.push(last?.pre && last?.post
      ? t("status.agent.compactedSizes", { n: summary.compacted, pre: compact(last.pre), post: compact(last.post) })
      : t("status.agent.compacted", { n: summary.compacted }));
  }
  const sub = summary.sub;
  if (sub.files || sub.requests) {
    const amount = sub.cost === null ? t("status.agent.totalTokens", { tokens: compact(sub.tokens) }) : money(sub.cost);
    parts.push(sub.files ? t("status.agent.subAgents", { n: sub.files, amount }) : t("status.agent.subRequests", { n: grouped(sub.requests), amount }));
  }
  return parts.join(" · ");
}

// How the tab writes a time: the clock, with the date when the session's first and last requests
// fall on different local days, so that every time of a session that spans days says its day.
function timeWords(summary, t) {
  const day = (ms) => new Date(ms).toDateString();
  const spans = summary.first !== null && summary.last !== null && day(summary.first) !== day(summary.last);
  return (at) => {
    if (at === null || at === undefined) return null;
    return spans ? t("status.agent.dayTime", { date: formatMonthDay(at, t.lang), time: clock(at) }) : clock(at);
  };
}

// The bars as shares of the tallest, and which of them hold a request that came right after a
// compaction (marked); the tallest bar's sum as the scale, the first and the last request's times
// under the ends, and what the mark means when a bar has it.
function chartOf(summary, when, t) {
  const most = Math.max(0, ...summary.bars);
  const marked = new Set(summary.compactions.map((one) => Math.floor(one.n / summary.per)));
  const bars = summary.bars.map((value, i) => ({ share: share(value, most), marked: marked.has(i) }));
  const legend = bars.some((bar) => bar.marked) ? t("status.agent.mark") : null;
  return {
    title: t(summary.unit === "cost" ? "status.agent.perRequest" : "status.agent.tokensPerRequest"),
    note: summary.per > 1 ? t("status.agent.perBar", { n: summary.per }) : null,
    scale: amountOf(most, summary.unit), from: when(summary.first) ?? "", to: when(summary.last) ?? "", bars, legend,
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
// again" when it wrote more than it read (as a cache gone cold does, hintLines); else its output
// when that is the largest kind; else the context it sent.
function whyOf(one, unit, t) {
  const kinds = unit === "cost" && one.parts ? one.parts : { input: one.input, write: one.write, read: one.read, output: one.output };
  const whole = MIX.reduce((sum, kind) => sum + kinds[kind], 0);
  if (one.after) return t("status.agent.why.compacted");
  if (whole > 0 && kinds.write * 2 >= whole) return t(one.write > one.read ? "status.agent.why.rewrite" : "status.agent.why.write", { tokens: compact(one.write) });
  if (whole > 0 && MIX.every((kind) => kinds.output >= kinds[kind])) return t("status.agent.why.output", { tokens: compact(one.output) });
  return t("status.agent.why.context", { tokens: compact(one.input + one.write + one.read) });
}

function topRow(one, unit, when, t) {
  const right = unit === "cost" && one.cost !== null ? money(one.cost) : compact(one.tokens);
  return { time: when(one.at) ?? "–", left: whyOf(one, unit, t), right };
}

function toolRow(one, when, t) {
  const name = one.sub ? t("status.agent.subAgent", { name: one.name }) : one.name;
  const at = when(one.at);
  return { left: at ? name + " · " + at : name, right: t("status.agent.chars", { n: compact(one.chars) }) };
}

// The savings the record shows: a cache gone cold, then results that came back the same; a line
// saying there are none otherwise.
function hintLines(hints, t) {
  const lines = [];
  const cold = hints.cold;
  if (cold) {
    lines.push(cold.cost === null
      ? t("status.agent.coldTokens", { n: cold.count, tokens: compact(cold.tokens) })
      : t("status.agent.cold", { n: cold.count, tokens: compact(cold.tokens), cost: money(cold.cost) }));
  }
  for (const one of hints.repeated) lines.push(t("status.agent.repeated", { name: one.name, chars: compact(one.chars), n: one.count }));
  return { title: t("status.agent.hints"), lines: lines.length ? lines : [t("status.agent.noHints")], none: !lines.length };
}

// ---- Today and Accounts: the usage index's sums, [tokens, dollars, tokens without a list price]

// A sum in words: its tokens, and its dollars when any of them had a list price.
function amountWords(tokens, cost, unpriced, t) {
  return tokens > unpriced ? t("status.usage.amount", { tokens: compact(tokens), cost: money(cost) }) : compact(tokens);
}
// A sum in one cell: its dollars when any of its tokens had a list price, else its tokens; a
// dash for none.
function cellWords(sum, t) {
  if (!sum[0]) return "–";
  return sum[0] > sum[2] ? money(sum[1]) : t("status.usage.tokens", { tokens: compact(sum[0]) });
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
// Whether sums of another day than now were read before today began. The run's time, not the
// sums' date, ends it: a run today whose date still differs (node in another time zone) doesn't
// start another at every tick.
const readYesterday = (kept, now) => Boolean(kept?.usage) && kept.usage.today !== dateOf(now) && kept.at < dayStart(now);
// The sums the index gave for the local day of now: the index dates them by node's clock, which
// runs on this computer too.
const ofToday = (kept, now) => kept?.usage?.today === dateOf(now);
// Whether two choices of account folders (view-status-bar.js statusFolders) are the same.
export const sameFolders = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Whether two lists of account folders found (agent-accounts.js readAccounts) are the same.
export const sameAccounts = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// usageShown(view, folders, now) → { usage, limits }, what the Today and Accounts tabs draw
// (todayModel's and accountsModel's usage and limits): this popup's answer, else the one an
// earlier popup left (recallUsage), each only when read for the account folders chosen now
// (folders: statusFolders().folders) and holding today's sums. A run of this popup that failed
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
//   { kind: "today", note, total, sessions: { title, note, rows }, projects: { title, note, rows } }
// view: { noNode, usage }: usage readUsage's kept.
export function todayModel(view, t) {
  const line = usageLine(view, "today", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const [tokens, cost, unpriced] = usage.total;
  const more = (n) => (n ? t("status.usage.more", { n }) : null);
  return {
    kind: "today",
    note: usageNote(usage, fail, t),
    total: tokens ? t("status.usage.total", { amount: amountWords(tokens, cost, unpriced, t) }) : t("status.usage.none"),
    sessions: {
      title: t("status.usage.sessions"), note: more(usage.moreSessions),
      rows: usage.sessions.map((one) => ({
        left: t(one.kind === "codex" ? "status.usage.codexSession" : "status.usage.session", { place: placeOf(one.project, t), time: one.start === null ? "–" : clock(one.start) }),
        right: amountWords(one.tokens, one.cost, one.unpriced, t),
      })),
    },
    projects: {
      title: t("status.usage.projects"), note: more(usage.moreProjects),
      rows: usage.projects.map((one) => ({ left: t("status.usage.project", { place: placeOf(one.project, t), n: one.sessions }), right: amountWords(one.tokens, one.cost, one.unpriced, t) })),
    },
  };
}

// The columns of the Accounts tab after the account's name, in order.
export const USAGE_SPANS = ["today", "week", "month", "all"];
const SPAN_WORDS = { today: "status.usage.today", week: "status.usage.week", month: "status.usage.month", all: "status.usage.all" };

// An account's name: its kind and folder, the home folder written ~. A Claude folder the last
// read of the account folders didn't list says so before its folder, which a long path's cut end
// would hide. The name doesn't say why: the folder may be unticked or still ticked and gone.
function accountWords(one, home, t) {
  if (one.unassigned) return t(one.kind === "codex" ? "status.usage.unassignedCodex" : "status.usage.unassignedClaude");
  if (!one.path) return t("status.usage.otherCodex");
  const folder = home && one.path.startsWith(home + "/") ? "~" + one.path.slice(home.length) : one.path;
  if (one.other) return t("status.usage.unlistedClaude", { folder });
  return t(one.kind === "codex" ? "status.usage.codex" : "status.usage.claude", { folder });
}

// The pace of a limit window: its share used over the share of the window gone. Before FROM of
// the window has gone there is too little to tell; above FAST it runs out before its reset, under
// EASY it leaves room.
export const PACE = { from: 0.1, fast: 1.1, easy: 0.7 };
const PACE_WORDS = { fast: "status.usage.paceFast", even: "status.usage.paceEven", easy: "status.usage.paceEasy" };
const UNIT_MS = { m: 60000, h: 3600000, d: 86400000 };
// A window's length from its id, as claude-limits.js and codex-session.js name them ("5h",
// "7d"); null for an id of another shape, whose pace can't be told.
function windowLength(id) {
  const parts = /^(\d+)([mhd])$/.exec(id);
  return parts ? Number(parts[1]) * UNIT_MS[parts[2]] : null;
}
function paceOf(one, now, t) {
  const length = windowLength(one.id);
  if (length === null || one.resetsAt === null || one.resetsAt <= now) return null;
  const gone = (length - (one.resetsAt - now)) / length;
  if (gone < PACE.from) return null;
  const rate = one.used / gone;
  const kind = rate > PACE.fast ? "fast" : rate < PACE.easy ? "easy" : "even";
  return { kind, word: t(PACE_WORDS[kind]) };
}
// The time to a reset in two units at most, minutes rounded up so a window about to reset never
// reads as reset: days and hours from a day, hours and minutes from an hour, else minutes.
function leftWords(ms, t) {
  const minutes = Math.ceil(ms / 60000);
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  const span = days ? t("status.usage.spanDays", { d: days, h: hours })
    : hours ? t("status.usage.spanHours", { h: hours, m: rest }) : t("status.usage.spanMinutes", { m: rest });
  return t("status.usage.resetsIn", { time: span });
}
// A limit window's row: { id, share, percent, left, tip, pace, tone }. share the bar's fill (at
// most 1); left the time to its reset, "reset" past it, null without a reset time; tip the
// Status bar's words with the exact time; pace { kind, word } or null; tone the Status bar's color.
function windowRow(one, now, t) {
  return {
    id: one.id, share: Math.min(1, Math.max(0, one.used)), percent: percentOf(one.used) + "%",
    left: one.resetsAt === null ? null : one.resetsAt <= now ? t("status.usage.resetDone") : leftWords(one.resetsAt - now, t),
    tip: windowTip(one, now, t), pace: paceOf(one, now, t), tone: limitTone(one.used),
  };
}
// An account's limits: { label, age, tip, fail, windows }, age the plan and how old the values
// are, fail the reason there are none; null for an account without limits or a reason.
function limitsOf(label, limits, fail, now, t) {
  if (!limits) return fail ? { label, age: null, tip: label + " · " + t(fail.key, fail.args), fail: t(fail.key, fail.args), windows: [] } : null;
  const age = [...(limits.plan ? [t("status.limitsPlan", { plan: limits.plan })] : []), t("status.usage.limitsAge", { age: ago(now - limits.fetchedAt) })].join(" · ");
  return { label, age, tip: label + " · " + age, fail: null, windows: limits.windows.map((one) => windowRow(one, now, t)) };
}

// accountsModel(view, t, now) → what the Accounts tab shows:
//   { kind: "line", text, dim } or { kind: "skeleton", shape: "accounts" }
//   { kind: "accounts", note, limits: { title, accounts: [limitsOf's] } or null, heads, rows: [{ label, cells }], foot: [line] }
// view: { noNode, usage, limits, home }: usage readUsage's kept; limits usage-index.js
// accountLimits' for the Claude account folders; home the home folder.
export function accountsModel(view, t, now) {
  const line = usageLine(view, "accounts", t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const limited = [];
  const rows = usage.accounts.map((one) => {
    const label = accountWords(one, view.home, t);
    // A folder off the list isn't read (agent-accounts.js), so it has no limits.
    const read = one.kind === "claude" && one.path && !one.other ? view.limits?.[one.path] ?? null : null;
    const limits = one.kind === "codex" ? codexLimits(one.limits) : read?.limits ?? null;
    const shown = one.unassigned ? null : limitsOf(label, limits, read?.fail ?? null, now, t);
    if (shown) limited.push(shown);
    return { label, cells: USAGE_SPANS.map((span) => cellWords(one[span], t)) };
  });
  const foot = [t("status.usage.started", { date: dateOf(usage.started), since: usage.since ?? dateOf(usage.started) })];
  if (usage.accounts.some((one) => USAGE_SPANS.some((span) => partlyPriced(one[span])))) foot.push(t("status.usage.unpriced"));
  if (usage.skipped) foot.push(t("status.usage.skipped", { n: usage.skipped }));
  if (usage.unreadable) foot.push(t("status.usage.unreadable", { n: usage.unreadable }));
  return { kind: "accounts", note: usageNote(usage, fail, t), limits: limited.length ? { title: t("status.item.limits"), accounts: limited } : null, heads: [t("status.usage.account"), ...USAGE_SPANS.map((span) => t(SPAN_WORDS[span]))], rows, foot };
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
// { folders, accounts, usage, limits }, the account folders chosen and found that the index
// (readUsage's kept) and the Claude accounts' limits (accountLimits') were read for; null for
// none. One entry, as there is one choice of folders: about one index answer of JSON.
let usageKept = null;

// rememberUsage({ folders, accounts, usage, limits }) keeps a run's answer when it holds sums and
// no failure; a failure and a missing node stay with the popup that met them. The limits are kept
// without their failures, the limits read before; none read yet keeps those kept for the same
// folders.
export function rememberUsage({ folders, accounts, usage, limits }) {
  if (!usage?.usage || usage.fail) return;
  const same = usageKept && sameFolders(usageKept.folders, folders) && sameAccounts(usageKept.accounts, accounts);
  const good = limits ? Object.fromEntries(Object.entries(limits).filter(([, one]) => one.limits).map(([path, one]) => [path, one.fail ? { ...one, fail: null } : one])) : null;
  usageKept = { folders, accounts, usage, limits: good ?? (same ? usageKept.limits : null) };
}

// recallUsage() → rememberUsage's entry, or null.
export const recallUsage = () => usageKept;

// forgetPopupMemory() drops all of it: for tests, which share the module.
export function forgetPopupMemory() {
  sessions = [];
  usageKept = null;
}
