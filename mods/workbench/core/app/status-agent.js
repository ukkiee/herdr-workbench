// The Agent Section's read: which agent it follows (the Active session, active-session.js), and
// what that agent's records say, as values for the model, context, cache, tokens, limits and
// version items: a Claude Code agent's session record (claude-session.js) and its account's
// subscription limits (claude-limits.js), or a Codex agent's rollout (codex-session.js), which
// holds its limits too. A Claude Code agent in a space of another machine is read there
// (claude-remote.js), without its tokens and limits; a Codex agent of another machine shows
// nothing. Pure but for the port (status-port.js): tested by status-agent.test.mjs.

import { followAgent, agentKind } from "../domain/active-session.js";
import { modelName, windowOf, PRICES_AS_OF } from "../domain/claude-models.js";
import { readAccounts } from "./agent-accounts.js";
import { pidOf, findSession, readRecord, takeRecord, lookBack } from "./claude-session.js";
import { readLimits, usageFile, LIMITS_MS } from "./claude-limits.js";
import { findRollout, readRollout, takeRollout, limitsOf as codexLimits } from "./codex-session.js";
import { readRemoteAgent } from "./claude-remote.js";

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

// activeAgent(kept, port) → the AgentInfo of the Active session when it is a Claude Code agent
// in a space Herdr lists or a Codex agent in a space of this computer, else null.
export function activeAgent(kept, port) {
  const ws = port.workspace?.();
  if (!ws) return null;
  const { agent } = followAgent(kept?.memory, ws);
  const kind = agentKind(agent);
  if (!kind) return null;
  const space = spaceOf(ws, agent);
  return space && (kind === "claude" || !space.machine) ? agent : null;
}

const spaceOf = (ws, agent) => (ws?.spaces ?? []).find((one) => one.id === agent.space) ?? null;

// readsNow(state, agent, port) → whether a read state is of what the agent's terminal runs now: the
// same kind of agent and the same foreground pid in Herdr's terminals(). The pid or the program
// can change between a read and the next with the terminal and its address the same.
export const readsNow = (state, agent, port) => Boolean(state && agent)
  && state.kind === agentKind(agent) && state.pid === pidOf(port.workspace?.()?.terminals, agent.address);

// machineOf(port, agent) → the name of the machine of the agent's space, or null for this computer.
export const machineOf = (port, agent) => spaceOf(port.workspace?.(), agent)?.machine ?? null;

// readAgent(port, state, agent) → the agent's state after one read: at most an exec for the
// account folders (rarely), a file read of sessions/<pid>.json, an exec for the account's
// limits (every LIMITS_MS), one exec of the record's new bytes and, when a read past the record's
// start finds no response, one exec that looks before them (claude-session.js lookBack). The pid
// is the foreground process's that Herdr's terminals() gives for the agent's terminal.
// A Codex agent's read is readCodex's. A Claude Code agent of another machine is read with one
// exec there instead (claude-remote.js readRemoteAgent, its state with machine).
//   state: the last one (for this or another agent), or null
//   → { address, kind, accounts, pid, session, record, limits, at, fail }
//     limits: { account, at, limits, fail } for the account folder read last: limits
//             claude-limits.js's, kept from the read before when this one failed (fail its msg)
//     fail: the msg of a read that failed this time, or null; what was read before stays
export async function readAgent(port, state, agent) {
  const kind = agentKind(agent);
  const machine = machineOf(port, agent);
  if (machine && kind === "claude") return readRemoteAgent(port, state, agent, machine);
  const now = port.now();
  const saved = port.settings()?.accounts ?? null;
  const key = JSON.stringify(saved);
  const next = state?.address === agent.address && state.kind === kind && !state.machine
    ? { ...state, fail: null }
    : { address: agent.address, kind, accounts: state?.accounts ?? null, pid: null, session: null, record: null, limits: kind === "claude" ? state?.limits ?? null : null, at: null, fail: null };
  next.at = now;
  if (!next.accounts || next.accounts.key !== key || now - next.accounts.at >= ACCOUNTS_MS) {
    const read = await readAccounts(port, port.home(), saved);
    if (!read.ok) return { ...next, fail: read.msg };
    next.accounts = { key, at: now, list: read.accounts };
  }
  next.pid = pidOf(port.workspace?.()?.terminals, agent.address);
  if (kind === "codex") return readCodex(port, next);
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

// The limits of an account are read again after LIMITS_MS, at once for another account.
const limitsDue = (kept, account, now) => !kept || kept.account !== account || now - kept.at >= LIMITS_MS;

async function accountLimits(port, kept, account, now) {
  const read = await readLimits(port, usageFile(port.home(), account));
  const before = kept?.account === account ? kept.limits : null;
  return read.ok ? { account, at: now, limits: read.limits, fail: null } : { account, at: now, limits: before, fail: read.msg };
}

// agentValues(state, agent, now) → { model, context, cache, tokens, limits, version }, each a
// value or null, or null when no session was found:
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
export function agentValues(state, agent, now) {
  if (!state?.session) return null;
  if (state.kind === "codex") return codexValues(state, agent, now);
  // A failed look before the bytes read leaves the response before as fallback, drawn dim.
  const last = state.record?.last ?? state.record?.fallback ?? null;
  const program = agent?.program ?? {};
  const who = program.name ?? "Claude Code";
  const version = last?.version ?? state.session.version;
  const limits = limitsValue(state, who, now);
  if (!last) return { model: null, context: null, cache: null, tokens: null, limits, version: version ? { version, agent: who } : null };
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

// Whether a record counts anything: one read past its start counts from its first response, and a
// last response kept from an earlier read (claude-session.js lookBack) counts nothing.
const counted = (record) => record.whole || record.since !== null;

// A Codex session's values, in agentValues' shapes but for the cache, which is
// { idle, at, agent }: how long ago the last response was recorded, and when. The context has no
// compactAt (Codex's own threshold isn't recorded), the tokens no cost (no list prices for
// Codex models here), and the limits are those the last response carried.
function codexValues(state, agent, now) {
  const program = agent?.program ?? {};
  const who = program.name ?? "Codex";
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

// The limits read for the session's account folder, or null.
function limitsValue(state, who, now) {
  const kept = state.limits;
  if (!kept?.limits || kept.account !== state.session.account) return null;
  return { ...kept.limits, age: Math.max(0, now - kept.limits.fetchedAt), readAt: now, agent: who };
}

// limitsFailure(state) → the msg of the last read of the session's account limits when it
// failed, else null. A Codex session's limits are in its rollout: the rollout's read's failure.
export function limitsFailure(state) {
  if (state?.kind === "codex") return state.session ? state.fail : null;
  const kept = state?.limits;
  return state?.session && kept?.account === state.session.account ? kept.fail : null;
}