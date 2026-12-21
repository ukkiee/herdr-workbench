// What every session helper (session-helper.js SESSION_SCRIPT, codex-summary.js, pi-summary.js,
// opencode-summary.js) answers from the main thread's requests it read: the chart's bars, the
// requests that wrote the most to the cache and wrote out the most, and the last hour's minutes.
// One text, put into each helper script, so the four answer these parts in one shape;
// summary-shape.test.mjs runs the four on records of the same requests and compares them.
//
// Gotchas:
// - A bar holds per requests in a row; for each of the cache writes and the output it keeps the
//   largest request's [tokens, time, after a compaction], so the two rows of a column can be two
//   requests. The first of equals counts.
// - A list keeps only requests with more than zero of its kind: a request that wrote nothing to the
//   cache isn't one of the largest writes.

// shapeOf(main, after, coldAt, priced, R, NOW) in a helper script: main [{ at, t, tokens, cost }],
// t { input, write5m, write1h, read, output } and cost dollars or null; after the indexes of the
// requests right after a compaction; coldAt(i) whether request i wrote the cache again after it
// went cold; priced whether the minutes are in dollars (else tokens); R session-helper.js
// SUMMARY_RULES; NOW the run's time. → { per, bars, spans, writes, outputs, minutes }, as
// session-helper.js takeSummary names them.
export const SHAPE_SCRIPT = String.raw`
function shapeOf(main, after, coldAt, priced, R, NOW) {
  const round = (v) => Math.round(v * 1e6) / 1e6;
  const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
  const AMOUNT = { write: (one) => one.t.write5m + one.t.write1h, output: (one) => one.t.output };
  const per = Math.max(1, Math.ceil(main.length / R.bars));
  const bars = [], spans = [];
  for (let i = 0; i < main.length; i += per) {
    const end = Math.min(main.length, i + per);
    const bar = {};
    for (const kind in AMOUNT) {
      let most = i;
      for (let j = i + 1; j < end; j++) if (AMOUNT[kind](main[j]) > AMOUNT[kind](main[most])) most = j;
      bar[kind] = [AMOUNT[kind](main[most]), timeOf(main[most]), after.has(most)];
    }
    bars.push(bar);
    spans.push([timeOf(main[i]), timeOf(main[end - 1]), end - i]);
  }
  const item = (i) => {
    const one = main[i];
    return { n: i + 1, at: timeOf(one), after: after.has(i), cold: coldAt(i), input: one.t.input, write: AMOUNT.write(one), read: one.t.read,
      output: one.t.output, tokens: one.tokens, cost: typeof one.cost === "number" ? round(one.cost) : null };
  };
  const largest = (kind) => main.map((one, i) => i).filter((i) => AMOUNT[kind](main[i]) > 0)
    .sort((a, b) => AMOUNT[kind](main[b]) - AMOUNT[kind](main[a]) || a - b).slice(0, R.top).map(item);
  const minutes = new Array(R.slots).fill(0);
  for (const one of main) {
    if (!Number.isFinite(one.at)) continue;
    const slot = Math.floor((NOW - one.at) / 60000);
    if (slot >= 0 && slot < R.slots) minutes[slot] += priced ? one.cost : one.tokens;
  }
  return { per, bars, spans, writes: largest("write"), outputs: largest("output"), minutes: priced ? minutes.map(round) : minutes };
}
`;
