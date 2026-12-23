// Which worktree a pull request's branch is checked out in, among the repositories the terminals'
// folders are in (worktree-places.js reads them), which agents are there, and where going to its work
// leads. Pure: tested by
// pr-worktree.test.mjs, and on real repositories by worktree-places.test.mjs.
//
// A worktree is a pull request's when its local branch has the name of the pull request's branch and one of
// its repository's remotes is the repository that branch is in; a branch that tracks its own name is
// of that remote alone. The upstream by itself never decides: a branch made from origin/develop
// tracks it, and would pass for the work of develop's own pull request.

const text = (value) => (typeof value === "string" && value ? value : null);
const same = (a, b) => (a ?? null) === (b ?? null);
// sameRepository(a, b) → whether two "owner/name" are one repository on GitHub, whose names ignore
// case; null is none.
export const sameRepository = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

// The machine in a terminal's address ("<machine>/<id>"), null for this computer.
const machineOf = (address) => (address.includes("/") ? address.slice(0, address.indexOf("/")) : null);

// Where a terminal is: its foreground program's folder, else its own; null for neither.
const folderOf = (terminal) => text(terminal?.foreground?.cwd) ?? text(terminal?.cwd);

// spaceTerminals({ terminals, panes, spaces }) → [{ address, on, folder }]: the live terminals the
// spaces show, those of the space in front first, then in the order of the spaces and their tabs.
// The arguments are what Herdr's calls of those names give.
export function spaceTerminals({ terminals, panes, spaces } = {}) {
  const found = [], byAddress = new Map((terminals ?? []).filter((one) => text(one?.address)).map((one) => [one.address, one]));
  for (const space of [...(spaces ?? [])].sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)))) {
    for (const tab of space.tabs ?? []) {
      for (const pane of (panes ?? []).filter((one) => one.tab === tab.id)) {
        const terminal = byAddress.get(pane.terminal), folder = folderOf(terminal);
        if (folder && terminal.state !== "finished") found.push({ address: terminal.address, on: machineOf(terminal.address), folder });
      }
    }
  }
  return found;
}

// An agent's states, the most urgent first, as Herdr orders a space's and a tab's.
const URGENCY = ["blocked", "done", "working", "idle"];
// What an agent no space shows reports, as a state. It has no place where the person would see that it
// finished, and the agent that started it is told: done is no news of its own, as in Herdr's sidebar.
const unseenState = (word) => (word === "error" ? "blocked" : word === "done" ? "idle" : word);

// agentTerminals({ terminals, agents }) → [{ address, on, folder, status, name }]: the live terminals that
// report a state, whether a space shows them or another agent started them out of sight, in Herdr's order.
// status: one of URGENCY; name: the program's, or null. The arguments are what Herdr's calls of those
// names give: agents() has the state of those the spaces show, where done lasts until it is looked at.
export function agentTerminals({ terminals, agents } = {}) {
  const shown = new Map((agents ?? []).map((one) => [one.address, one.status]));
  return (terminals ?? []).flatMap((one) => {
    const address = text(one?.address), folder = folderOf(one);
    if (!address || !folder || one.state === "finished") return [];
    const status = shown.has(address) ? shown.get(address) : unseenState(one.status);
    return URGENCY.includes(status) ? [{ address, on: machineOf(address), folder, status, name: text(one.program?.name) }] : [];
  });
}

// agentsIn(tree, now) → the agents in a worktree (placesOf), the most urgent first.
//   now: a Map by address of agentTerminals' as they are now. One that is no agent there any more is left out.
export const agentsIn = (tree, now) => tree.agents.map((address) => now.get(address)).filter(Boolean)
  .sort((a, b) => URGENCY.indexOf(a.status) - URGENCY.indexOf(b.status));

// foldersOf({ focus, terminals, agents }) → [{ on, folders }]: what to read on each machine, each folder once.
//   focus: { folder, on }, the folder the VCS widget follows, or null; terminals: spaceTerminals';
//   agents: agentTerminals'.
export function foldersOf({ focus, terminals, agents = [] }) {
  const machines = new Map();
  for (const { on, folder } of [...(focus?.folder ? [focus] : []), ...terminals, ...agents]) {
    const key = on ?? null;
    if (!machines.has(key)) machines.set(key, new Set());
    machines.get(key).add(folder);
  }
  return [...machines].map(([on, folders]) => ({ on, folders: [...folders] }));
}

const entryOf = (answer, folder) => answer.folders.find((one) => one.folder === folder) ?? null;

// checkoutOf(worktrees, { top, branch }) → which of a repository's listed worktrees a folder in it is
// in, or null: the one listed at its top folder, else the one on the branch its HEAD is on. git may
// list a worktree by another path than its folder has now (another case, a submodule's git folder), and a
// branch is checked out once. Case is never folded: some disks hold both names.
export function checkoutOf(worktrees, { top, branch }) {
  if (!top) return null;
  return worktrees.find((one) => one.path === top) ?? (branch ? worktrees.find((one) => one.branch === branch) : null) ?? null;
}

// placesOf({ focus, terminals, agents, answers }) → [{ on, root, current, remotes, worktrees }], one a repository
//   answers: [{ on, answer }], readPlaces' answer of each machine; one that failed brings none.
//   current: the focus is in it. root: a checkout of it, the focus's own when current.
//   worktrees: [{ on, path, branch, upstream, current, held, agents }]. current: the focus is in this one;
//   held: a terminal of a space is; agents: the addresses of the agents in it, which may be in no space.
export function placesOf({ focus, terminals, agents = [], answers }) {
  return answers.filter(({ answer }) => answer.ok).flatMap(({ on, answer }) => {
    const here = focus?.folder && same(focus.on, on) ? entryOf(answer, focus.folder) : null;
    const placed = (list) => list.filter((one) => same(one.on, on)).map(({ address, folder }) => ({ address, entry: entryOf(answer, folder) })).filter(({ entry }) => entry);
    const entries = placed(terminals), agentEntries = placed(agents);
    return answer.repos.map((repo) => {
      const current = here !== null && here.common === repo.common, at = current ? checkoutOf(repo.worktrees, here) : null;
      const inRepo = (list) => list.filter(({ entry }) => entry.common === repo.common).map(({ address, entry }) => ({ address, tree: checkoutOf(repo.worktrees, entry) }));
      const held = new Set(inRepo(entries).map(({ tree }) => tree)), there = inRepo(agentEntries);
      return {
        on: on ?? null, root: (current && here.top) || repo.root, current, remotes: repo.remotes,
        worktrees: repo.worktrees.map((one) => ({ ...one, on: on ?? null, current: one === at, held: held.has(one), agents: there.filter(({ tree }) => tree === one).map(({ address }) => address) })),
      };
    });
  });
}

const headRemote = (repo, headRepo) => repo.remotes.find((one) => sameRepository(one.repo, headRepo)) ?? null;
// at: a worktree or a folder's own answer, either with { branch, upstream }.
const fits = ({ branch, headRepo }, repo, at) => at.branch === branch && headRemote(repo, headRepo) !== null
  && (at.upstream?.branch !== branch || sameRepository(at.upstream.repo, headRepo));

// The first of list with the most of the marks, an earlier mark before any later one.
const best = (list, ...marks) => marks.reduce((left, mark) => { const some = left.filter(mark); return some.length ? some : left; }, list)[0] ?? null;

// treesByBranch(places) → a Map by branch name of [{ repo, tree }], in the order of places: for a caller
// that looks for many pull requests' worktrees.
export function treesByBranch(places) {
  const trees = new Map();
  for (const repo of places) {
    for (const tree of repo.worktrees) {
      const { branch } = tree;
      if (!trees.has(branch)) trees.set(branch, []);
      trees.get(branch).push({ repo, tree });
    }
  }
  return trees;
}

// worktreeOf(pr, places, trees?) → the worktree the pull request's branch is checked out in, or null: of
// several the one the focus is in, else one with a terminal, else one on this computer.
//   pr: { branch, headRepo } (pr-read.js); trees: treesByBranch(places)
export const worktreeOf = (pr, places, trees = treesByBranch(places)) => best(
  (trees.get(pr.branch) ?? []).filter(({ repo, tree }) => fits(pr, repo, tree)).map(({ tree }) => tree),
  (one) => one.current, (one) => one.held, (one) => one.on === null);

// homeOf(pr, places) → { root, on, remote }: the repository a worktree of the pull request's branch can
// be made in, and its remote that has the branch, or null. The focus's before the others, then one on
// this computer. None for a fork's pull request.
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
// answer: a good readPlaces of its folder and the terminals', made after the person asked. Only what git
// says in the folder itself counts, not where the repository lists its worktrees: another one may
// stand at the listed path. A terminal is there when its folder has the same top folder.
export function judgeWork(answer, { on, path, branch, headRepo }, terminals) {
  const entry = entryOf(answer, path);
  if (entry?.gone) return { kind: "gone" };
  const repo = answer.repos.find((one) => one.common === entry?.common);
  if (entry?.common && (!repo || entry.unread)) return { kind: "unread" };
  if (!repo || entry.top === null || !fits({ branch, headRepo }, repo, entry)) return { kind: "moved" };
  const there = terminals.find((one) => same(one.on, on) && entryOf(answer, one.folder)?.top === entry.top);
  return there ? { kind: "terminal", address: there.address } : { kind: "new" };
}
