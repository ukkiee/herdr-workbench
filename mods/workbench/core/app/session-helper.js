// The Agent popup's This session tab: what a session's whole record says about where its tokens
// went, read by a node helper (node-helper.js) that prints only a summary. The record is the
// Active session's (status-agent.js readAgent): a Claude Code session's, on this computer or on
// the machine of its space, summed up by SESSION_SCRIPT, a Codex session's rollout, by
// codex-summary.js CODEX_SCRIPT, an omp session's record, by pi-summary.js, or an OpenCode
// session's rows of its database, by opencode-summary.js, in the same shape. Pure but for the port: tested by
// session-helper.test.mjs, which runs SESSION_SCRIPT with node on records made in a temporary
// folder.
//
// Gotchas:
// - The helper reads the record itself, all of it, line by line: a record grows to hundreds of MB,
//   past readTextFile's 1 MiB and far past what the mod's shared heap should hold.
// - One response is written as one line per content block with the same message id, request id
//   and usage: it counts once, by message.id + requestId, across the record and its sub-agents'
//   records (<record without .jsonl>/subagents/*.jsonl). "<synthetic>" lines carry no request.
// - The helper prices requests with SUMMARY_RULES, made from claude-models.js's table, but
//   applies them with its own copy of costOf and tokensOf (it runs in node, apart from the mod).
//   session-helper.test.mjs compares the two on the same usages.
// - The cache is taken as gone cold when a request comes after its predecessor's cache lifetime
//   and writes more than it reads: the record names no cache miss. Times are those the responses
//   were written at, so a gap near the lifetime can go either way.

import { runHelper } from "./node-helper.js";
import { CODEX_SCRIPT } from "./codex-summary.js";
import { OMP_SCRIPT, PI_SCRIPT } from "./pi-summary.js";
import { OPENCODE_SCRIPT } from "./opencode-summary.js";
import { priceRules, windowOf } from "../domain/claude-models.js";
import { readerByKey } from "../domain/agent-readers.js";

// While the popup shows the tab, the record is summed up again this often, ms: a session grows
// by a request every few seconds to minutes, and each run starts a node process. A run whose
// record and sub-agent records have the same size and time as before answers at once (same).
export const REREAD_MS = 30000;
// A run that found another still out on its machine is tried again this soon, ms.
export const BUSY_MS = 2000;
// The longest a summary is waited for, ms: a 500 MB record took about two seconds to read.
export const SUMMARY_MS = 20000;
// How many bars the chart has at most: more requests than this are summed in runs of equal
// length (per).
export const BARS = 60;
// How many of the costliest requests and of the largest tool results are listed.
export const TOP = 5;
// A tool result this many characters or more counts when it comes back the same again.
export const BIG_RESULT = 10000;
// How many compactions and repeated results the summary lists at most: the tab has room for two
// repeated results under the cache gone cold.
const COMPACTIONS = 20;
export const REPEATS = 2;
// The last hour before a run, in slots of a minute: the tab sums the slots still within an hour
// of the time it draws, so a summary kept while the record doesn't change still ages.
const RECENT_SLOTS = 60;

// What the helper prices with and how large its lists are: one JSON argument.
export const SUMMARY_RULES = { ...priceRules(), bars: BARS, top: TOP, bigResult: BIG_RESULT, compactions: COMPACTIONS, repeats: REPEATS, slots: RECENT_SLOTS };

// Run as `node -e SESSION_SCRIPT <record> <rules> <stamp or ""> [<now ms>]`. Prints one JSON line:
//   { ok: true, missing: true }                 no record at that path
//   { ok: true, same: true, stamp }             the records didn't change since stamp
//   { ok: true, stamp, requests, priced, unit, per, bars, spans, first, last, totals, costs, main,
//     sub, top, tools, compactions, compacted, hints, model, context, window, recent }     see takeSummary
export const SESSION_SCRIPT = String.raw`
const fs = require("fs");
const path = require("path");
const readline = require("readline");
const crypto = require("crypto");
const file = process.argv[1];
const R = JSON.parse(process.argv[2]);
const known = process.argv[3] || "";
const NOW = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : Date.now();
const MODEL = new RegExp(R.pattern);
const HOUR = 3600000, FIVE = 300000;
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
function key(model) {
  const f = MODEL.exec(String(model || ""));
  return f ? f[1] + "-" + Number(f[2]) + "." + (f[3] === undefined ? 0 : Number(f[3])) : null;
}
function tokensOf(u) {
  const split = u && u.cache_creation;
  return { input: n(u && u.input_tokens), write5m: split ? n(split.ephemeral_5m_input_tokens) : n(u && u.cache_creation_input_tokens),
    write1h: n(split && split.ephemeral_1h_input_tokens), read: n(u && u.cache_read_input_tokens), output: n(u && u.output_tokens) };
}
function rateOf(model, t, u) {
  const k = key(model);
  if (!k || (u && u.speed && u.speed !== "standard")) return null;
  const prompt = t.input + t.write5m + t.write1h + t.read;
  return (prompt > R.longPrompt && R.long[k]) || R.prices[k] || null;
}
const geo = (u, d) => (u && u.inference_geo === "us" ? d * R.usOnly : d);
const KINDS = ["input", "write", "read", "output"];
const partsOf = (t, rate, u) => ({ input: geo(u, t.input * rate.input / 1e6), write: geo(u, (t.write5m * rate.write5m + t.write1h * rate.write1h) / 1e6),
  read: geo(u, t.read * rate.read / 1e6), output: geo(u, t.output * rate.output / 1e6) });
const costOf = (p) => p.input + p.write + p.read + p.output;
function keepTop(list, item, max, by) {
  let i = list.length;
  while (i > 0 && list[i - 1][by] < item[by]) i--;
  if (i >= max) return;
  list.splice(i, 0, item);
  if (list.length > max) list.pop();
}
function textOf(c) {
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  let s = "";
  for (const p of c) if (p && p.type === "text" && typeof p.text === "string") s += p.text;
  return s;
}
const seen = new Set(), names = new Map(), repeats = new Map();
const main = [], tools = [], compactions = [];
const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0 };
const costs = { input: 0, write: 0, read: 0, output: 0 };
// The main-thread requests that come right after a compaction, by index: every one, not only the
// last ones the answer lists.
const after = new Set();
const sub = { files: 0, requests: 0, tokens: 0, cost: 0, priced: true };
let priced = true, cost = 0, compacted = 0;
function results(o, inSub) {
  const content = o.message && o.message.content;
  if (!Array.isArray(content)) return;
  for (const b of content) {
    if (!b || b.type !== "tool_result") continue;
    const text = textOf(b.content);
    if (!text.length) continue;
    const name = names.get(b.tool_use_id) || "?";
    keepTop(tools, { name, chars: text.length, at: Date.parse(o.timestamp) || null, n: inSub ? null : main.length + 1, sub: inSub }, R.top, "chars");
    if (text.length < R.bigResult) continue;
    const h = crypto.createHash("sha1").update(name).update("\0").update(text).digest("hex");
    const one = repeats.get(h);
    if (one) one.count++;
    else repeats.set(h, { name, chars: text.length, count: 1 });
  }
}
function take(line, inSub) {
  if (line.includes('"compact_boundary"')) {
    const o = parse(line);
    if (!o || o.type !== "system" || o.subtype !== "compact_boundary" || inSub || o.isSidechain) return;
    const m = o.compactMetadata || {};
    compacted++;
    after.add(main.length);
    compactions.push({ at: Date.parse(o.timestamp) || null, n: main.length, trigger: typeof m.trigger === "string" ? m.trigger.slice(0, 20) : null, pre: n(m.preTokens), post: n(m.postTokens) });
    if (compactions.length > R.compactions) compactions.shift();
    return;
  }
  if (line.includes('"tool_result"') && line.includes('"type":"user"')) {
    const o = parse(line);
    if (o && o.type === "user") results(o, inSub || o.isSidechain === true);
    return;
  }
  if (!line.includes('"type":"assistant"')) return;
  const o = parse(line);
  const msg = o && o.type === "assistant" ? o.message : null;
  if (!msg) return;
  if (Array.isArray(msg.content)) for (const b of msg.content) if (b && b.type === "tool_use" && typeof b.id === "string") names.set(b.id, String(b.name || "?").slice(0, 80));
  if (!msg.usage || msg.model === "<synthetic>") return;
  const id = msg.id + "|" + o.requestId;
  if (seen.has(id)) return;
  seen.add(id);
  const t = tokensOf(msg.usage), rate = rateOf(msg.model, t, msg.usage);
  const parts = rate ? partsOf(t, rate, msg.usage) : null;
  const one = parts ? costOf(parts) : null;
  if (parts) for (const k of KINDS) costs[k] += parts[k];
  const tokens = t.input + t.write5m + t.write1h + t.read + t.output;
  for (const k in totals) totals[k] += t[k];
  if (one === null) priced = false; else cost += one;
  if (inSub || o.isSidechain === true) {
    sub.requests++; sub.tokens += tokens; sub.cost += one || 0;
    if (one === null) sub.priced = false;
    return;
  }
  const asked = o.promptCacheRequested;
  const ttl = asked === "1h" ? HOUR : asked === "5m" ? FIVE : t.write1h > 0 ? HOUR : FIVE;
  main.push({ at: Date.parse(o.timestamp), model: String(msg.model).slice(0, 60), cost: one, tokens, t, ttl, parts });
}
async function each(at, inSub) {
  const lines = readline.createInterface({ input: fs.createReadStream(at, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of lines) take(line, inSub);
}
const round = (v) => (v === null ? null : Math.round(v * 1e6) / 1e6);
const roundParts = (p) => (p ? { input: round(p.input), write: round(p.write), read: round(p.read), output: round(p.output) } : null);
const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
async function run() {
  let stat;
  try { stat = fs.statSync(file); } catch (e) { if (e.code === "ENOENT") return { ok: true, missing: true }; throw e; }
  const dir = path.join(file.replace(/\.jsonl$/, ""), "subagents");
  let subs = [];
  try { subs = fs.readdirSync(dir).filter((one) => one.endsWith(".jsonl")).sort().map((one) => path.join(dir, one)); } catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") throw e; }
  const subStats = subs.map((one) => fs.statSync(one));
  const stamp = [stat.ino, stat.size, Math.floor(stat.mtimeMs), subs.length, subStats.reduce((s, one) => s + one.size, 0), Math.floor(Math.max(0, ...subStats.map((one) => one.mtimeMs)))].join(":");
  if (stamp === known) return { ok: true, same: true, stamp };
  await each(file, false);
  for (const one of subs) await each(one, true);
  sub.files = subs.length;
  const mainPriced = main.every((one) => one.cost !== null);
  const value = (one) => (mainPriced ? one.cost : one.tokens);
  const per = Math.max(1, Math.ceil(main.length / R.bars));
  const bars = [], spans = [], marks = [];
  for (let i = 0; i < main.length; i += per) {
    const end = Math.min(main.length, i + per);
    let sum = 0, mark = false;
    for (let j = i; j < end; j++) { sum += value(main[j]); if (after.has(j)) mark = true; }
    bars.push(mainPriced ? round(sum) : sum);
    spans.push([timeOf(main[i]), timeOf(main[end - 1]), end - i]);
    marks.push(mark);
  }
  const minutes = new Array(R.slots).fill(0);
  for (const one of main) {
    const slot = Math.floor((NOW - one.at) / 60000);
    if (slot >= 0 && slot < R.slots) minutes[slot] += value(one);
  }
  const lastOne = main[main.length - 1];
  // Whether request i wrote the cache again after it went cold: it came after its predecessor's
  // cache lifetime and wrote more than it read. The costliest requests' "written again" and the
  // cold hint both take it from here.
  const coldAt = (i) => {
    if (i < 1) return false;
    const before = main[i - 1], one = main[i], write = one.t.write5m + one.t.write1h;
    return one.at - before.at > before.ttl && write > 0 && one.t.read < write;
  };
  const top = main.map((one, i) => ({ one, i })).sort((a, b) => value(b.one) - value(a.one) || a.i - b.i).slice(0, R.top)
    .map(({ one, i }) => ({ n: i + 1, at: timeOf(one), model: one.model, cost: round(one.cost), parts: roundParts(one.parts), after: after.has(i), cold: coldAt(i),
      tokens: one.tokens, input: one.t.input, write: one.t.write5m + one.t.write1h, read: one.t.read, output: one.t.output }));
  let cold = null;
  for (let i = 1; i < main.length; i++) {
    if (!coldAt(i)) continue;
    const before = main[i - 1], one = main[i];
    const gap = one.at - before.at, write = one.t.write5m + one.t.write1h;
    cold = cold || { count: 0, tokens: 0, cost: 0, priced: true, largest: null };
    cold.count++; cold.tokens += write;
    if (one.parts === null) cold.priced = false; else cold.cost += one.parts.write;
    if (!cold.largest || write > cold.largest.tokens) cold.largest = { n: i + 1, tokens: write, gap };
  }
  if (cold) cold.cost = cold.priced ? round(cold.cost) : null;
  const repeated = [...repeats.values()].filter((one) => one.count > 1).sort((a, b) => b.chars * b.count - a.chars * a.count).slice(0, R.repeats);
  const mainTokens = main.reduce((s, one) => s + one.tokens, 0);
  return {
    ok: true, stamp, requests: main.length, priced, unit: mainPriced ? "cost" : "tokens", per, bars, first: timeOf(main[0]), last: timeOf(main[main.length - 1]),
    totals: { ...totals, tokens: totals.input + totals.write5m + totals.write1h + totals.read + totals.output, cost: priced ? round(cost) : null },
    costs: priced ? roundParts(costs) : null,
    main: { tokens: mainTokens, cost: mainPriced ? round(main.reduce((s, one) => s + one.cost, 0)) : null },
    sub: { files: sub.files, requests: sub.requests, tokens: sub.tokens, cost: sub.priced ? round(sub.cost) : null },
    top, tools, compactions, compacted, hints: { cold, repeated }, model: lastOne ? lastOne.model : null, spans, marks,
    context: lastOne ? lastOne.t.input + lastOne.t.write5m + lastOne.t.write1h + lastOne.t.read : null, window: null,
    recent: { at: NOW, minutes: mainPriced ? minutes.map(round) : minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
`;

// The helper script of each entry of the agent reader table with summary, by key: the record's
// kind picks the script that reads it. session-helper.test.mjs fails when these and the table's
// entries differ.
export const SUMMARY_SCRIPTS = Object.freeze({ claude: SESSION_SCRIPT, codex: CODEX_SCRIPT, pi: PI_SCRIPT, omp: OMP_SCRIPT, opencode: OPENCODE_SCRIPT });

// summaryTarget(state, name?) → the record to sum up for the Agent Section's read state
// (status-agent.js readAgent): { path, on, address, kind } with on the machine of the agent's
// space (null for this computer) and kind the table's key (SUMMARY_SCRIPTS), and id the session's
// for a record that holds many (an OpenCode database), or { none: msg } when
// there is none to read (msg: why, for the tab). Only an entry of the agent reader table with
// summary is summed up; the tab names an agent by Herdr's name for its program, else the table's.
// An agent found from its terminal (the table's finds) has written no record yet when none is
// found, unless its arguments tell that none of its own will be (status-agent.js readPi's
// unrecorded): run with --no-session, or under another profile; an OpenCode one, beside another
// OpenCode in its folder, without sqlite3, with its session kept elsewhere (--server, run's
// --worktree), or archived from the start (run --archived).
export function summaryTarget(state, name = null) {
  if (state?.unread) return unreadLine(state.name);
  const reader = readerByKey(state?.kind);
  const why = reader ? state?.unrecorded?.why : null;
  if (why === "off") return { none: { key: "status.agent.recordOff", args: { name: name ?? reader.name } } };
  if (why === "profile") return { none: { key: "status.agent.otherProfile", args: { name: name ?? reader.name, profile: String(state.unrecorded.profile) } } };
  if (why === "crowded") return { none: { key: "status.agent.crowded", args: { name: name ?? reader.name, count: Number(state.unrecorded.count) || 2 } } };
  if (why === "noSqlite") return { none: { key: "status.agent.noSqlite", args: { name: name ?? reader.name } } };
  if (why === "elsewhere") return { none: { key: "status.agent.elsewhere", args: { name: name ?? reader.name, flag: String(state.unrecorded.flag) } } };
  if (why === "archived") return { none: { key: "status.agent.archived", args: { name: name ?? reader.name } } };
  if (!state?.session) return reader?.finds ? NO_RECORD_YET : NO_SESSION;
  if (!reader?.summary) return unreadLine(name ?? reader?.name ?? String(state.kind));
  const at = state.session.path;
  // omp opens a session file named without .jsonl too (its --session); its breadcrumb names it.
  if (typeof at !== "string" || !(reader.finds ? at.startsWith("/") : at.endsWith(".jsonl"))) return NO_SESSION;
  const target = { path: at, on: state.machine ?? null, address: state.address, kind: reader.key };
  return reader.db && typeof state.session.id === "string" ? { ...target, id: state.session.id } : target;
}

const unreadLine = (name) => ({ none: { key: "status.agent.unread", args: { name } } });
const NO_SESSION = Object.freeze({ none: { key: "status.agent.noSession", args: {} } });
const NO_RECORD_YET = Object.freeze({ none: { key: "status.agent.noRecordYet", args: {} } });

// sameTarget(a, b) → whether two targets name the same record (and session in it) of the same kind
// on the same machine.
export const sameTarget = (a, b) => Boolean(a && b) && a.path === b.path && (a.on ?? null) === (b.on ?? null) && (a.kind ?? null) === (b.kind ?? null)
  && (a.id ?? null) === (b.id ?? null);

// summaryDue(kept, target, now) → whether to sum the target up now: never summed up, another
// target, or REREAD_MS since the last run ended (BUSY_MS when it found another run out).
export function summaryDue(kept, target, now) {
  if (!target?.path) return false;
  if (!kept || !sameTarget(kept.target, target)) return true;
  return now - kept.at >= (kept.why === "busy" ? BUSY_MS : REREAD_MS);
}

// readSummary(port, target, kept) → what the tab keeps after one run of the helper for target:
//   { target, at, stamp, summary, missing, fail, why }
//     summary  takeSummary's, kept from the run before for the same target when this one failed
//              or found the records unchanged; its recent.at is when the answer came, by this
//              computer's clock: the helper counts the minutes back from its machine's now, and
//              another machine's clock may be off from this one's
//     missing  the record isn't there (yet)
//     fail     the msg of a run that failed, else null; why: node-helper.js's
export async function readSummary(port, target, kept) {
  const before = kept && sameTarget(kept.target, target) ? kept : null;
  const script = Object.hasOwn(SUMMARY_SCRIPTS, target.kind) ? SUMMARY_SCRIPTS[target.kind] : null;
  if (!script) {
    const fail = { key: "status.agent.failed", args: { machine: target.on ?? "", detail: "no summary for " + String(target.kind) } };
    return { target, at: port.now(), stamp: null, summary: null, missing: false, fail, why: "failed" };
  }
  // A record of many sessions takes the session's id after the clock's place, left empty.
  const args = [target.path, JSON.stringify(SUMMARY_RULES), before?.stamp ?? "", ...(target.id ? ["", target.id] : [])];
  const ran = await runHelper(port, script, args, { on: target.on ?? null, ms: SUMMARY_MS });
  const at = port.now();
  const base = { target, at, stamp: before?.stamp ?? null, summary: before?.summary ?? null, missing: false, fail: null, why: null };
  if (!ran.ok) return { ...base, fail: ran.msg, why: ran.why };
  if (ran.value.missing === true) return { ...base, stamp: null, summary: null, missing: true };
  if (ran.value.same === true && before?.summary) return base;
  const summary = takeSummary(ran.value);
  if (!summary) return { ...base, fail: { key: "status.agent.failed", args: { machine: target.on ?? "", detail: "unexpected answer" } }, why: "failed" };
  // An omp record names no window: the one the Agent Section shows with the context, the
  // mod's table's for the model (status-agent.js piValues).
  const window = summary.window ?? (readerByKey(target.kind)?.finds && summary.model ? windowOf(summary.model)?.window ?? null : null);
  return { ...base, stamp: typeof ran.value.stamp === "string" ? ran.value.stamp : null, summary: { ...summary, window, recent: { ...summary.recent, at } } };
}

const num = (v) => Number.isFinite(v) && v >= 0;
const numOrNull = (v) => v === null || num(v);
const arr = (v, max) => Array.isArray(v) && v.length <= max;
// The kinds the money of a request or a session is split into, as the helper's partsOf splits it.
export const COST_KINDS = ["input", "write", "read", "output"];
const byKind = (v) => Boolean(v) && COST_KINDS.every((k) => num(v[k]));

// takeSummary(value) → the helper's answer when it has the shape the tab draws, else null:
//   requests, priced    main-thread requests counted, and whether every request had a price
//   unit, per, bars     "cost" | "tokens", requests per bar, each bar's sum (at most BARS)
//   spans               [first, last, count] a bar: its first and last request's time (ms or null)
//                       and how many requests it holds
//   marks               a boolean a bar: whether it holds a request that came right after a
//                       compaction (top's after), from every compaction, not only those listed
//   first, last         the first and the last main-thread request's time, ms, or null
//   totals              { input, write5m, write1h, read, output, tokens, cost } of every request
//   costs               { input, write, read, output } dollars of every request (write: both cache
//                       lifetimes), null unless every request had a price
//   main, sub           { tokens, cost } of the main thread, and of sub-agents with files and requests
//   top                 [{ n, at, model, cost, parts, after, cold, tokens, input, write, read, output }]
//                       costliest first; parts its dollars by kind as costs (null without a price),
//                       after whether a compaction came right before it, cold whether it wrote the
//                       cache again after it went cold (as hints.cold counts)
//   tools               [{ name, chars, at, n, sub }] largest first; n null for a sub-agent's
//   compactions         [{ at, n, trigger, pre, post }] the last ones, compacted how many in all
//   hints               { cold: { count, tokens, cost, largest } | null, repeated: [{ name, chars, count }] }
//   model               the last main-thread request's model
//   context             the tokens the last main-thread request sent (input, cache writes and
//                       read), or null with no request
//   window              the model's context window as the record names it (a Codex rollout), or
//                       null
//   recent              { at, minutes }: the run's time and the main thread's sum in the unit for
//                       each minute before it, newest first, RECENT_SLOTS of them
export function takeSummary(value) {
  if (!value || value.ok !== true) return null;
  const { requests, priced, unit, per, bars, first, last, totals, costs, main, sub, top, tools, compactions, compacted, hints } = value;
  if (!num(requests) || typeof priced !== "boolean" || (unit !== "cost" && unit !== "tokens") || !num(per) || per < 1) return null;
  if (!arr(bars, BARS) || !bars.every(num)) return null;
  const { spans, context, recent } = value;
  if (!Array.isArray(spans) || spans.length !== bars.length || !spans.every((one) => Array.isArray(one) && one.length === 3 && numOrNull(one[0]) && numOrNull(one[1]) && num(one[2]))) return null;
  const { marks } = value;
  if (!Array.isArray(marks) || marks.length !== bars.length || !marks.every((one) => typeof one === "boolean")) return null;
  if (!numOrNull(context) || !numOrNull(value.window) || !recent || !num(recent.at) || !Array.isArray(recent.minutes) || recent.minutes.length !== RECENT_SLOTS || !recent.minutes.every(num)) return null;
  if (!numOrNull(first) || !numOrNull(last)) return null;
  if (!totals || !["input", "write5m", "write1h", "read", "output", "tokens"].every((k) => num(totals[k])) || !numOrNull(totals.cost)) return null;
  if (!(costs === null || byKind(costs))) return null;
  if (!main || !num(main.tokens) || !numOrNull(main.cost) || !sub || !num(sub.files) || !num(sub.requests) || !num(sub.tokens) || !numOrNull(sub.cost)) return null;
  if (!arr(top, TOP) || !top.every((one) => num(one?.n) && numOrNull(one.cost) && (one.parts === null || byKind(one.parts)) && typeof one.after === "boolean" && typeof one.cold === "boolean"
    && ["tokens", "input", "write", "read", "output"].every((k) => num(one[k])))) return null;
  if (!arr(tools, TOP) || !tools.every((one) => typeof one?.name === "string" && num(one.chars))) return null;
  if (!arr(compactions, COMPACTIONS) || !compactions.every((one) => num(one?.n)) || !num(compacted)) return null;
  if (!hints || !arr(hints.repeated, REPEATS) || !(hints.cold === null || num(hints.cold?.count))) return null;
  return {
    requests, priced, unit, per, bars, spans, marks, first, last, totals, costs, main, sub, top, tools, compactions, compacted,
    hints: { cold: hints.cold, repeated: hints.repeated }, model: typeof value.model === "string" ? value.model : null, context, window: value.window, recent,
  };
}
