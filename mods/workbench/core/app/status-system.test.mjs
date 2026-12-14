// bun status-system.test.mjs: the System Section's one read of this Mac (iostat, vm_stat, sysctl
// and df in one exec) and what it makes of their output. The outputs below were recorded on a
// Mac (macOS 27.0, arm64, 48 GB) with the commands SYSTEM_SCRIPT runs; the expected numbers are
// worked out by hand from them. No app, no commands run.
import assert from "node:assert/strict";
import { SYSTEM_SCRIPT, systemOf, readSystem } from "./status-system.js";

const IOSTAT = "      cpu    load average\n us sy id   1m   5m   15m\n 10  8 82  21.90 15.05 10.04\n 24 31 45  20.79 14.94 10.03\n";
const VM_STAT = "Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                                    13094.\nPages active:                                 777577.\nPages inactive:                               758358.\nPages speculative:                             20111.\nPages throttled:                                   0.\nPages wired down:                             546382.\nPages purgeable:                               19250.\n\"Translation faults\":                   125914156779.\nPages copy-on-write:                     13770530552.\nPages zero filled:                       39536057155.\nPages reactivated:                        6927274662.\nPages purged:                              551137599.\nFile-backed pages:                            381685.\nAnonymous pages:                             1174361.\nPages stored in compressor:                  1894826.\nPages occupied by compressor:                 971478.\nDecompressions:                           5969832648.\nCompressions:                             6780359452.\nPageins:                                  3373263856.\nPageouts:                                    1782632.\nSwapins:                                    78887398.\nSwapouts:                                  100774592.\nPages tagged:                                 295299.\nPages tagged resident:                        259858.\nPages tagged compressed:                       35441.\nPages tag-storage:                             98304.\nPages tag-storage holding tags:                13938.\nPages tag-storage free:                           63.\nPages tag-storage non-tag pageable:            84206.\nPages tag-storage non-tag wired:                  19.\nBytes of compressed tags:                    5547264.\nTagged compressions:                        68397859.\nTagged decompressions:                      66139966.\n";
const SYSCTL = "51539607552\n1\ntotal = 16384.00M  used = 15146.00M  free = 1238.00M  (encrypted)\n";
const DF = "Filesystem   1024-blocks      Used Available Capacity  iused      ifree %iused  Mounted on\n/dev/disk3s5   971298980 692434404 232814472    75% 21779181 2328144720    1%   /System/Volumes/Data\n";
// The same commands failing: df on a volume that isn't there, sysctl asked for a name it
// doesn't know (its stderr between the two values it did print).
const DF_MISSING = "df: /no/such/volume: No such file or directory\n";
const SYSCTL_BAD = "51539607552\nsysctl: unknown oid 'kern.no_such_name'\ntotal = 16384.00M  used = 15146.00M  free = 1238.00M  (encrypted)\n";

// What SYSTEM_SCRIPT prints: each command's output after a line naming it, then its exit code.
const section = (name, out, code = 0) => `@@${name}\n${out}\n@@exit ${code}\n`;
const bundle = (parts = {}) => [
  section("iostat", IOSTAT), section("vm_stat", VM_STAT), section("sysctl", SYSCTL), section("df", DF),
].map((text) => parts[text.slice(2, text.indexOf("\n"))] ?? text).join("");

const GiB = 1024 ** 3, MiB = 1024 ** 2;

// The script runs the four commands the readings come from, each once, stderr kept in its part.
{
  for (const command of ["iostat -n 0 -c 2 -w 1", "vm_stat", "sysctl -n hw.memsize kern.memorystatus_vm_pressure_level vm.swapusage", "df -k /System/Volumes/Data"]) {
    assert.ok(SYSTEM_SCRIPT.includes(`${command} 2>&1`), command);
  }
  assert.ok(!/\btop\b/.test(SYSTEM_SCRIPT), "top takes 2-3 s a sample");
}

// The four readings from one output.
{
  const r = systemOf(bundle());
  // CPU: 100 less the idle share of iostat's second sample (the first is since boot).
  assert.deepEqual(r.cpu, { ok: true, value: { used: 0.55 } });
  // Memory in use as Activity Monitor counts it: (anonymous − purgeable + wired + compressor)
  // pages of 16,384 bytes, of hw.memsize.
  assert.deepEqual(r.memory, { ok: true, value: { used: (1174361 - 19250 + 546382 + 971478) * 16384, total: 51539607552 } });
  assert.equal(r.memory.value.used, 43793956864);
  // Pressure level 1 is normal; swap in sysctl's MiB.
  assert.deepEqual(r.pressure, { ok: true, value: { level: "normal", swapUsed: 15146 * MiB, swapTotal: 16384 * MiB } });
  // Disk: the share of the volume's container that isn't available (APFS volumes share it), and what is.
  assert.equal(r.disk.ok, true);
  assert.equal(r.disk.value.total, 971298980 * 1024);
  assert.equal(r.disk.value.free, 232814472 * 1024);
  assert.equal(Math.round(r.disk.value.used * 10000), 7603);
  assert.ok(r.memory.value.total / GiB === 48);
}

// The other pressure levels the kernel reports; any other number can't be read.
{
  const level = (n) => systemOf(bundle({ sysctl: section("sysctl", SYSCTL.replace(/^1$/m, String(n))) })).pressure;
  assert.equal(level(2).value.level, "warning");
  assert.equal(level(4).value.level, "critical");
  assert.deepEqual(level(3), { ok: false, msg: { key: "status.unreadable", args: { command: "sysctl" } } });
}

// A command that fails fails the readings that come from it, with its own first words; the
// others still read. Memory needs both vm_stat and sysctl.
{
  const r = systemOf(bundle({ df: section("df", DF_MISSING, 1) }));
  assert.deepEqual(r.disk, { ok: false, msg: { key: "status.failed", args: { command: "df", code: 1, detail: "df: /no/such/volume: No such file or directory" } } });
  assert.equal(r.cpu.ok && r.memory.ok && r.pressure.ok, true);

  const s = systemOf(bundle({ sysctl: section("sysctl", SYSCTL_BAD, 1) }));
  const failed = { ok: false, msg: { key: "status.failed", args: { command: "sysctl", code: 1, detail: "sysctl: unknown oid 'kern.no_such_name'" } } };
  assert.deepEqual([s.memory, s.pressure], [failed, failed]);
  assert.equal(s.cpu.ok && s.disk.ok, true);
}

// Output that isn't what the command prints can't be read; output cut short before a command's
// part answers nothing for it.
{
  const odd = systemOf(bundle({ iostat: section("iostat", "garbage\n"), vm_stat: section("vm_stat", VM_STAT.replace(/page size of \d+ bytes/, "")) }));
  assert.deepEqual(odd.cpu, { ok: false, msg: { key: "status.unreadable", args: { command: "iostat" } } });
  assert.deepEqual(odd.memory, { ok: false, msg: { key: "status.unreadable", args: { command: "vm_stat" } } });
  const cut = bundle().slice(0, bundle().indexOf("@@sysctl"));
  const r = systemOf(cut);
  assert.equal(r.cpu.ok, true);
  assert.deepEqual(r.disk, { ok: false, msg: { key: "status.noAnswer", args: { command: "df" } } });
  assert.deepEqual(r.pressure, { ok: false, msg: { key: "status.noAnswer", args: { command: "sysctl" } } });
  assert.deepEqual(systemOf("").cpu, { ok: false, msg: { key: "status.noAnswer", args: { command: "iostat" } } });
}

// readSystem runs the script once through the port's exec, with a timeout, and keeps when it
// asked. An exec that can't start fails every reading with what it said.
{
  const calls = [];
  const port = { now: () => 5000, exec: async (cmd, args, options) => { calls.push([cmd, args, options]); return { code: 0, stdout: bundle(), stderr: "" }; } };
  const r = await readSystem(port);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ["/bin/sh", ["-c", SYSTEM_SCRIPT]]);
  assert.ok(calls[0][2].timeout > 1000 && calls[0][2].timeout <= 30000);
  assert.equal(r.at, 5000);
  assert.equal(r.cpu.value.used, 0.55);

  const refused = await readSystem({ now: () => 7000, exec: async () => { throw new Error("`herdr.exec`: cannot run /bin/sh: No such file or directory (os error 2)"); } });
  const want = { ok: false, msg: { key: "status.cantRun", args: { detail: "`herdr.exec`: cannot run /bin/sh: No such file or directory (os error 2)" } } };
  assert.deepEqual([refused.cpu, refused.memory, refused.pressure, refused.disk], [want, want, want, want]);
  assert.equal(refused.at, 7000);
}

console.log("ok");
