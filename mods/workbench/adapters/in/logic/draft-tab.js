// What an editor pane's tab does about its draft (file-view.js, editor-pane.js), as pure
// decisions: whether a read takes the whole file again, whether the tab counts as unsaved, which
// answers the question before a close takes, when the pane hears that a look ended, and whether
// the pane's close writes the text (lastWrite, with what Landed knows).
// No Herdr imports, so it runs under `node --test`.
import { mayHoldDraft } from "../../../core/app/drafts.js";

// The states of a tab's first look for its draft (file-view.js draftState):
//   "looking"  not read yet; a tab never shown has not looked either
//   "read"     read: the draft, if any, is in the tab's edits, or known to be none
//   "unread"   the look failed, and every read of the file looks again
export const DRAFT_STATES = ["looking", "read", "unread"];

// probeFor({ opened, state, probed }) → what a read of the file is given to tell an unchanged
// file (file-view.js read): null reads the whole text. A tab still looking for its draft reads
// the whole text every time, as the draft is checked against it: an unchanged file must not
// stop the look.
export function probeFor({ opened, state, probed }) {
  return opened || state !== "read" ? null : probed;
}

// tabUnsaved({ state, edited, start, key }) → whether a tab counts as unsaved: asked about
// before a close, and kept by a preview that opens another file.
//   state: its view's DRAFT_STATES value, null for a tab with no view yet
//   edited: whether its view holds unsaved edits
//   start, key: drafts.js mayHoldDraft's, for a draft not read yet
// A tab that has read its draft is unsaved by its edits alone; one that has not, also when its
// draft may be on disk.
export function tabUnsaved({ state, edited, start, key }) {
  if (edited) return true;
  return state !== "read" && mayHoldDraft(start, key);
}

// answerable(choice, state) → whether the question's button `choice` ("save", "discard",
// "cancel") takes a press while the asked tab's view is in `state` (null: no view yet). Until
// the tab has looked for its draft only Cancel does: Save and Don't Save would act on edits not
// in the tab yet. A look that failed lets them act on the edits shown; the draft not read stays.
export function answerable(choice, state) {
  return choice === "cancel" || (state !== null && state !== "looking");
}

// lookTold(before, after) → whether the pane hears that a look for the tab's draft ended
// (editor-pane.js draftRead), the tab's DRAFT_STATES value before and after a read: the first
// look ending, read or failed, and a later look that reads the draft after one that failed. A
// question waiting on the tab closes it then when it turns out clean.
export function lookTold(before, after) {
  return before !== "read" && (before === "looking" || after === "read");
}

// What a tab knows to be its draft on disk (`value`: the { text, disk } of the last write known
// to have landed and to be the draft still, null when none is), for lastWrite. A write or a drop
// handed to the tab's line (handed) makes it unknown at once: that step may delete the write that
// landed, or put another text over it. A write that lands (landed) counts only when nothing was
// handed after it; a draft read from disk (read) counts at once.
export class Landed {
  constructor() {
    this.value = null;
    this.turn = 0;
  }

  // Says the turn of the step handed, for landed.
  handed() {
    this.value = null;
    return ++this.turn;
  }

  landed(turn, written) {
    if (turn === this.turn) this.value = written;
  }

  read(written) {
    this.turn++;
    this.value = written;
  }
}

// lastWrite({ entry, landed }) → whether a pane that closes writes the tab's edits once more
// (DraftLine last): it holds edits (`entry`, edit-state.js) whose text and disk are not those
// of the draft known to be on disk (`landed`: Landed's value, null when none is).
export function lastWrite({ entry, landed }) {
  if (!entry) return false;
  return !landed || landed.text !== entry.text || landed.disk !== entry.disk;
}
