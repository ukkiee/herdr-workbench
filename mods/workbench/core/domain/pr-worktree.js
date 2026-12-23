// Which worktree a pull request's branch is checked out in, among the repositories the terminals'
// folders are in (worktree-places.js reads them), and where going to its work leads. Pure: tested by
// pr-worktree.test.mjs, and on real repositories by worktree-places.test.mjs.
//
// A worktree is a pull request's when its local branch has the name of the pull request's branch and one of
// its repository's remotes is the repository that branch is in; a branch that tracks its own name is
// of that remote alone. The upstream by itself never decides: a branch made from origin/develop
// tracks it, and would pass for the work of develop's own pull request.

const text = (value) => (typeof value === "string" && value ? value : null);
const same = (a, b) => (a ?? null) === (b ?? null);
// GitHub's names ignore case.
const sameRepository = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

// The machine in a terminal's address ("<machine>/<id>"), null for this computer.
const machineOf = (address) => (address.includes("/") ? address.slice(0, address.indexOf("/")) : null);

// spaceTerminals({ terminals, panes, spaces }) → [{ address, on, folder }]: the live terminals the
// spaces show, those of the space in front first, then in the order of the spaces and their tabs.
// Each is where its foreground program is, else in the terminal's own folder. The arguments are what
// Herdr's calls of those names give.
export function spaceTerminals({ terminals, panes, spaces } = {}) {
  const found = [], byAddress = new Map((terminals ?? []).filter((one) => text(one?.address)).map((one) => [one.address, one]));
  for (const space of [...(spaces ?? [])].sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)))) {
    for (const tab of space.tabs ?? []) {
      for (const pane of (panes ?? []).filter((one) => one.tab === tab.id)) {
        const terminal = byAddress.get(pane.terminal), folder = text(terminal?.foreground?.cwd) ?? text(terminal?.cwd);
        if (folder && terminal.state !== "finished") found.push({ address: terminal.address, on: machineOf(terminal.address), folder });
      }
    }
  }
  return found;
}

// foldersOf({ focus, terminals }) → [{ on, folders }]: what to read on each machine, each folder once.
//   focus: { folder, on }, the folder the VCS widget follows, or null; terminals: spaceTerminals'.
export function foldersOf({ focus, terminals }) {
  const machines = new Map();
  for (const { on, folder } of [...(focus?.folder ? [focus] : []), ...terminals]) {
    const key = on ?? null;
    if (!machines.has(key)) machines.set(key, new Set());
    machines.get(key).add(folder);
  }
  return [...machines].map(([on, folders]) => ({ on, folders: [...folders] }));
}

const entryOf = (answer, folder) => answer.folders.find((one) => one.folder === folder) ?? null;

// placesOf({ focus, terminals, answers }) → [{ on, root, current, remotes, worktrees }], one a repository
//   answers: [{ on, answer }], readPlaces' answer of each machine; one that failed brings none.
//   current: the focus is in it. root: a checkout of it, the focus's own when current.
//   worktrees: [{ on, path, branch, upstream, current, held }]. current: the focus is in this one;
//   held: a terminal is.
export function placesOf({ focus, terminals, answers }) {
  return answers.filter(({ answer }) => answer.ok).flatMap(({ on, answer }) => {
    const here = focus?.folder && same(focus.on, on) ? entryOf(answer, focus.folder) : null;
    const tops = new Set(terminals.filter((one) => same(one.on, on)).map((one) => entryOf(answer, one.folder)?.top).filter(Boolean));
    return answer.repos.map((repo) => {
      const current = here !== null && here.common === repo.common;
      return {
        on: on ?? null, root: (current && here.top) || repo.root, current, remotes: repo.remotes,
        worktrees: repo.worktrees.map((one) => ({ ...one, on: on ?? null, current: current && one.path === here.top, held: tops.has(one.path) })),
      };
    });
  });
}

const headRemote = (repo, headRepo) => repo.remotes.find((one) => sameRepository(one.repo, headRepo)) ?? null;
const fits = ({ branch, headRepo }, repo, worktree) => worktree.branch === branch && headRemote(repo, headRepo) !== null
  && (worktree.upstream?.branch !== branch || sameRepository(worktree.upstream.repo, headRepo));

// The first of list with the most of the marks, an earlier mark before any later one.
const best = (list, ...marks) => marks.reduce((left, mark) => { const some = left.filter(mark); return some.length ? some : left; }, list)[0] ?? null;

// worktreeOf(pr, places) → the worktree the pull request's branch is checked out in, or null: of
// several the one the focus is in, else one with a terminal, else one on this computer.
//   pr: { branch, headRepo } (pr-read.js)
export const worktreeOf = (pr, places) => best(places.flatMap((repo) => repo.worktrees.filter((one) => fits(pr, repo, one))),
  (one) => one.current, (one) => one.held, (one) => one.on === null);

// homeOf(pr, places) → { root, on, remote }: the repository a worktree of the pull request's branch can be
// made in, and its remote that has the branch, or null. The focus's before the others, then one on this computer.
// None for a fork's pull request.
export function homeOf(pr, places) {
  if (pr.fork) return null;
  const repo = best(places.filter((one) => one.root !== null && headRemote(one, pr.headRepo)), (one) => one.current, (one) => one.on === null);
  return repo && { root: repo.root, on: repo.on, remote: headRemote(repo, pr.headRepo).name };
}

// judgeWork(answer, { on, path, branch, headRepo }, terminals) → where going to that worktree leads:
//   { kind: "terminal", address } | { kind: "new" }: its first terminal, or none there, so a new space
//   { kind: "gone" }: its folder isn't there
//   { kind: "moved" }: it is no longer that repository's worktree on that branch
//   { kind: "unread" }: git couldn't tell
// answer: a good readPlaces of its folder and the terminals', made after the person asked.
export function judgeWork(answer, { on, path, branch, headRepo }, terminals) {
  const entry = entryOf(answer, path);
  if (entry?.gone) return { kind: "gone" };
  const repo = answer.repos.find((one) => one.common === entry?.common);
  if (entry?.common && !repo) return { kind: "unread" };
  if (!repo?.worktrees.some((one) => one.path === path && fits({ branch, headRepo }, repo, one))) return { kind: "moved" };
  const there = terminals.find((one) => same(one.on, on) && entryOf(answer, one.folder)?.top === path);
  return there ? { kind: "terminal", address: there.address } : { kind: "new" };
}
