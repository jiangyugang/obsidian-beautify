"use strict";
// Runs every tests/test-*.js against the plugin and prints one summary line
// per file plus a total; what a failing file printed follows its line, one
// line per failure.
//
//   node tests/run-all.js                               the main.js of this repository
//   BEAUTIFY_PLUGIN_DIR=<folder> node tests/run-all.js  another copy of the plugin —
//                                                       the deployed one, while it is edited
//   BEAUTIFY_LIVE_NOTE=<file> node tests/run-all.js     also the checks on a real
//                                                       Beautify.md (a copy outside the vault)
//   node tests/run-all.js -v                            everything a passing file prints
//
// Each file loads main.js afresh in its own process. test-cm6-deco.js needs
// Obsidian's app.js and is skipped where Obsidian is not installed. Node.js 14
// or newer; no packages.
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const SUMMARY = /^(✅|❌) .*: (\d+) passed, (\d+) failed$/;
const verbose = process.argv.includes("-v");
// a failed assertion may print the whole note it compared
const clip = (l) => (l.length > 1500 ? l.slice(0, 1500) + " … [" + l.length + " chars]" : l);
const files = fs.readdirSync(__dirname)
  .filter((f) => /^test-.*\.js$/.test(f))
  .sort();
let passed = 0;
let failed = 0;
let skipped = 0;
let crashed = 0;

for (const file of files) {
  const run = spawnSync(process.execPath, [path.join(__dirname, file)], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  const lines = ((run.stdout || "") + (run.stderr || "")).split(/\r?\n/).filter(Boolean);
  const at = lines.findIndex((l) => SUMMARY.test(l));
  const last = lines[lines.length - 1] || "";
  if (at < 0 && /^SKIPPED /.test(last)) {
    skipped++;
    console.log(last);
    continue;
  }
  if (at < 0 || run.error) {
    crashed++;
    console.log("CRASH " + file + " did not finish (" + (run.error || run.signal || "exit " + run.status) + ")");
    for (const l of lines.slice(-25)) console.log("     " + clip(l));
    continue;
  }
  const summary = SUMMARY.exec(lines[at]);
  passed += Number(summary[2]);
  failed += Number(summary[3]);
  if (verbose) {
    for (const l of lines) console.log(clip(l));
    continue;
  }
  console.log(lines[at]);
  // the failure list follows the summary line; one failure may print a whole note
  const rest = lines.slice(at + 1).join("\n");
  for (const entry of rest ? rest.split(/\n(?=     - )/) : [])
    console.log(clip(entry.replace(/\s*\n\s*/g, " ")));
}

console.log(
  (failed + crashed ? "❌" : "✅") +
    " all tests: " +
    passed +
    " passed, " +
    failed +
    " failed" +
    (crashed ? ", " + crashed + " file(s) crashed" : "") +
    (skipped ? ", " + skipped + " file(s) skipped" : "")
);
process.exit(failed + crashed ? 1 : 0);
