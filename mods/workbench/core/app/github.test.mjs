// bun github.test.mjs: what the reads from GitHub share (github.js). gh is a stand-in on PATH
// that writes down every call's arguments and the token it was given, so a case can show no token
// ever is an argument. Accounts, tokens and repositories are made up.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { gh, ghWords, graphql, accountsOf, githubRepo, NO_GH, NO_TOKEN } from "./github.js";

const tmp = tempDir("github-");

// ---- githubRepo: the forms git takes for a remote address
{
  const want = { owner: "octo-home", name: "demo" };
  for (const url of [
    "https://github.com/octo-home/demo.git", "https://github.com/octo-home/demo", "https://github.com/octo-home/demo/",
    "https://someone@github.com/octo-home/demo.git", "https://someone:secret@github.com/octo-home/demo.git",
    "ssh://git@github.com/octo-home/demo.git", "ssh://git@ssh.github.com:443/octo-home/demo.git",
    "git@github.com:octo-home/demo.git", "github.com:octo-home/demo", "GitHub.com:octo-home/demo.git\n",
  ]) assert.deepEqual(githubRepo(url), want, url);
  assert.deepEqual(githubRepo("git@github.com:octo-home/my.repo_1.git"), { owner: "octo-home", name: "my.repo_1" });
  for (const url of [
    "git@gitlab.com:octo-home/demo.git", "https://gitlab.com/octo-home/demo", "https://github.example.com/octo-home/demo",
    "/srv/git/demo.git", "../demo", "./a:b", "file:///github.com/octo-home/demo", "https://github.com/octo-home",
    "https://github.com/octo-home/demo/pulls", "https://github.com/octo home/demo", "https://github.com/octo-home/..",
    "https://github.com/octo-home/demo?x=1", "", null,
  ]) assert.equal(githubRepo(url), null, String(url));
}

// ---- the stand-in gh

const bin = join(tmp, "bin"), log = join(tmp, "gh.log"), answer = join(tmp, "status.json");
mkdirSync(bin);
writeFileSync(join(bin, "gh"), `#!/bin/sh
printf '%s|%s\\n' "$GH_TOKEN" "$*" >> "$FAKE_GH_LOG"
if [ "$1 $2" = "auth token" ]; then
  if [ "$6" = octo-home ]; then echo gho_FAKEHOMETOKEN1111; exit 0; fi
  echo "no oauth token found" >&2; exit 1
fi
if [ "$1 $2" = "auth status" ]; then cat "$FAKE_GH_STATUS"; exit 0; fi
echo "ran $1"
`);
chmodSync(join(bin, "gh"), 0o755);

const execWith = (path) => (cmd, args = [], options = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { env: { ...process.env, PATH: path, GH_TOKEN: "", FAKE_GH_LOG: log, FAKE_GH_STATUS: answer }, timeout: options.timeout }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const exec = execWith(`${bin}:/usr/bin:/bin`);
const calls = () => readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => line.split("|"));
const reset = () => writeFileSync(log, "");

// As another account: its token goes to gh in the environment, never as an argument.
{
  reset();
  const r = await gh(exec, "octo-home", ["api", "graphql"]);
  assert.deepEqual([r.code, r.stdout], [0, "ran api\n"]);
  assert.deepEqual(calls(), [
    ["", "auth token --hostname github.com --user octo-home"],
    ["gho_FAKEHOMETOKEN1111", "api graphql"],
  ]);
}
// As the active account: no token is read.
{
  reset();
  await gh(exec, null, ["api", "graphql"]);
  assert.deepEqual(calls(), [["", "api graphql"]]);
}
// No token for the account, no gh on PATH, and a shell that can't start are told apart.
{
  reset();
  assert.equal((await gh(exec, "octo-gone", ["api"])).code, NO_TOKEN);
  assert.equal(calls().length, 1, "gh isn't run without the account's token");
  assert.equal((await gh(execWith("/usr/bin:/bin"), null, ["api"])).code, NO_GH);
  assert.deepEqual(await gh(async () => { throw new Error("cannot run sh"); }, null, ["api"]), { unstarted: "cannot run sh" });
}
// The accounts on github.com, the active one first.
{
  const account = (login, active) => ({ state: "success", active, host: "github.com", login });
  writeFileSync(answer, JSON.stringify({ hosts: { "github.com": [account("octo-home", false), account("octo-work", true)] } }));
  assert.deepEqual(await accountsOf(exec), { logins: ["octo-work", "octo-home"], active: "octo-work" });
  writeFileSync(answer, '{"hosts":{}}');
  assert.deepEqual(await accountsOf(exec), { logins: [], active: null });
  writeFileSync(answer, "not json");
  assert.deepEqual(await accountsOf(exec), { failed: "gh auth status: not JSON" });
  assert.deepEqual(await accountsOf(execWith("/usr/bin:/bin")), { gone: "noGh" });
}

// Why gh failed is its first line that isn't a notice of its own (they start with "! "). With notices alone there
// is no reason in its words, and each read has other words for that.
{
  const NOTICE = "! This token will expire on 2026-06-01 09:00:00 +0000 UTC\n";
  assert.deepEqual([NOTICE + "gh: Not Found (HTTP 404)\nmore\n", "\n" + NOTICE + "! Another\n\n  no network  \n", "gh: said !\n", NOTICE, "", null].map(ghWords), ["gh: Not Found (HTTP 404)", "no network", "gh: said !", "", "", ""]);
  const answers = (code, stderr, stdout = "") => async () => ({ code, stdout, stderr });
  const asked = async (...answer) => { const { failed, signIn, said } = await graphql(answers(...answer), "octo-home", null, "query { viewer }"); return { failed, signIn, said }; };
  const BAD = '{"message":"Bad credentials","status":"401"}';
  assert.deepEqual(await asked(1, NOTICE + "no network\n"), { failed: undefined, signIn: undefined, said: "no network" });
  assert.deepEqual(await asked(1, NOTICE), { failed: undefined, signIn: undefined, said: "gh exited 1" });
  assert.deepEqual(await asked(1, NOTICE + "gh: Bad credentials (HTTP 401)\n", BAD), { failed: "gh: Bad credentials (HTTP 401)", signIn: true, said: undefined });
  assert.deepEqual(await asked(1, NOTICE, BAD), { failed: "Bad credentials", signIn: true, said: undefined });
  assert.deepEqual(await asked(NO_TOKEN, NOTICE), { failed: "gh has no token for octo-home", signIn: true, said: undefined });
  assert.deepEqual(await accountsOf(answers(1, NOTICE + "unknown flag: --json\n")), { failed: "unknown flag: --json" });
  assert.deepEqual(await accountsOf(answers(1, NOTICE)), { failed: "gh exited 1" });
}

console.log("ok");
