// Parity test: JS engine vs Python reference on shared corpus.
// Usage: node parity.js [path-to-drift.py]
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const engine = require("./drift_engine.js");
const corpus = require("./corpus.js");

const DRIFT_PY = process.argv[2] || path.join(__dirname, "..", "drift.py");

function norm(f) {
  return {
    rule: f.rule,
    severity: f.severity,
    file: f.file.split("/").pop(),
    line: f.line,
    message: f.message.replace(/\/tmp\/drift-parity-[^/]+\//g, ""),
  };
}

function runPython(files) {
  const td = fs.mkdtempSync(path.join(os.tmpdir(), "drift-parity-"));
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(td, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  const r = spawnSync("python3", [DRIFT_PY, "--json", td], { encoding: "utf8" });
  fs.rmSync(td, { recursive: true, force: true });
  // v0.1.42: a refusal no longer prints an array (a clean-looking `[]` was a
  // well-formed lie). It is a result to compare, not a crash: exit 2 plus a
  // "nothing scanned" note, with stdout empty.
  const refused = r.status === 2 && /^drift: nothing scanned/m.test(r.stderr || "");
  if (r.status === null || (r.status >= 2 && !refused)) {
    throw new Error("python exit " + r.status + ": " + (r.stderr || "").split("\n")[0]);
  }
  const findings = (r.stdout || "").trim() === "" ? [] : JSON.parse(r.stdout);
  return { refused: refused, findings: findings.map(norm) };
}

let pass = 0, fail = 0;
for (const [name, files] of Object.entries(corpus)) {
  let py, js, jsRes;
  try {
    py = runPython(files);
  } catch (e) {
    console.log(`FAIL ${name}: python errored: ${e.message.split("\n")[0]}`);
    fail++;
    continue;
  }
  try {
    jsRes = engine.runDrift(files);
    js = jsRes.findings.map(norm);
  } catch (e) {
    console.log(`FAIL ${name}: js errored: ${e.message}`);
    fail++;
    continue;
  }
  // a refusal is only agreement when BOTH engines read nothing
  const jsRefused = jsRes.filesRead === 0;
  const same = py.refused === jsRefused && JSON.stringify(py.findings) === JSON.stringify(js);
  if (same) {
    pass++;
    if (py.refused) console.log(`ok   ${name} (refused: both engines read nothing)`);
    else console.log(`ok   ${name} (${py.findings.length} finding(s))`);
  } else {
    fail++;
    console.log(`FAIL ${name}: python=${JSON.stringify(py.findings)}` +
                ` refused=${py.refused}`);
    console.log(`              js     =${JSON.stringify(js)} refused=${jsRefused}`);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
