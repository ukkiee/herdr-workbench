// The pull requests read and what the popup remembers of the person's choices (settings.json,
// pr-rows.js PR_LIST_KEY), as one state every copy shares: the copies share the module, so the PR
// button (view-pr-button.js) draws what the popup's read found and the popup what the button's did.
//
// It also holds the worktrees the folders of the terminals and the agents are in, which say where a pull
// request's branch is checked out: read when the popup opens and by its Refresh, apart from GitHub's answer.
//
// Work goes on only in a copy that lives: a popup's copy runs nothing after its next await once it
// closed. So the button's copy makes every read and every save, and the popup asks it to
// (PR_READ_EVENT, PR_BLOCKERS_EVENT, PR_CHECKS_EVENT, PR_SAVE_EVENT), naming it as `owner`. Nothing here draws: the copies look at
// prRevision on their timers.

import { exec, agents, terminals } from "herdr";
import { readBlockers } from "../../../core/app/blockers-read.js";
import { readCheck } from "../../../core/app/check-read.js";
import { readPrs, keepPrs, prsDue, PR_LIST_STUCK_MS } from "../../../core/app/pr-read.js";
import { prModel, changedHidden, capHidden } from "../../../core/domain/pr-list.js";
import { readPlaces, PLACES_TIMEOUT } from "../../../core/app/worktree-places.js";
import { agentTerminals, foldersOf, placesOf } from "../../../core/domain/pr-worktree.js";
import { readAppSettings, changeAppSetting, LEAVE } from "../../out/app-files.js";
import { NO_LIST, PR_LIST_KEY, takePrList, showChanged } from "../logic/pr-rows.js";

// The bus events a popup sends the copy whose bus id is `owner`: read everything again, read what blocks the
// pull request it shows (askPrBlockers), read why the checks opened there failed (askPrChecks), and save what changed.
export const PR_READ_EVENT = "pr-read";
export const PR_BLOCKERS_EVENT = "pr-blockers";
export const PR_CHECKS_EVENT = "pr-checks";
export const PR_SAVE_EVENT = "pr-save";

// A settings read without an answer this long, ms, is given up, and after this many that brought
// nothing the button shows its number all the same.
const LOOK_STUCK_MS = 6000, LOOKS_ENOUGH = 3;

const START = {
  kept: null, // keepPrs' result
  at: null, // when a read last brought pull requests in
  copies: 0, // the PR button's copies started
  busy: null, // the read going: { turn, since, full, copies }, copies as it started
  asked: 0, taken: 0, // reads started, and the last started of those whose answer was taken
  saved: NO_LIST, // the choices last read from the settings file or written to it
  looked: false, // what the settings file holds is known
  looking: null, // when the settings read going started
  looks: 0, lookTaken: 0, // as asked and taken, for the settings file; a save counts as both
  changes: [], // choices not saved yet ((list) => list, pr-rows.js), in the order made
  saving: null, // the save going: { since }
  places: { turn: 0, focus: null, terminals: [], agents: [], machines: [] }, // the folders last asked about (readPrPlaces)
  placed: null, // prPlaces' answer for `places`, until something there changes
  blockers: null, // what blocks the one pull request the popup shows (prBlockers)
  revision: 0,
};
let state = { ...START };
// For tests: the state of an app just started.
export const forgetPrState = () => { state = { ...START }; };

const changed = () => { state.revision++; };
const placesChanged = () => { state.placed = null; changed(); };

// prRevision() → a number that is another one once anything here changed.
export const prRevision = () => state.revision;
// prChoices() → { hidden, folded, account }, the changes not saved yet over what was saved.
export const prChoices = () => state.changes.reduce((list, change) => change(list), state.saved);
// choicesKnown() → whether the number can be shown: what was hidden is known, or can't be read.
// Every settings read started but the one going brought nothing, while the file isn't known.
export const choicesKnown = () => state.looked || state.looks - Number(state.looking !== null) >= LOOKS_ENOUGH;
// choicesDue(now) → whether to read the settings file now (loadPrChoices): until it has answered.
export const choicesDue = (now) => !state.looked && (state.looking === null || now - state.looking >= LOOK_STUCK_MS);
// prUnread() → whether no read has answered yet.
export const prUnread = () => state.kept === null;
// prReadAt() → when an account last answered a read, ms, or null: a failed read shows what one
// before it brought.
export const prReadAt = () => state.at;

const alive = (since, now) => now - since < PR_LIST_STUCK_MS;

// prCopy() → a number for a copy of the PR button that starts, for the calls below. A read that
// started before the copy did may be one of a copy gone since, whose answer never comes: the copy
// doesn't wait for it.
export const prCopy = () => ++state.copies;
const going = (now, copy) => (state.busy && alive(state.busy.since, now) && state.busy.copies >= copy ? state.busy : null);
// readingAll(now, copy) → whether a read of everything is going, for that copy or (0) for any.
export const readingAll = (now, copy = 0) => Boolean(going(now, copy)?.full);

// prModelNow(now, account) → prModel of what is kept; account: the login shown, or null for all.
export const prModelNow = (now, account = null) => prModel(state.kept, { hidden: prChoices().hidden, account, now });

// prReadDue(now, copy) → whether that copy's timer should read now (prsDue).
export const prReadDue = (now, copy) => prsDue(state.kept, now, going(now, copy)?.since ?? null);

// readPrList({ full, now }) → reads the pull requests and takes the answer. A shorter one's is
// dropped when a read started later was taken before it; one of everything is always taken, as the
// shorter reads never bring all it does, and the next read corrects what is seconds older in it.
// Whether one going should be waited for is the caller's to ask (readingAll, prReadDue).
export async function readPrList({ full = false, now = Date.now } = {}) {
  const turn = ++state.asked;
  state.busy = { turn, since: now(), full, copies: state.copies };
  changed();
  const read = await readPrs({ exec, now }, { full });
  if (state.busy?.turn === turn) state.busy = null;
  changed();
  if (!full && turn < state.taken) return;
  state.taken = Math.max(state.taken, turn);
  state.kept = keepPrs(state.kept, read);
  if (read.kind === "read" && read.accounts.some((one) => one.ok)) state.at = read.at;
  // What changed since it was hidden leaves the file with the next save. Told from this read: a later
  // one may hold only an older copy.
  const freed = changedHidden(prChoices().hidden, state.kept);
  if (Object.keys(freed).length) state.changes = [...state.changes, showChanged(freed)];
}

// prAgents() → pr-worktree.js agentTerminals: every agent as it is now. Not for a render: one that read
// terminals() would be drawn again on every terminal's change.
export const prAgents = () => agentTerminals({ terminals: terminals(), agents: agents() });

// prPlaces() → pr-worktree.js placesOf: the repositories and worktrees read, seen from the folder the
// VCS widget followed and the terminals and agents there were when they were last asked for. The same object until
// another answer comes or the folders are asked for again.
export const prPlaces = () => (state.placed ??= placesOf({ ...state.places, answers: state.places.machines.filter((one) => one.answer) }));

// readPrPlaces({ focus, terminals, agents }, { again, now }) → reads the folders of the terminals, of the
// agents and of the focus, each machine by itself, so none waits for another, and takes each answer as it comes. Until
// then a machine keeps what it answered before; one that fails has nothing, and one with no folder
// left goes. An answer is dropped once one asked for later was taken.
//   focus, terminals, agents: pr-worktree.js foldersOf. again: a read for the same popup, which leaves out a
//   machine whose read is still going: that answer is as new.
export async function readPrPlaces({ focus, terminals, agents }, { again = false, now = Date.now } = {}) {
  const turn = state.places.turn + 1, before = new Map(state.places.machines.map((one) => [one.on, one]));
  const asked = foldersOf({ focus, terminals, agents });
  const machines = asked.map(({ on }) => before.get(on) ?? { on, answer: null, taken: 0, since: null });
  state.places = { turn, focus, terminals, agents, machines };
  placesChanged();
  await Promise.all(asked.map(async ({ on, folders }, i) => {
    const machine = machines[i], since = now();
    if (again && machine.since !== null && since - machine.since < PLACES_TIMEOUT) return;
    machine.since = since;
    const answer = await readPlaces(exec, on, folders);
    if (machine.since === since) machine.since = null;
    if (turn < machine.taken) return;
    Object.assign(machine, { answer, taken: turn });
    placesChanged();
  }));
}

// prBlockers() → what blocks the pull request the popup shows, or null when it shows the list:
//   { url, repo, number, login, since, read, failed, runs }
//   since: when the read going was asked for, ms, or null. read: the last whole or partial answer
//   (blockers-read.js), or null before one. failed: that read's answer when a later one failed, else null.
//   runs: { asked, going }, the failed checks opened there (prCheck), and the reading of them (readPrChecks). It is
//   the same object until the popup leaves the pull request.
export const prBlockers = () => state.blockers;
// prBlockersReading(now) → whether its read is going.
export const prBlockersReading = (now) => state.blockers !== null && state.blockers.since !== null && alive(state.blockers.since, now);

// askPrBlockers(row, now) → whether a read of what blocks that pull request is to start: the button's copy makes
// it (PR_BLOCKERS_EVENT, readPrBlockers). Not while one of the same goes. What was read of it before stays.
export function askPrBlockers({ url, repo, number, login }, now = Date.now()) {
  const before = state.blockers?.url === url ? state.blockers : null;
  if (before && prBlockersReading(now)) return false;
  state.blockers = { url, repo, number, login, since: now, started: false, read: before?.read ?? null, failed: before?.failed ?? null, runs: before?.runs ?? { asked: new Map(), going: null } };
  changed();
  return true;
}

// readPrBlockers() → makes the read asked for last. Its answer is dropped once another was asked for, of this
// pull request or another, or the popup left it.
export async function readPrBlockers() {
  const asked = state.blockers;
  if (!asked || asked.started) return;
  asked.started = true;
  const answer = await readBlockers({ exec }, asked), read = answer.kind === "read";
  if (state.blockers !== asked) return;
  state.blockers = { ...asked, since: null, read: read ? answer : asked.read, failed: read ? null : answer };
  // A check that ran again has another number: what the one before said goes, and so does its answer still to come.
  if (read) for (const id of asked.runs.asked.keys()) if (!answer.checks.some((one) => one.id === id)) asked.runs.asked.delete(id);
  changed();
}

// prCheck(id) → what was asked of the check run of that number, or null when nothing was:
//   { check, since, started, answer }
//   since: when the read going was asked for, ms, or null. answer: check-read.js readCheck's, or null before one.
export const prCheck = (id) => state.blockers?.runs.asked.get(id) ?? null;

const readWhole = ({ notes, log }) => notes.ok && log.ok;

// askPrChecks(checks, again, now) → whether a read of one of those checks (blockers-read.js) is to start: the button's copy
// makes it (PR_CHECKS_EVENT, readPrChecks). A run that ended says the same for good, so one read whole isn't read
// again, and one that couldn't be read only where again(check) is true: for what is missing of it.
export function askPrChecks(checks, again = () => false, now = Date.now()) {
  const asked = state.blockers?.runs.asked;
  const due = (check) => {
    const was = asked.get(check.id);
    if (!was) return true;
    return was.since === null ? again(check) && !readWhole(was.answer) : !alive(was.since, now);
  };
  const start = asked ? checks.filter((check) => check.id !== null && due(check)) : [];
  for (const check of start) asked.set(check.id, { check, since: now, started: false, answer: asked.get(check.id)?.answer ?? null });
  if (start.length) changed();
  return start.length > 0;
}

// readPrChecks(now) → reads the checks asked for one after another: all of Herdr's mods share a limit on the commands
// that run at once. One asked for meanwhile is read by the reading that goes. An answer is dropped once the popup
// left the pull request or the check ran again.
export async function readPrChecks(now = Date.now) {
  const runs = state.blockers?.runs;
  if (!runs || (runs.going && alive(runs.going.since, now()))) return;
  const going = { since: now() };
  runs.going = going;
  const here = () => state.blockers?.runs === runs;
  const next = () => (here() && runs.going === going ? [...runs.asked.values()].find((one) => one.since !== null && !one.started) : undefined);
  for (let one = next(); one; one = next()) {
    one.started = true;
    going.since = now();
    const { check } = one, { repo, login, read } = state.blockers;
    const answer = await readCheck({ exec }, { repo, login, as: read.as, id: check.id, actions: check.actions }, one.answer);
    if (!here() || runs.asked.get(check.id) !== one) continue;
    runs.asked.set(check.id, { ...one, since: null, answer });
    changed();
  }
  if (runs.going === going) runs.going = null;
}

// leavePrBlockers(): the popup went back to its list or closed, and what was read goes.
export function leavePrBlockers() {
  state.blockers = null;
  changed();
}

// loadPrChoices(now) → reads the settings file and takes its choices. With no file, or one that isn't
// one JSON object, nothing is hidden; a file that couldn't be read leaves them unknown (choicesDue).
export async function loadPrChoices(now = Date.now) {
  const look = ++state.looks;
  state.looking = now();
  const read = await readAppSettings();
  if (look === state.looks) state.looking = null;
  if (look > state.lookTaken && read.state !== "error") {
    state.lookTaken = look;
    state.saved = takePrList(read.value?.[PR_LIST_KEY]);
    state.looked = true;
  }
  changed();
}

// changePrChoices(change): a choice (pr-rows.js), shown at once; savePrChoices saves it.
export function changePrChoices(change) {
  state.changes = [...state.changes, change];
  changed();
}

export const prUnsaved = () => state.changes.length > 0;

// savePrChoices(now) → saves the changes over what the file holds, and resolves null, or
// { msg, err } when that failed: those changes are then dropped, so the screen shows what is
// saved. One save at a time: the one going takes the changes made meanwhile too. One given up for
// another writes and changes nothing more, whenever its answer comes: the changes are the other's.
export async function savePrChoices(now = Date.now) {
  if (!prUnsaved() || (state.saving && alive(state.saving.since, now()))) return null;
  const save = { since: now() }, mine = () => state.saving === save;
  state.saving = save;
  let failed = null;
  while (prUnsaved()) {
    const sent = state.changes;
    let written = null;
    const r = await changeAppSetting(PR_LIST_KEY, (value) => {
      if (!mine()) return LEAVE;
      const list = sent.reduce((list, change) => change(list), takePrList(value));
      written = { ...list, hidden: capHidden(list.hidden, state.kept) };
      return written;
    });
    if (!mine()) return failed;
    state.changes = state.changes.filter((one) => !sent.includes(one));
    if (r.ok) {
      state.lookTaken = ++state.looks;
      state.saved = written;
      state.looked = true;
    } else failed = { msg: r.msg ?? null, err: r.err };
    changed();
  }
  state.saving = null;
  return failed;
}
