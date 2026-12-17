// The tables of OpenCode 2.5.1's database the mod reads, with the columns its pragma_table_info
// lists, for tests that make one with sqlite3. Values come from the tests.
import { spawnSync } from "node:child_process";

const DDL = `
CREATE TABLE session_v2 (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, workspace_id TEXT, parent_id TEXT, fork_session_id TEXT, fork_boundary TEXT,
  slug TEXT NOT NULL, directory TEXT NOT NULL, path TEXT, title TEXT, version TEXT NOT NULL, share_url TEXT, summary_additions INTEGER, summary_deletions INTEGER,
  summary_files INTEGER, summary_diffs TEXT, metadata TEXT, cost REAL NOT NULL DEFAULT 0, tokens_input INTEGER NOT NULL DEFAULT 0, tokens_output INTEGER NOT NULL DEFAULT 0,
  tokens_reasoning INTEGER NOT NULL DEFAULT 0, tokens_cache_read INTEGER NOT NULL DEFAULT 0, tokens_cache_write INTEGER NOT NULL DEFAULT 0, revert TEXT, permission TEXT,
  agent TEXT, model TEXT, time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL, time_idle INTEGER, time_viewed INTEGER, idle_outcome TEXT,
  time_compacting INTEGER, time_archived INTEGER, time_suspended INTEGER, resume_attempts INTEGER NOT NULL DEFAULT 0, time_busy INTEGER);
CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, type TEXT NOT NULL, seq INTEGER NOT NULL, time_created INTEGER NOT NULL,
  time_updated INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE session_part (message_id TEXT NOT NULL, session_id TEXT NOT NULL, ordinal INTEGER NOT NULL, type TEXT NOT NULL, call_id TEXT,
  time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (message_id, ordinal));
CREATE TABLE account (id TEXT PRIMARY KEY, email TEXT);
`;

const lit = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replaceAll("'", "''") + "'");

// sql(db, text) → runs text on the database with sqlite3, throwing on a failure.
export function sql(db, text) {
  const r = spawnSync("sqlite3", ["-init", "/dev/null", "-batch", db, text], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}

export const makeDb = (db) => sql(db, DDL);

// session(db, { id, directory, updated, created, parent, archived, tokens: [input, output, reasoning, read, write], model, revert, fork: { from, boundary } })
export function session(db, one) {
  const [input, output, reasoning, read, write] = one.tokens ?? [0, 0, 0, 0, 0];
  sql(db, `INSERT OR REPLACE INTO session_v2 (id, project_id, parent_id, slug, directory, version, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read,
    tokens_cache_write, model, revert, time_created, time_updated, time_archived, fork_session_id, fork_boundary) VALUES (${[one.id, "p1", one.parent ?? null, one.id, one.directory, "2.5.1", input, output,
    reasoning, read, write, one.model ? JSON.stringify(one.model) : null, one.revert ? JSON.stringify(one.revert) : null, one.created ?? one.updated, one.updated,
    one.archived ?? null, one.fork?.from ?? null, one.fork ? JSON.stringify(one.fork.boundary) : null].map(lit).join(", ")});`);
}

// message(db, session, seq, type, data, { created, updated }) → its id ("<session>-<seq>"); the times are 1 unless given.
export function message(db, sessionId, seq, type, data, times = {}) {
  const id = `${sessionId}-${seq}`;
  sql(db, `INSERT INTO session_message VALUES (${[id, sessionId, type, seq, times.created ?? 1, times.updated ?? times.created ?? 1, JSON.stringify(data)].map(lit).join(", ")});`);
  return id;
}

export function part(db, sessionId, messageId, ordinal, type, data) {
  sql(db, `INSERT INTO session_part VALUES (${[messageId, sessionId, ordinal, type, null, 1, 1, JSON.stringify(data)].map(lit).join(", ")});`);
}

export const tokens = (input, output, reasoning, read, write) => ({ input, output, reasoning, cache: { read, write } });
export const tool = (name, text, completed) => ({ type: "tool", id: "c-" + name, name, state: { status: "completed", input: {}, content: [{ type: "text", text }] }, time: { created: completed - 1, completed } });
