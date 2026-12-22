// What the Status bar shows: each Status item's state, decided from what its readers read,
// and when to read again. The screen only draws the states (view-status-bar.js). Pure but for
// the port (status-port.js): tested by status-read.test.mjs.
//
// An item is in one of four states:
//   none     hidden: turned off, nothing read yet, or no reader for it on this platform
//   shown    { value }: read and fresh
//   failed   { msg, last }: the last read of it failed (msg: messages-status.js); last is the
//            value read before, drawn dim, or null
//   stale    { value, age }: read longer ago than STALE_MS, drawn dim with its age
// The System Section's items are read by status-system.js, the Agent Section's by
// status-agent.js for the Active session; the Git Section's states come from the bar's VCS
// widget (status-git.js).
// DRAWN_SECTIONS names the Sections with a reader, and sectionsOn those whose reader runs on this
// platform, for statusItems and the Settings popup alike.

import { STATUS_ITEMS, itemShown } from "../domain/status-items.js";
import { readSystem } from "./status-system.js";
import { readAgent, agentValues, activeAgent, limitsFailure, sameAgent } from "./status-agent.js";
import { LIMITS_STALE_MS } from "./claude-limits.js";

// While the window is in front a read every FAST_MS, behind other windows every SLOW_MS
// (CPU and memory change by the second, a glance every few seconds is enough), none while it
// is hidden or minimized.
export const FAST_MS = 5000;
export const SLOW_MS = 30000;
// Older than two slow periods and a tick: the window was hidden, or the reads stopped answering.
export const STALE_MS = 2 * SLOW_MS + FAST_MS;
// A read with no answer this long is given up: Herdr's exec has been seen never to answer.
export const STUCK_MS = 30000;
// How many reads the System popup's charts go back: two minutes while the window is in front.
export const SERIES = 24;
// A tick a little early still reads: timers ring late or early by some hundreds of ms.
const EARLY_MS = 1000;

// The Sections the Status bar draws: an item of any other Section is none, and the Settings popup
// lists only these Sections' items (status-settings-rows.js), so a Section given a reader is added
// here and both follow.
export const DRAWN_SECTIONS = ["agent", "git", "system"];

const isMac = (snapshot) => snapshot?.platform === "macos";

// sectionsOn(snapshot) → the Sections of DRAWN_SECTIONS the bar draws on the platform Herdr's
// window() snapshot reports: the System Section's reader runs only on macOS. None with no window.
export const sectionsOn = (snapshot) => DRAWN_SECTIONS.filter((id) => id !== "system" || isMac(snapshot));

// The items the System read gives values for: the table's System Section, by the same ids.
const SYSTEM_IDS = STATUS_ITEMS.filter((item) => item.section === "system").map((item) => item.id);
// The items the agent read gives values for (status-agent.js agentValues).
const AGENT_IDS = ["model", "context", "cache", "tokens", "limits", "version"];

// The share each chart follows, of a good reading's value.
const CHARTS = { cpu: (value) => value.used, memory: (value) => value.used / value.total };

// keepReading(kept, reading) → what the Status bar keeps after a System read: per item the last
// value read and when, the failure of the last read if it failed, and per chart (CHARTS) the last
// SERIES good readings, oldest first, each { share, at }: its share and when it was read. kept: the one before, or null.
// reading: readSystem's result, or null for nothing read yet.
export function keepReading(kept, reading) {
  const next = { ...kept, asked: kept?.asked ?? null, last: { ...kept?.last }, fail: { ...kept?.fail }, series: {} };
  for (const id of Object.keys(CHARTS)) next.series[id] = kept?.series?.[id] ?? [];
  if (!reading) return next;
  next.asked = reading.at;
  for (const id of SYSTEM_IDS) {
    const one = reading[id];
    if (one?.ok) {
      next.last[id] = { value: one.value, at: reading.at };
      delete next.fail[id];
      if (CHARTS[id]) next.series[id] = [...next.series[id], { share: CHARTS[id](one.value), at: reading.at }].slice(-SERIES);
    } else next.fail[id] = one?.msg ?? { key: "status.noAnswer", args: { command: id } };
  }
  return next;
}

// systemKept(kept) → the System Section's part of kept: what statusItems needs for its System
// items and keepReading for its charts, without the agent read's state and the focus memory,
// which can be large (the System popup takes it in its overlay props).
export function systemKept(kept) {
  const next = keepReading(kept, null);
  return { asked: next.asked, last: next.last, fail: next.fail, series: next.series };
}

// keepAgent(kept, state) → kept with the agent read's state (status-agent.js readAgent).
export function keepAgent(kept, state) {
  return { ...keepReading(kept, null), agent: state };
}

// readStatus(port, kept, agentRead?) → kept with what was due read (dueRead): the Active session's
// agent, then the System Section (one exec). agentRead(kept), when given, is called with kept and
// the agent's read as soon as that read answers, before the System read starts.
export async function readStatus(port, kept, agentRead = null) {
  let next = kept;
  const agent = agentDue(next, port);
  if (agent) {
    next = keepAgent(next, await readAgent(port, next?.agent ?? null, agent));
    agentRead?.(next);
  }
  if (systemDue(next, port)) next = keepReading(next, await readSystem(port));
  return next;
}

// statusItems(kept, port, git?) → every item of the table, in its order:
// { id, section, state, value?, msg?, last?, age?, why? }. git: the Git Section's states by item
// id (status-git.js gitStates, the pr item's status-pr.js prState), or null. why: the reason a
// hidden item that is on is hidden ({ key, args }), for the Settings popup's row.
export function statusItems(kept, port, git = null) {
  const saved = port.settings(), drawn = sectionsOn(port.snapshot()), now = port.now();
  const agent = agentItems(kept, port, now);
  return STATUS_ITEMS.map((item) => {
    const base = { id: item.id, section: item.section };
    if (!itemShown(item, saved) || !drawn.includes(item.section)) return { ...base, state: "none" };
    if (item.section === "git") return { ...base, ...(git?.[item.id] ?? { state: "none" }) };
    if (item.section === "agent") return { ...base, ...agent(item.id) };
    const last = kept?.last?.[item.id] ?? null, fail = kept?.fail?.[item.id];
    if (fail) return { ...base, state: "failed", msg: fail, last: last?.value ?? null };
    if (!last) return { ...base, state: "none" };
    const age = now - last.at;
    return age > STALE_MS ? { ...base, state: "stale", value: last.value, age } : { ...base, state: "shown", value: last.value };
  });
}

// ages(items) → whether statusItems' items can draw otherwise as time goes with nothing read: a
// System or Agent value shown or stale turns stale, its age goes on, and an Agent value counts
// from now (the cache's idle time, the limits' age) even when drawn dim after a failed read. The
// Git Section's states change only with a read.
export const ages = (items) => items.some((item) => item.section !== "git"
  && (item.state === "shown" || item.state === "stale" || (item.section === "agent" && item.state === "failed" && item.last != null)));

// The Agent items' states for the Active session, by id: none while no agent is followed or its
// values aren't read yet; a failure before anything was read shows on the model item alone.
// The limits go by their own read: failed when it failed, stale by how long ago Claude Code
// fetched them.
function agentItems(kept, port, now) {
  const active = activeAgent(kept, port);
  const state = activeState(kept, port);
  const values = state ? agentValues(state, active, now) : null;
  return (id) => {
    if (!state || !AGENT_IDS.includes(id)) return { state: "none" };
    const value = values?.[id] ?? null;
    if (id === "limits") return limitsItem(value, limitsFailure(state));
    if (state.fail) return value || id === "model" ? { state: "failed", msg: state.fail, last: value } : { state: "none" };
    if (!value) return { state: "none" };
    const age = now - state.at;
    return age > STALE_MS ? { state: "stale", value, age } : { state: "shown", value };
  };
}

// activeState(kept, port) → the agent read's state when it is the Active session's, and of the
// program its terminal runs now (status-agent.js sameAgent), else null.
function activeState(kept, port) {
  const active = activeAgent(kept, port);
  return sameAgent(kept?.agent, active) ? kept.agent : null;
}

function limitsItem(value, fail) {
  if (fail) return { state: "failed", msg: fail, last: value };
  if (!value) return { state: "none" };
  return value.age > LIMITS_STALE_MS ? { state: "stale", value, age: value.age } : { state: "shown", value };
}

// dueRead(kept, port, busySince) → whether to read now: only while the window shows and no read
// younger than STUCK_MS goes, when the agent read or the System read is due. busySince: when the
// read still going started, or null.
export function dueRead(kept, port, busySince) {
  if (!port.snapshot()?.visible) return false;
  if (busySince !== null && busySince !== undefined && port.now() - busySince < STUCK_MS) return false;
  return Boolean(agentDue(kept, port)) || systemDue(kept, port);
}

// Every FAST_MS while the window is in front, SLOW_MS behind others; never before the first.
function periodOver(asked, port) {
  if (asked === null || asked === undefined) return true;
  return port.now() - asked >= (port.snapshot()?.active ? FAST_MS : SLOW_MS) - EARLY_MS;
}

// The System Section: on macOS, with one of its items on.
function systemDue(kept, port) {
  if (!isMac(port.snapshot())) return false;
  const saved = port.settings();
  if (!STATUS_ITEMS.some((item) => item.section === "system" && itemShown(item, saved))) return false;
  return periodOver(kept?.asked, port);
}

// The agent: the Active session to read, when one of its items is on and it wasn't read yet (nor
// the program its terminal runs now) or its period is over; else null.
function agentDue(kept, port) {
  const saved = port.settings();
  if (!STATUS_ITEMS.some((item) => AGENT_IDS.includes(item.id) && itemShown(item, saved))) return null;
  const active = activeAgent(kept, port);
  if (!active) return null;
  if (!sameAgent(kept?.agent, active)) return active;
  return periodOver(kept.agent.at, port) ? active : null;
}
