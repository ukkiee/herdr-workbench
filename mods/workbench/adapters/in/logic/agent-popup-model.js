// What the Agent popup draws (view-agent-popup.js): its tabs, the This session tab's parts from
// the session summary (session-helper.js readSummary), and the Today and Accounts tabs' from the
// usage index (usage-index.js readUsage), in the copy's language. Pure: no `herdr`, tested by
// agent-popup-model.test.mjs.

import { compact, grouped, dollars, clock, percent as percentOf } from "./status-face.js";
import { summaryDue } from "../../../core/app/session-helper.js";
import { usageDue } from "../../../core/app/usage-index.js";
import { limitsOf as codexLimits } from "../../../core/app/codex-session.js";

// The popup's size, px: the Agent Section's items open it (view-status-bar.js).
export const AGENT_POPUP = { width: 560, height: 470 };
// The tabs, in their order. Today and Accounts read the usage index.
export const AGENT_TABS = ["session", "today", "accounts"];
const TAB_WORDS = { session: "status.agent.tab.session", today: "status.agent.tab.today", accounts: "status.agent.tab.accounts" };
// The token kinds of the mix, in the order the bar draws them.
export const MIX = ["input", "write", "read", "output"];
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
// shows and the index is due (usage-index.js usageDue); "limits" when Accounts shows and its
// Claude accounts' limits weren't read yet (the tab was opened after Today's run); "node" to learn whether node runs on this
// computer, when the tab's own run won't tell (no record to read here); "summary" when the This
// session tab shows and its record is due (session-helper.js summaryDue).
//   view: { tab, target, kept, usage, accounts, limits, noNode, nodeKnown, running }
export function nextRun(view, now) {
  if (view.running) return null;
  if (view.tab === "today" || view.tab === "accounts") {
    if (view.noNode) return null;
    if (usageDue(view.usage, now)) return "usage";
    return view.tab === "accounts" && view.accounts && !view.limits ? "limits" : null;
  }
  if (!view.nodeKnown && (!view.target?.path || view.target.on)) return "node";
  if (view.noNode || view.tab !== "session" || !view.target?.path) return null;
  return summaryDue(view.kept, view.target, now) ? "summary" : null;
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
//   { kind: "line", text, dim }  a line alone: why there is nothing (dim) or that it is reading
//   { kind: "summary", chart, mix, top, tools, sub, compactions, hints, note }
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
    return { kind: "line", text: t("status.agent.reading"), dim: false };
  }
  return {
    kind: "summary",
    chart: chartOf(summary, t),
    mix: mixOf(summary.totals, t),
    top: { title: t(summary.unit === "cost" ? "status.agent.top" : "status.agent.topTokens"), rows: summary.top.map((one) => topRow(one, summary.unit, t)) },
    tools: { title: t("status.agent.tools"), rows: summary.tools.map((one) => toolRow(one, t)) },
    sub: subLine(summary, t),
    compactions: compactionLine(summary, t),
    hints: hintLines(summary.hints, t),
    note: kept.fail ? t("status.agent.lastFailed", { reason: t(kept.fail.key, kept.fail.args) }) : null,
  };
}

// The bars as shares of the tallest, and which of them hold a request that came right after a
// compaction (marked).
function chartOf(summary, t) {
  const most = Math.max(0, ...summary.bars);
  const marked = new Set(summary.compactions.map((one) => Math.floor(one.n / summary.per)));
  const bars = summary.bars.map((value, i) => ({ share: share(value, most), marked: marked.has(i) }));
  const notes = [t("status.agent.requests", { n: grouped(summary.requests) })];
  if (summary.per > 1) notes.push(t("status.agent.perBar", { n: summary.per }));
  return { title: t(summary.unit === "cost" ? "status.agent.perRequest" : "status.agent.tokensPerRequest"), note: notes.join(" · "), bars };
}

// The mix of every request's tokens: each kind's share of the bar and its words.
function mixOf(totals, t) {
  const parts = { input: totals.input, write: totals.write5m + totals.write1h, read: totals.read, output: totals.output };
  const whole = parts.input + parts.write + parts.read + parts.output;
  return {
    title: t("status.agent.mix"),
    parts: MIX.map((kind) => ({ kind, share: share(parts[kind], whole) })),
    words: MIX.map((kind) => t(MIX_WORDS[kind], { percent: percent(parts[kind], whole) })).join(" · "),
  };
}

function topRow(one, unit, t) {
  const left = one.at === null ? "#" + one.n : t("status.agent.request", { n: one.n, time: clock(one.at) });
  const right = unit === "cost" && one.cost !== null ? money(one.cost) : compact(one.tokens);
  return { left, right };
}

function toolRow(one, t) {
  const where = one.sub ? t("status.agent.subAgent", { name: one.name }) : one.n === null ? one.name : one.name + " · #" + one.n;
  return { left: where, right: t("status.agent.chars", { n: compact(one.chars) }) };
}

function subLine(summary, t) {
  if (!summary.sub.files && !summary.sub.requests) return t("status.agent.subNone");
  return t("status.agent.sub", { files: summary.sub.files, requests: grouped(summary.sub.requests), share: percent(summary.sub.tokens, summary.totals.tokens) });
}

function compactionLine(summary, t) {
  const last = summary.compactions[summary.compactions.length - 1];
  if (!last) return t("status.agent.noCompactions");
  return t("status.agent.compactions", { n: summary.compacted, at: last.n + 1, pre: compact(last.pre), post: compact(last.post) });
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

// What a Today or Accounts tab shows above its parts: how far the index is behind, or why the
// last run failed; null when neither.
function usageNote(usage, fail, t) {
  if (fail) return t("status.usage.lastFailed", { reason: t(fail.key, fail.args) });
  if (usage.done) return null;
  const { bytes, left } = usage.progress;
  return t("status.usage.indexing", { percent: bytes ? Math.min(99, Math.floor(100 * (1 - left / bytes))) : 0, left: bytesWords(left) });
}

// The line alone a usage tab shows while it has no sums: node missing, the reason the index
// couldn't be read, or that it is being read; null once there are sums.
function usageLine(view, t) {
  if (view.noNode) return { kind: "line", text: t(view.noNode.key, view.noNode.args), dim: true };
  if (view.usage?.usage) return null;
  if (view.usage?.fail && view.usage.why !== "busy") return { kind: "line", text: t(view.usage.fail.key, view.usage.fail.args), dim: true };
  return { kind: "line", text: t("status.usage.reading"), dim: false };
}

// todayModel(view, t) → what the Today tab shows:
//   { kind: "line", text, dim }
//   { kind: "today", note, total, sessions: { title, note, rows }, projects: { title, note, rows } }
// view: { noNode, usage }: usage readUsage's kept.
export function todayModel(view, t) {
  const line = usageLine(view, t);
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

// An account's limits in one line: each window's share used and how old the value is; the
// reason when there is no value; null for an account without limits.
function limitsWords(limits, fail, now, t) {
  if (!limits) return fail ? t(fail.key, fail.args) : null;
  const windows = limits.windows.map((one) => t("status.usage.window", { window: one.id, percent: percentOf(one.used) }));
  const age = Math.max(0, now - limits.fetchedAt);
  const ago = age >= 3600000 ? Math.floor(age / 3600000) + "h" : age >= 60000 ? Math.floor(age / 60000) + "m" : Math.floor(age / 1000) + "s";
  return [...windows, ...(limits.plan ? [t("status.limitsPlan", { plan: limits.plan })] : []), t("status.usage.limitsAge", { age: ago })].join(" · ");
}

// accountsModel(view, t, now) → what the Accounts tab shows:
//   { kind: "line", text, dim }
//   { kind: "accounts", note, heads, rows: [{ label, cells, limits }], foot: [line] }
// view: { noNode, usage, limits, home }: usage readUsage's kept; limits usage-index.js
// accountLimits' for the Claude account folders; home the home folder.
export function accountsModel(view, t, now) {
  const line = usageLine(view, t);
  if (line) return line;
  const { usage, fail } = view.usage;
  const rows = usage.accounts.map((one) => {
    // A folder off the list isn't read (agent-accounts.js), so it has no limits.
    const read = one.kind === "claude" && one.path && !one.other ? view.limits?.[one.path] ?? null : null;
    const limits = one.kind === "codex" ? codexLimits(one.limits) : read?.limits ?? null;
    return { label: accountWords(one, view.home, t), cells: USAGE_SPANS.map((span) => cellWords(one[span], t)), limits: one.unassigned ? null : limitsWords(limits, read?.fail ?? null, now, t) };
  });
  const foot = [t("status.usage.started", { date: dateOf(usage.started), since: usage.since ?? dateOf(usage.started) })];
  if (usage.accounts.some((one) => USAGE_SPANS.some((span) => partlyPriced(one[span])))) foot.push(t("status.usage.unpriced"));
  if (usage.skipped) foot.push(t("status.usage.skipped", { n: usage.skipped }));
  if (usage.unreadable) foot.push(t("status.usage.unreadable", { n: usage.unreadable }));
  return { kind: "accounts", note: usageNote(usage, fail, t), heads: [t("status.usage.account"), ...USAGE_SPANS.map((span) => t(SPAN_WORDS[span]))], rows, foot };
}
