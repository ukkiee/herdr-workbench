// bun status-port.test.mjs: the Status bar's port, checked before any read (no app).
import assert from "node:assert/strict";
import { statusPort } from "./status-port.js";

const fn = () => null;
const full = { snapshot: fn, exec: fn, readFile: fn, now: fn, settings: fn };

// A port with every member passes through as given.
{
  const port = statusPort(full);
  for (const name of Object.keys(full)) assert.equal(port[name], full[name], name);
}

// A member missing or not a function is refused before anything runs, named in the error.
// readFile may be null while no reader reads files.
{
  for (const name of ["snapshot", "exec", "now", "settings"]) {
    assert.throws(() => statusPort({ ...full, [name]: undefined }), new RegExp(`\\b${name}\\b`));
    assert.throws(() => statusPort({ ...full, [name]: "yes" }), new RegExp(`\\b${name}\\b`));
  }
  assert.equal(statusPort({ ...full, readFile: null }).readFile, null);
  assert.throws(() => statusPort({ ...full, readFile: 3 }), /\breadFile\b/);
  assert.throws(() => statusPort({ ...full, wait: 3 }), /\bwait\b/);
  assert.throws(() => statusPort(null), /port/);
}

console.log("ok");
