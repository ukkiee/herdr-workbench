// The handoff from open-beside.js to a viewer that is already showing. No Herdr imports, so it runs
// under `node --test`.
//
// open-beside.js writes REQUEST_FILE into the data folder, {"id": "...", "file": "/abs/path",
// "at": <unix seconds>, "space": "<space value>", "conversation": "<pane id>", "tab": "<tab id>",
// "how": "preview", "line": 42, "column": 7, "remember": true}, and sends
// `<installed name>.show`. The viewer that takes the request creates answerFile(id) there. It
// waits about 0.4 s for that file and opens a viewer popup when it does not appear, because
// the command only reaches viewers that are showing (open-file.js). A cmd-click and the path
// picker both send it.
// The conversation is the pane the file was opened from (sent-conversation.js). A request
// without one is taken all the same. `remember` says whether the viewer keeps it as its tab's
// sent conversation: the Files panel opens a file from no conversation and leaves that memory
// as it is. `how`, `line` and `column` are the opening (openingOf): the editor pane's
// preview tab or a tab of its own, and where the cursor goes.
//
// The space value (machine.js) says whose file it is: only a viewer of that space takes it.
// A side without one is on this Mac, so it matches the other side only while that is on
// this Mac too, and a space spaces() does not list may be another machine's: a request for one
// is left by every viewer but that space's own.
// The tab is the Herdr tab the file was opened from, the conversation's or, from a layout's
// terminal block (in no tab panes() lists), the one shown at the click: every showing viewer
// hears the command, and the one shown may be another tab's by the time the request is written.
// Only a viewer whose shown Herdr tab is that one takes it. A request with no tab is for any
// viewer.

import { machineOf } from "./machine.js";

export const REQUEST_FILE = "request.json";

// The id becomes part of a file name, so it may not carry a path.
const ID = /^[A-Za-z0-9_-]+$/;

// open-beside.js stops waiting after about 0.4 s. A request older than this was left by an asker
// that has already opened the file some other way.
const MAX_AGE_SECONDS = 5;

// How a request opens its file in the editor pane (editor-tabs.js): "preview" in the preview
// tab (a press in Files, a cmd-click, cmd-o), "pin" in a tab of its own (a double press, Open
// Beside).
export const OPEN_HOWS = ["preview", "pin"];

const place = (value) => value === undefined || value === null || (Number.isInteger(value) && value >= 1);

// The opening of a file as { how, line, column }: how one of OPEN_HOWS; line the 1-based line
// the cursor goes to, or null (none: where it was); column the 1-based column on it, or null
// (the line's start), and null without a line. Throws for anything else, so the writer and the
// reader of a request refuse the same openings, before anything is written or opened.
export function openingOf({ how, line = null, column = null } = {}) {
  if (!OPEN_HOWS.includes(how)) throw new Error(`unknown opening ${JSON.stringify(how)}`);
  if (!place(line) || !place(column)) throw new Error(`no line and column ${JSON.stringify([line, column])}`);
  if ((line ?? null) === null && (column ?? null) !== null) throw new Error("a column without a line");
  return { how, line: line ?? null, column: column ?? null };
}

export function answerFile(id) {
  return `answer-${id}`;
}

// Run as `sh -c CLEAR_ANSWERS sh <folder>` before a request. Answers are left behind so a
// second viewer cannot take a request twice; a minute is long past MAX_AGE_SECONDS, so the
// older ones go. It always exits 0: a file it could not remove is tried again next time.
export const CLEAR_ANSWERS = 'find "$1" -maxdepth 1 -type f -name "answer-*" -mmin +1 -exec rm -f {} + 2>/dev/null; exit 0';

// Whether a request for the space value `asked` is for the viewer of the space value `own`.
// Either may be null. `spaces` is Herdr's spaces(). A space not listed (machine.js `unlisted`)
// may be another machine's: a viewer of one not listed yet leaves a request for this Mac, and a
// viewer on this Mac leaves a request for one that left the list after it was sent, whose file
// of that path would be this Mac's.
function forViewer(asked, own, spaces) {
  if (asked && own) return asked === own;
  const where = machineOf({ space: asked ?? own }, spaces);
  if (where.unlisted) return false;
  return !where.remote;
}

// `text` is what reading REQUEST_FILE gave (null when it is not there). `answered` is the id
// this viewer took last, `now` the time in milliseconds, `space` the viewer's space value
// (null without one), `spaces` Herdr's spaces(), `tab` the Herdr tab shown (focused().tab,
// null when none is).
// Returns { id, file, conversation, how, line, column, remember } for a request to take
// (conversation null when it names none), or null: also for an opening openingOf refuses, a
// `remember` that is no boolean, a tab that is no string, and another tab's request.
export function requestFrom(text, { answered, now, space = null, spaces = [], tab = null }) {
  if (typeof text !== "string") return null;
  let request;
  try {
    request = JSON.parse(text);
  } catch {
    return null;
  }
  if (!request || typeof request !== "object") return null;
  const { id, file, at } = request;
  if (typeof id !== "string" || !ID.test(id)) return null;
  if (typeof file !== "string" || !file.startsWith("/")) return null;
  if (typeof at !== "number" || Math.abs(now / 1000 - at) > MAX_AGE_SECONDS) return null;
  if (id === answered) return null;
  const asked = request.space ?? null;
  if (asked !== null && typeof asked !== "string") return null;
  if (!forViewer(asked || null, space || null, spaces)) return null;
  const target = request.tab ?? null;
  if (target !== null && typeof target !== "string") return null;
  if (target && target !== tab) return null;
  if (typeof request.remember !== "boolean") return null;
  let opening;
  try {
    opening = openingOf({ how: request.how, line: request.line, column: request.column });
  } catch {
    return null;
  }
  const conversation = typeof request.conversation === "string" && request.conversation ? request.conversation : null;
  return { id, file, conversation, ...opening, remember: request.remember };
}

// Takes the waiting request, if there is one for this viewer. `files` is the data folder's
// access: read(path) gives the text or null, create(path, text) makes a new file and rejects
// when the name is taken. Creating the answer is what takes the request, so of several
// viewers woken by one command only the first gets it, and none gets it once open-beside.js
// has given up and taken the name itself.
// `space`, `spaces` and `tab` are as for requestFrom.
// Returns requestFrom's answer, or null.
export async function takeRequest(files, { folder, answered, now, space, spaces, tab }) {
  let text;
  try {
    text = await files.read(`${folder}/${REQUEST_FILE}`);
  } catch {
    return null;
  }
  const request = requestFrom(text, { answered, now, space, spaces, tab });
  if (!request) return null;
  try {
    await files.create(`${folder}/${answerFile(request.id)}`, `${request.id}\n`);
  } catch {
    return null;
  }
  return request;
}
