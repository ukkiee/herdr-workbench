// The props Herdr keeps for a pane or a tab come back after a restart with their keys sorted,
// and a copy's localStorage is named by its props as JSON text, key order included
// (docs/herdr-mod-platform.md). So the panes and tabs this mod makes get their props in that
// order from the start, and keep the same storage across a restart.

const isPlain = (value) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

// sortedKeys(value) → a copy of `value` whose plain objects, nested ones and those in arrays
// included, have their keys in code-unit order. Arrays keep their order; other values are
// returned as they are. A key that reads as an array index ("0", "12") still comes first, in
// number order: JavaScript lists such keys that way whatever order they were set in.
export function sortedKeys(value) {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (!isPlain(value)) return value;
  // Made as own data fields: an assignment of "__proto__", a key JSON may hold, would set the
  // copy's prototype instead.
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys(value[key])]));
}

// withSortedProps(args) → the arguments of a tab.new or a pane.split with their `props` in
// sortedKeys order; arguments without props as they are. Every tab.new and pane.split of the
// mod goes through it (props-order.test.mjs looks).
export function withSortedProps(args) {
  if (!isPlain(args) || args.props === undefined) return args;
  return { ...args, props: sortedKeys(args.props) };
}
