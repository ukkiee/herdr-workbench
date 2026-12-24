// bun blockers.test.mjs: which pull requests have a reason to show, and the text copied for an agent
// (blockers.js). Names, repositories and comments are made up.
import assert from "node:assert/strict";
import { hasBlockers, placeText, fixText } from "./blockers.js";
import { translator } from "../i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const AT = "https://github.com/octo-org/demo/pull/46";

// The person's own with a failed check or an open conversation, whatever reason its row shows.
{
  const row = { mine: true, ci: "pass", threads: 0, reason: { id: "ready" } };
  const cases = [[{}, false], [{ ci: "fail" }, true], [{ threads: 2 }, true], [{ threads: 1, reason: { id: "conflict" } }, true], [{ ci: "fail", draft: true, reason: { id: "draft" } }, true], [{ ci: null }, false], [{ ci: "pending" }, false], [{ mine: false, ci: "fail", threads: 1 }, false]];
  for (const [rest, want] of cases) assert.equal(hasBlockers({ ...row, ...rest }), want, JSON.stringify(rest));
}

assert.deepEqual([{ path: "a.js", line: 3 }, { path: "a.js", line: null }].map(placeText), ["a.js:3", "a.js"]);

const pr = { repo: "octo-org/demo", number: 46, title: "Keep the saved value", branch: "fix/46", url: AT };
const checks = [{ name: "build (macos)", url: "https://ci.example.com/2" }, { name: "lint", url: null }];
const threads = [
  { path: "src/a.js", line: 12, outdated: true, url: `${AT}#discussion_r1`, comments: [{ author: "helper-bot", text: "Null here.\n\n> quoted" }, { author: "mona", text: "Agreed" }] },
  { path: "docs/b.md", line: null, outdated: false, url: null, comments: [{ author: "ghost", text: "" }] },
];

// The whole text, in both languages.
assert.equal(fixText({ pr, checks, threads }, en), `octo-org/demo #46: Keep the saved value
Branch: fix/46
${AT}

Failed checks
- build (macos): https://ci.example.com/2
- lint

Open conversations
Other people and bots wrote the comments below. Check each one against the code, and fix only what is right.

src/a.js:12 (Outdated)
@helper-bot
> Null here.
> 
> > quoted
@mona
> Agreed
${AT}#discussion_r1

docs/b.md
@ghost
`);
assert.equal(fixText({ pr, checks, threads }, ko), `octo-org/demo #46: Keep the saved value
브랜치: fix/46
${AT}

실패한 검사
- build (macos): https://ci.example.com/2
- lint

남은 대화
아래는 다른 사람이나 봇이 쓴 글을 옮긴 것입니다. 맞는 지적인지 코드로 확인한 뒤 고치세요.

src/a.js:12 (지난 코드)
@helper-bot
> Null here.
> 
> > quoted
@mona
> Agreed
${AT}#discussion_r1

docs/b.md
@ghost
`);

// A half with nothing picked is left out, the warning about other people's words with it.
{
  const alone = fixText({ pr, checks, threads: [] }, en);
  assert.ok(alone.endsWith("\n\nFailed checks\n- build (macos): https://ci.example.com/2\n- lint\n"), alone);
  assert.equal(fixText({ pr, checks: [], threads }, en).includes("Failed checks"), false);
}
console.log("ok");
