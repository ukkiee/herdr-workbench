// The System Section's readings of this Mac: CPU, memory in use, memory pressure with swap,
// and disk, from iostat, vm_stat, sysctl and df run together in one exec (Herdr runs at most
// 16 execs at once for every screen, so the four commands share one). Pure but for the exec
// the port hands in: tested by status-system.test.mjs with recorded output.
//
// Gotchas:
// - top is not used: one sample takes 2 to 3 s, and its "used" memory counts the file cache.
// - iostat's first sample is the average since boot; the second, a second later, is now. The
//   read takes about 1.1 s for that wait.
// - On APFS the Data volume shares its container with the other volumes, so df's Used column
//   is that volume's alone. Disk use is the container's: what isn't available of its size.

// Each command once, its stderr kept in its own part, after a line naming it and before a line
// with its exit code: one command failing leaves the others' readings.
const COMMANDS = [
  ["iostat", "iostat -n 0 -c 2 -w 1"],
  ["vm_stat", "vm_stat"],
  ["sysctl", "sysctl -n hw.memsize kern.memorystatus_vm_pressure_level vm.swapusage"],
  ["df", "df -k /System/Volumes/Data"],
];

export const SYSTEM_SCRIPT = COMMANDS.map(([name, line]) => `printf '@@${name}\\n'; ${line} 2>&1; printf '\\n@@exit %s\\n' "$?"`).join("; ");

// Past this the read gives up: the four commands answer in about 1.3 s.
const TIMEOUT = 10000;
const MiB = 1024 * 1024;
const LEVELS = { 1: "normal", 2: "warning", 4: "critical" };

// readSystem(port) → { at, cpu, memory, pressure, disk }: each reading { ok: true, value } or
// { ok: false, msg: { key, args } } (messages-status.js). at: port.now() when it asked.
// port: the Status bar's (status-port.js); only exec and now are used.
export async function readSystem(port) {
  const at = port.now();
  let stdout;
  try {
    stdout = (await port.exec("/bin/sh", ["-c", SYSTEM_SCRIPT], { timeout: TIMEOUT })).stdout;
  } catch (error) {
    const failed = { ok: false, msg: { key: "status.cantRun", args: { detail: firstLine(String(error?.message ?? error)) } } };
    return { at, cpu: failed, memory: failed, pressure: failed, disk: failed };
  }
  return { at, ...systemOf(stdout) };
}

// systemOf(stdout) → { cpu, memory, pressure, disk } from what SYSTEM_SCRIPT printed.
//   cpu: { used }                          the share of CPU time not idle, 0..1
//   memory: { used, total }                bytes in use as Activity Monitor counts them, and the RAM
//   pressure: { level, swapUsed, swapTotal }  "normal" | "warning" | "critical", swap in bytes
//   disk: { used, free, total }            the share of the container not available, and bytes
// A failed reading names its command: status.failed (it exited with another code than 0),
// status.unreadable (its output isn't what it prints), status.noAnswer (no part for it).
export function systemOf(stdout) {
  const parts = partsOf(stdout);
  const cpu = reading(parts, "iostat", cpuOf);
  const pages = reading(parts, "vm_stat", pagesOf);
  const memsize = reading(parts, "sysctl", (text) => numberAt(text, 0));
  const memory = !pages.ok ? pages : !memsize.ok ? memsize : { ok: true, value: { used: pages.value, total: memsize.value } };
  return { cpu, memory, pressure: reading(parts, "sysctl", pressureOf), disk: reading(parts, "df", diskOf) };
}

// The script's output by command: { code, text }. A part with no exit line is left out.
function partsOf(stdout) {
  const parts = new Map();
  let name = null, lines = [];
  for (const line of String(stdout ?? "").split("\n")) {
    const end = /^@@exit (\d+)$/.exec(line);
    const begin = /^@@([a-z_]+)$/.exec(line);
    if (end && name) {
      parts.set(name, { code: Number(end[1]), text: lines.join("\n") });
      name = null;
    } else if (begin) {
      name = begin[1];
      lines = [];
    } else if (name) lines.push(line);
  }
  return parts;
}

function reading(parts, command, read) {
  const part = parts.get(command);
  if (!part) return { ok: false, msg: { key: "status.noAnswer", args: { command } } };
  if (part.code !== 0) return { ok: false, msg: { key: "status.failed", args: { command, code: part.code, detail: detailOf(part.text, command) } } };
  const value = read(part.text);
  return value === null ? { ok: false, msg: { key: "status.unreadable", args: { command } } } : { ok: true, value };
}

// The line where the command says what went wrong ("df: …"), else its first line.
function detailOf(text, command) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return firstLine(lines.find((line) => line.startsWith(`${command}:`)) ?? lines[0] ?? "");
}

const firstLine = (text) => text.split("\n")[0].trim().slice(0, 200);
const tokens = (line) => line.trim().split(/\s+/);

// iostat: the "id" column of the last line, under the header that names it.
function cpuOf(text) {
  const lines = text.split("\n").filter((line) => line.trim());
  const header = lines.findIndex((line) => tokens(line).includes("id") && tokens(line).includes("us"));
  if (header < 0 || lines.length < header + 2) return null;
  const idle = Number(tokens(lines.at(-1))[tokens(lines[header]).indexOf("id")]);
  if (!Number.isFinite(idle) || idle < 0 || idle > 100) return null;
  return { used: (100 - idle) / 100 };
}

// vm_stat: (anonymous − purgeable + wired + compressor) pages, in bytes.
function pagesOf(text) {
  const page = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
  const count = (label) => Number(new RegExp(`^${label}:\\s+(\\d+)\\.$`, "m").exec(text)?.[1] ?? NaN);
  const used = (count("Anonymous pages") - count("Pages purgeable") + count("Pages wired down") + count("Pages occupied by compressor")) * page;
  return Number.isFinite(used) && used >= 0 ? used : null;
}

// sysctl -n prints one value a line, in the order asked.
function numberAt(text, index) {
  const line = text.split("\n")[index]?.trim() ?? "";
  return /^\d+$/.test(line) ? Number(line) : null;
}

function pressureOf(text) {
  const level = LEVELS[numberAt(text, 1)];
  const swap = /total = ([\d.]+)M\s+used = ([\d.]+)M/.exec(text.split("\n")[2] ?? "");
  if (!level || !swap) return null;
  return { level, swapUsed: Math.round(Number(swap[2]) * MiB), swapTotal: Math.round(Number(swap[1]) * MiB) };
}

// df -k: the second line's size and available columns, in KiB.
function diskOf(text) {
  const row = text.split("\n").filter((line) => line.trim())[1];
  if (!row) return null;
  const [, blocks, , available] = tokens(row).map(Number);
  if (!(blocks > 0) || !(available >= 0) || available > blocks) return null;
  return { used: (blocks - available) / blocks, free: available * 1024, total: blocks * 1024 };
}
