// Show History on a file: the Log panel of the window that asked filters its Commit list to
// that file. panel-requests.js requestLogPath sends the request, view-log.js event takes it;
// both ends' rules are here, without Herdr, so node tests them (log-path.test.mjs).
//
// The request is an event on the bus (panel-requests.js broadcast): { type: "log-path", key, root,
// on, path, space, until }. key: tells this request from every other; root, on: the repository the
// file is in; path: the file's absolute path; space: the active space of the window that asked, so
// only that window's Log panel takes it; until: the time in ms after which no Log panel takes it.
//
// A Log panel the sender's show brings up for the first time starts after the event was posted:
// it finds the request as left-request.js says, and "log-path-taken" tells it was acted on.

import { repoPath } from "../../../core/app/git-log-filter.js";
import { takenAlready } from "./left-request.js";

export const LOG_PATH = "log-path";

// How long a request waits to be taken. A hidden copy takes events only once it shows again,
// and the sender shows the Git panel first, so its Log panel takes the request at once; one
// left unseen (no Log panel in the layout, or hidden again before it drew) would otherwise set
// a filter long after the person asked, when they show the panel themselves.
export const LOG_PATH_MS = 10000;

// logPathRequest({ root, on, path }, { space, now, key }) → { ok: true, event } | { ok: false, reason }
//   The event to send. reason: repoPath's ("invalid", "outside"): nothing is to be sent.
//   now: the time in ms; key: a string no other request has.
export function logPathRequest({ root, on = null, path } = {}, { space = null, now, key }) {
  const r = repoPath(root, path);
  if (!r.ok) return r;
  return { ok: true, event: { type: LOG_PATH, key, root, on: on ?? null, path, space: space ?? null, until: now + LOG_PATH_MS } };
}

// logPathAction(e, here) → what one copy does with an event:
//   { act: "ignore" }           not this copy's: another event, a Log tab, another window's
//                               Log panel, a request past its time, or the one it acted on last
//   { act: "wait" }             the panel hasn't found what it shows yet: ask again once it has
//   { act: "other" }            it shows another repository (another machine's with the same
//                               root too) or none: tell the person, filter nothing
//   { act: "refused", reason }  the path is not in the repository (repoPath's reason)
//   { act: "apply", path }      the Path filter becomes `path`, from the root ("" for the root:
//                               no Path filter)
// here: { fixed: whether the copy is a Log tab, space: its window's active space, now: the time
//   in ms the event was taken, repo: { root, on } it shows or null, known: whether its search
//   for the folder it follows has ended, sameRepo(a, b): lock.js sameRepo, passed in because
//   this folder doesn't import adapters/out, taken: the key of the request it acted on last, or
//   null }
export function logPathAction(e, { fixed, space, now, repo, known, sameRepo, taken = null }) {
  if (e?.type !== LOG_PATH || fixed || (e.space ?? null) !== (space ?? null) || !(now <= e.until)) return { act: "ignore" };
  if (takenAlready(e, taken)) return { act: "ignore" };
  if (!repo && !known) return { act: "wait" };
  if (!sameRepo({ root: e.root, on: e.on ?? null }, repo)) return { act: "other" };
  const r = repoPath(repo.root, e.path);
  return r.ok ? { act: "apply", path: r.path } : { act: "refused", reason: r.reason };
}

// withPath(values, path) → the filter row's values (log-filters.js) with `path` as the Path
// filter in place of any set before, and every other filter as it was.
export function withPath(values, path) {
  return { ...values, path };
}
