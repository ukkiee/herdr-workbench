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
// - The last request's cache lifetime and start (ttl, cacheFrom) follow the Status bar's rule
//   (claude-session.js takeLine): the request line its response names (requestRef), among the
//   last REQUESTS_MAX of the record, gives both; without one, the response's own lifetime
//   (claude-session.js answerLife, copied here as lifeOf) from the time it was written. Where the
//   Status bar assumes five minutes, the summary leaves the lifetime null (not known).
//   session-helper.test.mjs runs both on the same records.
// - The cache is taken as gone cold when a request starts past its predecessor's cache lifetime,
//   counted from that one's start (the starts as ttl and cacheFrom take them), and writes more
//   than it reads: the record names no cache miss. A predecessor whose lifetime isn't known tells
//   nothing either way.
// - A kind of token counts as recorded (known) when a main-thread request's usage has a number in
//   its field, so a record that never names cache writes is told apart from one that wrote none;
//   knownAll the same over every request counted, sub-agents' too, for the session's whole make-up.

import { runHelper } from "./node-helper.js";
import { CODEX_SCRIPT } from "./codex-summary.js";
import { OMP_SCRIPT, PI_SCRIPT } from "./pi-summary.js";
import { OPENCODE_SCRIPT } from "./opencode-summary.js";
import { SHAPE_SCRIPT } from "./summary-shape.js";
import { priceRules, windowOf } from "../domain/claude-models.js";
import { readerByKey } from "../domain/agent-readers.js";
import { REQUESTS_MAX } from "./claude-session.js";

// While the popup shows the tab, the record is summed up again this often, ms: a session grows
// by a request every few seconds to minutes, and each run starts a node process. A run whose
// record and sub-agent records have the same size and time as before answers at once (same).
export const REREAD_MS = 30000;
// A run that found another still out on its machine is tried again this soon, ms.
export const BUSY_MS = 2000;
// The longest a summary is waited for, ms: a 500 MB record took about two seconds to read.
export const SUMMARY_MS = 20000;
// How many bars the chart has at most: more requests than this are taken in runs of equal
// length (per).
export const BARS = 60;
// How many of the requests that wrote the most to the cache, and wrote out the most, are listed.
export const TOP = 3;
// How many compactions the summary lists at most.
const COMPACTIONS = 20;
// The last hour before a run, in slots of a minute: the tab sums the slots still within an hour
// of the time it draws, so a summary kept while the record doesn't change still ages.
const RECENT_SLOTS = 60;

// What the helper prices with and how large its lists are: one JSON argument.
export const SUMMARY_RULES = { ...priceRules(), bars: BARS, top: TOP, compactions: COMPACTIONS, slots: RECENT_SLOTS, requests: REQUESTS_MAX };

// Run as `node -e SESSION_SCRIPT <record> <rules> <stamp or ""> [<now ms>]`. Prints one JSON line:
//   { ok: true, missing: true }                 no record at that path
//   { ok: true, same: true, stamp }             the records didn't change since stamp
//   { ok: true, stamp, requests, unit, per, bars, spans, writes, outputs, first, last, totals, costs,
//     main, sub, compactions, compacted, hints, known, knownAll, model, context, window, recent, ttl, cacheFrom,
//     requested, rewrite }   see takeSummary
export const SESSION_SCRIPT = String.raw`
const fs = require("fs");
const path = require("path");
const readline = require("readline");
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
const seen = new Set();
const main = [], compactions = [];
const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0 };
const costs = { input: 0, write: 0, read: 0, output: 0 };
// Which kinds a main-thread request's usage names at all (session-helper.js takeSummary known).
const named = { input: false, write: false, read: false, output: false };
// The same for every request counted, sub-agents' too (takeSummary knownAll).
const namedAll = { input: false, write: false, read: false, output: false };
// The main-thread requests that come right after a compaction, by index: every one, not only the
// last ones the answer lists.
const after = new Set();
const sub = { files: 0, requests: 0, tokens: 0, cost: 0, priced: true };
let priced = true, cost = 0, compacted = 0;
// The last request lines of the main record, { id, at, ttl }, as claude-session.js takeLine keeps them.
const asks = [];
function ask(o) {
  if (typeof o.id !== "string") return;
  const ttl = o.cacheControl?.[0]?.value?.ttl;
  asks.push({ id: o.id, at: Date.parse(o.timestamp), ttl: ttl === "5m" || ttl === "1h" ? ttl : null });
  if (asks.length > R.requests) asks.shift();
}
// claude-session.js answerLife.
function lifeOf(o) {
  if (o.promptCacheRequested === "5m" || o.promptCacheRequested === "1h") return o.promptCacheRequested;
  const split = o.message && o.message.usage && o.message.usage.cache_creation;
  if (!split || typeof split !== "object") return null;
  if (n(split.ephemeral_1h_input_tokens) > 0) return "1h";
  return n(split.ephemeral_5m_input_tokens) > 0 ? "5m" : null;
}
function note(to, u) {
  if (Number.isFinite(u.input_tokens)) to.input = true;
  const split = u.cache_creation && typeof u.cache_creation === "object" ? u.cache_creation : null;
  if (Number.isFinite(u.cache_creation_input_tokens) || (split && (Number.isFinite(split.ephemeral_5m_input_tokens) || Number.isFinite(split.ephemeral_1h_input_tokens)))) to.write = true;
  if (Number.isFinite(u.cache_read_input_tokens)) to.read = true;
  if (Number.isFinite(u.output_tokens)) to.output = true;
}
// The bytes only pick the lines worth parsing; the parsed top-level type tells a compaction, a
// request and a response apart, as a response's tool input can hold any of the markers.
function take(line, inSub) {
  if (!line.includes('"compact_boundary"') && !line.includes('"type":"api-request"') && !line.includes('"type":"assistant"')) return;
  const o = parse(line);
  if (!o) return;
  if (o.type === "system") {
    if (o.subtype !== "compact_boundary" || inSub || o.isSidechain) return;
    const m = o.compactMetadata || {};
    compacted++;
    after.add(main.length);
    compactions.push({ at: Date.parse(o.timestamp) || null, n: main.length, trigger: typeof m.trigger === "string" ? m.trigger.slice(0, 20) : null, pre: n(m.preTokens), post: n(m.postTokens) });
    if (compactions.length > R.compactions) compactions.shift();
    return;
  }
  if (o.type === "api-request") {
    if (!inSub) ask(o);
    return;
  }
  const msg = o.type === "assistant" ? o.message : null;
  if (!msg || !msg.usage || typeof msg.usage !== "object" || msg.model === "<synthetic>") return;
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
  note(namedAll, msg.usage);
  if (inSub || o.isSidechain === true) {
    sub.requests++; sub.tokens += tokens; sub.cost += one || 0;
    if (one === null) sub.priced = false;
    return;
  }
  note(named, msg.usage);
  const at = Date.parse(o.timestamp);
  const asked = asks.find((q) => q.id === o.requestRef);
  const life = (asked && asked.ttl) || lifeOf(o);
  const from = asked && Number.isFinite(asked.at) ? asked.at : at;
  main.push({ at, model: String(msg.model).slice(0, 60), cost: one, tokens, t, ttl: life === "1h" ? HOUR : FIVE, life, from, parts,
    requested: typeof o.requestedModel === "string" ? o.requestedModel.slice(0, 60) : null, terms: { speed: msg.usage.speed, inference_geo: msg.usage.inference_geo } });
}
async function each(at, inSub) {
  const lines = readline.createInterface({ input: fs.createReadStream(at, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of lines) take(line, inSub);
}
const round = (v) => (v === null ? null : Math.round(v * 1e6) / 1e6);
const roundParts = (p) => (p ? { input: round(p.input), write: round(p.write), read: round(p.read), output: round(p.output) } : null);
const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
// What writing the context of request one to the cache again costs at each lifetime, on that
// request's own terms (its speed, where it ran): null for a lifetime without a list price.
function rewriteOf(one) {
  const context = one.t.input + one.t.write5m + one.t.write1h + one.t.read;
  const again = (life) => {
    const t = { input: 0, write5m: life === "5m" ? context : 0, write1h: life === "1h" ? context : 0, read: 0, output: 0 };
    const rate = rateOf(one.model, t, one.terms);
    return rate ? round(costOf(partsOf(t, rate, one.terms))) : null;
  };
  return { "5m": again("5m"), "1h": again("1h") };
}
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
  const lastOne = main[main.length - 1];
  // Whether request i wrote the cache again after it went cold: it started past its predecessor's
  // known cache lifetime, from that one's start, and wrote more than it read. The lists' cold and
  // the cold hint both take it from here.
  const coldAt = (i) => {
    if (i < 1) return false;
    const before = main[i - 1], one = main[i], write = one.t.write5m + one.t.write1h;
    if (before.life === null || !Number.isFinite(before.from) || !Number.isFinite(one.from)) return false;
    return one.from - before.from > before.ttl && write > 0 && one.t.read < write;
  };
  const shape = shapeOf(main, after, coldAt, mainPriced, R, NOW);
  let cold = null;
  for (let i = 1; i < main.length; i++) {
    if (!coldAt(i)) continue;
    const one = main[i];
    cold = cold || { count: 0, tokens: 0, cost: 0, priced: true };
    cold.count++; cold.tokens += one.t.write5m + one.t.write1h;
    if (one.parts === null) cold.priced = false; else cold.cost += one.parts.write;
  }
  if (cold) cold = { count: cold.count, tokens: cold.tokens, cost: cold.priced ? round(cold.cost) : null };
  const mainTokens = main.reduce((s, one) => s + one.tokens, 0);
  return {
    ok: true, stamp, requests: main.length, unit: mainPriced ? "cost" : "tokens", per: shape.per, bars: shape.bars, spans: shape.spans,
    writes: shape.writes, outputs: shape.outputs, first: timeOf(main[0]), last: timeOf(lastOne),
    totals: { ...totals, tokens: totals.input + totals.write5m + totals.write1h + totals.read + totals.output, cost: priced ? round(cost) : null },
    costs: priced ? roundParts(costs) : null,
    main: { tokens: mainTokens, cost: mainPriced ? round(main.reduce((s, one) => s + one.cost, 0)) : null },
    sub: { files: sub.files, requests: sub.requests, tokens: sub.tokens, cost: sub.priced ? round(sub.cost) : null },
    compactions, compacted, hints: { cold }, known: named, knownAll: namedAll, model: lastOne ? lastOne.model : null,
    context: lastOne ? lastOne.t.input + lastOne.t.write5m + lastOne.t.write1h + lastOne.t.read : null, window: null,
    ttl: lastOne ? lastOne.life : null, cacheFrom: lastOne && Number.isFinite(lastOne.from) ? lastOne.from : null, requested: lastOne ? lastOne.requested : null, rewrite: lastOne ? rewriteOf(lastOne) : null,
    recent: { at: NOW, minutes: shape.minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
${SHAPE_SCRIPT}`;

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
// unrecorded): run with --no-session, under another profile, or with a file or a pipe as its input; an OpenCode one, beside another
// OpenCode in its folder, without sqlite3, with its session kept elsewhere (--server, run's
// --worktree), archived from the start (run --archived), or one of several forks of a session.
export function summaryTarget(state, name = null) {
  if (state?.unread) return unreadLine(state.name);
  const reader = readerByKey(state?.kind);
  const why = reader ? state?.unrecorded?.why : null;
  if (why === "off") return { none: { key: "status.agent.recordOff", args: { name: name ?? reader.name } } };
  if (why === "profile") return { none: { key: "status.agent.otherProfile", args: { name: name ?? reader.name, profile: String(state.unrecorded.profile) } } };
  if (why === "stdin") return { none: { key: "status.agent.otherInput", args: { name: name ?? reader.name } } };
  if (why === "crowded") return { none: { key: "status.agent.crowded", args: { name: name ?? reader.name, count: Number(state.unrecorded.count) || 2 } } };
  if (why === "forks") return { none: { key: "status.agent.forks", args: { name: name ?? reader.name, count: Number(state.unrecorded.count) || 2 } } };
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
//              or found the records unchanged. The helper counts recent's minutes back from its
//              machine's now (recent.at), and another machine's clock may be off from this one's: a
//              remote one's recent.at is when the answer came, by this computer's clock, and its
//              cacheFrom moves by that same difference (the helper's now to when the answer came), so
//              both are timed by this computer's clock, late by up to how long the run took
//              readSummary adds window, compactAt and idleFrom (windowFor), and justCompacted:
//              { at } when a Claude Code session was compacted after its last request, so its
//              context is the one from before, else null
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
  const { window, compactAt, idleFrom } = windowFor(target.kind, summary);
  const last = summary.compactions[summary.compactions.length - 1];
  // Only a Claude Code record keeps the context from before the compaction: the other helpers give
  // none, or the agent's own estimate of what is left.
  const compacted = target.kind === "claude" && last && last.n === summary.requests && summary.context !== null;
  const justCompacted = compacted ? { at: Number.isFinite(last.at) ? last.at : null } : null;
  const cacheFrom = target.on && summary.cacheFrom !== null ? summary.cacheFrom + (at - summary.recent.at) : summary.cacheFrom;
  return { ...base, stamp: typeof ran.value.stamp === "string" ? ran.value.stamp : null, summary: { ...summary, window, compactAt, idleFrom, justCompacted, cacheFrom, recent: target.on ? { ...summary.recent, at } : summary.recent } };
}

// The context window of a summary's last request and where the agent compacts on its own, as the
// Agent Section reads them (status-agent.js): a Claude Code session's by the mod's table for the
// model and the model asked for (its "[1m]"); a record that names its window (a Codex rollout)
// keeps it; an agent found from its terminal (omp, OpenCode) the table's window for the model.
// Only Claude Code's compaction point is known.
function windowFor(kind, summary) {
  if (kind === "claude") {
    const rule = summary.model ? windowOf(summary.model, summary.requested) : null;
    return { window: rule?.window ?? null, compactAt: rule?.compactAt ?? null, idleFrom: rule?.idleFrom ?? null };
  }
  const window = summary.window ?? (readerByKey(kind)?.finds && summary.model ? windowOf(summary.model)?.window ?? null : null);
  return { window, compactAt: null, idleFrom: null };
}

const num = (v) => Number.isFinite(v) && v >= 0;
const numOrNull = (v) => v === null || num(v);
// A time a Date can hold, in whole ms.
const time = (v) => Number.isInteger(v) && v >= 0 && v <= 8.64e15;
const arr = (v, max) => Array.isArray(v) && v.length <= max;
// The kinds the money of a request or a session is split into, as the helper's partsOf splits it.
export const COST_KINDS = ["input", "write", "read", "output"];
// The kinds the chart and the lists rank requests by, each a row of bars and a list.
export const PEAK_KINDS = ["write", "output"];
// The cache lifetimes a Claude Code record names.
const TTL_NAMES = Object.freeze({ "5m": true, "1h": true });
const byKind = (v) => Boolean(v) && COST_KINDS.every((k) => num(v[k]));
const peak = (v) => Array.isArray(v) && v.length === 3 && num(v[0]) && numOrNull(v[1]) && typeof v[2] === "boolean";
const request = (one) => num(one?.n) && numOrNull(one.at) && typeof one.after === "boolean" && typeof one.cold === "boolean"
  && ["tokens", "input", "write", "read", "output"].every((k) => num(one[k])) && numOrNull(one.cost);

// takeSummary(value) → the helper's answer when it has the shape the tab draws, else null:
//   requests            main-thread requests counted
//   unit                "cost" | "tokens": what main.cost and recent's minutes are in ("cost" when
//                       every main-thread request had a price)
//   per, bars           requests per bar; a bar (at most BARS) { write, output }, each
//                       [tokens, time ms or null, after]: the bar's request with the most of that
//                       kind, and whether it came right after a compaction (from every compaction,
//                       not only those listed)
//   spans               [first, last, count] a bar: its first and last request's time (ms or null)
//                       and how many requests it holds
//   writes, outputs     the requests with the most cache writes and output, at most TOP, most first,
//                       none with zero: [{ n, at, after, cold, input, write, read, output, tokens,
//                       cost }], cold whether it wrote the cache again after it went cold (as
//                       hints.cold counts), cost the whole request's dollars or null
//   first, last         the first and the last main-thread request's time, ms, or null
//   totals              { input, write5m, write1h, read, output, tokens, cost } of every request
//   costs               { input, write, read, output } dollars of every request (write: both cache
//                       lifetimes), null unless every request had a price
//   main, sub           { tokens, cost } of the main thread, and of sub-agents with files and requests
//   compactions         [{ at, n, trigger, pre, post }] the last ones, compacted how many in all;
//                       pre and post the tokens before and after, 0 when not recorded
//   hints               { cold: { count, tokens, cost } | null }: the requests that wrote the cache
//                       again after it went cold, their cache writes and those writes' dollars
//   known               { input, write, read, output }: whether a request read names that kind
//                       with a number; a kind it doesn't name is no zero (the tab counts a kind
//                       the totals hold some of as recorded too: agent-popup-model.js)
//   knownAll            known over every request counted, sub-agents' too, for the session's
//                       whole make-up; a helper that doesn't tell it apart gives known's
//   model               the last main-thread request's model
//   context             the tokens the last main-thread request sent (input, cache writes and
//                       read), or null with no request
//   window              the model's context window as the record names it (a Codex rollout), or
//                       null; readSummary sets it, with compactAt, as the Agent Section reads them
//   ttl, cacheFrom      the last main-thread request's cache lifetime ("5m" | "1h") and when the
//                       cache it wrote starts to count, ms (a whole number a Date can hold): its
//                       request line's start, else the response's time (a Claude Code record's, as
//                       the Status bar reads them; null elsewhere, and ttl null when the record
//                       tells no lifetime). By the helper's machine's clock; readSummary moves a
//                       remote one to this computer's
//   requested           the model the last main-thread request asked for (Claude Code; else null)
//   rewrite             { "5m", "1h" }: dollars to write the last request's context to the cache
//                       again at each lifetime on that request's terms, null without a list price;
//                       null for no Claude Code request
//   recent              { at, minutes }: the run's time and the main thread's sum in the unit for
//                       each minute before it, newest first, RECENT_SLOTS of them
export function takeSummary(value) {
  if (!value || value.ok !== true) return null;
  const { requests, unit, per, bars, spans, writes, outputs, first, last, totals, costs, main, sub, compactions, compacted, hints, known, context, recent } = value;
  if (!num(requests) || (unit !== "cost" && unit !== "tokens") || !num(per) || per < 1) return null;
  if (!arr(bars, BARS) || !bars.every((one) => PEAK_KINDS.every((k) => peak(one?.[k])))) return null;
  if (!Array.isArray(spans) || spans.length !== bars.length || !spans.every((one) => Array.isArray(one) && one.length === 3 && numOrNull(one[0]) && numOrNull(one[1]) && num(one[2]))) return null;
  if (!arr(writes, TOP) || !arr(outputs, TOP) || !writes.every(request) || !outputs.every(request)) return null;
  if (!numOrNull(context) || !numOrNull(value.window) || !recent || !num(recent.at) || !Array.isArray(recent.minutes) || recent.minutes.length !== RECENT_SLOTS || !recent.minutes.every(num)) return null;
  if (!numOrNull(first) || !numOrNull(last)) return null;
  if (!totals || !["input", "write5m", "write1h", "read", "output", "tokens"].every((k) => num(totals[k])) || !numOrNull(totals.cost)) return null;
  if (!(costs === null || byKind(costs))) return null;
  if (!main || !num(main.tokens) || !numOrNull(main.cost) || !sub || !num(sub.files) || !num(sub.requests) || !num(sub.tokens) || !numOrNull(sub.cost)) return null;
  if (!arr(compactions, COMPACTIONS) || !compactions.every((one) => num(one?.n) && num(one.pre) && num(one.post)) || !num(compacted)) return null;
  const cold = hints?.cold;
  if (!hints || !(cold === null || (num(cold?.count) && num(cold.tokens) && numOrNull(cold.cost)))) return null;
  const knownAll = value.knownAll ?? known;
  if (![known, knownAll].every((one) => one && COST_KINDS.every((k) => typeof one[k] === "boolean"))) return null;
  if (!(typeof value.model === "string" || value.model === null)) return null;
  const { ttl = null, cacheFrom = null, requested = null, rewrite = null } = value;
  if (!(ttl === null || (typeof ttl === "string" && Object.hasOwn(TTL_NAMES, ttl))) || !(cacheFrom === null || time(cacheFrom)) || !(requested === null || typeof requested === "string")) return null;
  if (!(rewrite === null || (numOrNull(rewrite["5m"]) && numOrNull(rewrite["1h"])))) return null;
  return {
    requests, unit, per, bars, spans, writes, outputs, first, last, totals, costs, main, sub, compactions, compacted,
    hints: { cold }, known, knownAll, model: value.model, context, window: value.window, recent, ttl, cacheFrom, requested, rewrite: rewrite && { "5m": rewrite["5m"], "1h": rewrite["1h"] },
  };
}
