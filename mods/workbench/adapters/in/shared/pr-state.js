// The pull requests read and what the popup remembers of the person's choices (settings.json,
// pr-rows.js PR_LIST_KEY), as one state every copy shares: the copies share the module, so the PR
// button (view-pr-button.js) draws what the popup's read found and the popup what the button's did.
//
// Work goes on only in a copy that lives: a popup's copy runs nothing after its next await once it
// closed. So the button's copy makes every read and every save, and the popup asks it to
// (PR_READ_EVENT, PR_SAVE_EVENT), naming it as `owner`. Nothing here draws: the copies look at
// prRevision on their timers.

import { exec } from "herdr";
import { readPrs, keepPrs, prsDue, PR_LIST_STUCK_MS } from "../../../core/app/pr-read.js";
import { prModel, pruneHidden } from "../../../core/domain/pr-list.js";
import { readAppSettings, changeAppSetting } from "../../out/app-files.js";
import { NO_LIST, PR_LIST_KEY, takePrList, dropHidden } from "../logic/pr-rows.js";

// The bus events a popup sends the copy whose bus id is `owner`: read everything again, and save
// what changed.
export const PR_READ_EVENT = "pr-read";
export const PR_SAVE_EVENT = "pr-save";

const START = {
  kept: null, // keepPrs' result
  at: null, // when a read last brought pull requests in
  full: false, // a read that asked for the team requests and bots has answered
  busy: null, // the read going: { turn, since, full }
  asked: 0, taken: 0, // reads started, and the newest one whose answer was taken
  saved: NO_LIST, // the choices last read from the settings file or written to it
  looked: false, // the settings file has answered once
  looks: 0, lookTaken: 0, // as asked and taken, for the settings file; a save counts as both
  changes: [], // choices not saved yet ((list) => list, pr-rows.js), in the order made
  saving: null, // when the save going started
  revision: 0,
};
let state = { ...START };
// For tests: the state of an app just started.
export const forgetPrState = () => { state = { ...START }; };

const changed = () => { state.revision++; };

// prRevision() → a number that is another one once anything here changed.
export const prRevision = () => state.revision;
// prChoices() → { hidden, folded, account }, the changes not saved yet over what was saved.
export const prChoices = () => state.changes.reduce((list, change) => change(list), state.saved);
// choicesKnown() → whether what was hidden is known, so a number can be trusted.
export const choicesKnown = () => state.looked;
// prPartial() → whether no read has asked for the team requests and bots yet.
export const prPartial = () => !state.full;
// prUnread() → whether no read has answered yet.
export const prUnread = () => state.kept === null;
// prReadAt() → when an account last answered a read, ms, or null: a failed read shows what one
// before it brought.
export const prReadAt = () => state.at;

const alive = (since, now) => since !== null && now - since < PR_LIST_STUCK_MS;
// readingAll(now) → whether a read of everything is going.
export const readingAll = (now) => Boolean(state.busy?.full) && alive(state.busy.since, now);

// prModelNow(now, account) → prModel of what is kept; account: the login shown, or null for all.
export const prModelNow = (now, account = null) => prModel(state.kept, { hidden: prChoices().hidden, account, now });

// prReadDue(now) → whether the button's timer should read now (prsDue).
export const prReadDue = (now) => prsDue(state.kept, now, state.busy?.since ?? null);

// readPrList({ full, now }) → reads the pull requests and takes the answer, unless a read started
// later was taken before it. A read already going is not waited for: one whose copy closed never
// answers.
export async function readPrList({ full = false, now = Date.now } = {}) {
  const turn = ++state.asked;
  state.busy = { turn, since: now(), full };
  changed();
  const read = await readPrs({ exec, now }, { full });
  if (state.busy?.turn === turn) state.busy = null;
  changed();
  if (turn < state.taken) return;
  state.taken = turn;
  state.kept = keepPrs(state.kept, read);
  if (read.kind === "read") {
    if (read.accounts.some((one) => one.ok)) state.at = read.at;
    if (full) state.full = true;
  }
  // What changed or closed since it was hidden is let go of here, and saved with the next save.
  const { hidden } = prChoices(), gone = state.looked ? dropHidden(hidden, pruneHidden(hidden, state.kept)) : null;
  if (gone) state.changes = [...state.changes, gone];
}

// loadPrChoices() → reads the settings file and takes its choices. A file that can't be read
// leaves the ones there are.
export async function loadPrChoices() {
  const look = ++state.looks;
  const read = await readAppSettings();
  if (look < state.lookTaken) return;
  state.lookTaken = look;
  if (read.state === "ok") state.saved = takePrList(read.value[PR_LIST_KEY]);
  state.looked = true;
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
// saved. One save at a time: the one going takes the changes made meanwhile too.
export async function savePrChoices(now = Date.now) {
  if (!prUnsaved() || alive(state.saving, now())) return null;
  const since = now();
  state.saving = since;
  let failed = null;
  while (prUnsaved() && state.saving === since) {
    const sent = state.changes;
    let written = null;
    const r = await changeAppSetting(PR_LIST_KEY, (value) => {
      written = sent.reduce((list, change) => change(list), takePrList(value));
      return written;
    });
    state.changes = state.changes.filter((one) => !sent.includes(one));
    if (r.ok) {
      state.lookTaken = ++state.looks;
      state.saved = written;
      state.looked = true;
    } else failed = { msg: r.msg ?? null, err: r.err };
    changed();
  }
  if (state.saving === since) state.saving = null;
  return failed;
}
