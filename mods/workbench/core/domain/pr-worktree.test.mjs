// bun pr-worktree.test.mjs: which terminals count and in which order, and which of several worktrees
// or repositories a pull request's work is, and which agents are in a worktree (pr-worktree.js), on hand-made
// reads (no app needed).
// How a worktree fits a pull request is checked on real repositories (worktree-places.test.mjs).
import assert from "node:assert/strict";
import { spaceTerminals, agentTerminals, agentsIn, foldersOf, placesOf, worktreeOf, homeOf } from "./pr-worktree.js";

const WORKSPACE = {
  terminals: [
    { address: "a", cwd: "/w/a", foreground: { cwd: "/w/run" }, state: "live" },
    { address: "b", cwd: "/w/b", foreground: null, state: "live" },
    { address: "loose", cwd: "/w/loose", state: "live" },
    { address: "done", cwd: "/w/done", state: "finished" },
    { address: "far/c", cwd: "/w/c", state: "live" },
    { address: "none", cwd: null, state: "live" },
    { address: "d", cwd: "/w/d", state: "live" },
  ],
  panes: [
    { pane: "p1", terminal: "a", tab: "t1" }, { pane: "p2", terminal: "done", tab: "t1" }, { pane: "p3", terminal: "far/c", tab: "t3" },
    { pane: "p4", terminal: null, mod: "workbench", tab: "t2" }, { pane: "p5", terminal: "b", tab: "t2" }, { pane: "p6", terminal: "none", tab: "t2" }, { pane: "p7", terminal: "d", tab: "t0" },
  ],
  spaces: [
    { id: "s1", active: false, tabs: [{ id: "t0" }, { id: "t1" }] }, { id: "s2", active: true, tabs: [{ id: "t2" }] }, { id: "s3", active: false, tabs: [{ id: "t3" }] },
  ],
};

// The live terminals of the spaces, those of the shown one first, then as Herdr orders its spaces and
// tabs. A terminal is where its foreground program is, else in its own folder.
assert.deepEqual(spaceTerminals(WORKSPACE), [
  { address: "b", on: null, folder: "/w/b" }, { address: "d", on: null, folder: "/w/d" }, { address: "a", on: null, folder: "/w/run" }, { address: "far/c", on: "far", folder: "/w/c" },
]);
assert.deepEqual(spaceTerminals({ terminals: null, panes: null, spaces: null }), []);

// The folders to read, each once on its machine, with the one followed.
assert.deepEqual(foldersOf({ focus: { folder: "/w/focus", on: null }, terminals: spaceTerminals(WORKSPACE) }), [
  { on: null, folders: ["/w/focus", "/w/b", "/w/d", "/w/run"] }, { on: "far", folders: ["/w/c"] },
]);
assert.deepEqual(foldersOf({ focus: { folder: null, on: null }, terminals: [] }), []);

// The agents: the live terminals that report a state, on whatever machine and shown in a space or not. One the
// spaces show has the state agents() gives it; another its own report, where an error needs the person and one
// that finished has told the agent that started it.
{
  const program = { key: "claude", name: "Claude Code", agent: true };
  const one = (address, status, rest = {}) => ({ address, cwd: `/w/${address}`, state: "live", status, program, ...rest });
  const terminals = [
    one("shown", "idle", { foreground: { cwd: "/w/run" } }), one("shown-error", "error"), one("shell", null, { program: { key: "shell", name: "zsh", agent: false } }),
    one("w", "working"), one("e", "error"), one("d", "done"), one("b", "blocked"), one("far/i", "idle", { cwd: "/w/i", program: null }),
    one("over", "working", { state: "finished" }), one("other", "paused"), one("nowhere", "working", { cwd: null }),
  ];
  const got = agentTerminals({ terminals, agents: [{ address: "shown", status: "done" }, { address: "shown-error", status: "blocked" }, { address: "over", status: "idle" }] });
  assert.deepEqual(got.map(({ address, status }) => [address, status]), [
    ["shown", "done"], ["shown-error", "blocked"], ["w", "working"], ["e", "blocked"], ["d", "idle"], ["b", "blocked"], ["far/i", "idle"],
  ]);
  assert.deepEqual([got[0], got.at(-1)], [
    { address: "shown", on: null, folder: "/w/run", status: "done", name: "Claude Code" }, { address: "far/i", on: "far", folder: "/w/i", status: "idle", name: null },
  ]);
  assert.deepEqual(agentTerminals({ terminals: null, agents: null }), []);
}

const repo = (root, worktrees, remotes = [{ name: "origin", repo: "octo-org/demo" }]) => ({ common: `${root}/.git`, root, remotes, worktrees: worktrees.map((path) => ({ path, branch: "fix/1", upstream: null })) });
const answerOf = (...repos) => ({
  ok: true, repos,
  folders: repos.flatMap((one) => [{ folder: one.root, gone: false, common: one.common, top: one.root }, ...one.worktrees.map(({ path }) => ({ folder: `${path}/src`, gone: false, common: one.common, top: path }))]),
});
const PR = { branch: "fix/1", headRepo: "octo-org/demo", fork: false };
const near = answerOf(repo("/n/one", ["/n/one-a", "/n/one-b"])), far = answerOf(repo("/n/one", ["/n/one-a"]));

// Several worktrees of one branch: the followed one, else one a terminal is in, else this computer's.
{
  const at = (focus, terminals, answers = [{ on: "far", answer: far }, { on: null, answer: near }]) => {
    const got = worktreeOf(PR, placesOf({ focus, terminals, answers }));
    return [got.on, got.path, got.current, got.held];
  };
  const term = (folder, on = null) => ({ address: "t", on, folder });
  assert.deepEqual(at(null, []), [null, "/n/one-a", false, false]);
  assert.deepEqual(at(null, [term("/n/one-b/src")]), [null, "/n/one-b", false, true]);
  assert.deepEqual(at(null, [term("/n/one-a/src", "far")]), ["far", "/n/one-a", false, true], "a terminal comes before this computer");
  assert.deepEqual(at({ folder: "/n/one-b/src", on: null }, [term("/n/one-a/src")]), [null, "/n/one-b", true, false]);
  assert.deepEqual(at({ folder: "/n/one-a/src", on: "far" }, [term("/n/one-a/src")]), ["far", "/n/one-a", true, false], "the same path on another machine is another folder");
}

// The agents in each worktree, also in a folder under it and in no space. They say nothing of where a space's
// terminal is (held), so they don't change which of several worktrees is the pull request's.
{
  const agent = (address, folder, on = null) => ({ address, on, folder, status: "working", name: "Codex" });
  const agents = [agent("a1", "/n/one-b/src"), agent("a2", "/n/one-b/src"), agent("away", "/n/one-b"), agent("far/a3", "/n/one-a/src", "far"), agent("root", "/n/one")];
  const answers = [{ on: null, answer: near }, { on: "far", answer: far }];
  const places = placesOf({ focus: null, terminals: [{ address: "a1", on: null, folder: "/n/one-b/src" }], agents, answers });
  assert.deepEqual(places.flatMap((one) => one.worktrees.map(({ on, path, held, agents }) => [on, path, held, agents])), [
    [null, "/n/one-a", false, []], [null, "/n/one-b", true, ["a1", "a2"]], ["far", "/n/one-a", false, ["far/a3"]],
  ]);
  const unseen = placesOf({ focus: null, terminals: [], agents, answers });
  assert.deepEqual([worktreeOf(PR, unseen).path, worktreeOf(PR, unseen).held], ["/n/one-a", false]);
  assert.deepEqual(foldersOf({ focus: null, terminals: [{ address: "a1", on: null, folder: "/n/one-b/src" }], agents }), [
    { on: null, folders: ["/n/one-b/src", "/n/one-b", "/n/one"] }, { on: "far", folders: ["/n/one-a/src"] },
  ]);
}

// A worktree's agents as they are now, the most urgent first and those alike as the worktree lists them. One
// that is no agent any more is left out.
{
  const now = new Map(Object.entries({ i: "idle", w: "working", d: "done", b: "blocked", w2: "working" }).map(([address, status]) => [address, { address, status, name: null }]));
  const states = (...agents) => agentsIn({ agents }, now).map((one) => one.address);
  assert.deepEqual(states(), []);
  assert.deepEqual(states("i"), ["i"]);
  assert.deepEqual(states("i", "w2", "w", "d", "b", "gone"), ["b", "d", "w2", "w", "i"]);
}

// Where to make a worktree: the followed repository, else one on this computer, by the remote that is
// the branch's own repository. Never for a fork's, nor where no remote is that repository.
{
  const both = [{ name: "mirror", repo: null }, { name: "upstream", repo: "Octo-Org/Demo" }];
  const answers = [{ on: "far", answer: answerOf(repo("/f/one", [], both)) }, { on: null, answer: answerOf(repo("/n/one", [], both), repo("/n/two", [])) }];
  const home = (focus, pr = PR) => homeOf(pr, placesOf({ focus, terminals: [], answers }));
  assert.deepEqual(home(null), { root: "/n/one", on: null, remote: "upstream" });
  assert.deepEqual(home({ folder: "/n/two", on: null }), { root: "/n/two", on: null, remote: "origin" });
  assert.deepEqual(home({ folder: "/f/one", on: "far" }), { root: "/f/one", on: "far", remote: "upstream" });
  assert.equal(home(null, { ...PR, fork: true }), null);
  assert.equal(home(null, { ...PR, headRepo: "octo-org/else" }), null);
  assert.equal(home(null, { ...PR, headRepo: null }), null);
}

// A machine that couldn't be read, and one that hasn't answered yet, hold nothing back from the others.
{
  const places = placesOf({ focus: null, terminals: [], answers: [{ on: "far", answer: { ok: false, err: "no answer" } }, { on: null, answer: near }] });
  assert.equal(worktreeOf(PR, places).path, "/n/one-a");
  assert.equal(worktreeOf(PR, placesOf({ focus: null, terminals: [], answers: [] })), null);
}

console.log("ok");
