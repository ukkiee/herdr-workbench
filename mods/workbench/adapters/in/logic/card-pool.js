// The editors of the code block cards of a markdown document (code-card.js), so that moving the
// preview tab from one document to the next makes no more editors than it has to: every editor
// made leaves native memory behind until Herdr quits, released or not. An editor's language is
// fixed when it is made (EditorState has no call that changes it), so a card takes only an
// editor of its own language, the new code put in with set_value, which works on a read-only
// editor too. No Herdr imports, so it runs under `node --test`; the editors come from the
// `make` an editor pane gives (editors.js cardEditor).

const languageOf = (item) => item.language ?? null;

// The plan for the code blocks `blocks` of a document, in document order, given the cards
// prepared before (`held`, in their order) and the editors other views of the pane left behind
// (`spare`). A card is { lang, text, language }: the fence's language, the code and the
// editor's syntax language (code-blocks.js codeLanguageOf; null or undefined for plain text);
// a spare editor is { language }.
// Returns { cards, release }:
//   cards: one per block, in order: { keep: i } (held card i shows the same code in the same
//     fence language and stays as it is), { take: i } (held card i's editor gets this block's
//     code), { spare: j } (spare editor j gets it), or { make: true } (no editor of its
//     language is free)
//   release: { held: [i], spare: [j] }, the editors no block takes, in ascending order
// A block keeps a card before any editor changes hands, so code that did not move keeps its
// card. Then each block left, in order, takes the first free held editor of its language,
// else the first spare one: the view's own editors go first.
export function cardPlan(held, spare, blocks) {
  const heldFree = held.map(() => true);
  const spareFree = spare.map(() => true);
  const cards = blocks.map((block) => {
    const at = held.findIndex((card, i) => heldFree[i] && card.lang === block.lang && card.text === block.text);
    if (at < 0) return null;
    heldFree[at] = false;
    return { keep: at };
  });
  for (let b = 0; b < blocks.length; b++) {
    if (cards[b]) continue;
    const language = languageOf(blocks[b]);
    const own = held.findIndex((card, i) => heldFree[i] && languageOf(card) === language);
    if (own >= 0) {
      heldFree[own] = false;
      cards[b] = { take: own };
      continue;
    }
    const other = spare.findIndex((editor, j) => spareFree[j] && languageOf(editor) === language);
    if (other >= 0) {
      spareFree[other] = false;
      cards[b] = { spare: other };
      continue;
    }
    cards[b] = { make: true };
  }
  return {
    cards,
    release: {
      held: heldFree.flatMap((free, i) => (free ? [i] : [])),
      spare: spareFree.flatMap((free, j) => (free ? [j] : [])),
    },
  };
}

// The card editors of one editor pane: `make(options)` makes one from EditorState.new's options,
// and the editors of the preview tab's cards wait here once its view goes, for the next
// preview's cards (editorsFor takes them): another tab's view, read again meanwhile, leaves
// them. One pane's views share it; a popup has none.
export class CardEditors {
  constructor(make) {
    this.make = make;
    // Editors no card holds: [{ editor, language, look }].
    this.spare = [];
  }

  // A view's cards that go: their editors, [{ editor, language }], made with `look` (the
  // cards' colors and font, as code-card.js compares them), wait for the next document.
  park(editors, look) {
    for (const { editor, language } of editors) this.spare.push({ editor, language: language ?? null, look });
  }

  // The pane goes: every spare editor is released.
  drop() {
    const all = this.spare;
    this.spare = [];
    for (const entry of all) entry.editor.release();
  }

  // Takes every spare editor out: those made with `look` are returned, the rest released, as they
  // can show no card of this look.
  spareFor(look) {
    const all = this.spare;
    this.spare = [];
    const fit = [];
    for (const entry of all) {
      if (entry.look === look) fit.push(entry);
      else entry.editor.release();
    }
    return fit;
  }
}

// The editors of the code blocks `blocks` (cardPlan's blocks) of a document a view shows with
// `look`, the view's cards being `held` (cardPlan's held, each with its `editor`): with `takeSpare`
// (the view is the preview tab's) every spare editor of the pane is taken out, else none is;
// the held and spare ones a block can use get its code with set_value, the rest are released,
// and a block with no free editor of its language gets a new one, `pool.make(optionsOf(block))`.
// Returns one step per block: { keep: i }, held card i staying as it is, or { editor } for a
// new card.
export function editorsFor(pool, held, blocks, look, optionsOf, takeSpare = false) {
  const spare = takeSpare ? pool.spareFor(look) : [];
  const plan = cardPlan(held, spare, blocks);
  for (const i of plan.release.held) held[i].editor?.release();
  for (const j of plan.release.spare) spare[j].editor.release();
  return plan.cards.map((step, b) => {
    if (step.keep !== undefined) return step;
    const editor = step.take !== undefined ? held[step.take].editor : step.spare !== undefined ? spare[step.spare].editor : null;
    if (!editor) return { editor: pool.make(optionsOf(blocks[b])) };
    editor.set_value(blocks[b].text);
    return { editor };
  });
}
