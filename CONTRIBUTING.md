# Contributing to Workbench

**English** | [한국어](CONTRIBUTING.ko.md)

Bug reports, ideas and pull requests are welcome. Write issues and pull requests in English
or Korean.

- A security problem doesn't go in a public issue: [SECURITY.md](SECURITY.md) says how to
  report it privately.
- Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **A big change starts with an issue.** For a new screen, a new git operation, a new kind of
  file to show or a change to how something works, open a feature request first, so the idea is
  agreed on before you write the code. A small fix can go straight to a pull request.
- **Keep a pull request small**: one change, with its tests and docs.

## Set up

You need:

- the [Herdr](https://herdr.dev) desktop app, 0.1.19 or later, to try the mod, with
  `herdr-app` on your `PATH`;
- `node`, which runs `install.mjs`;
- `git` 2.37 or later;
- `bun`, which runs the tests and the lint.

Then run `bun install` once in your clone. It installs oxlint, the repository's only
dependency (a dev one).

## How the code is laid out

- **Two mods, plain JS**, under `mods/`: `workbench`, the Git screens and the editor pane, and
  `workbench-commit`, the launcher `cmd-k` opens. No dependencies and no build step. Mod files
  are `.js`, as Herdr loads them; scripts and tests are `.mjs`. Herdr runs the mods in QuickJS,
  which lacks some of what bun and node have. The lint blocks the globals `setTimeout`,
  `setInterval`, `Intl`, `navigator` and `process`, and `Promise.race`, in both mods' `.js`
  files. Tests run in bun or node and are outside these limits.
- **Ports and adapters.** In `mods/workbench/`, `core/` (`domain/`, `app/`, `ports/`, `i18n/`)
  holds the git logic and the viewer's decisions, `adapters/in/` the screens (`panels/`,
  `tabs/`, `dialogs/`, `viewer/`, `picker/`, `shared/`, and `logic/` for their pure
  calculations) and `adapters/out/` the git runner, file access, the opening request, the shell
  pane and the other I/O; `main.js`, `link.js`, `mod.json`, `extensions.json` and `icons/` stay
  at the mod root. Imports go `adapters/in` → `core` ← `adapters/out`: the lint fails a
  `core/` import of `herdr`, `gpui-*` or `adapters/`, an import of a root file, and any import
  cycle. Screens may import out adapters directly; of `adapters/in/logic/`, only
  `shared-text.js` and `vcs-ops.js` may.
- **The launcher** keeps its modules at its own root, each test beside its module.
- **Folder rules the lint can't see** are checked by `tools/mod-folders.test.mjs`: it fails
  a module outside the allowed folders, a test away from its module and a relative import
  that names no file. A new folder goes in both places: an override in `.oxlintrc.json` and
  the folder list in that test.
- **The Git screens notify through `ui.js` `notify(n, t)`**, which hides a URL's credentials
  in git's words as error strips do and words the omitted line in the screen's language: the
  lint fails an import of Herdr's `notify` in the mod but in `ui.js`, the viewer's
  files in `adapters/in/viewer/`, `link.js` and `adapters/out/shell-pane.js`, and `failure-fields.test.mjs`
  a call without the `t`.
- **Decisions go in the git and pure modules** (`core/`, `adapters/in/logic/`), not in the
  screens, because what the screens look like and do has no automated tests (four tests run
  Git screen modules, each in a few set scenes: one draws the Log panel and starts the other
  panels that follow the focus under a peek, one starts the VCS widget, one runs the Git
  console, one draws the Push dialog).
- **Before writing mod code**, read Herdr's mod authoring guide, `AGENTS.md` in Herdr's app
  home (`~/.config/herdr-app`).

The docs say more:

- [`docs/design.md`](docs/design.md) (in Korean): how the mod is built, its structure, rules
  and their reasons, test boundaries and known limits.
- [`docs/herdr-mod-platform.md`](docs/herdr-mod-platform.md) (in Korean): observed limits of
  the Herdr mod platform that the design relies on.
- [`docs/adr/`](docs/adr) (in Korean): decisions that are hard to reverse.
- [`RECIPE.md`](RECIPE.md): what the build does, screen by screen, its folder rules, what to
  watch out for, and the checks to do in the app ("Done when").
- [`GLOSSARY.md`](GLOSSARY.md) (in Korean, with the English terms): the project's words. Use
  them in code and docs.
- [`docs/samples/`](docs/samples): markdown and code samples to check the viewer against by
  hand.

## Test and check

- `bun run lint`: oxlint with the rules in `.oxlintrc.json`. Warnings fail too.
- `bun tools/check.mjs`: every `*.test.mjs` in the repository, then `herdr-app check` on
  every mod under `mods/`, then the render budget (`tools/render-budget.mjs`), which fails when
  drawing a long document comes near the 50 ms Herdr allows a `render()`. The Herdr steps are
  reported as skipped when `herdr-app` isn't on your `PATH`.
- `bun run check`: the lint, then `bun tools/check.mjs`. Run it before you push.
- A test sits beside its module, `x.test.mjs` next to `x.js`. Tests come in two kinds, and
  `tools/check.mjs` runs each its own way:
  - a test that imports `node:test` uses only that API, so it runs under both `bun test` and
    `node --test`: run one with `bun test ./<file>.test.mjs` or `node --test <file>.test.mjs`,
    as a bare `bun <file>.test.mjs` stops outside the test runner;
  - any other test is a script: run it with `bun <file>.test.mjs`.
- Git logic takes `exec` as an argument. Its tests run it against a real temporary repository
  and read the repository's state back with git (the files in commits, the index, the working
  tree, refs, remotes), not which git commands ran. The exception is the rule that a bare
  `--force` is never built: its test records the arguments git runs with.
- A test that starts a program (it imports `node:child_process` or calls `Bun.spawn`) imports
  `tools/test-env.mjs` before anything else. It takes out of the test's environment the
  variables a git hook runs with that change what git does in the test's own repositories
  (`GIT_DIR`, `GIT_INDEX_FILE`, `GIT_QUARANTINE_PATH`, `GIT_AUTHOR_NAME`, `GIT_EDITOR`, …), so
  a test run from a hook writes only to its own temporary repositories and commits as its
  own author. `tools/test-env.test.mjs` fails a test that doesn't.
- A test makes its temporary folders with `tempDir(prefix)` from `tools/temp-dir.mjs`, which
  removes them when the process ends, however it ends (a failed assertion too), and opens up
  folders the test closed with `chmod`. `tools/check.mjs` runs each test file with an empty
  `TMPDIR` of its own and fails a file that leaves anything in it; `tools/temp-dir.test.mjs`
  fails a script that calls `mkdtemp` on `tmpdir()` itself.
- CI runs on every push to `main` and every pull request, on macOS: `bun install
  --frozen-lockfile` and `bun run check`, then `node layout.test.mjs` and
  `node --test install.test.mjs`: people install with `node`, so the install side has to pass
  under node too. The runner has no Herdr app, so `herdr-app check` and the render budget are
  reported as skipped there. Run them locally.

## Try it in Herdr

What the screens look like and do has no automated tests, so look at what you changed in
the app. [RECIPE.md](RECIPE.md)'s "Done when" lists what to check, and
[`docs/samples/`](docs/samples) has documents to open.

1. With Herdr running, run `node install.mjs` in your clone. It checks the Herdr version, runs
   `herdr-app check` on both mods, copies the files that differ from what is installed (leaving
   out the tests), rebuilds the `workbench` layout and switches to it. It also removes from the
   app home's `mods/workbench` any file your clone's mod doesn't hold, so edit in the clone,
   never in that folder. Run it again after each change. It stops, changing nothing, when
   `mods/workbench` in the app home is a symlink: remove the link to install a copy.
2. A cmd-click reaches the mod only in a personal layout, such as `workbench`. A layout Herdr
   ships (`main`, `terminals`, `win98`) has to be cloned first:
   `herdr-app do layout.clone --name <name>` makes `<name>-copy` and switches to it.
3. `herdr-app check mods/workbench` and `herdr-app check mods/workbench-commit` load a mod in
   Herdr's own script engine and report what node can't catch, such as a missing `herdr` or
   `gpui-*` export or a bad `mod.json`. `herdr-app status` shows what the window shows, and
   any `errors`.
4. Each install that changes files reloads the mod, and what a reload holds in memory stays
   until Herdr restarts ([`docs/design.md`](docs/design.md) §5). If the screens show a
   `Null"null"` strip, restart Herdr.

`layouts/workbench.json`, the layout Herdr's gallery copies, is generated. After a Herdr
update, make it again from your `main` layout (in `$HERDR_APP_HOME` if you set it):

```sh
node layout.mjs --portable ~/.config/herdr-app/layouts/main.json layouts/workbench.json
```

`layout.test.mjs` compares the file with your Herdr's `main` layout when the app home has
one (CI has none and skips it), and fails when they differ. If it fails on a pull request
that doesn't change the layout, because your Herdr version differs from the one in the
file's `cloned_from`, don't rebuild the file in that pull request: say so in the pull
request, and a maintainer brings it up to date separately.

## Keep the docs in step

When what the mod does changes, change the docs in the same pull request:

- **README.md and README.ko.md, both.** `tools/docs.test.mjs` fails when they don't have the
  same number of sections, or when a section holds other numbers than the section in the
  same place in the other file.
- **RECIPE.md.** The same test checks facts it copies from the code, such as the modules'
  exports and the shared-state keys.
- **GLOSSARY.md**, for a new term.
- **docs/design.md**, when the structure or a rule changes.
- **docs/adr/**, for a decision that is hard to reverse.

## Pull requests

- Fill in the pull request template: what and why, how you checked it, and screenshots for
  a change on screen.
- Commit titles follow the history: a type, a colon and what the commit does, in English or
  Korean, such as `fix: …`. The types in use are `feat:`, `fix:`, `docs:`, `refactor:`,
  `test:` and `chore:` (CI and tools), and a scope may follow the type, as in `fix(git): …`.
