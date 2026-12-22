// The Agent Section's read: which agent it follows (the Active session, active-session.js), and
// what that agent's records say, as values for the model, context, cache, tokens, limits and
// version items: a Claude Code agent's session record (claude-session.js) and its account's
// subscription limits (claude-limits.js), a Codex agent's rollout (codex-session.js), which
// holds its limits too, a Pi or omp agent's session record (pi-session.js; a Pi one guessed by
// pi-guess.js), or an OpenCode agent's session in its database (opencode-session.js). A Claude Code agent in
// a space of another machine is read there (claude-remote.js), without its tokens and limits. Which agents are read, and where, is the
// agent reader table's (agent-readers.js); AGENT_READS holds the reads of each entry. An agent the
// table doesn't read, or doesn't read on that machine, is followed but runs no command: its model
// item shows Herdr's name and icon for its program. Pure but for the port (status-port.js): tested
// by status-agent.test.mjs.

import { followAgent, agentKind } from "../domain/active-session.js";
import { readerOf, readerByKey } from "../domain/agent-readers.js";
import { modelName, windowOf, PRICES_AS_OF } from "../domain/claude-models.js";
import { readAccounts } from "./agent-accounts.js";
import { pidOf, findSession, readRecord, takeRecord, lookBack, askedModel } from "./claude-session.js";
import { readLimits, usageFile, LIMITS_MS } from "./claude-limits.js";
import { findRollout, readRollout, takeRollout, limitsOf as codexLimits } from "./codex-session.js";
import { readRemoteAgent } from "./claude-remote.js";
import { findPiSession, readPiRecord, takePiRecord, lookBackPi } from "./pi-session.js";
import { findOpenCodeSession } from "./opencode-session.js";
import { findPiGuess } from "./pi-guess.js";

// The account folders are listed again this often, or at once when the person's choices change.
export const ACCOUNTS_MS = 10 * 60 * 1000;
const TTL_MS = { "5m": 5 * 60 * 1000, "1h": 60 * 60 * 1000 };

// noteFocus(kept, port) → kept with the Active session's memory brought up to date with Herdr's
// focus (the same kept when it didn't change). Called on every draw: Herdr redraws the bar when
// the focus moves, and keeps no focus history of its own.
export function noteFocus(kept, port) {
  const ws = port.workspace?.();
  if (!ws) return kept;
  const { memory } = followAgent(kept?.memory, ws);
  return memory === kept?.memory ? kept : { ...kept, memory };
}

// activeAgent(kept, port) → the AgentInfo of the Active session in a space Herdr lists, whether
// its records are read or not (readAgent), else null.
export function activeAgent(kept, port) {
  const ws = port.workspace?.();
  if (!ws) return null;
  const { agent } = followAgent(kept?.memory, ws);
  return agent && spaceOf(ws, agent) ? agent : null;
}

const spaceOf = (ws, agent) => (ws?.spaces ?? []).find((one) => one.id === agent.space) ?? null;

// programOf(agent) → which program Herdr says the agent's terminal runs: its program's key with what
// the agent reported, or null with no agent. Agents the table doesn't read all have kind null; this
// tells them apart. The key alone doesn't: Herdr gives every program its table doesn't list the one
// key "program", or "agent" for one that is an agent (Program.key in herdr.d.ts), so two such agents
// differ only by what they report, or, when they report nothing, by the name Herdr shows.
export const programOf = (agent) => (agent ? JSON.stringify([agent.program?.key ?? null, agent.app ?? (SHARED_KEYS.has(agent.program?.key) ? { name: agent.program.name ?? null } : null)]) : null);
const SHARED_KEYS = new Set(["program", "agent"]);

// sameAgent(state, agent) → whether a read state is of the agent's terminal and of the program it
// runs now, as Herdr tells it: what is drawn and what a read is due for go by it.
export const sameAgent = (state, agent) => Boolean(state && agent) && state.address === agent.address && state.program === programOf(agent);

// readsNow(state, agent, port) → whether a read state is of what the agent's terminal runs now: the
// same program, the same kind of agent and the same foreground pid in Herdr's terminals(). The pid
// or the program can change between a read and the next with the terminal and its address the same.
export const readsNow = (state, agent, port) => sameAgent(state, agent)
  && state.kind === agentKind(agent) && state.pid === pidOf(port.workspace?.()?.terminals, agent.address);

// machineOf(port, agent) → the name of the machine of the agent's space, or null for this computer.
export const machineOf = (port, agent) => spaceOf(port.workspace?.(), agent)?.machine ?? null;

// readAgent(port, state, agent) → the agent's state after one read: at most an exec for the
// account folders (rarely), then its entry's read (AGENT_READS). The pid is the foreground
// process's that Herdr's terminals() gives for the agent's terminal. An agent of another machine
// is read there by its entry's remote read (claude-remote.js readRemoteAgent, its state with
// machine). An agent the table doesn't read, or doesn't read on its machine, gets unreadState's
// state, with no command run and no file read.
//   state: the last one (for this or another agent), or null
//   → { address, program, kind, accounts, pid, session, record, limits, at, fail }
//     program: programOf(agent) when it was read
//     limits: { account, at, limits, fail } for the account folder read last: limits
//             claude-limits.js's, kept from the read before when this one failed (fail its msg)
//     fail: the msg of a read that failed this time, or null; what was read before of the same
//           process stays
//     picks: { [kind]: { [address]: { [pid]: pick } } } the sessions a guessed find picked per
//            terminal and process (readGuessed), carried from agent to agent so a pick outlasts
//            focus moving to another terminal, or another agent of the terminal in the foreground
export async function readAgent(port, state, agent) {
  return { ...await readOnce(port, state, agent), program: programOf(agent) };
}

async function readOnce(port, state, agent) {
  const reader = readerOf(agent);
  const machine = machineOf(port, agent);
  if (!reader || (machine && !reader.remote) || (reader.finds && onWindows(port))) return unreadState(port, state, agent, reader, machine);
  const kind = reader.key;
  const before = state?.unread ? resumed(state, agent) : state;
  if (machine) return { ...await AGENT_READS[kind].remote(port, before, agent, machine), picks: before?.picks ?? null };
  const now = port.now();
  const saved = port.settings()?.accounts ?? null;
  const key = JSON.stringify(saved);
  const next = before?.address === agent.address && before.kind === kind && !before.machine
    ? { ...before, fail: null }
    : { address: agent.address, kind, accounts: before?.accounts ?? null, pid: null, session: null, record: null, limits: reader.limits === "account" ? before?.limits ?? null : null, at: null, fail: null,
      picks: before?.picks ?? null };
  next.at = now;
  // An agent read without account folders (the table's folder null) doesn't list them, so a
  // listing that fails or times out doesn't hold up its read.
  if (reader.folder && (!next.accounts || next.accounts.key !== key || now - next.accounts.at >= ACCOUNTS_MS)) {
    const read = await readAccounts(port, port.home(), saved);
    if (!read.ok) return { ...next, fail: read.msg };
    next.accounts = { key, at: now, list: read.accounts };
  }
  next.pid = pidOf(port.workspace?.()?.terminals, agent.address);
  const read = await AGENT_READS[kind].read(port, next, now, before?.pid ?? null);
  // A read that failed before it found this process's session still holds the last one: another
  // process's values don't stand beside this pid.
  const others = Boolean(read.fail) && read.pid !== before?.pid && read.session === before?.session;
  return others ? { ...read, session: null, record: null } : read;
}

// An agent found from its terminal (the table's finds) is found by sh and ps, which Windows
// doesn't have: there it is followed unread, as before it was read anywhere.
const onWindows = (port) => port.snapshot?.()?.platform === "windows";

// unreadState(port, state, agent, reader, machine) → the state of an agent whose records aren't
// read: unread, name Herdr's name for its program, and the pid readsNow checks. kind is the
// table's key of an agent read elsewhere (a Codex agent of another machine), else null. last: the
// last read state before it (resumed), which no value, press or failure of this state shows.
function unreadState(port, state, agent, reader, machine) {
  const name = agent.program?.name ?? reader?.name ?? agent.app ?? agent.program?.key ?? "";
  return { address: agent.address, kind: reader?.key ?? null, unread: true, name, machine, accounts: state?.accounts ?? null, picks: state?.picks ?? null,
    pid: pidOf(port.workspace?.()?.terminals, agent.address), session: null, record: null, limits: state?.limits ?? null, at: port.now(), fail: null,
    last: (state?.unread ? state.last : state) ?? null };
}

// resumed(state, agent) → what a read after an unread state goes on from: the last read state kept
// when it is of the agent's terminal, so a Claude Code record is read on from where it stopped and
// what it counted further back than RECORD_MAX stays counted; else the account folders and limits
// alone. The read checks the process and the record again before it uses what that state holds:
// another kind starts afresh, another pid finds another session, another record isn't read on.
function resumed(state, agent) {
  const carried = { accounts: state.accounts, limits: state.limits, picks: state.picks ?? null };
  return state.last?.address === agent.address ? { ...state.last, ...carried } : carried;
}

// readClaude(port, next, now) → a Claude Code agent's state after the account folders and the
// pid: a file read of sessions/<pid>.json, an exec for the account's limits (every LIMITS_MS),
// one exec of the record's new bytes and, when a read past the record's start finds no response,
// one exec that looks before them (claude-session.js lookBack).
async function readClaude(port, next, now) {
  if (next.pid === null) return { ...next, session: null, record: null };
  const found = await findSession(port, next.accounts.list, next.pid);
  if (!found.ok) return { ...next, fail: found.msg };
  if (!found.session) return { ...next, session: null, record: null };
  const record = found.session.path === next.session?.path ? next.record : null;
  next.session = found.session;
  if (limitsDue(next.limits, found.session.account, now)) next.limits = await accountLimits(port, next.limits, found.session.account, now);
  const read = await readRecord(port, found.session.path, record);
  if (!read.ok) return { ...next, record, fail: read.msg };
  const taken = read.chunk ? takeRecord(record, read.chunk) : null;
  const looked = await lookBack(port, found.session.path, taken, record);
  return { ...next, record: looked.record, fail: looked.ok ? null : looked.msg };
}

// readCodex(port, next) → a Codex agent's state after the account folders and the pid: an exec
// of lsof, one of the first lines of rollouts it holds that weren't met before, and one of the
// rollout's new bytes. state.heads keeps what the first lines said, per rollout held open.
async function readCodex(port, next) {
  if (next.pid === null) return { ...next, session: null, record: null, heads: null };
  const found = await findRollout(port, next.accounts.list, next.pid, next.heads ?? null);
  if (!found.ok) return { ...next, fail: found.msg };
  next.heads = found.heads;
  if (!found.session) return { ...next, session: null, record: null };
  const record = found.session.path === next.session?.path ? next.record : null;
  next.session = found.session;
  const read = await readRollout(port, found.session.path, record);
  if (!read.ok) return { ...next, record, fail: read.msg };
  return { ...next, record: read.chunk ? takeRollout(record, read.chunk) : null };
}

// readPi(port, next, now, pidBefore) → an omp agent's state after the account folders and the pid
// (pidBefore: the read before's, whose session next still holds): one exec that
// finds the record from the terminal (pi-session.js findPiSession), one of its new bytes and, when
// a first read past the record's start finds no response, one that looks before them (lookBackPi).
// waiting: a process runs but no record is told, so the model item shows the name alone and a
// press opens This session on the reason. unrecorded: findPiSession's, when the process's argv or
// input tells that no record of its own will be found (--no-session, another profile, an input that
// isn't the terminal), else null.
async function readPi(port, next, now, pidBefore) {
  const reader = readerByKey(next.kind);
  const terminal = (port.workspace?.()?.terminals ?? []).find((one) => one?.address === next.address);
  const cwd = folderOf(terminal);
  const none = { ...next, session: null, record: null, unrecorded: null, waiting: next.pid !== null };
  if (next.pid === null) return none;
  const known = next.session !== null && pidBefore === next.pid;
  const found = await findPiSession(port, reader, port.home(), next.pid, cwd, terminal?.foreground?.argv, { known });
  if (!found.ok) return { ...next, fail: found.msg };
  if (!found.session) return { ...none, unrecorded: found.unrecorded ?? null };
  return readPiFrom(port, next, found.session);
}

// readPiFrom(port, next, session) → the state after a Pi or omp record was found: one exec of its
// new bytes and, when a first read past the record's start finds no response, one that looks
// before them (lookBackPi). The context is counted as the agent of next.kind counts it.
async function readPiFrom(port, next, session) {
  const record = session.path === next.session?.path ? next.record : null;
  next.session = session;
  next.unrecorded = null;
  next.waiting = false;
  const read = await readPiRecord(port, session.path, record);
  if (!read.ok) return { ...next, record, fail: read.msg };
  const taken = read.chunk ? takePiRecord(record, read.chunk, next.kind) : null;
  const looked = await lookBackPi(port, session.path, taken, { kind: next.kind });
  return { ...next, record: looked.record, fail: looked.ok ? null : looked.msg };
}

// The address readGuessed keeps the picks of processes under that no terminal is known to run.
const UNPLACED = "";

// readGuessed(port, next, find) → { state } when the read ends here, else { found, picks } of a
// guessed find (the table's finds "db" or "cwd"): find(reader, terminal, pick) runs it with the pick
// before of the terminal's foreground process. picks[kind][address][pid]: what each process of a
// terminal goes on from, by its kind, so two agents in one terminal (one suspended, the other in
// the foreground) keep a pick each; kept from the read before when this one failed. The picks of
// terminals Herdr no longer lists are dropped, and so are those of the kind's processes the find no
// longer lists (alive), unless the process is its terminal's foreground one. Every terminal whose
// foreground process, or the process of one of its picks, this read saw beside it (seen) remembers
// the neighbour in that process's pick, from now on, with or without a session picked, so neither
// follows the other's session whichever was read: the reading terminal's own suspended agent too.
// A process seen that is no terminal's foreground one and has no pick (suspended before it was ever
// read) is remembered under UNPLACED until it is read or ends. A find that failed after it listed the
// processes tells what it saw as well.
async function readGuessed(port, next, find) {
  const reader = readerByKey(next.kind);
  const terminals = port.workspace?.()?.terminals ?? [];
  const terminal = terminals.find((one) => one?.address === next.address);
  const listed = new Set(terminals.map((one) => one?.address).filter(Boolean));
  const picks = {};
  for (const kind of Object.keys(next.picks ?? {})) {
    picks[kind] = {};
    for (const address of Object.keys(next.picks[kind] ?? {})) if (address === UNPLACED || listed.has(address)) picks[kind][address] = { ...next.picks[kind][address] };
  }
  const ours = picks[next.kind] ?? (picks[next.kind] = {});
  const withPick = (pick) => {
    const here = { ...ours[next.address] };
    if (pick) here[next.pid] = pick;
    else delete here[next.pid];
    if (Object.keys(here).length) ours[next.address] = here;
    else delete ours[next.address];
    return picks;
  };
  const none = { ...next, session: null, record: null, unrecorded: null, waiting: next.pid !== null };
  if (next.pid === null) return { state: { ...none, picks } };
  const kept = ours[next.address]?.[next.pid] ?? ours[UNPLACED]?.[next.pid] ?? null;
  const found = await find(reader, terminal, kept);
  const seen = new Set(found.seen ?? []);
  const alive = Array.isArray(found.alive) ? new Set(found.alive) : null;
  for (const one of terminals) {
    if (!isHere(one)) continue;
    const front = pidOf(terminals, one.address);
    const here = { ...ours[one.address] };
    for (const key of Object.keys(here)) {
      const pid = Number(key);
      if (alive && pid !== front && pid !== next.pid && !alive.has(pid)) delete here[key];
    }
    const marked = Object.keys(here).map(Number).filter((pid) => seen.has(pid));
    if (front !== null && seen.has(front) && !marked.includes(front)) marked.push(front);
    for (const pid of marked) here[pid] = { ...(here[pid] ?? { pid, session: null }), since: null, neighbour: true };
    if (Object.keys(here).length) ours[one.address] = here;
    else delete ours[one.address];
  }
  const placed = new Set([next.pid]);
  for (const address of Object.keys(ours)) if (address !== UNPLACED) for (const key of Object.keys(ours[address])) placed.add(Number(key));
  const unplaced = {};
  for (const pid of [...Object.keys(ours[UNPLACED] ?? {}).map(Number), ...seen]) {
    if (!placed.has(pid) && (!alive || alive.has(pid))) unplaced[pid] = { pid, session: null, since: null, neighbour: true };
  }
  if (Object.keys(unplaced).length) ours[UNPLACED] = unplaced;
  else delete ours[UNPLACED];
  if (!found.ok) return { state: { ...next, picks: withPick(found.pick ?? kept), fail: found.msg } };
  if (!found.session) return { state: { ...none, picks: withPick(found.pick), unrecorded: found.unrecorded ?? null } };
  return { found, picks: withPick(found.pick) };
}

// readPiGuess(port, next) → a Pi agent's state after the pid: an exec of ps and lsof and, unless
// the process is gone or keeps no record of its folder, one that lists the session folder's
// records (pi-guess.js findPiGuess); then readPiFrom's. waiting and unrecorded: readPi's
// (unrecorded: --no-session, --session-dir, or another Pi in the folder).
async function readPiGuess(port, next) {
  const got = await readGuessed(port, next, (reader, terminal, pick) =>
    findPiGuess(port, reader, port.home(), next.pid, terminal?.foreground?.argv, { pick }, port.now()));
  if (got.state) return got.state;
  return readPiFrom(port, { ...next, picks: got.picks }, got.found.session);
}

// readOpenCode(port, next) → an OpenCode agent's state after the pid: an exec of ps and lsof and,
// unless the process is gone, one of sqlite3 that picks the session and reads its values when they
// changed (opencode-session.js findOpenCodeSession); picks as readGuessed keeps them.
// waiting and unrecorded: readPi's (unrecorded: another OpenCode in the folder, no sqlite3, the
// session kept elsewhere, or archived by run --archived).
async function readOpenCode(port, next) {
  const got = await readGuessed(port, next, (reader, terminal, pick) => findOpenCodeSession(port, reader, port.home(), next.pid, terminal?.foreground?.argv,
    { pick, id: next.session?.id ?? null, stamp: next.record?.stamp ?? null }, port.now(), argvsOf(port.workspace?.()?.terminals)));
  if (got.state) return got.state;
  const { found, picks } = got;
  const record = found.record ?? (found.session.id === next.session?.id ? next.record : null);
  return { ...next, session: found.session, record, picks, unrecorded: null, waiting: false };
}

// Whether a terminal is this computer's: another machine's address starts with "<machine>/".
const isHere = (terminal) => typeof terminal?.address === "string" && !terminal.address.includes("/");

// pid → argv of the foreground process of each of this computer's terminals, as Herdr gives it: one
// word an argument.
const argvsOf = (terminals) => new Map((terminals ?? []).filter((one) => isHere(one) && Array.isArray(one.foreground?.argv)).map((one) => [one.foreground.pid, one.foreground.argv]));

// The folder of the terminal's foreground process, else the terminal's own, as Herdr gives them.
function folderOf(terminal) {
  const cwd = terminal?.foreground?.cwd ?? terminal?.cwd;
  return typeof cwd === "string" && cwd ? cwd : null;
}

// The limits of an account are read again after LIMITS_MS, at once for another account.
const limitsDue = (kept, account, now) => !kept || kept.account !== account || now - kept.at >= LIMITS_MS;

async function accountLimits(port, kept, account, now) {
  const read = await readLimits(port, usageFile(port.home(), account));
  const before = kept?.account === account ? kept.limits : null;
  return read.ok ? { account, at: now, limits: read.limits, fail: null } : { account, at: now, limits: before, fail: read.msg };
}

// agentValues(state, agent, now) → { model, context, cache, tokens, limits, version }, each a
// value or null, or null when no session was found. An unread state's values are the model alone,
// with model, effort and agent null and name Herdr's name for the program: the name is the agent's
// own, so no second one follows it.
//   model    { name, model, effort, agent, icon, tint }: icon, tint: Herdr's for the program
//   context  { used, window, compactAt }: window and compactAt null for a model without a rule
//   cache    { ttl, until, left }: left 0 once it went cold; a Codex session's codexValues'
//   tokens   { tokens, cost, since, asOf }: cost null without a list price; since null when
//            counted from the record's start; null while nothing is counted
//   limits   { windows, plan, fetchedAt, age, readAt, agent }: claude-limits.js's, age how long ago
//            Claude Code fetched them (0 for a fetch stamped after now), readAt now; windows [{ id, used, resetsAt }] in the shape a Codex
//            reader fills too
//   version  { version, agent }
// A remote state (machine set) has no tokens and no limits: its read is the last answer alone.
// A Claude Code session with no response read has no context, cache or tokens yet, and its model is
// what its newest request asked for, or before the first message the name alone (beforeAnswer).
export function agentValues(state, agent, now) {
  if (state?.unread) return unreadValues(state, agent);
  if (!state?.session) return waitingValues(state, agent);
  return AGENT_READS[state.kind]?.values(state, agent, now) ?? null;
}

// An omp or OpenCode agent with a process but no record told (waiting): the model item alone
// with Herdr's name for the program, so a press opens the Agent popup, whose This session says why
// (session-helper.js summaryTarget). Else no values. A failed read shows as any failure does.
function waitingValues(state, agent) {
  const reader = readerByKey(state?.kind);
  if (!reader?.finds || !state.waiting || state.pid === null || state.pid === undefined || state.fail) return null;
  return unreadValues({ name: agent?.program?.name ?? reader.name }, agent);
}

function unreadValues(state, agent) {
  const program = agent?.program ?? {};
  return {
    model: { name: state.name, model: null, effort: null, agent: null, icon: program.icon ?? null, tint: program.tint !== false },
    context: null, cache: null, tokens: null, limits: null, version: null,
  };
}

function claudeValues(state, agent, now) {
  // A failed look before the bytes read leaves the response before as fallback, drawn dim.
  const last = state.record?.last ?? state.record?.fallback ?? null;
  const program = agent?.program ?? {};
  const who = program.name ?? readerByKey("claude").name;
  const version = last?.version ?? state.session.version;
  const limits = limitsValue(state, who, now);
  if (!last) return { model: beforeAnswer(state.record, who, agent), context: null, cache: null, tokens: null, limits, version: version ? { version, agent: who } : null };
  const window = windowOf(last.model, last.requested);
  const until = last.cacheFrom + (TTL_MS[last.ttl] ?? TTL_MS["5m"]);
  return {
    model: { name: modelName(last.model), model: last.model, effort: last.effort, agent: who, icon: program.icon ?? null, tint: program.tint !== false },
    context: { used: last.context, window: window?.window ?? null, compactAt: window?.compactAt ?? null },
    cache: { ttl: last.ttl, until, left: Math.max(0, until - now) },
    tokens: state.machine || !counted(state.record) ? null : { tokens: state.record.tokens, cost: state.record.cost, since: state.record.since, asOf: PRICES_AS_OF },
    limits,
    version: version ? { version, agent: who } : null,
  };
}

// The model item of a Claude Code session with no response read: the model and effort its newest
// request asked for (claude-session.js askedModel), written as the message was sent; before the
// first message, when Claude Code has written no record yet, the name alone, which a press opens
// This session on (it says the session has no record yet).
function beforeAnswer(record, who, agent) {
  const asked = askedModel(record);
  if (!asked) return unreadValues({ name: who }, agent).model;
  const program = agent?.program ?? {};
  return { name: modelName(asked.model), model: asked.model, effort: asked.effort, agent: who, icon: program.icon ?? null, tint: program.tint !== false };
}

// Whether a record counts anything: one read past its start counts from its first response, and a
// last response kept from an earlier read (claude-session.js lookBack) counts nothing.
const counted = (record) => record.whole || record.since !== null;

// A Codex session's values, in agentValues' shapes but for the cache, which is
// { idle, at, agent }: how long ago the last response was recorded, and when. The context has no
// compactAt (Codex's own threshold isn't recorded), the tokens no cost (no list prices for
// Codex models here), and the limits are those the last response carried.
function codexValues(state, agent, now) {
  const program = agent?.program ?? {};
  const who = program.name ?? readerByKey("codex").name;
  const { session, record } = state;
  const version = session.version ? { version: session.version, agent: who } : null;
  const turn = record?.turn ?? session.turn;
  const model = record?.model ?? turn?.model ?? null;
  const usage = record?.usage ?? null;
  const limits = codexLimits(record?.limits);
  return {
    model: model ? { name: modelName(model), model, effort: turn?.effort ?? null, agent: who, icon: program.icon ?? null, tint: program.tint !== false } : null,
    context: usage ? { used: usage.context, window: usage.window, compactAt: null } : null,
    cache: usage ? { idle: Math.max(0, now - usage.at), at: usage.at, agent: who } : null,
    tokens: usage ? { tokens: usage.tokens, cost: null, since: null, asOf: PRICES_AS_OF } : null,
    limits: limits ? { ...limits, age: Math.max(0, now - limits.fetchedAt), readAt: now, agent: who } : null,
    version,
  };
}

// An omp session's values, in agentValues' shapes: the model item has the provider too, and is
// the name alone while no response is read (the session stays one a press opens), with no token
// item while nothing is counted either, a record read from its start included; the cache is
// codexValues' (omp records no cache lifetime); the context's window is the mod's table's
// for the model of the response it is from (claude-models.js), as the record names none; the
// tokens count no money (noCost: the model may well have a list price); no limits, no version.
// The context is null while it is unknown after a compaction or a reset.
function piValues(state, agent, now) {
  const program = agent?.program ?? {};
  const who = program.name ?? readerByKey(state.kind).name;
  const record = state.record;
  const named = unreadValues({ name: who }, agent).model;
  if (!record) return { model: named, context: null, cache: null, tokens: null, limits: null, version: null };
  const model = record.model;
  const windowFrom = record.contextModel ?? model?.model ?? null;
  return {
    model: model ? { name: modelName(model.model), model: model.model, provider: model.provider, effort: record.effort, agent: who, icon: program.icon ?? null, tint: program.tint !== false } : named,
    context: record.context === null ? null : { used: record.context, window: windowFrom ? windowOf(windowFrom)?.window ?? null : null, compactAt: null },
    cache: record.at === null ? null : { idle: Math.max(0, now - record.at), at: record.at, agent: who },
    tokens: (record.whole && (model || record.tokens > 0)) || record.since !== null ? { tokens: record.tokens, cost: null, since: record.whole ? null : record.since, asOf: PRICES_AS_OF, noCost: true } : null,
    limits: null,
    version: null,
  };
}

// An OpenCode session's values, in piValues' shapes: the model item is the name alone until a
// response or the session names a model; the effort is the model's variant; the context and its
// window as piValues'; the cache the time since the last response; the tokens what OpenCode
// counted for the session and its sub-agents' sessions, no money; no limits, no version (the
// session's version is the one that made it).
function openCodeValues(state, agent, now) {
  const program = agent?.program ?? {};
  const who = program.name ?? readerByKey(state.kind).name;
  const record = state.record;
  const named = unreadValues({ name: who }, agent).model;
  if (!record) return { model: named, context: null, cache: null, tokens: null, limits: null, version: null };
  const model = record.model;
  const windowFrom = record.contextModel ?? model?.model ?? null;
  return {
    model: model ? { name: modelName(model.model), model: model.model, provider: model.provider, effort: record.effort, agent: who, icon: program.icon ?? null, tint: program.tint !== false } : named,
    context: record.context === null ? null : { used: record.context, window: windowFrom ? windowOf(windowFrom)?.window ?? null : null, compactAt: null },
    cache: record.at === null ? null : { idle: Math.max(0, now - record.at), at: record.at, agent: who },
    tokens: record.tokens > 0 ? { tokens: record.tokens, cost: null, since: null, asOf: PRICES_AS_OF, noCost: true } : null,
    limits: null,
    version: null,
  };
}

// The limits read for the session's account folder, or null.
function limitsValue(state, who, now) {
  const kept = state.limits;
  if (!kept?.limits || kept.account !== state.session.account) return null;
  return { ...kept.limits, age: Math.max(0, now - kept.limits.fetchedAt), readAt: now, agent: who };
}

// limitsFailure(state) → the msg of the last read of the session's account limits when it
// failed, else null. Limits a record carries (a Codex rollout) fail with that record's read.
export function limitsFailure(state) {
  const where = readerByKey(state?.kind)?.limits;
  if (where === "record") return state.session ? state.fail : null;
  if (where !== "account") return null;
  const kept = state?.limits;
  return state?.session && kept?.account === state.session.account ? kept.fail : null;
}
// The reads of each entry of the agent reader table, by key: read after the account folders and
// the pid, values from its state, remote on another machine for an entry read there.
// status-agent.test.mjs fails when these and the table's entries differ.
export const AGENT_READS = Object.freeze({
  claude: { read: readClaude, remote: readRemoteAgent, values: claudeValues },
  codex: { read: readCodex, values: codexValues },
  pi: { read: readPiGuess, values: piValues },
  omp: { read: readPi, values: piValues },
  opencode: { read: readOpenCode, values: openCodeValues },
});
