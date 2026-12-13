// The cmd-click handler (mod.json link_handlers). A click on a path the viewer can show opens
// it in the preview tab of the editor pane of the clicked conversation's tab, with the cursor on
// the line and column after the path ("src/app.ts:42:7"), else in a viewer popup, as a pick in
// the path picker does (open-beside.js). Anything else, and a popup Herdr refuses,
// passes on: to a later link handler, else on this Mac to Herdr's usual opener, the file's
// default app, for a path Herdr resolved. A click nothing else will open gets a notification
// saying why. link-target.js decides; this file asks Herdr.
import { panes, exec, machines, notify, shared, layout } from "herdr";
import { accessOf } from "./adapters/out/file-access.js";
import { readListed } from "./adapters/out/listed-extensions.js";
import { failureOf, unavailable } from "./core/ports/remote-results.js";
import { openBeside } from "./adapters/out/open-beside.js";
import { linkOpening, linkFile, clickOutcome, opensElsewhere, passNotice, wantsHome, uriHost, placeOf } from "./core/app/link-target.js";
import { readProbe, PROBE } from "./core/app/file-probe.js";
import { LANGS, translator } from "./core/i18n/i18n.js";
import { sharedKey } from "./core/ports/mod-name.js";

// A handler has no cx to sleep with, so a wait is a `sleep` run on this Mac.
const sleep = (ms) => exec("sleep", [String(ms / 1000)]).catch(() => null);

// Clicks are handled one at a time. Two at once would both write request.json for the same
// viewer, and the second write, finding the first's, would refuse and open a popup.
let queue = Promise.resolve();

export function handleLink(click) {
  const turn = queue.then(() => handle(click));
  queue = turn.catch(() => null);
  return turn;
}

async function handle({ link, source }) {
  const opening = linkOpening(source, panes());
  if (!opening || link?.kind !== "file") return "pass";
  const machine = source.machine ?? null;
  const pass = (why) => {
    if (!opensElsewhere({ link, machine, handlers: handlersNow() })) notify(passNotice({ ...why, machine }, words()));
    return "pass";
  };
  // A machine Herdr already lists as out of reach would only use up the click's 30 seconds.
  if (machine && unavailable(machines(), machine)) return pass({ reason: "unreachable" });
  let file;
  try {
    const access = accessOf(machine);
    const groups = await readListed();
    const home = wantsHome(link) ? await access.home() : null;
    const host = uriHost(link) ? await hostName(access) : null;
    const target = linkFile({ link, cwd: source.cwd, home, host, groups });
    // A file with a listed view needs only to be there; one with none, its first bytes too.
    const there = target.file ? (await access.exists([target.file])).includes(target.file) : false;
    const probe = target.reason === "unshown" ? readProbe((await access.run("sh", ["-c", PROBE, "sh", target.path])).stdout) : null;
    const outcome = clickOutcome(target, { there, probe });
    if (!outcome.file) return pass(outcome);
    file = outcome.file;
  } catch (error) {
    const failure = failureOf(error);
    return pass(failure === "unreachable" || failure === "windows" ? { reason: failure } : { reason: "failed", error });
  }
  let refusal = null;
  try {
    const opened = await openBeside({ ...opening, file, ...placeOf(link), how: "preview", kind: "link", sleep, fail: (error) => { refusal = error; } });
    return opened ? "handled" : pass({ reason: "popup", error: refusal });
  } catch (error) {
    return pass({ reason: "failed", error });
  }
}

// The layout's link handlers, or none when Herdr does not say.
function handlersNow() {
  try {
    return layout()?.link_handlers ?? null;
  } catch {
    return null;
  }
}

// The language the viewers last read (main.js keeps it in shared state), English before any
// viewer read one.
function words() {
  const remembered = shared(sharedKey("lang"));
  return translator(LANGS.includes(remembered) ? remembered : "en");
}

// The host name of the terminal's machine, which a file URI it printed names (`ls --hyperlink`).
async function hostName(access) {
  const answer = await access.run("hostname", []);
  return answer.code === 0 ? answer.stdout.trim() || null : null;
}
