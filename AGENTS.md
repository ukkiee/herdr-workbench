# Workbench

Git tools and a file viewer for the Herdr desktop app, built as Herdr mods.

## Docs

- `GLOSSARY.md`: the project's vocabulary. Use these terms in code and docs.
- `docs/design.md`: how the mod is built (structure, rules and their reasons, test boundaries, known limits).
- `docs/adr/`: decisions that are hard to reverse.
- `docs/herdr-mod-platform.md`: observed limits of the Herdr mod platform that the design relies on.
- `docs/samples/`: markdown and code samples the viewer is checked against by hand.
- `RECIPE.md`: what the build does, screen by screen, what to watch out for, and the checks in Done when.
- `README.md`, `README.ko.md`: install and use, in English and Korean. Change them together: `tools/docs.test.mjs` fails when they have a different number of sections, or when a section holds other numbers than the one in the same place in the other file.
- `CONTRIBUTING.md`: read before committing. The docs a behavior change updates with it, commit titles, the pull request template.

## Working here

- Mods are plain JS under `mods/<name>/`: `mods/workbench/` (the Git screens and the side viewer) and `mods/workbench-commit/` (the launcher `cmd-k` opens to show the Commit panel). No dependencies, no build step. Mod files are `.js`, as Herdr loads them; scripts and tests are `.mjs`.
- Tests come in two kinds, and `tools/check.mjs` runs each its own way:
  - Git logic takes `exec` as an argument and is tested with `bun <file>.test.mjs` against real temporary repositories.
  - A test that imports `node:test` uses only that API, so it runs under `bun test` and `node --test`; run one with `bun test ./<file>.test.mjs`, as bare `bun <file>.test.mjs` stops outside the test runner.
- A test or tool makes a temporary folder with `tempDir(prefix)` from `tools/temp-dir.mjs`, never `mkdtempSync` on `tmpdir()`: it removes the folder however the process ends. `tools/check.mjs` gives each test file its own empty `TMPDIR` and fails one that leaves anything there.
- `mods/workbench/` is ports and adapters:
  - `core/` (`domain/`, `app/`, `ports/`, `i18n/`) holds the git logic and the viewer's decisions, `adapters/in/` the screens (`panels/`, `tabs/`, `dialogs/`, `viewer/`, `picker/`, `shared/`, and `logic/` for their pure calculations), `adapters/out/` the git runner, file access, the opening request, the shell pane and other I/O; `main.js`, `link.js`, `mod.json`, `extensions.json` and `icons/` stay at the mod root.
  - Imports go `adapters/in` → `core` ← `adapters/out`: lint fails a `core/` import of `herdr`, `gpui-*` or `adapters/`, an import of a root file and an import cycle, and screens may import out adapters directly. Details in `docs/design.md` §3.
  - `tools/mod-folders.test.mjs` fails a module outside the allowed folders, a test away from its module and a relative import that names no file. A test sits beside its module. A new folder goes in that test's list and in `.oxlintrc.json`.
- The Herdr mod authoring guide is outside this repo, at `~/.config/herdr-app/AGENTS.md`. Read it before writing mod code.
- Lint: `bun run lint` (oxlint, warnings fail; rules in `.oxlintrc.json`, including the QuickJS limits for mod code). `bun install` once first: oxlint is the repo's only dependency, a dev one.
- `layouts/workbench.json` (the layout Herdr's gallery copies) is generated: after a Herdr update, `node layout.mjs --portable ~/.config/herdr-app/layouts/main.json layouts/workbench.json`. `layout.test.mjs` fails when it is stale.
- Full offline check: `bun tools/check.mjs` (every `*.test.mjs`, then `herdr-app check` on every mod under `mods/`, then the render budget `tools/render-budget.mjs`: Herdr stops a `render()` past 50 ms; the Herdr steps need `herdr-app` on PATH). `bun run check` runs the lint first.
- Install: `node install.mjs [--remove-old]` (Node only, no bun; Herdr must be running; checks Herdr's version and both mods, copies them into the app home, builds the `workbench` layout and merges the keys).
