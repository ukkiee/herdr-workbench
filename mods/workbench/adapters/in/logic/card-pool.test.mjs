// node --test: which editor each markdown code card gets, so moving the preview from document to
// document makes editors only for the cards no free editor of their language can take.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardPlan, CardEditors, editorsFor } from "./card-pool.js";

// A stand-in for gpui-base's EditorState as the cards use it: made from EditorState.new's
// options, its language fixed then, set_value replacing the text (readonly or not), and nothing
// usable once released.
function fakeEditors() {
  const made = [];
  const make = (options) => {
    const editor = {
      text: options.value, language: options.language ?? null, readonly: options.readonly === true, released: false,
      value() {
        return this.text;
      },
      set_value(value) {
        if (this.released) throw new Error("set_value on a released editor");
        this.text = value;
      },
      release() {
        if (this.released) throw new Error("released twice");
        this.released = true;
      },
    };
    made.push(editor);
    return editor;
  };
  return { made, make };
}

const LOOK = "[\"colors\",null]";
const block = (lang, text, language) => ({ lang, text, language });
const options = (wanted) => ({ value: wanted.text, readonly: true, ...(wanted.language ? { language: wanted.language } : {}) });

// One preview after another, as the editor pane does it: each document's view starts with no
// cards, takes the spare editors as the preview tab's view, and its cards' editors are parked
// when the preview moves on.
function preview(pool, documents) {
  let held = [];
  for (const blocks of documents) {
    if (held.length) pool.park(held.map((card) => ({ editor: card.editor, language: card.language })), LOOK);
    const steps = editorsFor(pool, [], blocks, LOOK, options, true);
    held = steps.map((step, b) => ({ ...blocks[b], editor: step.editor }));
  }
  return held;
}

test("ten markdown previews in a row make only as many editors as one has cards of each language", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const documents = Array.from({ length: 10 }, (_, n) => [
    block("js", `const a = ${n};`, "javascript"),
    block("sh", `echo ${n}`, "bash"),
    block("ts", `let b = ${n};`, "javascript"),
  ]);
  const last = preview(pool, documents);
  assert.equal(made.length, 3);
  assert.equal(made.filter((editor) => editor.released).length, 0);
  assert.deepEqual(last.map((card) => card.editor.value()), ["const a = 9;", "echo 9", "let b = 9;"]);
  assert.deepEqual(last.map((card) => card.editor.language), ["javascript", "bash", "javascript"]);
});

test("a preview with more cards of a language makes only the ones missing, and releases what it does not use", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const last = preview(pool, [
    [block("js", "1", "javascript"), block("js", "2", "javascript")],
    [block("py", "3", "python"), block("js", "4", "javascript")],
    [block("js", "5", "javascript"), block("js", "6", "javascript"), block("js", "7", "javascript")],
  ]);
  // 2 for the first, the python one for the second, then the two javascript ones missing.
  assert.equal(made.length, 5);
  // The second document leaves one javascript editor; the third leaves the python one.
  assert.deepEqual(made.map((editor) => editor.released), [false, true, true, false, false]);
  assert.deepEqual(last.map((card) => card.editor.value()), ["5", "6", "7"]);
  assert.ok(last.every((card) => card.editor.language === "javascript" && !card.editor.released));
});

test("a document with no code blocks releases every parked editor", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  preview(pool, [[block("js", "1", "javascript"), block("", "ls", null)], []]);
  assert.deepEqual(made.map((editor) => editor.released), [true, true]);
  assert.deepEqual(pool.spare, []);
});

test("parked editors made with other colors or font are released, never reused", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const [old] = editorsFor(pool, [], [block("js", "1", "javascript")], LOOK, options);
  pool.park([{ editor: old.editor, language: "javascript" }], LOOK);
  const [fresh] = editorsFor(pool, [], [block("js", "2", "javascript")], "[\"other\",null]", options, true);
  assert.equal(made.length, 2);
  assert.equal(old.editor.released, true);
  assert.notEqual(fresh.editor, old.editor);
});

// The preview moves from A to B, both with a javascript card. Between A's view going and B's
// cards being made, a pinned tab's view is read again (its 15-second recheck) with no cards.
test("another tab's read leaves the parked editors for the next preview", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const [a] = editorsFor(pool, [], [block("js", "a", "javascript")], LOOK, options, true);
  pool.park([{ editor: a.editor, language: "javascript" }], LOOK);
  // The pinned tab's read, with no cards and with one of another language.
  assert.deepEqual(editorsFor(pool, [], [], LOOK, options), []);
  const [other] = editorsFor(pool, [], [block("py", "p", "python")], LOOK, options);
  assert.equal(a.editor.released, false);
  assert.equal(pool.spare.length, 1);
  const [b] = editorsFor(pool, [], [block("js", "b", "javascript")], LOOK, options, true);
  assert.equal(b.editor, a.editor);
  assert.equal(b.editor.value(), "b");
  assert.deepEqual(made, [a.editor, other.editor]);
});

test("a pane that goes releases every parked editor once", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const steps = editorsFor(pool, [], [block("js", "a", "javascript"), block("sh", "ls", "bash")], LOOK, options, true);
  pool.park(steps.map((step, b) => ({ editor: step.editor, language: ["javascript", "bash"][b] })), LOOK);
  pool.drop();
  assert.deepEqual(made.map((editor) => editor.released), [true, true]);
  assert.deepEqual(pool.spare, []);
  pool.drop();
});

test("an edited document keeps its unchanged cards and gives its own editors to the changed blocks", () => {
  const { made, make } = fakeEditors();
  const pool = new CardEditors(make);
  const first = [block("js", "a", "javascript"), block("py", "b", "python")];
  const held = editorsFor(pool, [], first, LOOK, options).map((step, b) => ({ ...first[b], editor: step.editor }));
  const steps = editorsFor(pool, held, [block("py", "b", "python"), block("js", "a2", "javascript")], LOOK, options);
  assert.equal(made.length, 2);
  assert.deepEqual(steps[0], { keep: 1 });
  assert.equal(steps[1].editor, held[0].editor);
  assert.equal(held[0].editor.value(), "a2");
});

test("cardPlan keeps a card before handing its editor on, then takes its own editors before spare ones", () => {
  const held = [block("js", "x", "javascript"), block("js", "y", "javascript")];
  const spare = [{ language: "javascript" }, { language: "python" }];
  // "y" moved to the front: it keeps its card, and the new "z" takes "x"'s editor.
  assert.deepEqual(cardPlan(held, spare, [block("js", "y", "javascript"), block("js", "z", "javascript")]), {
    cards: [{ keep: 1 }, { take: 0 }],
    release: { held: [], spare: [0, 1] },
  });
  // Two new javascript blocks and a python one: the held editor first, then the spare ones.
  assert.deepEqual(cardPlan([held[0]], spare, [block("js", "p", "javascript"), block("py", "q", "python"), block("js", "r", "javascript"), block("js", "s", "javascript")]), {
    cards: [{ take: 0 }, { spare: 1 }, { spare: 0 }, { make: true }],
    release: { held: [], spare: [] },
  });
});

test("cardPlan matches a kept card by fence language and code, and an editor by syntax language only", () => {
  // Same code, another fence name of the same syntax: not the same card, but its editor fits.
  assert.deepEqual(cardPlan([block("js", "x", "javascript")], [], [block("ts", "x", "javascript")]), {
    cards: [{ take: 0 }],
    release: { held: [], spare: [] },
  });
  // Plain text cards share editors whether the language is null or missing.
  assert.deepEqual(cardPlan([{ lang: "", text: "a" }], [{ language: null }], [block("txt", "b", null), { lang: "", text: "c" }]), {
    cards: [{ take: 0 }, { spare: 0 }],
    release: { held: [], spare: [] },
  });
  // Another syntax language never takes the editor.
  assert.deepEqual(cardPlan([block("js", "x", "javascript")], [{ language: "bash" }], [block("py", "x", "python")]), {
    cards: [{ make: true }],
    release: { held: [0], spare: [0] },
  });
});
